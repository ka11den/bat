import YAML from 'yaml'
import type { CollectionFolder, CollectionRequest } from '@/entities/Collection'
import { type ApiEnvironment, ENVIRONMENT_COLORS } from '@/entities/Environment'
import {
	createDefaultAuth,
	createDefaultBody,
	createDefaultOAuth2Config,
	createKeyValueItem,
	HTTP_METHODS,
	type HttpMethod,
	type KeyValueItem,
	parseQueryFromUrl,
	type RequestAuth,
	type RequestBody,
} from '@/entities/Request'
import { generateId } from '@/shared/lib'

type JsonRecord = Record<string, unknown>

const OPENAPI_HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

export function isOpenApiDocument(obj: unknown): obj is JsonRecord & { paths: object } {
	if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false

	const rec = obj as JsonRecord

	return (
		((typeof rec.openapi === 'string' && rec.openapi.startsWith('3.')) ||
			(typeof rec.swagger === 'string' && rec.swagger.startsWith('2.'))) &&
		Boolean(rec.paths && typeof rec.paths === 'object')
	)
}

function resolveRef(root: JsonRecord, value: unknown, seen = new Set<string>()): unknown {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return value

	const rec = value as JsonRecord
	const ref = rec.$ref

	if (typeof ref !== 'string' || !ref.startsWith('#/') || seen.has(ref)) return value

	seen.add(ref)

	const parts = ref
		.slice(2)
		.split('/')
		.map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))

	let cursor: unknown = root

	for (const part of parts) {
		if (!cursor || typeof cursor !== 'object') return value

		cursor = (cursor as JsonRecord)[part]
	}

	return resolveRef(root, cursor, seen)
}

function buildSampleFromSchema(root: JsonRecord, rawSchema: unknown, depth = 0): unknown {
	if (depth > 5) return {}

	const schema = resolveRef(root, rawSchema)

	if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return ''

	const s = schema as JsonRecord

	if (s.example !== undefined) return s.example
	if (s.default !== undefined) return s.default
	if (Array.isArray(s.enum) && s.enum.length > 0) return s.enum[0]

	if (Array.isArray(s.allOf) && s.allOf.length > 0) {
		const merged: JsonRecord = {}

		for (const item of s.allOf) {
			const val = buildSampleFromSchema(root, item, depth + 1)

			if (val && typeof val === 'object' && !Array.isArray(val))
				Object.assign(merged, val)
		}

		return merged
	}

	if (Array.isArray(s.oneOf) && s.oneOf.length > 0)
		return buildSampleFromSchema(root, s.oneOf[0], depth + 1)

	if (Array.isArray(s.anyOf) && s.anyOf.length > 0)
		return buildSampleFromSchema(root, s.anyOf[0], depth + 1)

	const type = Array.isArray(s.type) ? s.type[0] : s.type

	if (type === 'object' || s.properties) {
		const result: JsonRecord = {}
		const props = s.properties as JsonRecord | undefined

		if (props && typeof props === 'object') {
			for (const [key, propSchema] of Object.entries(props)) {
				result[key] = buildSampleFromSchema(root, propSchema, depth + 1)
			}
		}

		return result
	}

	if (type === 'array') return [buildSampleFromSchema(root, s.items, depth + 1)]

	if (type === 'integer' || type === 'number') return 0

	if (type === 'boolean') return true

	if (type === 'string') {
		if (s.format === 'email') return 'user@example.com'

		if (s.format === 'uuid') return '00000000-0000-0000-0000-000000000000'

		if (s.format === 'date-time') return '2026-01-01T00:00:00Z'

		if (s.format === 'date') return '2026-01-01'

		if (s.format === 'uri' || s.format === 'url') return 'https://example.com'

		return 'string'
	}

	return {}
}

