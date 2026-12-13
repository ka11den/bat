import YAML from 'yaml'
import type { CollectionFolder, CollectionRequest } from '@/entities/Collection'
import {
	type ImportCollectionsPayload,
	isCollectionFolder,
	isCollectionRequest,
	useCollectionStore,
} from '@/entities/Collection'
import type { ApiEnvironment } from '@/entities/Environment'
import { isEnvironment, useEnvironmentStore } from '@/entities/Environment'
import { generateId, isRecord } from '@/shared/lib'
import { exportRequestToCurl, looksLikeCurl, parseCurlCommand } from './curlConverter'
import {
	exportToOpenApiSpec,
	importOpenApiSpec,
	isOpenApiDocument,
} from './openapiConverter'
import {
	exportToPostmanCollection,
	importPostmanCollection,
	isPostmanCollection,
} from './postmanConverter'

type DetectedImportFormat = 'curl' | 'postman' | 'openapi' | 'bat'
export type ExportFormat =
	| 'curl'
	| 'postman'
	| 'openapi-json'
	| 'openapi-yaml'
	| 'bat-json'
	| 'bat-yaml'

type ParsedImportResult = {
	format: DetectedImportFormat
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments: ApiEnvironment[]
	summary: string
}

function parseRequest(value: unknown): CollectionRequest {
	if (!isRecord(value)) throw new Error('Invalid request')

	const req = {
		...value,
		id: generateId('req'),
		name: value.name || `${value.method} ${value.url}`,
	}

	if (!isCollectionRequest(req))
		throw new Error('Invalid request method, URL or configuration')

	return req
}

function parseFolder(value: unknown): CollectionFolder {
	if (
		!isRecord(value) ||
		!Array.isArray(value.requests) ||
		(value.folders !== undefined && !Array.isArray(value.folders))
	)
		throw new Error('Invalid collection folder')

	const folder = {
		...value,
		id: generateId('col'),
		requests: value.requests.map(parseRequest),
		folders: value.folders?.map(parseFolder),
	}

	if (!isCollectionFolder(folder)) throw new Error('Invalid folder name')

	return folder
}

export function parseImportContent(rawText: string): ParsedImportResult {
	const trimmed = rawText.trim()

	if (!trimmed) throw new Error('Paste content or choose a file to import')

	if (looksLikeCurl(trimmed)) {
		const req = parseCurlCommand(trimmed)

		return {
			format: 'curl',
			folders: [],
			rootRequests: [req],
			environments: [],
			summary: `cURL: ${req.method} ${req.url}`,
		}
	}

	let parsed: unknown = null

	try {
		parsed = JSON.parse(trimmed)
	} catch (jsonErr) {
		try {
			parsed = YAML.parse(trimmed)
		} catch (yamlErr) {
			console.warn('[importExport] Failed to parse JSON/YAML:', {
				jsonErr,
				yamlErr,
			})
			parsed = null
		}
	}

	if (!isRecord(parsed))
		throw new Error(
			'Unrecognized format. Supported formats: cURL, Postman Collection JSON, OpenAPI 3.x / Swagger 2.0 (JSON/YAML), and bat export.',
		)

	if (isPostmanCollection(parsed)) {
		const res = importPostmanCollection(parsed)

		return {
			format: 'postman',
			...res,
		}
	}

	if (isOpenApiDocument(parsed)) {
		const res = importOpenApiSpec(parsed)

		return {
			format: 'openapi',
			...res,
		}
	}

	const rec = parsed

	if (rec.kind === 'bat-export' || Array.isArray(rec.collections)) {
		const { collections = [], rootRequests = [], environments = [] } = rec

		if (
			!Array.isArray(collections) ||
			!Array.isArray(rootRequests) ||
			!Array.isArray(environments)
		)
			throw new Error('Invalid bat export structure')

		const rawFolders = collections.map(parseFolder)
		const rawRoot = rootRequests.map(parseRequest)
		const rawEnvs = environments.map((value: unknown) => {
			if (!isRecord(value)) throw new Error('Invalid environment')

			const env = { ...value, id: generateId('env') }

			if (!isEnvironment(env)) throw new Error('Invalid environment')

			return env
		})
		return {
			format: 'bat',
			folders: rawFolders,
			rootRequests: rawRoot,
			environments: rawEnvs,
			summary: `bat export: ${rawFolders.length} folders, ${rawRoot.length} root requests`,
		}
	}

	if (typeof rec.method === 'string' && typeof rec.url === 'string') {
		const req = parseRequest(rec)

		return {
			format: 'bat',
			folders: [],
			rootRequests: [req],
			environments: [],
			summary: `Request: ${req.method} ${req.url}`,
		}
	}

	throw new Error(
		'Unknown file structure. Expected cURL, Postman Collection v2.x, OpenAPI/Swagger, or bat export format.',
	)
}

