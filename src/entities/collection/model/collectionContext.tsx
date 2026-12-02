import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from 'react'
import { useEnvironment, type ApiEnvironment } from '@/entities/environment'
import { writeStorageJson } from '@/shared/config'
import { generateId } from '@/shared/lib'
import {
	addFolderToTree,
	addRequestToFolderTree,
	cloneFolder,
	cloneRequest,
	createDraft,
	deleteFolderFromTree,
	deleteRequestFromTree,
	findAncestorFolderIds,
	findFirstAnyRequest,
	findFolderById,
	findRequestAnywhere,
	findRequestPath,
	flattenFolders,
	folderContainsId,
	hasRequestAnywhere,
	insertDuplicateFolderInTree,
	insertDuplicateRequestInTree,
	insertFolderRelativeInTree,
	insertRequestRelativeInTree,
	isUnmodifiedLegacyDefaults,
	loadStoredExpanded,
	loadStoredTreeState,
	renameFolderInTree,
	renameRequestInTree,
	STORAGE_COLLECTIONS_KEY,
	STORAGE_EXPANDED_KEY,
	STORAGE_ROOT_REQUESTS_KEY,
	updateRequestInTree,
	type CollectionTreeState,
	type CreateRequestInput,
	type FlatFolderOption,
	type MoveRequestTarget,
} from '../lib/treeHelpers'
import {
	deserializeWorkspaceFiles,
	fetchWorkspaceConfig,
	isDiskStorageSupported,
	openWorkspaceFolderExplorer,
	pickWorkspaceFolderDialog,
	readWorkspaceFiles,
	saveWorkspaceConfig,
	serializeWorkspaceToFiles,
	writeWorkspaceFiles,
	type DiskStorageFormat,
	type WorkspaceDiskConfig,
} from './diskStorage'
import type { CollectionFolder, CollectionRequest } from './types'

export type { MoveRequestTarget }

export interface DiskSyncStatus {
	syncing: boolean
	lastSyncedAt: number | null
	error: string | null
}

export interface ImportCollectionsPayload {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
	environments?: ApiEnvironment[]
	targetFolderId?: string
	replaceExisting?: boolean
}

interface CollectionContextValue {
	collections: CollectionFolder[]
	rootRequests: CollectionRequest[]
	expandedFolderIds: string[]
	activeRequest: CollectionRequest | null
	isDraft: boolean
	folderOptions: FlatFolderOption[]
	activeRequestPath: string[]
	workspaceConfig: WorkspaceDiskConfig
	diskSyncStatus: DiskSyncStatus
	isFolderExpanded: (folderId: string) => boolean
	toggleFolder: (folderId: string) => void
	expandFolder: (folderId: string) => void
	openRequest: (request: CollectionRequest) => void
	startDraftRequest: (initial?: Partial<CreateRequestInput>) => void
	createRequest: (
		folderId: string,
		input: CreateRequestInput,
	) => CollectionRequest
	updateRequest: (request: CollectionRequest) => void
	renameRequest: (requestId: string, name: string) => void
	duplicateRequest: (requestId: string) => CollectionRequest | null
	deleteRequest: (requestId: string) => void
	moveRequest: (sourceRequestId: string, target: MoveRequestTarget) => void
	createFolder: (name: string, parentFolderId?: string) => CollectionFolder
	renameFolder: (folderId: string, name: string) => void
	duplicateFolder: (folderId: string) => CollectionFolder | null
	deleteFolder: (folderId: string) => void
	moveFolder: (
		sourceFolderId: string,
		targetFolderId: string | null,
		position: 'before' | 'after' | 'inside' | 'root',
	) => void
	importCollectionItems: (payload: ImportCollectionsPayload) => void
	updateWorkspaceConfig: (
		enabled: boolean,
		path: string,
		format: DiskStorageFormat,
	) => Promise<void>
	chooseWorkspaceFolder: () => Promise<string | null>
	openWorkspaceFolder: () => Promise<void>
	reloadWorkspaceFromDisk: () => Promise<void>
}

const CollectionContext = createContext<CollectionContextValue | null>(null)

