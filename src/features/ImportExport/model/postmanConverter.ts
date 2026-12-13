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

type PostmanKeyValue = {
	key?: string
	value?: unknown
	type?: string
	disabled?: boolean
	src?: unknown
}

type PostmanUrlObject = {
	raw?: string
	protocol?: string
	host?: string[] | string
	path?: string[] | string
	query?: PostmanKeyValue[]
}

type PostmanAuth = {
	type?: string
	bearer?: PostmanKeyValue[]
	basic?: PostmanKeyValue[]
	apikey?: PostmanKeyValue[]
	oauth2?: PostmanKeyValue[]
}

type PostmanBody = {
	mode?: string
	raw?: string
	urlencoded?: PostmanKeyValue[]
	formdata?: PostmanKeyValue[]
	graphql?: {
		query?: string
		variables?: string
	}
	options?: {
		raw?: {
			language?: string
		}
	}
}

type PostmanItem = {
	name?: string
	item?: PostmanItem[]
	request?: {
		method?: string
		url?: string | PostmanUrlObject
		header?: PostmanKeyValue[]
		body?: PostmanBody
		auth?: PostmanAuth
	}
	auth?: PostmanAuth
}

type PostmanCollectionDoc = {
	info?: {
		name?: string
		schema?: string
	}
	item?: PostmanItem[]
	auth?: PostmanAuth
	variable?: PostmanKeyValue[]
}

export function isPostmanCollection(obj: unknown): obj is PostmanCollectionDoc {
	if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false

	const rec = obj as Record<string, unknown>

	if (!Array.isArray(rec.item)) return false

	const info = rec.info as Record<string, unknown> | undefined

	if (info && typeof info.schema === 'string' && info.schema.includes('getpostman.com')) {
		return true
	}

	return Boolean(info && typeof info.name === 'string')
}

function getAttr(list: PostmanKeyValue[] | undefined, key: string): string {
	if (!Array.isArray(list)) return ''

	const found = list.find((item) => item.key === key)

	return found?.value !== undefined && found?.value !== null ? String(found.value) : ''
}

function convertPostmanAuth(
	auth: PostmanAuth | undefined,
	inherited: RequestAuth,
): RequestAuth {
	if (!auth?.type || auth.type === 'inherit') return { ...inherited }

	if (auth.type === 'noauth') return createDefaultAuth()

	if (auth.type === 'bearer') {
		return {
			...createDefaultAuth(),
			type: 'bearer',
			bearerToken: getAttr(auth.bearer, 'token'),
		}
	}

	if (auth.type === 'basic') {
		return {
			...createDefaultAuth(),
			type: 'basic',
			basicUsername: getAttr(auth.basic, 'username'),
			basicPassword: getAttr(auth.basic, 'password'),
		}
	}

	if (auth.type === 'apikey') {
		const inVal = getAttr(auth.apikey, 'in')

		return {
			...createDefaultAuth(),
			type: 'api-key',
			apiKeyName: getAttr(auth.apikey, 'key'),
			apiKeyValue: getAttr(auth.apikey, 'value'),
			apiKeyIn: inVal === 'query' ? 'query' : 'header',
		}
	}

	if (auth.type === 'oauth2') {
		return {
			...createDefaultAuth(),
			type: 'oauth2',
			oauth2: {
				...createDefaultOAuth2Config(),
				accessToken: getAttr(auth.oauth2, 'accessToken'),
				tokenType: getAttr(auth.oauth2, 'tokenType') || 'Bearer',
				headerPrefix: getAttr(auth.oauth2, 'headerPrefix') || 'Bearer',
				grantType:
					getAttr(auth.oauth2, 'grant_type') === 'authorization_code' ||
					getAttr(auth.oauth2, 'grant_type') === 'authorization_code_with_pkce'
						? 'authorization_code'
						: getAttr(auth.oauth2, 'grant_type') === 'password_credentials'
							? 'password'
							: 'client_credentials',
				authUrl: getAttr(auth.oauth2, 'authUrl'),
				tokenUrl: getAttr(auth.oauth2, 'accessTokenUrl'),
				redirectUri:
					getAttr(auth.oauth2, 'redirect_uri') || 'http://127.0.0.1:43819/callback',
				clientId: getAttr(auth.oauth2, 'clientId'),
				clientSecret: getAttr(auth.oauth2, 'clientSecret'),
				scope: getAttr(auth.oauth2, 'scope'),
				usePkce: getAttr(auth.oauth2, 'grant_type') !== 'authorization_code',
			},
		}
	}

	return { ...inherited }
}