export function generateExportContent(params: {
	format: ExportFormat
	title: string
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	singleRequest?: CollectionRequest | null
	environments?: ApiEnvironment[]
	baseUrl?: string
	activeVariables?: Array<{
		id: string
		key: string
		value: string
		enabled: boolean
	}>
}): { content: string; defaultFileName: string } {
	const safeSlug =
		params.title
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9а-яё_-]+/gi, '-')
			.replace(/^-+|-+$/g, '') || 'bat-collection'

	if (params.format === 'curl') {
		const targetReq =
			params.singleRequest ?? params.folders[0]?.requests[0] ?? params.rootRequests[0]

		if (!targetReq) {
			return {
				content: '# No request selected',
				defaultFileName: `${safeSlug}.sh`,
			}
		}

		return {
			content: exportRequestToCurl(targetReq, params.baseUrl, params.activeVariables),
			defaultFileName: `${safeSlug}.sh`,
		}
	}

	if (params.format === 'postman') {
		const folders = params.folders
		const rootRequests = params.singleRequest
			? [params.singleRequest]
			: params.rootRequests

		return {
			content: exportToPostmanCollection({
				name: params.title,
				folders,
				rootRequests,
			}),
			defaultFileName: `${safeSlug}.postman_collection.json`,
		}
	}

	if (params.format === 'openapi-json' || params.format === 'openapi-yaml') {
		const ext = params.format === 'openapi-yaml' ? 'yaml' : 'json'

		return {
			content: exportToOpenApiSpec({
				title: params.title,
				folders: params.folders,
				rootRequests: params.singleRequest ? [params.singleRequest] : params.rootRequests,
				baseUrl: params.baseUrl,
				format: ext,
			}),
			defaultFileName: `${safeSlug}.openapi.${ext}`,
		}
	}

	const batPayload = {
		kind: 'bat-export',
		version: 1,
		exportedAt: new Date().toISOString(),
		collections: params.folders,
		rootRequests: params.singleRequest ? [params.singleRequest] : params.rootRequests,
		environments: params.environments ?? [],
	}

	if (params.format === 'bat-yaml') {
		return {
			content: YAML.stringify(batPayload, { indent: 2 }),
			defaultFileName: `${safeSlug}.bat.yaml`,
		}
	}

	return {
		content: `${JSON.stringify(batPayload, null, 2)}\n`,
		defaultFileName: `${safeSlug}.bat.json`,
	}
}

export function importCollectionItems({
	environments,
	...tree
}: ImportCollectionsPayload & { environments: ApiEnvironment[] }) {
	if (environments.length) {
		const current = useEnvironmentStore.getState()
		const names = new Set(
			current.environments.map((env) => env.name.trim().toLowerCase()),
		)
		const additions = environments.filter((env) => {
			const key = env.name.trim().toLowerCase()

			if (names.has(key)) return false

			names.add(key)

			return true
		})

		if (additions.length)
			current.replaceEnvironments([...current.environments, ...additions])
	}

	useCollectionStore.getState().importCollectionItems(tree)
}
