export type HttpMethod =
	| 'GET'
	| 'POST'
	| 'PUT'
	| 'PATCH'
	| 'DELETE'
	| 'HEAD'
	| 'OPTIONS'
	| 'GQL'
	| 'WS'
	| 'SSE'
	| 'GRPC'

export const HTTP_METHODS: HttpMethod[] = [
	'GET',
	'POST',
	'PUT',
	'PATCH',
	'DELETE',
	'HEAD',
	'OPTIONS',
	'GQL',
	'WS',
	'SSE',
	'GRPC',
]

export const HTTP_METHOD_COLORS: Record<HttpMethod, string> = {
	GET: 'var(--method-get)',
	POST: 'var(--method-post)',
	PUT: 'var(--method-put)',
	PATCH: 'var(--method-patch)',
	DELETE: 'var(--method-delete)',
	HEAD: 'var(--method-head)',
	OPTIONS: 'var(--method-options)',
	GQL: 'var(--method-gql)',
	WS: 'var(--method-ws)',
	SSE: 'var(--method-sse)',
	GRPC: 'var(--method-grpc)',
}

export function isStreamingMethod(method: HttpMethod): boolean {
	return method === 'WS' || method === 'SSE'
}
