import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { generateId } from '@/shared/lib'
import {
	buildRequestHeaderList,
	buildResolvedUrl,
	interpolateVariables,
} from './httpClient'
import type {
	HttpResponseData,
	HttpResponseHeader,
	KeyValueItem,
	RequestAuth,
} from './types'

export interface StreamLogItem {
	id: string
	timestamp: number
	direction: 'in' | 'out' | 'system' | 'error'
	eventName?: string
	eventId?: string
	data: string
}

export type StreamConnectionStatus =
	| 'disconnected'
	| 'connecting'
	| 'connected'
	| 'error'

export interface ConnectStreamOptions {
	rawUrl: string
	baseUrl: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	cookieHeader?: string
	onOpen?: (meta?: {
		status?: number
		statusText?: string
		headers?: HttpResponseHeader[]
	}) => void
	onMessage: (item: StreamLogItem) => void
	onError: (message: string) => void
	onClose: () => void
}

export interface WebSocketConnectionHandle {
	send: (data: string) => Promise<void>
	close: () => Promise<void>
}

export interface SseConnectionHandle {
	close: () => Promise<void>
}

interface RustWsEvent {
	connId: string
	kind: 'open' | 'message' | 'system' | 'error' | 'close'
	data?: string | null
	isBinary?: boolean | null
	error?: string | null
}

interface RustSseEvent {
	streamId: string
	kind: 'open' | 'message' | 'error' | 'close'
	status?: number | null
	statusText?: string | null
	headers?: HttpResponseHeader[] | null
	eventName?: string | null
	id?: string | null
	data?: string | null
	error?: string | null
}

export interface GrpcMethodInfo {
	fullName: string
	serviceName: string
	methodName: string
	sampleJson: string
	clientStreaming: boolean
	serverStreaming: boolean
}

interface RustGrpcResponsePayload {
	grpcCode: number
	grpcStatus: string
	headers: HttpResponseHeader[]
	body: string
	durationMs: number
	sizeBytes: number
	url: string
}

export async function connectWebSocket(
	options: ConnectStreamOptions,
): Promise<WebSocketConnectionHandle> {
	const variables = options.variables ?? []
	const resolvedUrl = buildResolvedUrl(
		options.rawUrl,
		options.baseUrl,
		options.params,
		options.auth,
		variables,
		'ws',
	)

	if (!resolvedUrl) throw new Error('Enter a WebSocket URL before connecting')

	const { headerList } = buildRequestHeaderList(
		options.headers,
		options.auth,
		variables,
		options.cookieHeader,
	)

	if (isTauri()) {
		const connId = generateId('ws')
		let closed = false
		const unlisten = await listen<RustWsEvent>('bat://ws-event', (event) => {
			const payload = event.payload

			if (payload.connId !== connId) return

			if (payload.kind === 'open') {
				options.onOpen?.()
				options.onMessage({
					id: generateId('msg'),
					timestamp: Date.now(),
					direction: 'system',
					data: `Connected to ${resolvedUrl}`,
				})
			} else if (payload.kind === 'message') {
				options.onMessage({
					id: generateId('msg'),
					timestamp: Date.now(),
					direction: 'in',
					eventName: payload.isBinary ? 'binary' : 'text',
					data: payload.data ?? '',
				})
			} else if (payload.kind === 'system') {
				options.onMessage({
					id: generateId('msg'),
					timestamp: Date.now(),
					direction: 'system',
					data: payload.data ?? 'Connection closed',
				})
			} else if (payload.kind === 'error') {
				options.onError(payload.error ?? 'WebSocket error')
			} else if (payload.kind === 'close') {
				if (!closed) {
					closed = true
					unlisten()
					options.onClose()
				}
			}
		})

		try {
			await invoke('ws_connect', {
				connId,
				url: resolvedUrl,
				headers: headerList,
			})
		} catch (err) {
			unlisten()

			throw new Error(
				typeof err === 'string'
					? err
					: err instanceof Error
						? err.message
						: String(err),
			)
		}

		return {
			send: async (data: string) => {
				await invoke('ws_send', { connId, data })

				options.onMessage({
					id: generateId('msg'),
					timestamp: Date.now(),
					direction: 'out',
					data,
				})
			},
			close: async () => {
				if (closed) return

				closed = true

				try {
					await invoke('ws_disconnect', { connId })
				} finally {
					unlisten()
					options.onClose()
				}
			},
		}
	}

	const socket = new WebSocket(resolvedUrl)
	let closed = false

	socket.onopen = () => {
		options.onOpen?.()
		options.onMessage({
			id: generateId('msg'),
			timestamp: Date.now(),
			direction: 'system',
			data: `Connected to ${resolvedUrl}`,
		})
	}

	socket.onmessage = (event) => {
		const data =
			typeof event.data === 'string' ? event.data : String(event.data ?? '')

		options.onMessage({
			id: generateId('msg'),
			timestamp: Date.now(),
			direction: 'in',
			data,
		})
	}

	socket.onerror = () => {
		options.onError('WebSocket connection error')
	}

	socket.onclose = (event) => {
		if (closed) return

		closed = true

		if (event.reason) {
			options.onMessage({
				id: generateId('msg'),
				timestamp: Date.now(),
				direction: 'system',
				data: `Disconnected (${event.code} ${event.reason})`,
			})
		}

		options.onClose()
	}

	return {
		send: async (data: string) => {
			if (socket.readyState !== WebSocket.OPEN)
				throw new Error('WebSocket is not connected')

			socket.send(data)

			options.onMessage({
				id: generateId('msg'),
				timestamp: Date.now(),
				direction: 'out',
				data,
			})
		},
		close: async () => {
			if (closed) return

			closed = true
			socket.close()
			options.onClose()
		},
	}
}