function mapSecurityToAuth(root: JsonRecord, op: JsonRecord): RequestAuth {
	const securityList = (op.security ?? root.security) as JsonRecord[] | undefined
	const components = root.components as JsonRecord | undefined
	const schemes = (components?.securitySchemes ?? root.securityDefinitions) as
		| JsonRecord
		| undefined

	if (!Array.isArray(securityList) || securityList.length === 0 || !schemes) {
		return createDefaultAuth()
	}

	const firstReq = securityList[0]
	const schemeName = firstReq ? Object.keys(firstReq)[0] : undefined

	if (!schemeName) return createDefaultAuth()

	const scheme = resolveRef(root, schemes[schemeName]) as JsonRecord | undefined

	if (!scheme) return createDefaultAuth()

	if (scheme.type === 'http') {
		const httpScheme = String(scheme.scheme || '').toLowerCase()

		if (httpScheme === 'bearer') {
			return {
				...createDefaultAuth(),
				type: 'bearer',
				bearerToken: '{{token}}',
			}
		}

		if (httpScheme === 'basic') return { ...createDefaultAuth(), type: 'basic' }
	}

	if (scheme.type === 'basic') return { ...createDefaultAuth(), type: 'basic' }

	if (scheme.type === 'apiKey') {
		return {
			...createDefaultAuth(),
			type: 'api-key',
			apiKeyName: String(scheme.name || 'X-API-Key'),
			apiKeyValue: '{{apiKey}}',
			apiKeyIn: scheme.in === 'query' ? 'query' : 'header',
		}
	}

	if (scheme.type === 'oauth2') {
		const flows = scheme.flows as JsonRecord | undefined
		const authCode = (flows?.authorizationCode ?? flows?.implicit) as
			| JsonRecord
			| undefined
		const clientCreds = flows?.clientCredentials as JsonRecord | undefined
		const passwordFlow = flows?.password as JsonRecord | undefined
		const chosen = authCode ?? clientCreds ?? passwordFlow
		const scopesObj = chosen?.scopes as JsonRecord | undefined
		const scopes = scopesObj ? Object.keys(scopesObj).join(' ') : ''

		return {
			...createDefaultAuth(),
			type: 'oauth2',
			oauth2: {
				...createDefaultOAuth2Config(),
				grantType: authCode
					? 'authorization_code'
					: passwordFlow
						? 'password'
						: 'client_credentials',
				authUrl: String(authCode?.authorizationUrl ?? scheme.authorizationUrl ?? ''),
				tokenUrl: String(chosen?.tokenUrl ?? scheme.tokenUrl ?? ''),
				scope: scopes,
			},
		}
	}

	return createDefaultAuth()
}

