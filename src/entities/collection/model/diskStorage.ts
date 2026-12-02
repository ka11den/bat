import { invoke, isTauri } from '@tauri-apps/api/core'
import YAML from 'yaml'
import type { ApiEnvironment } from '@/entities/environment'
import { HTTP_METHODS, type HttpMethod } from '@/shared/config'
import type { CollectionFolder, CollectionRequest } from './types'

export type DiskStorageFormat = 'json' | 'yaml'

export interface WorkspaceDiskConfig {
	enabled: boolean
	path: string
	format: DiskStorageFormat
	defaultPath: string
	supported: boolean
}

export interface DiskFileEntry {
	relativePath: string
	content: string
}

interface RawConfigResponse {
	enabled: boolean
	path: string
	format: string
	defaultPath: string
}

export function isDiskStorageSupported(): boolean {
	return isTauri() || import.meta.env.DEV
}

function normalizeConfig(raw: RawConfigResponse): WorkspaceDiskConfig {
	return {
		enabled: Boolean(raw.enabled),
		path: raw.path || '',
		format: raw.format === 'yaml' ? 'yaml' : 'json',
		defaultPath: raw.defaultPath || '',
		supported: true,
	}
}

export async function fetchWorkspaceConfig(): Promise<WorkspaceDiskConfig> {
	if (isTauri()) {
		const cfg = await invoke<RawConfigResponse>('get_workspace_config')

		return normalizeConfig(cfg)
	}

	if (import.meta.env.DEV) {
		const res = await fetch('/__bat_workspace', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ action: 'getConfig' }),
		})

		if (!res.ok)
			throw new Error(`Failed to load storage settings (${res.status})`)

		return normalizeConfig((await res.json()) as RawConfigResponse)
	}

	return {
		enabled: false,
		path: '',
		format: 'json',
		defaultPath: '',
		supported: false,
	}
}

export async function saveWorkspaceConfig(
	enabled: boolean,
	path: string,
	format: DiskStorageFormat,
): Promise<WorkspaceDiskConfig> {
	if (isTauri()) {
		const cfg = await invoke<RawConfigResponse>('set_workspace_config', {
			enabled,
			path,
			format,
		})

		return normalizeConfig(cfg)
	}

	if (import.meta.env.DEV) {
		const res = await fetch('/__bat_workspace', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ action: 'setConfig', enabled, path, format }),
		})
		const data = (await res.json()) as RawConfigResponse & { error?: string }

		if (!res.ok || data.error)
			throw new Error(data.error || `Folder configuration error (${res.status})`)

		return normalizeConfig(data)
	}
	return {
		enabled: false,
		path: '',
		format,
		defaultPath: '',
		supported: false,
	}
}

export async function pickWorkspaceFolderDialog(
	initialPath?: string,
): Promise<string | null> {
	if (!isTauri()) return null

	return invoke<string | null>('pick_workspace_folder', {
		initialPath: initialPath || null,
	})
}

export async function openWorkspaceFolderExplorer(path: string): Promise<void> {
	if (!isTauri()) return

	await invoke('open_folder_in_explorer', { path })
}

export async function readWorkspaceFiles(
	path: string,
): Promise<DiskFileEntry[]> {
	if (isTauri())
		return invoke<DiskFileEntry[]>('read_workspace_files', { path })

	if (import.meta.env.DEV) {
		const res = await fetch('/__bat_workspace', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ action: 'readFiles', path }),
		})
		const data = (await res.json()) as {
			files?: DiskFileEntry[]
			error?: string
		}

		if (!res.ok || data.error)
			throw new Error(data.error || `Failed to read directory (${res.status})`)

		return data.files ?? []
	}
	return []
}

export async function writeWorkspaceFiles(
	path: string,
	files: DiskFileEntry[],
): Promise<void> {
	if (isTauri()) {
		await invoke('write_workspace_files', { path, files })
		return
	}

	if (import.meta.env.DEV) {
		const res = await fetch('/__bat_workspace', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ action: 'writeFiles', path, files }),
		})
		const data = (await res.json()) as { error?: string }

		if (!res.ok || data.error)
			throw new Error(data.error || `Failed to write files (${res.status})`)
	}
}

