import type {
	HttpMethod,
	KeyValueItem,
	RequestAuth,
	RequestBody,
} from '@/entities/request'

export interface CollectionRequest {
	id: string
	name: string
	method: HttpMethod
	url: string
	params?: KeyValueItem[]
	headers?: KeyValueItem[]
	body?: RequestBody
	auth?: RequestAuth
}

export interface CollectionFolder {
	id: string
	name: string
	folders?: CollectionFolder[]
	requests: CollectionRequest[]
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
				params: [
					{ id: 'prm-jp-limit', key: '_limit', value: '5', enabled: true },
				],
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