export async function connectSseStream(
	options: ConnectStreamOptions,
): Promise<SseConnectionHandle> {
	const variables = options.variables ?? []
	const resolvedUrl = buildResolvedUrl(
		options.rawUrl,
		options.baseUrl,
		options.params,
		options.auth,
		variables,
	)

	if (!resolvedUrl) throw new Error('Enter an SSE stream URL before connecting')

	const { headerList } = buildRequestHeaderList(
		options.headers,
		options.auth,
		variables,
		options.cookieHeader,
	)

	if (isTauri()) {
		const streamId = generateId('sse')
		let closed = false

		const unlisten = await listen<RustSseEvent>('bat://sse-event', (event) => {
			const payload = event.payload

			if (payload.streamId !== streamId) return

			if (payload.kind === 'open') {
				options.onOpen?.({
					status: payload.status ?? 200,
					statusText: payload.statusText ?? 'OK',
					headers: payload.headers ?? [],
				})
				options.onMessage({
					id: generateId('sse-msg'),
					timestamp: Date.now(),
					direction: 'system',
					data: `SSE stream opened (${payload.status ?? 200})`,
				})
			} else if (payload.kind === 'message') {
				options.onMessage({
					id: generateId('sse-msg'),
					timestamp: Date.now(),
					direction: 'in',
					eventName: payload.eventName ?? 'message',
					eventId: payload.id ?? undefined,
					data: payload.data ?? '',
				})
			} else if (payload.kind === 'error') {
				options.onError(payload.error ?? 'SSE stream error')
			} else if (payload.kind === 'close') {
				if (!closed) {
					closed = true
					unlisten()
					options.onClose()
				}
			}
		})

		try {
			await invoke('start_sse_stream', {
				streamId,
				payload: {
					method: 'GET',
					url: resolvedUrl,
					headers: headerList,
					body: { kind: 'none' },
				},
			})
		} catch (err) {
			unlisten()
			throw new Error(
				typeof err === 'string'
					? err
					: err instanceof Error
						? err.message
						: String(err),
			)
		}

		return {
			close: async () => {
				if (closed) return

				closed = true

				try {
					await invoke('stop_sse_stream', { streamId })
				} finally {
					unlisten()
					options.onClose()
				}
			},
		}
	}

	const controller = new AbortController()
	let closed = false

	const close = async () => {
		if (closed) return

		closed = true
		controller.abort()
		options.onClose()
	}

	void (async () => {
		try {
			const response = import.meta.env.DEV
				? await fetch('/__bat_sse', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							method: 'GET',
							url: resolvedUrl,
							headers: headerList,
							body: { kind: 'none' },
						}),
						signal: controller.signal,
					})
				: await fetch(resolvedUrl, {
						method: 'GET',
						headers: headerList.reduce(
							(acc, item) => {
								acc.append(item.key, item.value)
								return acc
							},
							new Headers({ Accept: 'text/event-stream' }),
						),
						signal: controller.signal,
					})

			if (!response.ok || !response.body) {
				const msg = await response.text().catch((err) => {
					console.warn('[sse] Failed to read response error body:', err)
					return ''
				})

				options.onError(
					msg || `SSE error (${response.status} ${response.statusText})`,
				)

				await close()

				return
			}

			const headers: HttpResponseHeader[] = []

			response.headers.forEach((value, key) => headers.push({ key, value }))

			options.onOpen?.({
				status: response.status,
				statusText: response.statusText,
				headers,
			})
			options.onMessage({
				id: generateId('sse-msg'),
				timestamp: Date.now(),
				direction: 'system',
				data: `SSE stream opened (${response.status})`,
			})

			const reader = response.body.getReader()
			const decoder = new TextDecoder('utf-8')
			let buffer = ''
			let eventName = 'message'
			let eventId: string | undefined
			let dataLines: string[] = []

			const flush = () => {
				if (dataLines.length === 0) return

				options.onMessage({
					id: generateId('sse-msg'),
					timestamp: Date.now(),
					direction: 'in',
					eventName,
					eventId,
					data: dataLines.join('\n'),
				})
				eventName = 'message'
				eventId = undefined
				dataLines = []
			}

			while (true) {
				const { done, value } = await reader.read()

				if (done) {
					flush()
					break
				}

				buffer += decoder.decode(value, { stream: true })

				let newlineIdx: number

				while ((newlineIdx = buffer.indexOf('\n')) >= 0) {
					const rawLine = buffer.slice(0, newlineIdx).replace(/\r$/, '')

					buffer = buffer.slice(newlineIdx + 1)

					if (rawLine === '') {
						flush()
						continue
					}

					if (rawLine.startsWith(':')) continue

					const colonIdx = rawLine.indexOf(':')
					const field = colonIdx >= 0 ? rawLine.slice(0, colonIdx) : rawLine
					const val =
						colonIdx >= 0 ? rawLine.slice(colonIdx + 1).replace(/^ /, '') : ''

					if (field === 'event') eventName = val
					else if (field === 'id') eventId = val
					else if (field === 'data') dataLines.push(val)
				}
			}
		} catch (err) {
			if (!controller.signal.aborted)
				options.onError(err instanceof Error ? err.message : String(err))
		} finally {
			if (!closed) {
				closed = true
				options.onClose()
			}
		}
	})()

	return { close }
}