export function importOpenApiSpec(root: JsonRecord): {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments: ApiEnvironment[]
	summary: string
} {
	const info = (root.info as JsonRecord | undefined) ?? {}
	const title = String(info.title || 'OpenAPI Specification').trim()

	let baseUrl = ''

	if (Array.isArray(root.servers) && root.servers.length > 0) {
		const first = root.servers[0] as JsonRecord

		if (typeof first?.url === 'string') {
			baseUrl = first.url.trim().replace(/\/+$/, '')
		}
	} else if (typeof root.host === 'string') {
		const scheme =
			Array.isArray(root.schemes) && typeof root.schemes[0] === 'string'
				? root.schemes[0]
				: 'https'
		const basePath = typeof root.basePath === 'string' ? root.basePath : ''

		baseUrl = `${scheme}://${root.host}${basePath}`.replace(/\/+$/, '')
	}

	const paths = (root.paths as JsonRecord | undefined) ?? {}
	const tagFolders = new Map<string, CollectionRequest[]>()
	const directRequests: CollectionRequest[] = []

	for (const [rawPath, pathItemRaw] of Object.entries(paths)) {
		const pathItem = resolveRef(root, pathItemRaw) as JsonRecord | undefined

		if (!pathItem || typeof pathItem !== 'object') continue

		const sharedParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : []

		for (const methodKey of OPENAPI_HTTP_METHODS) {
			const opRaw = pathItem[methodKey]

			if (!opRaw) continue

			const op = resolveRef(root, opRaw) as JsonRecord | undefined

			if (!op || typeof op !== 'object') continue

			const method = methodKey.toUpperCase() as HttpMethod
			const opParams = Array.isArray(op.parameters) ? op.parameters : []
			const combinedParams = [...sharedParams, ...opParams]
				.map((p) => resolveRef(root, p) as JsonRecord)
				.filter(Boolean)

			const queryParams: KeyValueItem[] = []
			const headers: KeyValueItem[] = []
			let body: RequestBody = createDefaultBody()

			for (const param of combinedParams) {
				const pIn = String(param.in || '')
				const pName = String(param.name || '').trim()

				if (!pName) continue

				const sampleVal =
					param.example !== undefined
						? String(param.example)
						: param.schema
							? String(buildSampleFromSchema(root, param.schema))
							: ''
				const safeVal =
					sampleVal === '[object Object]' || sampleVal === 'undefined' ? '' : sampleVal

				if (pIn === 'query') {
					queryParams.push(createKeyValueItem(pName, safeVal, Boolean(param.required)))
				} else if (pIn === 'header') {
					headers.push(createKeyValueItem(pName, safeVal, Boolean(param.required)))
				} else if (pIn === 'body' && param.schema) {
					body = {
						...createDefaultBody(),
						type: 'json',
						raw: JSON.stringify(buildSampleFromSchema(root, param.schema), null, 2),
					}
				} else if (pIn === 'formData') {
					body.type =
						param.type === 'file'
							? 'form-data'
							: body.type === 'form-data'
								? 'form-data'
								: 'form-urlencoded'
					body.formData.push(
						param.type === 'file'
							? {
									id: generateId('kv'),
									key: pName,
									value: '',
									enabled: true,
									fieldType: 'file',
								}
							: createKeyValueItem(pName, safeVal, true),
					)
				}
			}

			const requestBody = resolveRef(root, op.requestBody) as JsonRecord | undefined
			if (requestBody && typeof requestBody === 'object') {
				const content = requestBody.content as JsonRecord | undefined

				if (content && typeof content === 'object') {
					if (content['application/json']) {
						const media = content['application/json'] as JsonRecord
						const sample =
							media.example !== undefined
								? media.example
								: buildSampleFromSchema(root, media.schema)
						body = {
							...createDefaultBody(),
							type: 'json',
							raw: JSON.stringify(sample, null, 2),
						}
					} else if (content['multipart/form-data']) {
						const media = content['multipart/form-data'] as JsonRecord
						const schema = resolveRef(root, media.schema) as JsonRecord | undefined
						const props = (schema?.properties as JsonRecord | undefined) ?? {}

						body.type = 'form-data'
						body.formData = Object.entries(props).map(([propName, propRaw]) => {
							const prop = resolveRef(root, propRaw) as JsonRecord | undefined
							const isFile = prop?.format === 'binary' || prop?.format === 'base64'

							if (isFile) {
								return {
									id: generateId('kv'),
									key: propName,
									value: '',
									enabled: true,
									fieldType: 'file' as const,
								}
							}

							const sample = buildSampleFromSchema(root, prop)

							return createKeyValueItem(
								propName,
								typeof sample === 'string' ||
									typeof sample === 'number' ||
									typeof sample === 'boolean'
									? String(sample)
									: JSON.stringify(sample),
								true,
							)
						})
					} else if (content['application/x-www-form-urlencoded']) {
						const media = content['application/x-www-form-urlencoded'] as JsonRecord
						const schema = resolveRef(root, media.schema) as JsonRecord | undefined
						const props = (schema?.properties as JsonRecord | undefined) ?? {}

						body.type = 'form-urlencoded'
						body.formData = Object.entries(props).map(([propName, propRaw]) => {
							const sample = buildSampleFromSchema(root, propRaw)
							return createKeyValueItem(
								propName,
								typeof sample === 'string' ||
									typeof sample === 'number' ||
									typeof sample === 'boolean'
									? String(sample)
									: '',
								true,
							)
						})
					} else if (content['text/plain']) {
						const media = content['text/plain'] as JsonRecord

						body.type = 'text'
						body.raw = typeof media.example === 'string' ? media.example : ''
					}
				}
			}

			const summaryName =
				(typeof op.summary === 'string' && op.summary.trim()) ||
				(typeof op.operationId === 'string' && op.operationId.trim()) ||
				`${method} ${rawPath}`

			const request: CollectionRequest = {
				id: generateId('req'),
				name: summaryName,
				method,
				url: rawPath,
				params: queryParams,
				headers,
				body,
				auth: mapSecurityToAuth(root, op),
			}

			const firstTag =
				Array.isArray(op.tags) && typeof op.tags[0] === 'string' ? op.tags[0].trim() : ''

			if (firstTag) {
				const bucket = tagFolders.get(firstTag) ?? []

				bucket.push(request)

				tagFolders.set(firstTag, bucket)
			} else {
				directRequests.push(request)
			}
		}
	}

	const subFolders: CollectionFolder[] = Array.from(tagFolders.entries()).map(
		([tagName, reqs]) => ({
			id: generateId('col'),
			name: tagName,
			requests: reqs,
		}),
	)

	const mainFolder: CollectionFolder = {
		id: generateId('col'),
		name: title,
		folders: subFolders.length > 0 ? subFolders : undefined,
		requests: directRequests,
	}

	const totalCount =
		directRequests.length + subFolders.reduce((acc, f) => acc + f.requests.length, 0)

	const environments: ApiEnvironment[] = baseUrl
		? [
				{
					id: generateId('env'),
					name: title,
					baseUrl,
					color: ENVIRONMENT_COLORS[0],
					variables: [],
				},
			]
		: []

	return {
		folders: [mainFolder],
		rootRequests: [],
		environments,
		summary: `OpenAPI "${title}": ${totalCount} endpoints`,
	}
}

