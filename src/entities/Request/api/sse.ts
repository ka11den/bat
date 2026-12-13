import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { generateId, getErrorMessage } from '@/shared/lib'
import { buildRequestHeaderList } from '../model/headers'
import type { HttpResponseHeader } from '../model/types'
import { buildResolvedUrl } from '../model/url'
import type { ConnectStreamOptions, SseConnectionHandle } from './streamTypes'

type RustSseEvent = {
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
					timeoutMs: options.settings?.timeoutMs,
					followRedirects: options.settings?.followRedirects,
					maxRedirects: options.settings?.maxRedirects,
					allowInsecureTls: options.settings?.allowInsecureTls,
					proxyUrl: options.settings?.proxyUrl,
				},
			})
		} catch (err) {
			unlisten()
			throw new Error(getErrorMessage(err))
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

				options.onError(msg || `SSE error (${response.status} ${response.statusText})`)

				await close()

				return
			}

			const headers: HttpResponseHeader[] = []

			response.headers.forEach((value, key) => {
				headers.push({ key, value })
			})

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

				while (true) {
					const newlineIdx = buffer.indexOf('\n')
					if (newlineIdx < 0) break
					const rawLine = buffer.slice(0, newlineIdx).replace(/\r$/, '')

					buffer = buffer.slice(newlineIdx + 1)

					if (rawLine === '') {
						flush()
						continue
					}

					if (rawLine.startsWith(':')) continue

					const colonIdx = rawLine.indexOf(':')
					const field = colonIdx >= 0 ? rawLine.slice(0, colonIdx) : rawLine
					const val = colonIdx >= 0 ? rawLine.slice(colonIdx + 1).replace(/^ /, '') : ''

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