export function CollectionProvider({ children }: { children: ReactNode }) {
	const { environments, replaceEnvironments } = useEnvironment()
	const initialTreeRef = useRef<CollectionTreeState | null>(null)
	if (!initialTreeRef.current) {
		initialTreeRef.current = loadStoredTreeState()
	}

	const [treeState, setTreeState] = useState<CollectionTreeState>(
		() => initialTreeRef.current!,
	)
	const collections = treeState.folders
	const rootRequests = treeState.rootRequests
	const [expandedFolderIds, setExpandedFolderIds] =
		useState<string[]>(loadStoredExpanded)
	const [activeRequest, setActiveRequest] = useState<CollectionRequest | null>(
		() => {
			const initial = initialTreeRef.current!
			return (
				findFirstAnyRequest(initial.folders, initial.rootRequests) ??
				createDraft()
			)
		},
	)
	const [isDraft, setIsDraft] = useState<boolean>(() => {
		const initial = initialTreeRef.current!
		return findFirstAnyRequest(initial.folders, initial.rootRequests) === null
	})
	const [workspaceConfig, setWorkspaceConfig] = useState<WorkspaceDiskConfig>(
		() => ({
			enabled: false,
			path: '',
			format: 'json',
			defaultPath: '',
			supported: isDiskStorageSupported(),
		}),
	)
	const [diskSyncStatus, setDiskSyncStatus] = useState<DiskSyncStatus>({
		syncing: false,
		lastSyncedAt: null,
		error: null,
	})
	const diskHydratedRef = useRef(false)
	const skipNextDiskWriteRef = useRef(false)
	const treeStateRef = useRef(treeState)
	treeStateRef.current = treeState
	const environmentsRef = useRef(environments)
	environmentsRef.current = environments

	const applyLoadedWorkspace = useCallback(
		(loaded: {
			folders: CollectionFolder[]
			rootRequests: CollectionRequest[]
			environments: ApiEnvironment[] | null
		}) => {
			skipNextDiskWriteRef.current = true
			setTreeState({
				folders: loaded.folders,
				rootRequests: loaded.rootRequests,
			})
			setActiveRequest((curr) => {
				if (
					curr &&
					hasRequestAnywhere(loaded.folders, loaded.rootRequests, curr.id)
				) {
					return findRequestAnywhere(
						loaded.folders,
						loaded.rootRequests,
						curr.id,
					)
				}

				const first = findFirstAnyRequest(loaded.folders, loaded.rootRequests)

				if (first) {
					setIsDraft(false)
					return first
				}
				setIsDraft(true)

				return createDraft()
			})

			if (loaded.folders.length > 0) {
				setExpandedFolderIds((prev) =>
					prev.length > 0 ? prev : [loaded.folders[0].id],
				)
			}

			if (loaded.environments && loaded.environments.length > 0)
				replaceEnvironments(loaded.environments)
		},
		[replaceEnvironments],
	)

	const writeSnapshotToDisk = useCallback(async (cfg: WorkspaceDiskConfig) => {
		if (!cfg.supported || !cfg.enabled || !cfg.path.trim()) return

		setDiskSyncStatus((prev) => ({ ...prev, syncing: true, error: null }))

		try {
			const files = serializeWorkspaceToFiles(
				{
					folders: treeStateRef.current.folders,
					rootRequests: treeStateRef.current.rootRequests,
					environments: environmentsRef.current,
				},
				cfg.format,
			)

			await writeWorkspaceFiles(cfg.path, files)

			setDiskSyncStatus({
				syncing: false,
				lastSyncedAt: Date.now(),
				error: null,
			})
		} catch (err) {
			setDiskSyncStatus((prev) => ({
				...prev,
				syncing: false,
				error: err instanceof Error ? err.message : String(err),
			}))
		}
	}, [])

	useEffect(() => {
		let cancelled = false

		const initDisk = async () => {
			if (!isDiskStorageSupported()) {
				diskHydratedRef.current = true
				return
			}

			try {
				const cfg = await fetchWorkspaceConfig()

				if (cancelled) return

				setWorkspaceConfig(cfg)

				if (cfg.enabled && cfg.path) {
					const files = await readWorkspaceFiles(cfg.path)

					if (cancelled) return

					const parsed = deserializeWorkspaceFiles(files)

					if (
						(parsed.folders.length > 0 || parsed.rootRequests.length > 0) &&
						!(
							parsed.rootRequests.length === 0 &&
							isUnmodifiedLegacyDefaults(parsed.folders)
						)
					) {
						applyLoadedWorkspace(parsed)
						setDiskSyncStatus({
							syncing: false,
							lastSyncedAt: Date.now(),
							error: null,
						})
					} else {
						await writeSnapshotToDisk(cfg)
					}
				}
			} catch (err) {
				if (!cancelled) {
					setDiskSyncStatus((prev) => ({
						...prev,
						syncing: false,
						error: err instanceof Error ? err.message : String(err),
					}))
				}
			} finally {
				if (!cancelled) {
					diskHydratedRef.current = true
				}
			}
		}

		void initDisk()

		return () => {
			cancelled = true
		}
	}, [applyLoadedWorkspace, writeSnapshotToDisk])

	useEffect(() => {
		if (!diskHydratedRef.current) return

		if (
			!workspaceConfig.supported ||
			!workspaceConfig.enabled ||
			!workspaceConfig.path
		) {
			return
		}

		if (skipNextDiskWriteRef.current) {
			skipNextDiskWriteRef.current = false
			return
		}

		const timer = window.setTimeout(() => {
			void writeSnapshotToDisk(workspaceConfig)
		}, 350)

		return () => window.clearTimeout(timer)
	}, [
		collections,
		rootRequests,
		environments,
		workspaceConfig,
		writeSnapshotToDisk,
	])

	useEffect(() => {
		writeStorageJson(STORAGE_COLLECTIONS_KEY, collections)
	}, [collections])

	useEffect(() => {
		writeStorageJson(STORAGE_ROOT_REQUESTS_KEY, rootRequests)
	}, [rootRequests])

	useEffect(() => {
		writeStorageJson(STORAGE_EXPANDED_KEY, expandedFolderIds)
	}, [expandedFolderIds])

	const isFolderExpanded = useCallback(
		(folderId: string) => expandedFolderIds.includes(folderId),
		[expandedFolderIds],
	)

	const toggleFolder = useCallback((folderId: string) => {
		setExpandedFolderIds((prev) =>
			prev.includes(folderId)
				? prev.filter((id) => id !== folderId)
				: [...prev, folderId],
		)
	}, [])

	const expandFolder = useCallback((folderId: string) => {
		setTreeState((current) => {
			const ancestors = findAncestorFolderIds(current.folders, folderId) ?? [
				folderId,
			]
			setExpandedFolderIds((prev) =>
				Array.from(new Set([...prev, ...ancestors])),
			)
			return current
		})
	}, [])

	const openRequest = useCallback((request: CollectionRequest) => {
		setIsDraft(false)
		setActiveRequest(request)
	}, [])

	const startDraftRequest = useCallback(
		(initial?: Partial<CreateRequestInput>) => {
			setIsDraft(true)
			setActiveRequest(createDraft(initial))
		},
		[],
	)

	const createRequest = useCallback(
		(folderId: string, input: CreateRequestInput): CollectionRequest => {
			const created: CollectionRequest = {
				...input,
				id: generateId('req'),
			}
			setTreeState((prev) => {
				const targetId = flattenFolders(prev.folders).some(
					(f) => f.id === folderId,
				)
					? folderId
					: prev.folders[0]?.id

				if (!targetId) {
					const fallbackFolder: CollectionFolder = {
						id: generateId('col'),
						name: 'My Requests',
						requests: [created],
					}

					setExpandedFolderIds((exp) => [...exp, fallbackFolder.id])

					return { ...prev, folders: [fallbackFolder] }
				}

				const nextFolders = addRequestToFolderTree(
					prev.folders,
					targetId,
					created,
				)
				const ancestors = findAncestorFolderIds(nextFolders, targetId) ?? [
					targetId,
				]
				setExpandedFolderIds((exp) =>
					Array.from(new Set([...exp, ...ancestors])),
				)
				return { ...prev, folders: nextFolders }
			})

			setIsDraft(false)
			setActiveRequest(created)

			return created
		},
		[],
	)

	const updateRequest = useCallback((request: CollectionRequest) => {
		setTreeState((prev) => ({
			folders: updateRequestInTree(prev.folders, request),
			rootRequests: prev.rootRequests.map((req) =>
				req.id === request.id ? request : req,
			),
		}))
		setIsDraft(false)
		setActiveRequest(request)
	}, [])

	const renameRequest = useCallback((requestId: string, name: string) => {
		const trimmed = name.trim()

		if (!trimmed) return

		setTreeState((prev) => ({
			folders: renameRequestInTree(prev.folders, requestId, trimmed),
			rootRequests: prev.rootRequests.map((req) =>
				req.id === requestId ? { ...req, name: trimmed } : req,
			),
		}))
		setActiveRequest((current) =>
			current?.id === requestId ? { ...current, name: trimmed } : current,
		)
	}, [])

	const duplicateRequest = useCallback(
		(requestId: string): CollectionRequest | null => {
			const source = findRequestAnywhere(collections, rootRequests, requestId)

			if (!source) return null

			const cloned = cloneRequest(source)

			setTreeState((prev) => {
				const rootIdx = prev.rootRequests.findIndex(
					(req) => req.id === requestId,
				)

				if (rootIdx >= 0) {
					const nextRoot = [...prev.rootRequests]
					nextRoot.splice(rootIdx + 1, 0, cloned)

					return { ...prev, rootRequests: nextRoot }
				}

				return {
					...prev,
					folders: insertDuplicateRequestInTree(
						prev.folders,
						requestId,
						cloned,
					),
				}
			})
			setIsDraft(false)
			setActiveRequest(cloned)

			return cloned
		},
		[collections, rootRequests],
	)

	const deleteRequest = useCallback((requestId: string) => {
		setTreeState((prev) => {
			const nextFolders = deleteRequestFromTree(prev.folders, requestId)
			const nextRoot = prev.rootRequests.filter((req) => req.id !== requestId)

			setActiveRequest((current) => {
				if (current?.id !== requestId) return current

				const fallback = findFirstAnyRequest(nextFolders, nextRoot)

				if (fallback) {
					setIsDraft(false)
					return fallback
				}

				setIsDraft(true)

				return createDraft()
			})
			return { folders: nextFolders, rootRequests: nextRoot }
		})
	}, [])

	const moveRequest = useCallback(
		(sourceRequestId: string, target: MoveRequestTarget) => {
			if (target.kind === 'request' && target.id === sourceRequestId) return

			setTreeState((prev) => {
				const source = findRequestAnywhere(
					prev.folders,
					prev.rootRequests,
					sourceRequestId,
				)

				if (!source) return prev

				const nextFolders = deleteRequestFromTree(prev.folders, sourceRequestId)
				const nextRoot = prev.rootRequests.filter(
					(req) => req.id !== sourceRequestId,
				)

				if (target.kind === 'root') {
					return {
						folders: nextFolders,
						rootRequests: [...nextRoot, source],
					}
				}

				if (target.kind === 'request') {
					const rootTargetIdx = nextRoot.findIndex(
						(req) => req.id === target.id,
					)
					if (rootTargetIdx >= 0) {
						const insertAt =
							target.position === 'before' ? rootTargetIdx : rootTargetIdx + 1
						const updatedRoot = [...nextRoot]
						updatedRoot.splice(insertAt, 0, source)
						return {
							folders: nextFolders,
							rootRequests: updatedRoot,
						}
					}
				}

				if (target.kind === 'folder') {
					setExpandedFolderIds((exp) =>
						Array.from(new Set([...exp, target.id])),
					)
				}

				return {
					folders: insertRequestRelativeInTree(nextFolders, source, target),
					rootRequests: nextRoot,
				}
			})
		},
		[],
	)

	const createFolder = useCallback(
		(name: string, parentFolderId?: string): CollectionFolder => {
			const created: CollectionFolder = {
				id: generateId('col'),
				name: name.trim() || 'New Folder',
				requests: [],
			}
			setTreeState((prev) => {
				const nextFolders = addFolderToTree(
					prev.folders,
					created,
					parentFolderId,
				)
				const ancestors = parentFolderId
					? (findAncestorFolderIds(nextFolders, parentFolderId) ?? [
							parentFolderId,
						])
					: []
				setExpandedFolderIds((exp) =>
					Array.from(new Set([...exp, ...ancestors, created.id])),
				)
				return { ...prev, folders: nextFolders }
			})

			return created
		},
		[],
	)

	const renameFolder = useCallback((folderId: string, name: string) => {
		const trimmed = name.trim()

		if (!trimmed) return

		setTreeState((prev) => ({
			...prev,
			folders: renameFolderInTree(prev.folders, folderId, trimmed),
		}))
	}, [])

	const duplicateFolder = useCallback(
		(folderId: string): CollectionFolder | null => {
			const source = findFolderById(collections, folderId)

			if (!source) return null

			const cloned = cloneFolder(source)

			setTreeState((prev) => ({
				...prev,
				folders: insertDuplicateFolderInTree(prev.folders, folderId, cloned),
			}))

			setExpandedFolderIds((prev) => Array.from(new Set([...prev, cloned.id])))

			return cloned
		},
		[collections],
	)

	const deleteFolder = useCallback((folderId: string) => {
		setTreeState((prev) => {
			const nextFolders = deleteFolderFromTree(prev.folders, folderId)

			setActiveRequest((current) => {
				if (!current) return current

				if (hasRequestAnywhere(nextFolders, prev.rootRequests, current.id))
					return current

				const fallback = findFirstAnyRequest(nextFolders, prev.rootRequests)

				if (fallback) {
					setIsDraft(false)
					return fallback
				}

				setIsDraft(true)

				return createDraft()
			})
			return { ...prev, folders: nextFolders }
		})
	}, [])

	const moveFolder = useCallback(
		(
			sourceFolderId: string,
			targetFolderId: string | null,
			position: 'before' | 'after' | 'inside' | 'root',
		) => {
			if (targetFolderId && sourceFolderId === targetFolderId) return

			setTreeState((prev) => {
				const source = findFolderById(prev.folders, sourceFolderId)

				if (!source) return prev

				if (position === 'root' || targetFolderId === null) {
					const withoutSource = deleteFolderFromTree(
						prev.folders,
						sourceFolderId,
					)
					return {
						...prev,
						folders: [...withoutSource, source],
					}
				}

				if (folderContainsId(source, targetFolderId)) return prev

				const withoutSource = deleteFolderFromTree(prev.folders, sourceFolderId)
				const nextFolders = insertFolderRelativeInTree(
					withoutSource,
					source,
					targetFolderId,
					position,
				)

				if (position === 'inside') {
					const ancestors = findAncestorFolderIds(
						nextFolders,
						targetFolderId,
					) ?? [targetFolderId]
					setExpandedFolderIds((exp) =>
						Array.from(new Set([...exp, ...ancestors])),
					)
				}
				return { ...prev, folders: nextFolders }
			})
		},
		[],
	)

	const importCollectionItems = useCallback(
		(payload: ImportCollectionsPayload) => {
			const incomingFolders = payload.folders
			const incomingRoot = payload.rootRequests

			if (payload.environments && payload.environments.length > 0) {
				const existingNames = new Set(
					environmentsRef.current.map((env) => env.name.trim().toLowerCase()),
				)

				const mergedEnvs = [...environmentsRef.current]

				for (const env of payload.environments) {
					if (!existingNames.has(env.name.trim().toLowerCase()))
						mergedEnvs.push(env)
				}

				replaceEnvironments(mergedEnvs)
			}

			setTreeState((prev) => {
				if (payload.replaceExisting) {
					const first = findFirstAnyRequest(incomingFolders, incomingRoot)

					if (first) {
						setIsDraft(false)
						setActiveRequest(first)
					}

					if (incomingFolders[0]) setExpandedFolderIds([incomingFolders[0].id])

					return {
						folders: incomingFolders,
						rootRequests: incomingRoot,
					}
				}

				let nextFolders = [...prev.folders]
				let nextRoot = [...prev.rootRequests]

				if (payload.targetFolderId) {
					for (const folder of incomingFolders) {
						nextFolders = addFolderToTree(
							nextFolders,
							folder,
							payload.targetFolderId,
						)
					}

					for (const req of incomingRoot) {
						nextFolders = addRequestToFolderTree(
							nextFolders,
							payload.targetFolderId,
							req,
						)
					}

					setExpandedFolderIds((exp) =>
						Array.from(
							new Set([
								...exp,
								payload.targetFolderId!,
								...incomingFolders.map((f) => f.id),
							]),
						),
					)
				} else {
					nextFolders = [...nextFolders, ...incomingFolders]
					nextRoot = [...nextRoot, ...incomingRoot]

					if (incomingFolders.length > 0) {
						setExpandedFolderIds((exp) =>
							Array.from(new Set([...exp, incomingFolders[0].id])),
						)
					}
				}

				const firstImported = findFirstAnyRequest(incomingFolders, incomingRoot)

				if (firstImported) {
					setIsDraft(false)
					setActiveRequest(firstImported)
				}

				return {
					folders: nextFolders,
					rootRequests: nextRoot,
				}
			})
		},
		[replaceEnvironments],
	)

	const updateWorkspaceConfig = useCallback(
		async (enabled: boolean, path: string, format: DiskStorageFormat) => {
			const prev = workspaceConfig
			const saved = await saveWorkspaceConfig(enabled, path, format)

			setWorkspaceConfig(saved)

			if (!saved.enabled || !saved.path) return

			const pathChanged = saved.path !== prev.path

			if (pathChanged) {
				const files = await readWorkspaceFiles(saved.path)
				const parsed = deserializeWorkspaceFiles(files)

				if (parsed.folders.length > 0 || parsed.rootRequests.length > 0) {
					applyLoadedWorkspace(parsed)
					setDiskSyncStatus({
						syncing: false,
						lastSyncedAt: Date.now(),
						error: null,
					})

					return
				}
			}

			await writeSnapshotToDisk(saved)
		},
		[applyLoadedWorkspace, workspaceConfig, writeSnapshotToDisk],
	)

	const chooseWorkspaceFolder = useCallback(async (): Promise<
		string | null
	> => {
		const picked = await pickWorkspaceFolderDialog(workspaceConfig.path)

		if (picked)
			await updateWorkspaceConfig(true, picked, workspaceConfig.format)

		return picked
	}, [updateWorkspaceConfig, workspaceConfig.format, workspaceConfig.path])

	const openWorkspaceFolder = useCallback(async () => {
		if (!workspaceConfig.path) return

		await openWorkspaceFolderExplorer(workspaceConfig.path)
	}, [workspaceConfig.path])

	const reloadWorkspaceFromDisk = useCallback(async () => {
		if (!workspaceConfig.enabled || !workspaceConfig.path) return

		setDiskSyncStatus((prev) => ({ ...prev, syncing: true, error: null }))

		try {
			const files = await readWorkspaceFiles(workspaceConfig.path)
			const parsed = deserializeWorkspaceFiles(files)

			applyLoadedWorkspace(parsed)
			setDiskSyncStatus({
				syncing: false,
				lastSyncedAt: Date.now(),
				error: null,
			})
		} catch (err) {
			setDiskSyncStatus((prev) => ({
				...prev,
				syncing: false,
				error: err instanceof Error ? err.message : String(err),
			}))
		}
	}, [applyLoadedWorkspace, workspaceConfig.enabled, workspaceConfig.path])

	const folderOptions = useMemo(
		() => flattenFolders(collections),
		[collections],
	)

	const activeRequestPath = useMemo(() => {
		if (!activeRequest || isDraft) return []

		return findRequestPath(collections, activeRequest.id) ?? []
	}, [collections, activeRequest, isDraft])

	const value = useMemo<CollectionContextValue>(
		() => ({
			collections,
			rootRequests,
			expandedFolderIds,
			activeRequest,
			isDraft,
			folderOptions,
			activeRequestPath,
			workspaceConfig,
			diskSyncStatus,
			isFolderExpanded,
			toggleFolder,
			expandFolder,
			openRequest,
			startDraftRequest,
			createRequest,
			updateRequest,
			renameRequest,
			duplicateRequest,
			deleteRequest,
			moveRequest,
			createFolder,
			renameFolder,
			duplicateFolder,
			deleteFolder,
			moveFolder,
			importCollectionItems,
			updateWorkspaceConfig,
			chooseWorkspaceFolder,
			openWorkspaceFolder,
			reloadWorkspaceFromDisk,
		}),
		[
			collections,
			rootRequests,
			expandedFolderIds,
			activeRequest,
			isDraft,
			folderOptions,
			activeRequestPath,
			workspaceConfig,
			diskSyncStatus,
			isFolderExpanded,
			toggleFolder,
			expandFolder,
			openRequest,
			startDraftRequest,
			createRequest,
			updateRequest,
			renameRequest,
			duplicateRequest,
			deleteRequest,
			moveRequest,
			createFolder,
			renameFolder,
			duplicateFolder,
			deleteFolder,
			moveFolder,
			importCollectionItems,
			updateWorkspaceConfig,
			chooseWorkspaceFolder,
			openWorkspaceFolder,
			reloadWorkspaceFromDisk,
		],
	)

	return (
		<CollectionContext.Provider value={value}>
			{children}
		</CollectionContext.Provider>
	)
}

export function useCollections(): CollectionContextValue {
	const context = useContext(CollectionContext)

	if (!context)
		throw new Error('useCollections must be used within CollectionProvider')

	return context
}