function inferJsonSchema(value: unknown): JsonRecord {
	if (value === null) return { type: 'string', nullable: true }

	if (Array.isArray(value)) {
		return {
			type: 'array',
			items: value.length > 0 ? inferJsonSchema(value[0]) : { type: 'object' },
		}
	}

	if (typeof value === 'object') {
		const props: JsonRecord = {}

		for (const [k, v] of Object.entries(value as JsonRecord)) {
			props[k] = inferJsonSchema(v)
		}

		return { type: 'object', properties: props }
	}

	if (typeof value === 'number') {
		return {
			type: Number.isInteger(value) ? 'integer' : 'number',
			example: value,
		}
	}

	if (typeof value === 'boolean') return { type: 'boolean', example: value }

	return { type: 'string', example: value }
}

function extractOpenApiPath(rawUrl: string): { path: string; origin?: string } {
	const trimmed = rawUrl.trim()

	if (!trimmed) return { path: '/' }

	if (/^https?:\/\//i.test(trimmed)) {
		try {
			const parsed = new URL(trimmed)

			return {
				path: parsed.pathname || '/',
				origin: parsed.origin,
			}
		} catch (err) {
			console.warn('[openapi] Failed to parse URL for path:', trimmed, err)
		}
	}

	const qIdx = trimmed.indexOf('?')
	const noQuery = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed

	return { path: noQuery.startsWith('/') ? noQuery : `/${noQuery}` }
}

