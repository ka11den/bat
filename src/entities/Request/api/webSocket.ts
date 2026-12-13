import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { generateId, getErrorMessage } from '@/shared/lib'
import { buildRequestHeaderList } from '../model/headers'
import { buildResolvedUrl } from '../model/url'
import type {
	ConnectStreamOptions,
	WebSocketConnectionHandle,
	WsFrameType,
} from './streamTypes'

type RustWsEvent = {
	connId: string
	kind: 'open' | 'message' | 'system' | 'error' | 'close'
	data?: string | null
	isBinary?: boolean | null
	error?: string | null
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

			throw new Error(getErrorMessage(err))
		}

		return {
			send: async (data: string, frameType: WsFrameType = 'text') => {
				if (frameType === 'text') {
					await invoke('ws_send', { connId, data })
				} else {
					await invoke('ws_send_frame', { connId, frameType, data })
				}

				options.onMessage({
					id: generateId('msg'),
					timestamp: Date.now(),
					direction: 'out',
					eventName: frameType === 'text' ? undefined : frameType,
					data: frameType === 'ping' && !data ? 'PING' : data,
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
		const data = typeof event.data === 'string' ? event.data : String(event.data ?? '')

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
