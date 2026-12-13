export const HTTP_METHODS = [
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
] as const
export type HttpMethod = (typeof HTTP_METHODS)[number]

export function isStreamingMethod(method: HttpMethod): boolean {
	return method === 'WS' || method === 'SSE'
}