export function exportToOpenApiSpec(params: {
	title: string
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	baseUrl?: string
	format: 'json' | 'yaml'
}): string {
	const paths: Record<string, Record<string, unknown>> = {}
	const securitySchemes: Record<string, unknown> = {}
	const tagSet = new Set<string>()
	let detectedOrigin = params.baseUrl?.trim() || ''

	const processRequest = (req: CollectionRequest, tagName?: string) => {
		if (!HTTP_METHODS.includes(req.method)) return
		if (req.method === 'WS' || req.method === 'SSE' || req.method === 'GRPC') return

		const methodKey = (req.method === 'GQL' ? 'post' : req.method).toLowerCase()
		const { path, origin } = extractOpenApiPath(req.url)

		if (!detectedOrigin && origin) detectedOrigin = origin

		if (tagName) tagSet.add(tagName)

		const queryParams = (req.params ?? parseQueryFromUrl(req.url))
			.filter((p) => p.key.trim())
			.map((p) => ({
				name: p.key.trim(),
				in: 'query',
				required: false,
				schema: { type: 'string' },
				example: p.value,
			}))

		const headerParams = (req.headers ?? [])
			.filter(
				(h) => h.enabled && h.key.trim() && h.key.trim().toLowerCase() !== 'content-type',
			)
			.map((h) => ({
				name: h.key.trim(),
				in: 'header',
				required: false,
				schema: { type: 'string' },
				example: h.value,
			}))

		const parameters = [...queryParams, ...headerParams]
		const op: JsonRecord = {
			summary: req.name,
			responses: {
				'200': { description: 'Successful response' },
			},
		}

		if (tagName) op.tags = [tagName]
		if (parameters.length > 0) op.parameters = parameters

		if (req.auth && req.auth.type !== 'none') {
			if (req.auth.type === 'bearer') {
				securitySchemes.bearerAuth = { type: 'http', scheme: 'bearer' }
				op.security = [{ bearerAuth: [] }]
			} else if (req.auth.type === 'basic') {
				securitySchemes.basicAuth = { type: 'http', scheme: 'basic' }
				op.security = [{ basicAuth: [] }]
			} else if (req.auth.type === 'api-key') {
				const name = req.auth.apiKeyName?.trim() || 'X-API-Key'

				securitySchemes.apiKeyAuth = {
					type: 'apiKey',
					in: req.auth.apiKeyIn === 'query' ? 'query' : 'header',
					name,
				}

				op.security = [{ apiKeyAuth: [] }]
			} else if (req.auth.type === 'oauth2' && req.auth.oauth2) {
				securitySchemes.oauth2Auth = {
					type: 'oauth2',
					flows: {
						authorizationCode: {
							authorizationUrl:
								req.auth.oauth2.authUrl || 'https://example.com/oauth/authorize',
							tokenUrl: req.auth.oauth2.tokenUrl || 'https://example.com/oauth/token',
							scopes: {},
						},
					},
				}
				op.security = [{ oauth2Auth: [] }]
			}
		}

		if (req.method === 'GQL') {
			op.requestBody = {
				content: {
					'application/json': {
						schema: {
							type: 'object',
							properties: {
								query: { type: 'string' },
								variables: { type: 'object' },
							},
						},
						example: {
							query: req.body?.graphql?.query ?? '',
							variables: {},
						},
					},
				},
			}
		} else if (
			req.body &&
			req.body.type !== 'none' &&
			methodKey !== 'get' &&
			methodKey !== 'head'
		) {
			if (req.body.type === 'json') {
				let exampleObj: unknown = {}

				try {
					exampleObj = req.body.raw.trim() ? JSON.parse(req.body.raw) : {}
				} catch (err) {
					console.warn('[openapi] Invalid sample request body JSON:', err)
					exampleObj = {}
				}

				op.requestBody = {
					content: {
						'application/json': {
							schema: inferJsonSchema(exampleObj),
							example: exampleObj,
						},
					},
				}
			} else if (req.body.type === 'text') {
				op.requestBody = {
					content: {
						'text/plain': {
							schema: { type: 'string' },
							example: req.body.raw,
						},
					},
				}
			} else if (req.body.type === 'form-urlencoded' || req.body.type === 'form-data') {
				const mediaType =
					req.body.type === 'form-data'
						? 'multipart/form-data'
						: 'application/x-www-form-urlencoded'
				const props: JsonRecord = {}

				for (const item of req.body.formData) {
					if (!item.key.trim()) continue

					props[item.key.trim()] =
						item.fieldType === 'file'
							? { type: 'string', format: 'binary' }
							: { type: 'string', example: item.value }
				}

				op.requestBody = {
					content: {
						[mediaType]: {
							schema: {
								type: 'object',
								properties: props,
							},
						},
					},
				}
			}
		}

		if (!paths[path]) paths[path] = {}

		paths[path][methodKey] = op
	}

	const walkFolder = (folder: CollectionFolder, prefix?: string) => {
		const tagName = prefix ? `${prefix} / ${folder.name}` : folder.name

		for (const req of folder.requests) {
			processRequest(req, tagName)
		}

		for (const sub of folder.folders ?? []) {
			walkFolder(sub, tagName)
		}
	}

	for (const folder of params.folders) {
		walkFolder(folder)
	}

	for (const req of params.rootRequests) {
		processRequest(req)
	}

	const doc: JsonRecord = {
		openapi: '3.0.3',
		info: {
			title: params.title,
			version: '1.0.0',
		},
		servers: detectedOrigin ? [{ url: detectedOrigin }] : undefined,
		tags: Array.from(tagSet).map((name) => ({ name })),
		paths,
		components: Object.keys(securitySchemes).length > 0 ? { securitySchemes } : undefined,
	}

	if (params.format === 'yaml') return YAML.stringify(doc, { indent: 2 })

	return `${JSON.stringify(doc, null, 2)}\n`
}
