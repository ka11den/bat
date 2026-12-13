import { create } from 'zustand'
import { writeStorageJson } from '@/shared/config'
import { generateId } from '@/shared/lib'
import {
	addFolderToTree,
	addRequestToFolderTree,
	createDraft,
	deleteFolderFromTree,
	deleteRequestFromTree,
	duplicateRequestInList,
	findAncestorFolderIds,
	findFirstAnyRequest,
	findFolderById,
	findRequestAnywhere,
	flattenFolders,
	folderContainsId,
	hasRequestAnywhere,
	insertDuplicateFolderInTree,
	insertDuplicateRequestInTree,
	insertFolderRelativeInTree,
	insertRequestRelativeInTree,
	loadStoredExpanded,
	loadStoredTreeState,
	renameFolderInTree,
	renameRequestInTree,
	STORAGE_COLLECTIONS_KEY,
	STORAGE_EXPANDED_KEY,
	STORAGE_ROOT_REQUESTS_KEY,
	updateRequestInTree,
} from '../lib/treeHelpers'
import type {
	CollectionFolder,
	CollectionRequest,
	CollectionState,
	UnsavedGuard,
} from './types'

let unsavedGuard: UnsavedGuard | null = null
function runWithUnsavedGuard(action: () => void): void {
	if (!unsavedGuard || unsavedGuard(action)) action()
}

function selectionAfterDeletion(
	state: CollectionState,
	folders: CollectionFolder[],
	rootRequests: CollectionRequest[],
) {
	if (
		state.isDraft ||
		!state.activeRequest ||
		hasRequestAnywhere(folders, rootRequests, state.activeRequest.id)
	)
		return {}
	const fallback = findFirstAnyRequest(folders, rootRequests)
	return { activeRequest: fallback ?? createDraft(), isDraft: !fallback }
}

const initialTree = loadStoredTreeState()
const initialFirstRequest = findFirstAnyRequest(
	initialTree.folders,
	initialTree.rootRequests,
)