export async function listGrpcMethods(options: {
	rawUrl: string
	baseUrl: string
	proto: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
}): Promise<GrpcMethodInfo[]> {
	if (!isTauri())
		throw new Error('gRPC is supported in the Tauri desktop app')

	const variables = options.variables ?? []
	const endpoint = buildGrpcEndpoint(options.rawUrl, options.baseUrl, variables)
	const { headerList } = buildRequestHeaderList(
		options.headers,
		options.auth,
		variables,
	)

	try {
		return await invoke<GrpcMethodInfo[]>('grpc_list_methods', {
			url: endpoint,
			proto: options.proto,
			headers: headerList,
		})
	} catch (err) {
		throw new Error(
			typeof err === 'string'
				? err
				: err instanceof Error
					? err.message
					: String(err),
		)
	}
}

export async function invokeGrpcCall(options: {
	rawUrl: string
	baseUrl: string
	serviceMethod: string
	proto: string
	messageJson: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
}): Promise<HttpResponseData> {
	if (!isTauri())
		throw new Error('gRPC is supported in the Tauri desktop app')

	const variables = options.variables ?? []
	const endpoint = buildGrpcEndpoint(options.rawUrl, options.baseUrl, variables)

	if (!endpoint) throw new Error('Enter a gRPC server address')

	const serviceMethod = interpolateVariables(
		options.serviceMethod,
		variables,
	).trim()
	if (!serviceMethod)
		throw new Error('Specify gRPC method (e.g., package.Service/Method)')

	const messageJson = interpolateVariables(options.messageJson, variables)
	const { headerList } = buildRequestHeaderList(
		options.headers,
		options.auth,
		variables,
	)

	try {
		const res = await invoke<RustGrpcResponsePayload>('grpc_invoke', {
			url: endpoint,
			serviceMethod,
			proto: options.proto,
			messageJson,
			headers: headerList,
		})

		return {
			status: res.grpcCode,
			statusText: res.grpcStatus,
			headers: res.headers,
			body: res.body,
			contentType: 'application/json',
			durationMs: res.durationMs,
			sizeBytes: res.sizeBytes,
			url: res.url,
		}
	} catch (err) {
		throw new Error(
			typeof err === 'string'
				? err
				: err instanceof Error
					? err.message
					: String(err),
		)
	}
}

function buildGrpcEndpoint(
	rawUrl: string,
	baseUrl: string,
	variables: KeyValueItem[],
): string {
	const trimmed = interpolateVariables(rawUrl, variables).trim()
	const cleanBase = interpolateVariables(baseUrl, variables)
		.trim()
		.replace(/\/+$/, '')

	if (!trimmed && cleanBase) return cleanBase
	if (/^https?:\/\//i.test(trimmed)) return trimmed
	if (/^grpc:\/\//i.test(trimmed))
		return trimmed.replace(/^grpc:\/\//i, 'http://')
	if (/^grpcs:\/\//i.test(trimmed))
		return trimmed.replace(/^grpcs:\/\//i, 'https://')
	if (cleanBase && !trimmed.includes(':')) {
		return `${cleanBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
	}

	return trimmed
}