function convertPostmanUrl(rawUrl: string | PostmanUrlObject | undefined): {
	url: string
	params: KeyValueItem[]
} {
	if (!rawUrl) return { url: '', params: [] }

	if (typeof rawUrl === 'string') {
		return {
			url: rawUrl,
			params: parseQueryFromUrl(rawUrl),
		}
	}

	let url = rawUrl.raw ?? ''

	if (!url) {
		const proto = rawUrl.protocol ? `${rawUrl.protocol}://` : ''
		const host = Array.isArray(rawUrl.host) ? rawUrl.host.join('.') : (rawUrl.host ?? '')
		const pathPart = Array.isArray(rawUrl.path)
			? `/${rawUrl.path.join('/')}`
			: rawUrl.path
				? `/${rawUrl.path}`
				: ''

		url = `${proto}${host}${pathPart}`
	}

	const params: KeyValueItem[] = Array.isArray(rawUrl.query)
		? rawUrl.query.map((q) =>
				createKeyValueItem(
					q.key ?? '',
					q.value !== undefined && q.value !== null ? String(q.value) : '',
					!q.disabled,
				),
			)
		: parseQueryFromUrl(url)

	return { url, params }
}

function convertPostmanBody(
	postmanBody: PostmanBody | undefined,
	headers: KeyValueItem[],
): { body: RequestBody; isGraphql: boolean } {
	const body = createDefaultBody()

	if (!postmanBody) return { body, isGraphql: false }

	if (postmanBody.mode === 'graphql' && postmanBody.graphql) {
		return {
			body: {
				...body,
				graphql: {
					query: postmanBody.graphql.query ?? '',
					variables: postmanBody.graphql.variables ?? '{}',
				},
			},
			isGraphql: true,
		}
	}

	if (postmanBody.mode === 'urlencoded') {
		body.type = 'form-urlencoded'
		body.formData = (postmanBody.urlencoded ?? []).map((item) =>
			createKeyValueItem(
				item.key ?? '',
				item.value !== undefined && item.value !== null ? String(item.value) : '',
				!item.disabled,
			),
		)

		return { body, isGraphql: false }
	}

	if (postmanBody.mode === 'formdata') {
		body.type = 'form-data'
		body.formData = (postmanBody.formdata ?? []).map((item) => {
			if (item.type === 'file') {
				const src = Array.isArray(item.src)
					? String(item.src[0] ?? '')
					: typeof item.src === 'string'
						? item.src
						: ''
				const fileName = src ? src.split(/[/\\]/).pop() || src : ''

				return {
					id: generateId('kv'),
					key: item.key ?? '',
					value: fileName,
					enabled: !item.disabled,
					fieldType: 'file' as const,
					filePath: src || undefined,
					fileName: fileName || undefined,
				}
			}

			return createKeyValueItem(
				item.key ?? '',
				item.value !== undefined && item.value !== null ? String(item.value) : '',
				!item.disabled,
			)
		})

		return { body, isGraphql: false }
	}

	if (postmanBody.mode === 'raw') {
		const rawText = postmanBody.raw ?? ''
		const lang = postmanBody.options?.raw?.language?.toLowerCase()
		const ctHeader =
			headers.find((h) => h.key.toLowerCase() === 'content-type')?.value.toLowerCase() ??
			''
		const trimmed = rawText.trim()
		const looksJson =
			lang === 'json' ||
			ctHeader.includes('json') ||
			trimmed.startsWith('{') ||
			trimmed.startsWith('[')

		body.type = looksJson ? 'json' : 'text'
		body.raw = rawText

		return { body, isGraphql: false }
	}

	return { body, isGraphql: false }
}

