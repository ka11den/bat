import { invoke, isTauri } from '@tauri-apps/api/core'
import YAML from 'yaml'
import type { CollectionFolder, CollectionRequest } from '@/entities/collection'
import type { ApiEnvironment } from '@/entities/environment'
import { generateId } from '@/shared/lib'
import {
	exportRequestToCurl,
	looksLikeCurl,
	parseCurlCommand,
} from './curlConverter'
import {
	importOpenApiSpec,
	isOpenApiDocument,
	exportToOpenApiSpec,
} from './openapiConverter'
import {
	exportToPostmanCollection,
	importPostmanCollection,
	isPostmanCollection,
} from './postmanConverter'

export type DetectedImportFormat = 'curl' | 'postman' | 'openapi' | 'bat'
export type ExportFormat = 'curl' | 'postman' | 'openapi-json' | 'openapi-yaml' | 'bat-json' | 'bat-yaml'

export interface ParsedImportResult {
	format: DetectedImportFormat
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments: ApiEnvironment[]
	summary: string
}

function regenerateIdsInFolder(folder: CollectionFolder): CollectionFolder {
	return {
		...folder,
		id: generateId('col'),
		folders: folder.folders?.map(regenerateIdsInFolder),
		requests: folder.requests.map((req) => ({ ...req, id: generateId('req') })),
	}
}

export function parseImportContent(rawText: string): ParsedImportResult {
	const trimmed = rawText.trim()
	if (!trimmed) {
		throw new Error('Paste content or choose a file to import')
	}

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

	if (!parsed || typeof parsed !== 'object') {
		throw new Error(
			'Unrecognized format. Supported formats: cURL, Postman Collection JSON, OpenAPI 3.x / Swagger 2.0 (JSON/YAML), and bat export.',
		)
	}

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

	const rec = parsed as Record<string, unknown>
	if (rec.kind === 'bat-export' || Array.isArray(rec.collections)) {
		const rawFolders = Array.isArray(rec.collections)
			? (rec.collections as CollectionFolder[]).map(regenerateIdsInFolder)
			: []
		const rawRoot = Array.isArray(rec.rootRequests)
			? (rec.rootRequests as CollectionRequest[]).map((r) => ({ ...r, id: generateId('req') }))
			: []
		const rawEnvs = Array.isArray(rec.environments)
			? (rec.environments as ApiEnvironment[]).map((e) => ({ ...e, id: generateId('env') }))
			: []
		return {
			format: 'bat',
			folders: rawFolders,
			rootRequests: rawRoot,
			environments: rawEnvs,
			summary: `bat export: ${rawFolders.length} folders, ${rawRoot.length} root requests`,
		}
	}

	if (typeof rec.method === 'string' && typeof rec.url === 'string') {
		const req = {
			...(rec as unknown as CollectionRequest),
			id: generateId('req'),
			name: typeof rec.name === 'string' && rec.name ? rec.name : `${rec.method} ${rec.url}`,
		}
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
	activeVariables?: Array<{ id: string; key: string; value: string; enabled: boolean }>
}): { content: string; defaultFileName: string } {
	const safeSlug =
		params.title
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9а-яё_-]+/gi, '-')
			.replace(/^-+|-+$/g, '') || 'bat-collection'

	if (params.format === 'curl') {
		const targetReq =
			params.singleRequest ??
			params.folders[0]?.requests[0] ??
			params.rootRequests[0]
		if (!targetReq) {
			return { content: '# No request selected', defaultFileName: `${safeSlug}.sh` }
		}
		return {
			content: exportRequestToCurl(
				targetReq,
				params.baseUrl,
				params.activeVariables,
			),
			defaultFileName: `${safeSlug}.sh`,
		}
	}

	if (params.format === 'postman') {
		const folders = params.folders
		const rootRequests = params.singleRequest ? [params.singleRequest] : params.rootRequests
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

export async function pickTextFileForImport(): Promise<{
	name: string
	content: string
} | null> {
	if (isTauri()) {
		return invoke<{ name: string; content: string } | null>('pick_and_read_text_file')
	}

	return new Promise((resolve) => {
		const input = document.createElement('input')
		input.type = 'file'
		input.accept = '.json,.yaml,.yml,.txt,.sh,.curl'
		input.onchange = async () => {
			const file = input.files?.[0]
			if (!file) {
				resolve(null)
				return
			}
			const content = await file.text()
			resolve({ name: file.name, content })
		}
		input.click()
	})
}

export async function saveExportedTextFile(
	defaultName: string,
	content: string,
): Promise<boolean> {
	if (isTauri()) {
		return invoke<boolean>('save_export_file', { defaultName, content })
	}
	const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
	const url = URL.createObjectURL(blob)
	const link = document.createElement('a')
	link.href = url
	link.download = defaultName
	link.click()
	URL.revokeObjectURL(url)
	return true
}
