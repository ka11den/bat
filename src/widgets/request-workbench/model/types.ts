import type { CollectionRequest } from '@/entities/collection'
import {
	createDefaultAuth,
	createDefaultBody,
	parseQueryFromUrl,
	type HttpMethod,
	type HttpResponseData,
	type KeyValueItem,
	type RequestAuth,
	type RequestBody,
} from '@/entities/request'

export type RequestTab =
	| 'params'
	| 'headers'
	| 'body'
	| 'auth'
	| 'graphql'
	| 'wsMessage'
	| 'grpcRequest'
	| 'grpcProto'

export interface RequestSnapshot {
	name: string
	method: HttpMethod
	url: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	body: RequestBody
	auth: RequestAuth
}

export interface ResponseEntry {
	response: HttpResponseData | null
	error: string | null
}

export function defaultTabForMethod(method: HttpMethod): RequestTab {
	if (method === 'GQL') return 'graphql'
	if (method === 'WS') return 'wsMessage'
	if (method === 'GRPC') return 'grpcRequest'
	return 'params'
}

export function getProtocolGroup(
	method: HttpMethod,
): 'http' | 'gql' | 'ws' | 'sse' | 'grpc' {
	if (method === 'GQL') return 'gql'
	if (method === 'WS') return 'ws'
	if (method === 'SSE') return 'sse'
	if (method === 'GRPC') return 'grpc'
	return 'http'
}

export function toSnapshot(req: CollectionRequest | null): RequestSnapshot {
	if (!req) {
		return {
			name: 'New Request',
			method: 'GET',
			url: '',
			params: [],
			headers: [],
			body: createDefaultBody(),
			auth: createDefaultAuth(),
		}
	}

	const params =
		req.params && req.params.length > 0
			? req.params
			: parseQueryFromUrl(req.url)

	const rawBody = req.body ?? createDefaultBody()
	const normalizedBody: RequestBody = {
		...rawBody,
		graphql: rawBody.graphql ?? { query: '', variables: '{}' },
		grpc: rawBody.grpc ?? { serviceMethod: '', proto: '', message: '{}' },
	}

	return {
		name: req.name,
		method: req.method,
		url: req.url,
		params,
		headers: req.headers ?? [],
		body: normalizedBody,
		auth: req.auth ?? createDefaultAuth(),
	}
}
