import type {
	CollectionFolder,
	CollectionRequest,
} from '@/entities/collection'

export function folderTreeContainsId(
	folders: CollectionFolder[],
	ancestorId: string,
	targetId: string,
): boolean {
	for (const folder of folders) {
		if (folder.id === ancestorId) {
			const stack = [...(folder.folders ?? [])]

			while (stack.length > 0) {
				const curr = stack.pop()!

				if (curr.id === targetId) return true
				if (curr.folders?.length) {
					stack.push(...curr.folders)
				}
			}

			return false
		}

		if (
			folder.folders?.length &&
			folderTreeContainsId(folder.folders, ancestorId, targetId)
		) {
			return true
		}
	}

	return false
}

export function filterFolderTree(
	folders: CollectionFolder[],
	query: string,
): CollectionFolder[] {
	const q = query.trim().toLowerCase()
	if (!q) return folders

	const result: CollectionFolder[] = []

	for (const folder of folders) {
		const folderMatches = folder.name.toLowerCase().includes(q)
		const filteredSubFolders = folder.folders
			? filterFolderTree(folder.folders, q)
			: []
		const filteredRequests = folderMatches
			? folder.requests
			: folder.requests.filter(
					(req) =>
						req.name.toLowerCase().includes(q) ||
						req.url.toLowerCase().includes(q) ||
						req.method.toLowerCase().includes(q),
				)

		if (
			folderMatches ||
			filteredSubFolders.length > 0 ||
			filteredRequests.length > 0
		) {
			result.push({
				...folder,
				folders: folderMatches ? folder.folders : filteredSubFolders,
				requests: filteredRequests,
			})
		}
	}

	return result
}

export function filterRequests(
	requests: CollectionRequest[],
	query: string,
): CollectionRequest[] {
	const q = query.trim().toLowerCase()
	if (!q) return requests

	return requests.filter(
		(req) =>
			req.name.toLowerCase().includes(q) ||
			req.url.toLowerCase().includes(q) ||
			req.method.toLowerCase().includes(q),
	)
}