export const useCollectionStore = create<CollectionState>()((set, get) => ({
	collections: initialTree.folders,
	rootRequests: initialTree.rootRequests,
	expandedFolderIds: loadStoredExpanded(),
	activeRequest: initialFirstRequest ?? createDraft(),
	isDraft: initialFirstRequest === null,
	isFolderExpanded: (folderId) => get().expandedFolderIds.includes(folderId),

	toggleFolder: (folderId) => {
		set((state) => ({
			expandedFolderIds: state.expandedFolderIds.includes(folderId)
				? state.expandedFolderIds.filter((id) => id !== folderId)
				: [...state.expandedFolderIds, folderId],
		}))
	},

	expandFolder: (folderId) => {
		set((state) => {
			const ancestors = findAncestorFolderIds(state.collections, folderId) ?? [folderId]

			return {
				expandedFolderIds: Array.from(
					new Set([...state.expandedFolderIds, ...ancestors]),
				),
			}
		})
	},

	registerUnsavedGuard: (guard) => {
		unsavedGuard = guard
	},

	openRequest: (request) => {
		runWithUnsavedGuard(() => {
			set({
				isDraft: false,
				activeRequest: request,
			})
		})
	},

	startDraftRequest: (initial) => {
		runWithUnsavedGuard(() => {
			set({
				isDraft: true,
				activeRequest: createDraft(initial),
			})
		})
	},

	createRequest: (folderId, input) => {
		const created: CollectionRequest = {
			...input,
			id: generateId('req'),
		}

		set((state) => {
			const targetId = flattenFolders(state.collections).some((f) => f.id === folderId)
				? folderId
				: state.collections[0]?.id

			if (!targetId) {
				const fallbackFolder: CollectionFolder = {
					id: generateId('col'),
					name: 'My Requests',
					requests: [created],
				}

				return {
					collections: [fallbackFolder],
					expandedFolderIds: [...state.expandedFolderIds, fallbackFolder.id],
					isDraft: false,
					activeRequest: created,
				}
			}

			const nextFolders = addRequestToFolderTree(state.collections, targetId, created)
			const ancestors = findAncestorFolderIds(nextFolders, targetId) ?? [targetId]

			return {
				collections: nextFolders,
				expandedFolderIds: Array.from(
					new Set([...state.expandedFolderIds, ...ancestors]),
				),
				isDraft: false,
				activeRequest: created,
			}
		})

		return created
	},

	updateRequest: (request) => {
		set((state) => ({
			collections: updateRequestInTree(state.collections, request),
			rootRequests: state.rootRequests.map((req) =>
				req.id === request.id ? request : req,
			),
			isDraft: false,
			activeRequest: request,
		}))
	},

	renameRequest: (requestId, name) => {
		const trimmed = name.trim()

		if (!trimmed) return

		set((state) => ({
			collections: renameRequestInTree(state.collections, requestId, trimmed),
			rootRequests: state.rootRequests.map((req) =>
				req.id === requestId ? { ...req, name: trimmed } : req,
			),
			activeRequest:
				state.activeRequest?.id === requestId
					? { ...state.activeRequest, name: trimmed }
					: state.activeRequest,
		}))
	},

	duplicateRequest: (requestId) => {
		let cloned: CollectionRequest | null = null

		set((state) => {
			const rootDup = duplicateRequestInList(state.rootRequests, requestId)

			if (rootDup) {
				cloned = rootDup.cloned
				return {
					rootRequests: rootDup.requests,
					isDraft: false,
					activeRequest: rootDup.cloned,
				}
			}

			const nextCollections = insertDuplicateRequestInTree(
				state.collections,
				requestId,
				(created) => {
					cloned = created
				},
			)

			if (!cloned) return state

			return {
				collections: nextCollections,
				isDraft: false,
				activeRequest: cloned,
			}
		})

		return cloned
	},

	deleteRequest: (requestId) => {
		set((state) => {
			const nextFolders = deleteRequestFromTree(state.collections, requestId)
			const nextRoot = state.rootRequests.filter((req) => req.id !== requestId)

			return {
				collections: nextFolders,
				rootRequests: nextRoot,
				...selectionAfterDeletion(state, nextFolders, nextRoot),
			}
		})
	},

	moveRequest: (sourceRequestId, target) => {
		if (target.kind === 'request' && target.id === sourceRequestId) return

		set((state) => {
			const source = findRequestAnywhere(
				state.collections,
				state.rootRequests,
				sourceRequestId,
			)

			if (!source) return state

			const nextFolders = deleteRequestFromTree(state.collections, sourceRequestId)
			const nextRoot = state.rootRequests.filter((req) => req.id !== sourceRequestId)

			if (target.kind === 'root') {
				return {
					collections: nextFolders,
					rootRequests: [...nextRoot, source],
				}
			}

			if (target.kind === 'request') {
				const rootTargetIdx = nextRoot.findIndex((req) => req.id === target.id)
				if (rootTargetIdx >= 0) {
					const insertAt =
						target.position === 'before' ? rootTargetIdx : rootTargetIdx + 1
					const updatedRoot = [...nextRoot]
					updatedRoot.splice(insertAt, 0, source)

					return {
						collections: nextFolders,
						rootRequests: updatedRoot,
					}
				}
			}

			return {
				collections: insertRequestRelativeInTree(nextFolders, source, target),
				rootRequests: nextRoot,
				expandedFolderIds:
					target.kind === 'folder'
						? Array.from(new Set([...state.expandedFolderIds, target.id]))
						: state.expandedFolderIds,
			}
		})
	},

	createFolder: (name, parentFolderId) => {
		const created: CollectionFolder = {
			id: generateId('col'),
			name: name.trim() || 'New Folder',
			requests: [],
		}

		set((state) => {
			const nextFolders = addFolderToTree(state.collections, created, parentFolderId)
			const ancestors = parentFolderId
				? (findAncestorFolderIds(nextFolders, parentFolderId) ?? [parentFolderId])
				: []

			return {
				collections: nextFolders,
				expandedFolderIds: Array.from(
					new Set([...state.expandedFolderIds, ...ancestors, created.id]),
				),
			}
		})

		return created
	},

	renameFolder: (folderId, name) => {
		const trimmed = name.trim()

		if (!trimmed) return

		set((state) => ({
			collections: renameFolderInTree(state.collections, folderId, trimmed),
		}))
	},

	duplicateFolder: (folderId) => {
		let cloned: CollectionFolder | null = null

		set((state) => {
			const nextCollections = insertDuplicateFolderInTree(
				state.collections,
				folderId,
				(created) => {
					cloned = created
				},
			)

			if (!cloned) return state

			return {
				collections: nextCollections,
				expandedFolderIds: Array.from(new Set([...state.expandedFolderIds, cloned.id])),
			}
		})

		return cloned
	},

	deleteFolder: (folderId) => {
		set((state) => {
			const removed = findFolderById(state.collections, folderId)
			if (!removed) return state
			const nextFolders = deleteFolderFromTree(state.collections, folderId)
			const removedIds = new Set(flattenFolders([removed]).map((folder) => folder.id))
			return {
				collections: nextFolders,
				expandedFolderIds: state.expandedFolderIds.filter((id) => !removedIds.has(id)),
				...selectionAfterDeletion(state, nextFolders, state.rootRequests),
			}
		})
	},

	moveFolder: (sourceFolderId, targetFolderId, position) => {
		if (targetFolderId && sourceFolderId === targetFolderId) return

		set((state) => {
			const source = findFolderById(state.collections, sourceFolderId)

			if (!source) return state

			if (position === 'root' || targetFolderId === null) {
				const withoutSource = deleteFolderFromTree(state.collections, sourceFolderId)

				return {
					collections: [...withoutSource, source],
				}
			}

			if (folderContainsId(source, targetFolderId)) return state

			const withoutSource = deleteFolderFromTree(state.collections, sourceFolderId)
			const nextFolders = insertFolderRelativeInTree(
				withoutSource,
				source,
				targetFolderId,
				position,
			)

			const nextExpanded =
				position === 'inside'
					? Array.from(
							new Set([
								...state.expandedFolderIds,
								...(findAncestorFolderIds(nextFolders, targetFolderId) ?? [
									targetFolderId,
								]),
							]),
						)
					: state.expandedFolderIds

			return {
				collections: nextFolders,
				expandedFolderIds: nextExpanded,
			}
		})
	},

	importCollectionItems: (payload) => {
		const incomingFolders = payload.folders
		const incomingRoot = payload.rootRequests

		set((state) => {
			if (payload.replaceExisting) {
				const first = findFirstAnyRequest(incomingFolders, incomingRoot)

				return {
					collections: incomingFolders,
					rootRequests: incomingRoot,
					activeRequest: first ?? state.activeRequest,
					isDraft: first ? false : state.isDraft,
					expandedFolderIds: incomingFolders[0]
						? [incomingFolders[0].id]
						: state.expandedFolderIds,
				}
			}

			let nextFolders = [...state.collections]
			let nextRoot = [...state.rootRequests]
			let nextExpanded = state.expandedFolderIds

			if (payload.targetFolderId) {
				for (const folder of incomingFolders) {
					nextFolders = addFolderToTree(nextFolders, folder, payload.targetFolderId)
				}

				for (const req of incomingRoot) {
					nextFolders = addRequestToFolderTree(nextFolders, payload.targetFolderId, req)
				}

				nextExpanded = Array.from(
					new Set([
						...state.expandedFolderIds,
						payload.targetFolderId,
						...incomingFolders.map((f) => f.id),
					]),
				)
			} else {
				nextFolders = [...nextFolders, ...incomingFolders]
				nextRoot = [...nextRoot, ...incomingRoot]

				if (incomingFolders.length > 0) {
					nextExpanded = Array.from(
						new Set([...state.expandedFolderIds, incomingFolders[0].id]),
					)
				}
			}

			const firstImported = findFirstAnyRequest(incomingFolders, incomingRoot)

			return {
				collections: nextFolders,
				rootRequests: nextRoot,
				expandedFolderIds: nextExpanded,
				activeRequest: firstImported ?? state.activeRequest,
				isDraft: firstImported ? false : state.isDraft,
			}
		})
	},

	replaceTree: (loaded) => {
		set((state) => {
			const curr = state.activeRequest
			let nextActiveRequest: CollectionRequest | null
			let nextIsDraft = state.isDraft

			if (curr && hasRequestAnywhere(loaded.folders, loaded.rootRequests, curr.id)) {
				nextActiveRequest = findRequestAnywhere(
					loaded.folders,
					loaded.rootRequests,
					curr.id,
				)
			} else {
				const first = findFirstAnyRequest(loaded.folders, loaded.rootRequests)

				if (first) {
					nextIsDraft = false
					nextActiveRequest = first
				} else {
					nextIsDraft = true
					nextActiveRequest = createDraft()
				}
			}

			const nextExpanded =
				loaded.folders.length > 0 && state.expandedFolderIds.length === 0
					? [loaded.folders[0].id]
					: state.expandedFolderIds

			return {
				collections: loaded.folders,
				rootRequests: loaded.rootRequests,
				activeRequest: nextActiveRequest,
				isDraft: nextIsDraft,
				expandedFolderIds: nextExpanded,
			}
		})
	},
}))

const unsubscribeCollectionStore = useCollectionStore.subscribe((state, prevState) => {
	if (state.collections !== prevState.collections) {
		writeStorageJson(STORAGE_COLLECTIONS_KEY, state.collections)
	}
	if (state.rootRequests !== prevState.rootRequests) {
		writeStorageJson(STORAGE_ROOT_REQUESTS_KEY, state.rootRequests)
	}
	if (state.expandedFolderIds !== prevState.expandedFolderIds) {
		writeStorageJson(STORAGE_EXPANDED_KEY, state.expandedFolderIds)
	}
})
if (import.meta.hot) import.meta.hot.dispose(unsubscribeCollectionStore)
