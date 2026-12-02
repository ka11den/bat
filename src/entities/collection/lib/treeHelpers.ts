import {
	createDefaultAuth,
	createDefaultBody,
	type KeyValueItem,
} from '@/entities/request'
import { readStorageJson } from '@/shared/config'
import { generateId } from '@/shared/lib'
import {
	DEFAULT_COLLECTIONS,
	type CollectionFolder,
	type CollectionRequest,
} from '../model/types'

export const STORAGE_COLLECTIONS_KEY = 'bat:collections:v1'
export const STORAGE_ROOT_REQUESTS_KEY = 'bat:root-requests:v1'
export const STORAGE_EXPANDED_KEY = 'bat:expanded-folders:v1'

export type CreateRequestInput = Omit<CollectionRequest, 'id'>

export interface FlatFolderOption {
	id: string
	name: string
	depth: number
	pathLabel: string
}

export type MoveRequestTarget =
	| { kind: 'request'; id: string; position: 'before' | 'after' }
	| { kind: 'folder'; id: string }
	| { kind: 'root' }

export interface CollectionTreeState {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
}

const LEGACY_DEFAULT_FOLDER_IDS = new Set([
	'col-auth',
	'col-billing',
	'col-webhooks',
])

export function isUnmodifiedLegacyDefaults(folders: CollectionFolder[]): boolean {
	return (
		folders.length === 3 &&
		folders.every((folder) => LEGACY_DEFAULT_FOLDER_IDS.has(folder.id))
	)
}

function loadStoredCollections(): CollectionFolder[] {
	return readStorageJson<CollectionFolder[]>(
		STORAGE_COLLECTIONS_KEY,
		DEFAULT_COLLECTIONS,
		(parsed) => {
			if (!Array.isArray(parsed)) return null
			const folders = parsed as CollectionFolder[]
			return isUnmodifiedLegacyDefaults(folders)
				? DEFAULT_COLLECTIONS
				: folders
		},
	)
}

function loadStoredRootRequests(): CollectionRequest[] {
	return readStorageJson<CollectionRequest[]>(
		STORAGE_ROOT_REQUESTS_KEY,
		[],
		(parsed) =>
			Array.isArray(parsed) ? (parsed as CollectionRequest[]) : null,
	)
}

export function loadStoredTreeState(): CollectionTreeState {
	return {
		folders: loadStoredCollections(),
		rootRequests: loadStoredRootRequests(),
	}
}

export function loadStoredExpanded(): string[] {
	return readStorageJson<string[]>(
		STORAGE_EXPANDED_KEY,
		['col-jsonplaceholder'],
		(parsed) => {
			if (!Array.isArray(parsed)) return null
			const ids = parsed.filter(
				(item): item is string => typeof item === 'string',
			)
			if (ids.length === 1 && ids[0] === 'col-auth') {
				return ['col-jsonplaceholder']
			}
			return ids
		},
	)
}

export function findFirstRequest(
	folders: CollectionFolder[],
): CollectionRequest | null {
	for (const folder of folders) {
		if (folder.requests.length > 0) return folder.requests[0]

		if (folder.folders?.length) {
			const nested = findFirstRequest(folder.folders)

			if (nested) return nested
		}
	}

	return null
}

export function findRequestById(
	folders: CollectionFolder[],
	requestId: string,
): CollectionRequest | null {
	for (const folder of folders) {
		const found = folder.requests.find((req) => req.id === requestId)

		if (found) return found

		if (folder.folders?.length) {
			const nested = findRequestById(folder.folders, requestId)

			if (nested) return nested
		}
	}

	return null
}

export function findFolderById(
	folders: CollectionFolder[],
	folderId: string,
): CollectionFolder | null {
	for (const folder of folders) {
		if (folder.id === folderId) return folder

		if (folder.folders?.length) {
			const nested = findFolderById(folder.folders, folderId)

			if (nested) return nested
		}
	}

	return null
}

export function folderContainsId(
	folder: CollectionFolder,
	targetId: string,
): boolean {
	if (folder.id === targetId) return true

	return Boolean(
		folder.folders?.some((sub) => folderContainsId(sub, targetId)),
	)
}

export function findRequestPath(
	folders: CollectionFolder[],
	requestId: string,
	trail: string[] = [],
): string[] | null {
	for (const folder of folders) {
		const nextTrail = [...trail, folder.name]

		if (folder.requests.some((req) => req.id === requestId)) return nextTrail

		if (folder.folders?.length) {
			const nested = findRequestPath(folder.folders, requestId, nextTrail)

			if (nested) return nested
		}
	}

	return null
}