function countTreeRequests(folders: CollectionFolder[]): number {
	let count = 0

	for (const folder of folders) {
		count += folder.requests.length

		if (folder.folders?.length) count += countTreeRequests(folder.folders)
	}

	return count
}

export function importPostmanCollection(doc: PostmanCollectionDoc): {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments: ApiEnvironment[]
	summary: string
} {
	const collectionName = doc.info?.name?.trim() || 'Postman Collection'
	const rootAuth = convertPostmanAuth(doc.auth, createDefaultAuth())

	const convertItems = (
		items: PostmanItem[],
		parentAuth: RequestAuth,
	): { subFolders: CollectionFolder[]; requests: CollectionRequest[] } => {
		const subFolders: CollectionFolder[] = []
		const requests: CollectionRequest[] = []

		for (const item of items) {
			if (Array.isArray(item.item)) {
				const folderAuth = convertPostmanAuth(item.auth, parentAuth)
				const child = convertItems(item.item, folderAuth)

				subFolders.push({
					id: generateId('col'),
					name: item.name?.trim() || 'Folder',
					folders: child.subFolders.length > 0 ? child.subFolders : undefined,
					requests: child.requests,
				})
			} else if (item.request) {
				const rawMethod = (item.request.method || 'GET').trim().toUpperCase()
				let method: HttpMethod = HTTP_METHODS.includes(rawMethod as HttpMethod)
					? (rawMethod as HttpMethod)
					: 'GET'
				const { url, params } = convertPostmanUrl(item.request.url)
				const headers: KeyValueItem[] = (item.request.header ?? []).map((h) =>
					createKeyValueItem(
						h.key ?? '',
						h.value !== undefined && h.value !== null ? String(h.value) : '',
						!h.disabled,
					),
				)
				const { body, isGraphql } = convertPostmanBody(item.request.body, headers)

				if (isGraphql) method = 'GQL'

				const auth = convertPostmanAuth(item.request.auth, parentAuth)

				requests.push({
					id: generateId('req'),
					name: item.name?.trim() || `${method} ${url || '/'}`,
					method,
					url,
					params,
					headers,
					body,
					auth,
				})
			}
		}

		return { subFolders, requests }
	}

	const converted = convertItems(doc.item ?? [], rootAuth)
	const rootFolder: CollectionFolder = {
		id: generateId('col'),
		name: collectionName,
		folders: converted.subFolders.length > 0 ? converted.subFolders : undefined,
		requests: converted.requests,
	}

	const environments: ApiEnvironment[] = []
	if (Array.isArray(doc.variable) && doc.variable.length > 0) {
		let baseUrl = ''
		const vars: KeyValueItem[] = []

		for (const v of doc.variable) {
			const key = v.key?.trim() ?? ''
			const value = v.value !== undefined && v.value !== null ? String(v.value) : ''

			if (!key) continue

			if (
				!baseUrl &&
				/^(base_?url|url|host)$/i.test(key) &&
				/^https?:\/\//i.test(value)
			) {
				baseUrl = value
			}
			vars.push(createKeyValueItem(key, value, !v.disabled))
		}

		if (vars.length > 0) {
			environments.push({
				id: generateId('env'),
				name: collectionName,
				baseUrl,
				color: ENVIRONMENT_COLORS[1],
				variables: vars,
			})
		}
	}

	const totalReqs = countTreeRequests([rootFolder])

	return {
		folders: [rootFolder],
		rootRequests: [],
		environments,
		summary: `Postman "${collectionName}": ${totalReqs} requests`,
	}
}

