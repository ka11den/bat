import { invoke, isTauri } from '@tauri-apps/api/core'
import { generateId, getErrorMessage, isRecord } from '@/shared/lib'
import type { BackendBodyPayload } from '../model/body'
import type {
	HttpResponseData,
	HttpResponseHeader,
	RequestSettings,
} from '../model/types'
import { isHttpResponse } from '../model/validation'

function raceWithAbort<T>(
	promise: Promise<T>,
	signal?: AbortSignal,
	onAbortCallback?: () => void,
): Promise<T> {
	if (!signal) return promise
	if (signal.aborted) {
		onAbortCallback?.()
		return Promise.reject(new DOMException('Aborted', 'AbortError'))
	}

	return new Promise<T>((resolve, reject) => {
		const onAbort = () => {
			onAbortCallback?.()
			reject(new DOMException('Aborted', 'AbortError'))
		}

		signal.addEventListener('abort', onAbort, { once: true })

		promise.then(
			(value) => {
				signal.removeEventListener('abort', onAbort)
				resolve(value)
			},
			(err) => {
				signal.removeEventListener('abort', onAbort)
				reject(err)
			},
		)
	})
}

type DispatchOptions = {
	effectiveMethod: string
	url: string
	headerList: Array<{ key: string; value: string }>
	backendBody: BackendBodyPayload
	fetchBody: BodyInit | undefined
	settings?: RequestSettings
	signal?: AbortSignal
}
export async function dispatchSingleRequest(
	params: DispatchOptions,
): Promise<HttpResponseData> {
	if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
	const controller = new AbortController()
	const abort = () => controller.abort()
	params.signal?.addEventListener('abort', abort, { once: true })
	const timeout = Math.max(500, params.settings?.timeoutMs ?? 30000)
	let timedOut = false
	const timer = setTimeout(
		() => {
			timedOut = true
			controller.abort()
		},
		Math.min(timeout, 2147483647),
	)
	try {
		return await dispatch({ ...params, signal: controller.signal })
	} catch (error) {
		if (timedOut)
			throw new DOMException(`Request timed out after ${timeout} ms`, 'TimeoutError')
		if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
		throw error instanceof Error ? error : new Error(getErrorMessage(error))
	} finally {
		clearTimeout(timer)
		params.signal?.removeEventListener('abort', abort)
	}
}
function decodeResponse(value: unknown) {
	if (!isHttpResponse(value)) throw new Error('Invalid HTTP response from transport')
	return value
}
async function dispatch(params: DispatchOptions): Promise<HttpResponseData> {
	if (isTauri()) {
		const requestId = generateId('http')
		return decodeResponse(
			await raceWithAbort(
				invoke<unknown>('send_http_request', {
					payload: {
						requestId,
						method: params.effectiveMethod,
						url: params.url,
						headers: params.headerList,
						body: params.backendBody,
						timeoutMs: params.settings?.timeoutMs,
						followRedirects: params.settings?.followRedirects,
						maxRedirects: params.settings?.maxRedirects,
						allowInsecureTls: params.settings?.allowInsecureTls,
						proxyUrl: params.settings?.proxyUrl,
					},
				}),
				params.signal,
				() => {
					void invoke<boolean>('cancel_http_request', { requestId }).catch((error) =>
						console.warn('[http] Cancel failed', error),
					)
				},
			),
		)
	}
	if (import.meta.env.DEV) {
		const proxyRes = await fetch('/__bat_proxy', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				method: params.effectiveMethod,
				url: params.url,
				headers: params.headerList,
				body: params.backendBody,
				followRedirects: params.settings?.followRedirects,
			}),
			signal: params.signal,
		})

		const data: unknown = await proxyRes.json()
		if (isRecord(data) && typeof data.error === 'string') throw new Error(data.error)
		if (!proxyRes.ok) throw new Error(`Proxy error (${proxyRes.status})`)
		return decodeResponse(data)
	}
	const requestHeaders = new Headers()

	for (const item of params.headerList) {
		requestHeaders.append(item.key, item.value)
	}

	const startedAt = performance.now()
	let response: Response

	try {
		response = await fetch(params.url, {
			method: params.effectiveMethod,
			headers: requestHeaders,
			body: params.fetchBody,
			redirect: params.settings?.followRedirects === false ? 'manual' : 'follow',
			signal: params.signal,
		})
	} catch (err) {
		if (err instanceof DOMException && err.name === 'AbortError') throw err

		const message = err instanceof Error ? err.message : String(err)

		throw new Error(
			`Request failed (${message}). Check the URL, server availability, or CORS configuration.`,
		)
	}

	const buffer = await response.arrayBuffer()
	const durationMs = Math.max(1, Math.round(performance.now() - startedAt))
	const bodyText = new TextDecoder('utf-8').decode(buffer)

	const responseHeaders: HttpResponseHeader[] = []

	response.headers.forEach((value, key) => {
		responseHeaders.push({ key, value })
	})

	return {
		status: response.status,
		statusText: response.statusText,
		headers: responseHeaders,
		body: bodyText,
		contentType: response.headers.get('content-type') ?? '',
		durationMs,
		sizeBytes: buffer.byteLength,
		url: response.url || params.url,
	}
}