export function findAncestorFolderIds(
	folders: CollectionFolder[],
	targetFolderId: string,
	trail: string[] = [],
): string[] | null {
	for (const folder of folders) {
		const nextTrail = [...trail, folder.id]

		if (folder.id === targetFolderId) return nextTrail

		if (folder.folders?.length) {
			const nested = findAncestorFolderIds(
				folder.folders,
				targetFolderId,
				nextTrail,
			)

			if (nested) return nested
		}
	}

	return null
}

export function flattenFolders(
	folders: CollectionFolder[],
	depth = 0,
	parentPath = '',
): FlatFolderOption[] {
	const result: FlatFolderOption[] = []

	for (const folder of folders) {
		const pathLabel = parentPath
			? `${parentPath} / ${folder.name}`
			: folder.name

		result.push({
			id: folder.id,
			name: folder.name,
			depth,
			pathLabel,
		})

		if (folder.folders?.length) {
			result.push(...flattenFolders(folder.folders, depth + 1, pathLabel))
		}
	}

	return result
}

export function addRequestToFolderTree(
	folders: CollectionFolder[],
	folderId: string,
	request: CollectionRequest,
): CollectionFolder[] {
	return folders.map((folder) => {
		if (folder.id === folderId) {
			return {
				...folder,
				requests: [...folder.requests, request],
			}
		}

		if (folder.folders?.length) {
			return {
				...folder,
				folders: addRequestToFolderTree(folder.folders, folderId, request),
			}
		}

		return folder
	})
}

export function updateRequestInTree(
	folders: CollectionFolder[],
	updated: CollectionRequest,
): CollectionFolder[] {
	return folders.map((folder) => ({
		...folder,
		requests: folder.requests.map((req) =>
			req.id === updated.id ? updated : req,
		),
		folders: folder.folders
			? updateRequestInTree(folder.folders, updated)
			: undefined,
	}))
}

export function renameRequestInTree(
	folders: CollectionFolder[],
	requestId: string,
	name: string,
): CollectionFolder[] {
	return folders.map((folder) => ({
		...folder,
		requests: folder.requests.map((req) =>
			req.id === requestId ? { ...req, name } : req,
		),
		folders: folder.folders
			? renameRequestInTree(folder.folders, requestId, name)
			: undefined,
	}))
}

function cloneKeyValueList(items?: KeyValueItem[]): KeyValueItem[] | undefined {
	return items?.map((item) => ({ ...item, id: generateId('kv') }))
}

export function cloneRequest(
	req: CollectionRequest,
	suffix = ' (copy)',
): CollectionRequest {
	return {
		...req,
		id: generateId('req'),
		name: `${req.name}${suffix}`,
		params: cloneKeyValueList(req.params),
		headers: cloneKeyValueList(req.headers),
		body: req.body
			? {
					...req.body,
					formData: cloneKeyValueList(req.body.formData) ?? [],
					graphql: req.body.graphql ? { ...req.body.graphql } : undefined,
					grpc: req.body.grpc ? { ...req.body.grpc } : undefined,
				}
			: undefined,
		auth: req.auth ? { ...req.auth } : undefined,
	}
}

export function cloneFolder(
	folder: CollectionFolder,
	suffix = ' (copy)',
): CollectionFolder {
	return {
		id: generateId('col'),
		name: `${folder.name}${suffix}`,
		requests: folder.requests.map((req) => cloneRequest(req, '')),
		folders: folder.folders?.map((sub) => cloneFolder(sub, '')),
	}
}

export function insertDuplicateRequestInTree(
	folders: CollectionFolder[],
	requestId: string,
	cloned: CollectionRequest,
): CollectionFolder[] {
	return folders.map((folder) => {
		const idx = folder.requests.findIndex((req) => req.id === requestId)

		if (idx >= 0) {
			const nextRequests = [...folder.requests]
			nextRequests.splice(idx + 1, 0, cloned)

			return {
				...folder,
				requests: nextRequests,
			}
		}

		if (folder.folders?.length) {
			return {
				...folder,
				folders: insertDuplicateRequestInTree(
					folder.folders,
					requestId,
					cloned,
				),
			}
		}

		return folder
	})
}

export function insertDuplicateFolderInTree(
	folders: CollectionFolder[],
	folderId: string,
	cloned: CollectionFolder,
): CollectionFolder[] {
	const idx = folders.findIndex((folder) => folder.id === folderId)

	if (idx >= 0) {
		const nextFolders = [...folders]
		nextFolders.splice(idx + 1, 0, cloned)

		return nextFolders
	}

	return folders.map((folder) =>
		folder.folders?.length
			? {
					...folder,
					folders: insertDuplicateFolderInTree(
						folder.folders,
						folderId,
						cloned,
					),
				}
			: folder,
	)
}

