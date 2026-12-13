import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
	connectSseStream,
	connectWebSocket,
	type GrpcMethodInfo,
	type GrpcStreamConnectionHandle,
	type KeyValueItem,
	type RequestSettings,
	type RequestSnapshot,
	type SseConnectionHandle,
	type StreamConnectionStatus,
	type StreamLogItem,
	startGrpcStream,
	type WebSocketConnectionHandle,
	type WsFrameType,
} from '@/entities/Request'
import { generateId, getErrorMessage, notify } from '@/shared/lib'
export function useRequestStreams(
	activeId: string,
	snapshot: RequestSnapshot,
	baseUrl: string,
	variables: KeyValueItem[],
	settings: RequestSettings,
	cookieHeader: string,
) {
	const [streamStatusById, setStreamStatusById] = useState<
		Record<string, StreamConnectionStatus>
	>({})
	const [streamErrorById, setStreamErrorById] = useState<Record<string, string | null>>(
		{},
	)
	const [streamLogsById, setStreamLogsById] = useState<Record<string, StreamLogItem[]>>(
		{},
	)
	const [grpcMethodsById, setGrpcMethodsById] = useState<
		Record<string, GrpcMethodInfo[]>
	>({})

	const streamHandlesRef = useRef<
		Record<
			string,
			| WebSocketConnectionHandle
			| SseConnectionHandle
			| GrpcStreamConnectionHandle
			| undefined
		>
	>({})
	const connections = useRef(new Map<string, symbol>())
	const disconnectStreamForId = useCallback(async (targetId: string) => {
		connections.current.delete(targetId)
		const handle = streamHandlesRef.current[targetId]
		delete streamHandlesRef.current[targetId]
		if (handle) {
			try {
				await handle.close()
			} catch (err) {
				console.warn('[stream] Failed to close stream connection:', err)
			}
		}
		if (!connections.current.has(targetId))
			setStreamStatusById((prev) => ({ ...prev, [targetId]: 'disconnected' }))
	}, [])

	useEffect(() => {
		return () => {
			connections.current.clear()
			Object.values(streamHandlesRef.current).forEach((handle) => {
				void handle?.close().catch((error) => console.warn('[stream]', error))
			})
			streamHandlesRef.current = {}
		}
	}, [])

	const appendStreamLog = useCallback((targetId: string, item: StreamLogItem) => {
		setStreamLogsById((prev) => ({
			...prev,
			[targetId]: [...(prev[targetId] ?? []), item].slice(-500),
		}))
	}, [])

	const streamStatus = streamStatusById[activeId] ?? 'disconnected'
	const streamError = streamErrorById[activeId] ?? null
	const streamLogs = streamLogsById[activeId] ?? []

	const activeGrpcMethods = grpcMethodsById[activeId] ?? []
	const activeGrpcMethodMeta = useMemo(
		() =>
			activeGrpcMethods.find(
				(m) => m.fullName === (snapshot.body.grpc?.serviceMethod ?? '').trim(),
			),
		[activeGrpcMethods, snapshot.body.grpc?.serviceMethod],
	)
	const isGrpcStreaming =
		snapshot.method === 'GRPC' &&
		Boolean(
			activeGrpcMethodMeta?.serverStreaming || activeGrpcMethodMeta?.clientStreaming,
		)

	const handleConnectStream = useCallback(async () => {
		const id = activeId
		if (connections.current.has(id)) {
			await disconnectStreamForId(id)
			return
		}
		const token = Symbol()
		connections.current.set(id, token)
		const current = () => connections.current.get(id) === token
		setStreamErrorById((prev) => ({ ...prev, [id]: null }))
		setStreamStatusById((prev) => ({ ...prev, [id]: 'connecting' }))
		const events = {
			onOpen: () => {
				if (current()) setStreamStatusById((prev) => ({ ...prev, [id]: 'connected' }))
			},
			onMessage: (item: StreamLogItem) => {
				if (current()) appendStreamLog(id, item)
			},
			onError: (message: string) => {
				if (!current()) return
				setStreamErrorById((prev) => ({ ...prev, [id]: message }))
				setStreamStatusById((prev) => ({ ...prev, [id]: 'error' }))
				appendStreamLog(id, {
					id: generateId('err'),
					timestamp: Date.now(),
					direction: 'error',
					data: message,
				})
			},
			onClose: () => {
				if (!current()) return
				connections.current.delete(id)
				delete streamHandlesRef.current[id]
				setStreamStatusById((prev) => ({
					...prev,
					[id]: prev[id] === 'error' ? 'error' : 'disconnected',
				}))
			},
		}
		const options = {
			rawUrl: snapshot.url,
			baseUrl,
			headers: snapshot.headers,
			auth: snapshot.auth,
			variables,
			params: snapshot.params,
			cookieHeader,
			settings,
			...events,
		}
		const grpc = snapshot.body.grpc
		try {
			const handle =
				snapshot.method === 'WS'
					? await connectWebSocket(options)
					: snapshot.method === 'SSE'
						? await connectSseStream(options)
						: await startGrpcStream({
								...options,
								serviceMethod: grpc?.serviceMethod ?? '',
								proto: grpc?.proto ?? '',
								protoPaths: grpc?.protoPaths,
								initialMessageJson: grpc?.message ?? '{}',
								timeoutMs: settings.timeoutMs,
							})
			if (current()) streamHandlesRef.current[id] = handle
			else await handle.close()
		} catch (error) {
			if (!current()) return
			events.onError(getErrorMessage(error))
			events.onClose()
			notify.error(error)
		}
	}, [
		activeId,
		appendStreamLog,
		baseUrl,
		cookieHeader,
		disconnectStreamForId,
		settings,
		snapshot,
		variables,
	])
	const handleSendWsMessage = useCallback(
		async (frameType: WsFrameType = 'text') => {
			const handle = streamHandlesRef.current[activeId]
			if (!handle || !('send' in handle)) {
				const message = 'Connect first before sending messages'
				setStreamErrorById((prev) => ({
					...prev,
					[activeId]: message,
				}))
				notify.warning(message)
				return
			}
			try {
				if ('finishInput' in handle) {
					await handle.send(snapshot.body.grpc?.message ?? '{}')
				} else {
					await handle.send(snapshot.body.raw, frameType)
				}
			} catch (err) {
				const message = getErrorMessage(err)
				setStreamErrorById((prev) => ({ ...prev, [activeId]: message }))
				notify.error(message)
			}
		},
		[activeId, snapshot.body.grpc?.message, snapshot.body.raw],
	)

	const handleFinishGrpcStreamInput = useCallback(async () => {
		const handle = streamHandlesRef.current[activeId]
		if (handle && 'finishInput' in handle) {
			await handle.finishInput().catch((error) => notify.error(error))
		}
	}, [activeId])

	const clearStreamLogs = useCallback(() => {
		setStreamLogsById((prev) => ({ ...prev, [activeId]: [] }))
		setStreamErrorById((prev) => ({ ...prev, [activeId]: null }))
	}, [activeId])

	return {
		streamStatus,
		streamError,
		streamLogs,
		isGrpcStreaming,
		clearStreamLogs,
		handleConnectStream,
		disconnectStreamForId,
		handleSendWsMessage,
		handleFinishGrpcStreamInput,
		handleGrpcMethodsDiscovered: (methods: GrpcMethodInfo[]) =>
			setGrpcMethodsById((prev) => ({ ...prev, [activeId]: methods })),
	}
}
