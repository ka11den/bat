import type { RequestSnapshot } from '@/entities/Request/@x/Collection'
export type CollectionRequest = { id: string } & Pick<
	RequestSnapshot,
	'name' | 'method' | 'url'
> &
	Partial<Omit<RequestSnapshot, 'name' | 'method' | 'url'>>

export type CollectionFolder = {
	id: string
	name: string
	folders?: CollectionFolder[]
	requests: CollectionRequest[]
}

export type CreateRequestInput = Omit<CollectionRequest, 'id'>

export type FlatFolderOption = {
	id: string
	name: string
	depth: number
	pathLabel: string
}

export type MoveRequestTarget =
	| { kind: 'request'; id: string; position: 'before' | 'after' }
	| { kind: 'folder'; id: string }
	| { kind: 'root' }

export type CollectionTreeState = {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]
}

export type ImportCollectionsPayload = {
	folders: CollectionFolder[]
	rootRequests: CollectionRequest[]

	targetFolderId?: string
	replaceExisting?: boolean
}

export type UnsavedGuard = (proceed: () => void) => boolean

export type CollectionState = {
	collections: CollectionFolder[]
	rootRequests: CollectionRequest[]
	expandedFolderIds: string[]
	activeRequest: CollectionRequest | null
	isDraft: boolean

	isFolderExpanded: (folderId: string) => boolean
	toggleFolder: (folderId: string) => void
	expandFolder: (folderId: string) => void
	openRequest: (request: CollectionRequest) => void
	startDraftRequest: (initial?: Partial<CreateRequestInput>) => void
	createRequest: (folderId: string, input: CreateRequestInput) => CollectionRequest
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
	registerUnsavedGuard: (guard: UnsavedGuard | null) => void
	importCollectionItems: (payload: ImportCollectionsPayload) => void
	replaceTree: (tree: CollectionTreeState) => void
}

export const DEFAULT_COLLECTIONS: CollectionFolder[] = [
	{
		id: 'col-jsonplaceholder',
		name: 'JSONPlaceholder',
		requests: [
			{
				id: 'req-jp-todo-one',
				name: 'Get Todo #1',
				method: 'GET',
				url: 'https://jsonplaceholder.typicode.com/todos/1',
			},
			{
				id: 'req-jp-posts-list',
				name: 'Get Posts',
				method: 'GET',
				url: 'https://jsonplaceholder.typicode.com/posts?_limit=5',
				params: [{ id: 'prm-jp-limit', key: '_limit', value: '5', enabled: true }],
			},
			{
				id: 'req-jp-users-list',
				name: 'Get Users',
				method: 'GET',
				url: 'https://jsonplaceholder.typicode.com/users',
			},
			{
				id: 'req-jp-post-create',
				name: 'Create Post',
				method: 'POST',
				url: 'https://jsonplaceholder.typicode.com/posts',
				headers: [
					{
						id: 'hdr-jp-post-ct',
						key: 'Content-Type',
						value: 'application/json; charset=UTF-8',
						enabled: true,
					},
				],
				body: {
					type: 'json',
					raw: JSON.stringify(
						{
							title: 'foo',
							body: 'bar',
							userId: 1,
						},
						null,
						2,
					),
					formData: [],
				},
			},
			{
				id: 'req-jp-post-update',
				name: 'Update Post #1',
				method: 'PATCH',
				url: 'https://jsonplaceholder.typicode.com/posts/1',
				headers: [
					{
						id: 'hdr-jp-patch-ct',
						key: 'Content-Type',
						value: 'application/json; charset=UTF-8',
						enabled: true,
					},
				],
				body: {
					type: 'json',
					raw: JSON.stringify(
						{
							title: 'updated title',
						},
						null,
						2,
					),
					formData: [],
				},
			},
			{
				id: 'req-jp-post-delete',
				name: 'Delete Post #1',
				method: 'DELETE',
				url: 'https://jsonplaceholder.typicode.com/posts/1',
			},
		],
	},
]