export function deleteRequestFromTree(
	folders: CollectionFolder[],
	requestId: string,
): CollectionFolder[] {
	return folders.map((folder) => ({
		...folder,
		requests: folder.requests.filter((req) => req.id !== requestId),
		folders: folder.folders
			? deleteRequestFromTree(folder.folders, requestId)
			: undefined,
	}))
}

export function insertRequestRelativeInTree(
	folders: CollectionFolder[],
	request: CollectionRequest,
	target: MoveRequestTarget,
): CollectionFolder[] {
	return folders.map((folder) => {
		if (target.kind === 'folder' && folder.id === target.id) {
			return {
				...folder,
				requests: [...folder.requests, request],
			}
		}

		if (target.kind === 'request') {
			const idx = folder.requests.findIndex((r) => r.id === target.id)

			if (idx >= 0) {
				const insertAt = target.position === 'before' ? idx : idx + 1
				const nextRequests = [...folder.requests]
				nextRequests.splice(insertAt, 0, request)

				return {
					...folder,
					requests: nextRequests,
				}
			}
		}

		if (folder.folders?.length) {
			return {
				...folder,
				folders: insertRequestRelativeInTree(folder.folders, request, target),
			}
		}

		return folder
	})
}

export function insertFolderRelativeInTree(
	folders: CollectionFolder[],
	folderToInsert: CollectionFolder,
	targetFolderId: string,
	position: 'before' | 'after' | 'inside',
): CollectionFolder[] {
	if (position === 'inside') {
		return folders.map((folder) => {
			if (folder.id === targetFolderId) {
				return {
					...folder,
					folders: [...(folder.folders ?? []), folderToInsert],
				}
			}

			if (folder.folders?.length) {
				return {
					...folder,
					folders: insertFolderRelativeInTree(
						folder.folders,
						folderToInsert,
						targetFolderId,
						position,
					),
				}
			}

			return folder
		})
	}

	const idx = folders.findIndex((f) => f.id === targetFolderId)

	if (idx >= 0) {
		const insertAt = position === 'before' ? idx : idx + 1
		const next = [...folders]

		next.splice(insertAt, 0, folderToInsert)

		return next
	}

	return folders.map((folder) =>
		folder.folders?.length
			? {
					...folder,
					folders: insertFolderRelativeInTree(
						folder.folders,
						folderToInsert,
						targetFolderId,
						position,
					),
				}
			: folder,
	)
}

export function addFolderToTree(
	folders: CollectionFolder[],
	newFolder: CollectionFolder,
	parentFolderId?: string,
): CollectionFolder[] {
	if (!parentFolderId) return [...folders, newFolder]

	return folders.map((folder) => {
		if (folder.id === parentFolderId) {
			return {
				...folder,
				folders: [...(folder.folders ?? []), newFolder],
			}
		}

		if (folder.folders?.length) {
			return {
				...folder,
				folders: addFolderToTree(folder.folders, newFolder, parentFolderId),
			}
		}

		return folder
	})
}

export function renameFolderInTree(
	folders: CollectionFolder[],
	folderId: string,
	name: string,
): CollectionFolder[] {
	return folders.map((folder) => ({
		...folder,
		name: folder.id === folderId ? name : folder.name,
		folders: folder.folders
			? renameFolderInTree(folder.folders, folderId, name)
			: undefined,
	}))
}

export function deleteFolderFromTree(
	folders: CollectionFolder[],
	folderId: string,
): CollectionFolder[] {
	return folders
		.filter((folder) => folder.id !== folderId)
		.map((folder) => ({
			...folder,
			folders: folder.folders
				? deleteFolderFromTree(folder.folders, folderId)
				: undefined,
		}))
}

export function createDraft(
	initial?: Partial<CreateRequestInput>,
): CollectionRequest {
	return {
		id: generateId('draft'),
		name: initial?.name ?? 'New Request',
		method: initial?.method ?? 'GET',
		url: initial?.url ?? '',
		params: initial?.params ?? [],
		headers: initial?.headers ?? [],
		body: initial?.body ?? createDefaultBody(),
		auth: initial?.auth ?? createDefaultAuth(),
	}
}

export function findFirstAnyRequest(
	folders: CollectionFolder[],
	rootRequests: CollectionRequest[],
): CollectionRequest | null {
	return findFirstRequest(folders) ?? rootRequests[0] ?? null
}

export function findRequestAnywhere(
	folders: CollectionFolder[],
	rootRequests: CollectionRequest[],
	requestId: string,
): CollectionRequest | null {
	return (
		findRequestById(folders, requestId) ??
		rootRequests.find((req) => req.id === requestId) ??
		null
	)
}

export function hasRequestAnywhere(
	folders: CollectionFolder[],
	rootRequests: CollectionRequest[],
	requestId: string,
): boolean {
	return findRequestAnywhere(folders, rootRequests, requestId) !== null
}
