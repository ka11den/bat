import { useMemo } from 'react'
import { flattenFolders } from '../lib/treeHelpers'
import { useCollectionStore } from './collection.store'

export const useCollections = () => useCollectionStore((state) => state.collections)

export const useRootRequests = () => useCollectionStore((state) => state.rootRequests)

export const useIsFolderExpanded = (folderId: string) =>
	useCollectionStore((state) => state.expandedFolderIds.includes(folderId))

export const useActiveRequest = () => useCollectionStore((state) => state.activeRequest)

export const useIsDraftRequest = () => useCollectionStore((state) => state.isDraft)

export const useFolderOptions = () => {
	const collections = useCollections()

	return useMemo(() => flattenFolders(collections), [collections])
}

export const useToggleFolder = () => useCollectionStore((state) => state.toggleFolder)

export const useOpenRequest = () => useCollectionStore((state) => state.openRequest)

export const useStartDraftRequest = () =>
	useCollectionStore((state) => state.startDraftRequest)

export const useCreateRequest = () => useCollectionStore((state) => state.createRequest)

export const useUpdateRequest = () => useCollectionStore((state) => state.updateRequest)

export const useRenameRequest = () => useCollectionStore((state) => state.renameRequest)

export const useDuplicateRequest = () =>
	useCollectionStore((state) => state.duplicateRequest)

export const useDeleteRequest = () => useCollectionStore((state) => state.deleteRequest)

export const useCreateFolder = () => useCollectionStore((state) => state.createFolder)

export const useRenameFolder = () => useCollectionStore((state) => state.renameFolder)

export const useDuplicateFolder = () =>
	useCollectionStore((state) => state.duplicateFolder)

export const useDeleteFolder = () => useCollectionStore((state) => state.deleteFolder)

export const useRegisterUnsavedGuard = () =>
	useCollectionStore((state) => state.registerUnsavedGuard)