function serializePostmanAuth(auth?: RequestAuth): PostmanAuth | undefined {
	if (!auth || auth.type === 'none') return undefined

	if (auth.type === 'bearer') {
		return {
			type: 'bearer',
			bearer: [{ key: 'token', value: auth.bearerToken ?? '', type: 'string' }],
		}
	}

	if (auth.type === 'basic') {
		return {
			type: 'basic',
			basic: [
				{ key: 'username', value: auth.basicUsername ?? '', type: 'string' },
				{ key: 'password', value: auth.basicPassword ?? '', type: 'string' },
			],
		}
	}

	if (auth.type === 'api-key') {
		return {
			type: 'apikey',
			apikey: [
				{ key: 'key', value: auth.apiKeyName ?? '', type: 'string' },
				{ key: 'value', value: auth.apiKeyValue ?? '', type: 'string' },
				{ key: 'in', value: auth.apiKeyIn ?? 'header', type: 'string' },
			],
		}
	}

	if (auth.type === 'oauth2' && auth.oauth2) {
		return {
			type: 'oauth2',
			oauth2: [
				{
					key: 'accessToken',
					value: auth.oauth2.accessToken ?? '',
					type: 'string',
				},
				{
					key: 'tokenType',
					value: auth.oauth2.tokenType ?? 'Bearer',
					type: 'string',
				},
				{
					key: 'headerPrefix',
					value: auth.oauth2.headerPrefix ?? 'Bearer',
					type: 'string',
				},
				{ key: 'authUrl', value: auth.oauth2.authUrl ?? '', type: 'string' },
				{
					key: 'accessTokenUrl',
					value: auth.oauth2.tokenUrl ?? '',
					type: 'string',
				},
				{ key: 'clientId', value: auth.oauth2.clientId ?? '', type: 'string' },
				{ key: 'scope', value: auth.oauth2.scope ?? '', type: 'string' },
				{ key: 'addTokenTo', value: 'header', type: 'string' },
			],
		}
	}

	return undefined
}

function serializePostmanRequest(req: CollectionRequest): PostmanItem {
	const params = req.params ?? parseQueryFromUrl(req.url)
	const method = req.method === 'GQL' ? 'POST' : req.method

	let body: PostmanBody | undefined

	if (req.method === 'GQL' && req.body?.graphql) {
		body = {
			mode: 'graphql',
			graphql: {
				query: req.body.graphql.query,
				variables: req.body.graphql.variables,
			},
		}
	} else if (req.body && req.body.type !== 'none') {
		if (req.body.type === 'json' || req.body.type === 'text') {
			body = {
				mode: 'raw',
				raw: req.body.raw,
				options: {
					raw: {
						language: req.body.type === 'json' ? 'json' : 'text',
					},
				},
			}
		} else if (req.body.type === 'form-urlencoded') {
			body = {
				mode: 'urlencoded',
				urlencoded: req.body.formData.map((item) => ({
					key: item.key,
					value: item.value,
					type: 'text',
					disabled: !item.enabled,
				})),
			}
		} else if (req.body.type === 'form-data') {
			body = {
				mode: 'formdata',
				formdata: req.body.formData.map((item) =>
					item.fieldType === 'file'
						? {
								key: item.key,
								type: 'file',
								src: item.filePath || item.fileName || '',
								disabled: !item.enabled,
							}
						: {
								key: item.key,
								value: item.value,
								type: 'text',
								disabled: !item.enabled,
							},
				),
			}
		}
	}

	const urlObj: PostmanUrlObject = {
		raw: req.url,
		query: params.map((p) => ({
			key: p.key,
			value: p.value,
			disabled: !p.enabled,
		})),
	}

	return {
		name: req.name,
		request: {
			method,
			header: (req.headers ?? []).map((h) => ({
				key: h.key,
				value: h.value,
				disabled: !h.enabled,
			})),
			body,
			url: urlObj,
			auth: serializePostmanAuth(req.auth),
		},
	}
}

export function exportToPostmanCollection(params: {
	name: string
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
}): string {
	const serializeFolder = (folder: CollectionFolder): PostmanItem => {
		const childItems: PostmanItem[] = [
			...(folder.folders ?? []).map(serializeFolder),
			...folder.requests.map(serializePostmanRequest),
		]

		return {
			name: folder.name,
			item: childItems,
		}
	}

	const doc: PostmanCollectionDoc = {
		info: {
			name: params.name,
			schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
		},
		item: [
			...params.folders.map(serializeFolder),
			...params.rootRequests.map(serializePostmanRequest),
		],
	}

	return `${JSON.stringify(doc, null, 2)}\n`
}
