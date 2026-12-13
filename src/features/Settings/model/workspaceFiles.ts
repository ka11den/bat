import YAML from 'yaml'
import type { CollectionFolder, CollectionRequest } from '@/entities/Collection'
import { isCollectionRequest } from '@/entities/Collection'
import type { ApiEnvironment } from '@/entities/Environment'
import { isEnvironment } from '@/entities/Environment'
import { isRecord } from '@/shared/lib'
import type { DiskFileEntry, DiskStorageFormat } from '../api/diskStorage'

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

function stripTransientRequestFields(req: CollectionRequest): CollectionRequest {
	let next = req

	if (req.body?.formData?.some((item) => item.fileDataBase64)) {
		next = {
			...next,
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

	if (next.body?.binaryFile?.fileDataBase64) {
		const { fileDataBase64: _dropped, ...binRest } = next.body.binaryFile
		next = {
			...next,
			body: {
				...next.body,
				binaryFile: binRest,
			},
		}
	}

	return next
}

function stripSecretsFromVariables(
	vars?: ApiEnvironment['variables'],
): ApiEnvironment['variables'] {
	if (!vars) return vars

	return vars.map((v) => (v.secret ? { ...v, value: '' } : v))
}

type DiskFolderMeta = {
	kind: 'bat-folder'
	id: string
	name: string
	order: number
}

type DiskRequestFile = CollectionRequest & {
	kind: 'bat-request'
	order: number
}

type DiskEnvironmentsFile = {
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
			environments: params.environments.map((env) => ({
				...env,
				variables: stripSecretsFromVariables(env.variables) ?? [],
			})),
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
	try {
		return entry.relativePath.toLowerCase().endsWith('.json')
			? JSON.parse(entry.content)
			: YAML.parse(entry.content)
	} catch (error) {
		throw new Error(
			`Invalid workspace file ${entry.relativePath}: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
}

type DeserializedWorkspace = {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments: ApiEnvironment[] | null
}

type TempFolderNode = {
	dirPath: string
	id: string
	name: string
	order: number
	subDirs: Map<string, TempFolderNode>
	requests: Array<{ order: number; req: CollectionRequest }>
}

export function deserializeWorkspaceFiles(files: DiskFileEntry[]): DeserializedWorkspace {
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

		if (!node) throw new Error('Empty workspace folder path')
		return node
	}

	for (const entry of files) {
		const normPath = entry.relativePath.replace(/\\/g, '/').replace(/^\/+/, '')

		if (!normPath) continue

		const segments = normPath.split('/')
		const fileName = segments[segments.length - 1]
		const dirSegments = segments.slice(0, -1)
		const parsed = parseDataFile(entry)

		if (!isRecord(parsed)) throw new Error(`Invalid data in ${normPath}`)

		if (dirSegments.length === 0 && /^_environments\.(json|yaml|yml)$/i.test(fileName)) {
			if (
				!Array.isArray(parsed.environments) ||
				!parsed.environments.every(isEnvironment)
			)
				throw new Error(`Invalid environments in ${normPath}`)
			environments = parsed.environments
			continue
		}

		if (dirSegments.length > 0 && /^_folder\.(json|yaml|yml)$/i.test(fileName)) {
			if (parsed.kind !== 'bat-folder') throw new Error(`Invalid folder in ${normPath}`)
			const node = ensureFolderNode(dirSegments)

			if (typeof parsed.id === 'string' && parsed.id.trim()) node.id = parsed.id

			if (typeof parsed.name === 'string' && parsed.name.trim()) node.name = parsed.name

			if (typeof parsed.order === 'number') node.order = parsed.order

			continue
		}

		const { kind, order: position, ...fields } = parsed
		const req = {
			...fields,
			id: fields.id || `disk-req:${normPath}`,
			name: fields.name || fileName.replace(/\.(json|yaml|yml)$/i, ''),
		}
		if (!isCollectionRequest(req)) throw new Error(`Invalid request in ${normPath}`)
		const order = typeof position === 'number' ? position : Number.MAX_SAFE_INTEGER
		if (dirSegments.length === 0) rootRequests.push({ order, req })
		else ensureFolderNode(dirSegments).requests.push({ order, req })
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
