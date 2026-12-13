import { invokeGrpcCall } from '../api/grpc'
import { createDefaultAuth, createDefaultBody } from './defaults'
import { sendHttpRequest } from './httpClient'
import type {
	HttpResponseHeader,
	KeyValueItem,
	RequestSettings,
	RequestSnapshot,
} from './types'

type ExecutionContext = {
	baseUrl: string
	variables: KeyValueItem[]
	settings: RequestSettings
	signal: AbortSignal
	getCookieHeaderForUrl: (url: string) => string
	captureFromResponse: (url: string, headers: HttpResponseHeader[]) => void
}
export async function executeRequest(
	request: Pick<RequestSnapshot, 'method' | 'url'> & Partial<RequestSnapshot>,
	context: ExecutionContext,
) {
	const { baseUrl, variables, settings, signal } = context
	const {
		method,
		url: rawUrl,
		headers = [],
		params = [],
		auth = createDefaultAuth(),
		body = createDefaultBody(),
	} = request
	const common = { rawUrl, baseUrl, headers, auth, variables }
	if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
	if (method === 'GRPC') {
		const grpc = body.grpc
		const result = await invokeGrpcCall({
			...common,
			serviceMethod: grpc?.serviceMethod ?? '',
			proto: grpc?.proto ?? '',
			protoPaths: grpc?.protoPaths,
			messageJson: grpc?.message ?? '{}',
			timeoutMs: settings.timeoutMs,
		})
		if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
		return result
	}
	const result = await sendHttpRequest({
		...common,
		params,
		method,
		body,
		settings,
		signal,
		cookieHeader: context.getCookieHeaderForUrl,
	})
	if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
	context.captureFromResponse(result.url, result.headers)
	return result
}