function sanitizeSegment(rawName: string, fallback: string): string {
	const cleaned = rawName
		.trim()
		.replace(/[\\/:*?"<>|]/g, '-')
		.replace(/\s+/g, ' ')
		.replace(/^\.+|\.+$/g, '')

	if (!cleaned || cleaned === '.' || cleaned === '..') return fallback

	return cleaned.slice(0, 80)
}

function allocateUniqueName(baseName: string, usedNames: Set<string>): string {
	let candidate = baseName
	let index = 2

	while (usedNames.has(candidate.toLowerCase())) {
		candidate = `${baseName} (${index})`
		index += 1
	}

	usedNames.add(candidate.toLowerCase())

	return candidate
}

function serializeObject(value: unknown, format: DiskStorageFormat): string {
	if (format === 'yaml') return YAML.stringify(value, { indent: 2 })

	return `${JSON.stringify(value, null, 2)}\n`
}

function stripTransientRequestFields(
	req: CollectionRequest,
): CollectionRequest {
	if (!req.body?.formData?.some((item) => item.fileDataBase64)) return req

	return {
		...req,
		body: {
			...req.body,
			formData: req.body.formData.map((item) => {
				if (!item.fileDataBase64) return item
				const { fileDataBase64: _dropped, ...rest } = item
				return rest
			}),
		},
	}
}

interface DiskFolderMeta {
	kind: 'bat-folder'
	id: string
	name: string
	order: number
}

interface DiskRequestFile extends CollectionRequest {
	kind: 'bat-request'
	order: number
}

interface DiskEnvironmentsFile {
	kind: 'bat-environments'
	environments: ApiEnvironment[]
}

export function serializeWorkspaceToFiles(
	params: {
		folders: CollectionFolder[]
		rootRequests: CollectionRequest[]
		environments?: ApiEnvironment[]
	},
	format: DiskStorageFormat,
): DiskFileEntry[] {
	const ext = format === 'yaml' ? 'yaml' : 'json'
	const files: DiskFileEntry[] = []

	if (params.environments && params.environments.length > 0) {
		const envPayload: DiskEnvironmentsFile = {
			kind: 'bat-environments',
			environments: params.environments,
		}

		files.push({
			relativePath: `_environments.${ext}`,
			content: serializeObject(envPayload, format),
		})
	}

	const usedRootNames = new Set<string>(['_environments', '_folder'])

	const writeFolder = (
		folder: CollectionFolder,
		parentDir: string,
		order: number,
		usedInParent: Set<string>,
	) => {
		const baseDirName = sanitizeSegment(folder.name, 'folder')
		const dirName = allocateUniqueName(baseDirName, usedInParent)
		const currentDir = parentDir ? `${parentDir}/${dirName}` : dirName
		const meta: DiskFolderMeta = {
			kind: 'bat-folder',
			id: folder.id,
			name: folder.name,
			order,
		}

		files.push({
			relativePath: `${currentDir}/_folder.${ext}`,
			content: serializeObject(meta, format),
		})

		const usedChildNames = new Set<string>(['_folder'])

		folder.folders?.forEach((subFolder, subIdx) => {
			writeFolder(subFolder, currentDir, subIdx, usedChildNames)
		})

		folder.requests.forEach((req, reqIdx) => {
			const safeReqName = sanitizeSegment(req.name, 'request')
			const fileBase = allocateUniqueName(safeReqName, usedChildNames)
			const cleanReq = stripTransientRequestFields(req)
			const payload: DiskRequestFile = {
				kind: 'bat-request',
				...cleanReq,
				order: reqIdx,
			}

			files.push({
				relativePath: `${currentDir}/${fileBase}.${ext}`,
				content: serializeObject(payload, format),
			})
		})
	}

	params.folders.forEach((folder, idx) => {
		writeFolder(folder, '', idx, usedRootNames)
	})

	params.rootRequests.forEach((req, idx) => {
		const safeReqName = sanitizeSegment(req.name, 'request')
		const fileBase = allocateUniqueName(safeReqName, usedRootNames)
		const cleanReq = stripTransientRequestFields(req)
		const payload: DiskRequestFile = {
			kind: 'bat-request',
			...cleanReq,
			order: idx,
		}
		files.push({
			relativePath: `${fileBase}.${ext}`,
			content: serializeObject(payload, format),
		})
	})

	return files
}

function parseDataFile(entry: DiskFileEntry): unknown {
	const isJson = entry.relativePath.toLowerCase().endsWith('.json')

	try {
		return isJson ? JSON.parse(entry.content) : YAML.parse(entry.content)
	} catch (primaryErr) {
		try {
			return YAML.parse(entry.content)
		} catch (fallbackErr) {
			console.warn(
				`[diskStorage] Failed to parse file "${entry.relativePath}":`,
				fallbackErr ?? primaryErr,
			)
			return null
		}
	}
}

function isHttpMethodValue(value: unknown): value is HttpMethod {
	return typeof value === 'string' && HTTP_METHODS.includes(value as HttpMethod)
}

function isRequestObject(
	obj: unknown,
): obj is Partial<DiskRequestFile> & { method: HttpMethod; url: string } {
	if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
	const rec = obj as Record<string, unknown>
	if (rec.kind === 'bat-request') return true
	return isHttpMethodValue(rec.method) && typeof rec.url === 'string'
}

function isFolderMetaObject(obj: unknown): obj is Partial<DiskFolderMeta> {
	if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
	const rec = obj as Record<string, unknown>
	return rec.kind === 'bat-folder'
}

export interface DeserializedWorkspace {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments: ApiEnvironment[] | null
}

interface TempFolderNode {
	dirPath: string
	id: string
	name: string
	order: number
	subDirs: Map<string, TempFolderNode>
	requests: Array<{ order: number; req: CollectionRequest }>
}

export function deserializeWorkspaceFiles(
	files: DiskFileEntry[],
): DeserializedWorkspace {
	const rootFolders = new Map<string, TempFolderNode>()
	const rootRequests: Array<{ order: number; req: CollectionRequest }> = []
	let environments: ApiEnvironment[] | null = null

	const ensureFolderNode = (segments: string[]): TempFolderNode => {
		let levelMap = rootFolders
		let currentPath = ''
		let node: TempFolderNode | undefined

		for (const seg of segments) {
			currentPath = currentPath ? `${currentPath}/${seg}` : seg
			node = levelMap.get(seg)

			if (!node) {
				node = {
					dirPath: currentPath,
					id: `disk-dir:${currentPath}`,
					name: seg,
					order: Number.MAX_SAFE_INTEGER,
					subDirs: new Map(),
					requests: [],
				}

				levelMap.set(seg, node)
			}

			levelMap = node.subDirs
		}

		return node!
	}

	for (const entry of files) {
		const normPath = entry.relativePath.replace(/\\/g, '/').replace(/^\/+/, '')

		if (!normPath) continue

		const segments = normPath.split('/')
		const fileName = segments[segments.length - 1]
		const dirSegments = segments.slice(0, -1)
		const parsed = parseDataFile(entry)

		if (!parsed || typeof parsed !== 'object') continue

		if (
			dirSegments.length === 0 &&
			/^_environments\.(json|yaml|yml)$/i.test(fileName)
		) {
			const rec = parsed as Record<string, unknown>

			if (Array.isArray(rec.environments))
				environments = rec.environments as ApiEnvironment[]

			continue
		}

		if (
			dirSegments.length > 0 &&
			/^_folder\.(json|yaml|yml)$/i.test(fileName)
		) {
			if (isFolderMetaObject(parsed)) {
				const node = ensureFolderNode(dirSegments)

				if (typeof parsed.id === 'string' && parsed.id.trim())
					node.id = parsed.id

				if (typeof parsed.name === 'string' && parsed.name.trim())
					node.name = parsed.name

				if (typeof parsed.order === 'number') node.order = parsed.order
			}

			continue
		}

		if (isRequestObject(parsed)) {
			const rec = parsed as Partial<DiskRequestFile>
			const fallbackName = fileName.replace(/\.(json|yaml|yml)$/i, '')
			const req: CollectionRequest = {
				id:
					typeof rec.id === 'string' && rec.id.trim()
						? rec.id
						: `disk-req:${normPath}`,
				name:
					typeof rec.name === 'string' && rec.name.trim()
						? rec.name
						: fallbackName,
				method: isHttpMethodValue(rec.method) ? rec.method : 'GET',
				url: typeof rec.url === 'string' ? rec.url : '',
				params: Array.isArray(rec.params) ? rec.params : undefined,
				headers: Array.isArray(rec.headers) ? rec.headers : undefined,
				body: rec.body && typeof rec.body === 'object' ? rec.body : undefined,
				auth: rec.auth && typeof rec.auth === 'object' ? rec.auth : undefined,
			}
			const order =
				typeof rec.order === 'number' ? rec.order : Number.MAX_SAFE_INTEGER

			if (dirSegments.length === 0) {
				rootRequests.push({ order, req })
			} else {
				const folderNode = ensureFolderNode(dirSegments)

				folderNode.requests.push({ order, req })
			}
		}
	}

	const finalizeFolder = (node: TempFolderNode): CollectionFolder => {
		const subFolders = Array.from(node.subDirs.values())
			.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
			.map(finalizeFolder)

		const sortedReqs = [...node.requests]
			.sort((a, b) => a.order - b.order || a.req.name.localeCompare(b.req.name))
			.map((item) => item.req)

		return {
			id: node.id,
			name: node.name,
			folders: subFolders.length > 0 ? subFolders : undefined,
			requests: sortedReqs,
		}
	}

	const folders = Array.from(rootFolders.values())
		.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
		.map(finalizeFolder)

	const finalRootRequests = [...rootRequests]
		.sort((a, b) => a.order - b.order || a.req.name.localeCompare(b.req.name))
		.map((item) => item.req)

	return {
		folders,
		rootRequests: finalRootRequests,
		environments,
	}
}
