import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type FormEvent,
} from 'react'
import { useCollections, type CollectionRequest } from '@/entities/collection'
import { useCookies } from '@/entities/cookie'
import { useEnvironment } from '@/entities/environment'
import { useHistory } from '@/entities/history'
import {
	applyParamsToUrl,
	buildResolvedUrl,
	connectSseStream,
	connectWebSocket,
	invokeGrpcCall,
	parseQueryFromUrl,
	sendHttpRequest,
	type AutoKeyValueRow,
	type HttpMethod,
	type KeyValueItem,
	type SseConnectionHandle,
	type StreamConnectionStatus,
	type StreamLogItem,
	type WebSocketConnectionHandle,
} from '@/entities/request'
import { isStreamingMethod, useTranslation } from '@/shared/config'
import { generateId } from '@/shared/lib'
import {
	defaultTabForMethod,
	getProtocolGroup,
	toSnapshot,
	type RequestSnapshot,
	type RequestTab,
	type ResponseEntry,
} from './types'

export function useRequestWorkbench() {
	const { t } = useTranslation()
	const { activeEnvironment } = useEnvironment()
	const { getCookieHeaderForUrl, captureFromResponse } = useCookies()
	const { addEntry } = useHistory()
	const {
		activeRequest,
		isDraft,
		createRequest,
		updateRequest,
		deleteRequest,
	} = useCollections()

	const [snapshot, setSnapshot] = useState<RequestSnapshot>(() =>
		toSnapshot(activeRequest),
	)
	const [activeTab, setActiveTab] = useState<RequestTab>(() =>
		defaultTabForMethod(toSnapshot(activeRequest).method),
	)
	const [responsesById, setResponsesById] = useState<
		Record<string, ResponseEntry>
	>({})
	const [loadingRequestId, setLoadingRequestId] = useState<string | null>(null)
	const [justSaved, setJustSaved] = useState(false)

	const [streamStatus, setStreamStatus] =
		useState<StreamConnectionStatus>('disconnected')
	const [streamError, setStreamError] = useState<string | null>(null)
	const [streamLogs, setStreamLogs] = useState<StreamLogItem[]>([])

	const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)
	const [isImportExportOpen, setIsImportExportOpen] = useState(false)

	const abortRef = useRef<AbortController | null>(null)
	const streamHandleRef = useRef<
		WebSocketConnectionHandle | SseConnectionHandle | null
	>(null)
	const activeId = activeRequest?.id ?? 'none'
	const prevActiveIdRef = useRef<string>(activeId)

	const disconnectStream = useCallback(async () => {
		const handle = streamHandleRef.current
		streamHandleRef.current = null
		if (handle) {
			try {
				await handle.close()
			} catch (err) {
				console.warn('[stream] Failed to close stream connection:', err)
			}
		}
		setStreamStatus('disconnected')
	}, [])

	useEffect(() => {
		return () => {
			void streamHandleRef.current?.close()
			streamHandleRef.current = null
		}
	}, [])

	useEffect(() => {
		if (prevActiveIdRef.current !== activeId) {
			prevActiveIdRef.current = activeId
			const nextSnap = toSnapshot(activeRequest)
			setSnapshot(nextSnap)
			setActiveTab(defaultTabForMethod(nextSnap.method))
			setJustSaved(false)
			setStreamError(null)
			setStreamLogs([])
			void disconnectStream()
		}
	}, [activeId, activeRequest, disconnectStream])

	const isDirty = useMemo(() => {
		if (isDraft) return true
		if (!activeRequest) return false
		const saved = toSnapshot(activeRequest)
		return JSON.stringify(snapshot) !== JSON.stringify(saved)
	}, [activeRequest, isDraft, snapshot])

	const isAbsoluteUrl = /^(https?|wss?|grpcs?):\/\//i.test(snapshot.url.trim())
	const showBaseUrlPrefix = Boolean(activeEnvironment.baseUrl) && !isAbsoluteUrl

	const resolvedUrl = useMemo(
		() =>
			buildResolvedUrl(
				snapshot.url,
				activeEnvironment.baseUrl,
				snapshot.params,
				snapshot.auth,
				activeEnvironment.variables,
				snapshot.method === 'WS' ? 'ws' : 'http',
			),
		[
			snapshot.url,
			snapshot.method,
			activeEnvironment.baseUrl,
			activeEnvironment.variables,
			snapshot.params,
			snapshot.auth,
		],
	)

	const autoHeaders = useMemo<AutoKeyValueRow[]>(() => {
		const rows: AutoKeyValueRow[] = []
		const explicitKeys = new Set(
			snapshot.headers
				.filter((h) => h.enabled && h.key.trim())
				.map((h) => h.key.trim().toLowerCase()),
		)

		if (snapshot.method === 'GQL' && !explicitKeys.has('content-type')) {
			rows.push({
				key: 'Content-Type',
				value: 'application/json',
				note: t.common.auto,
			})
		} else {
			const allowsBody =
				!isStreamingMethod(snapshot.method) &&
				snapshot.method !== 'GRPC' &&
				snapshot.method !== 'GET' &&
				snapshot.method !== 'HEAD'
			if (allowsBody && !explicitKeys.has('content-type')) {
				if (snapshot.body.type === 'json') {
					rows.push({
						key: 'Content-Type',
						value: 'application/json',
						note: t.common.auto,
					})
				} else if (snapshot.body.type === 'text') {
					rows.push({
						key: 'Content-Type',
						value: 'text/plain; charset=utf-8',
						note: t.common.auto,
					})
				} else if (snapshot.body.type === 'form-urlencoded') {
					rows.push({
						key: 'Content-Type',
						value: 'application/x-www-form-urlencoded',
						note: t.common.auto,
					})
				} else if (snapshot.body.type === 'form-data') {
					rows.push({
						key: 'Content-Type',
						value: 'multipart/form-data (boundary)',
						note: t.common.auto,
					})
				}
			}
		}

		if (
			snapshot.auth.type === 'bearer' &&
			snapshot.auth.bearerToken?.trim() &&
			!explicitKeys.has('authorization')
		) {
			rows.push({
				key: 'Authorization',
				value: 'Bearer ••••••••',
				note: t.common.auto,
			})
		} else if (
			snapshot.auth.type === 'oauth2' &&
			snapshot.auth.oauth2?.accessToken?.trim() &&
			!explicitKeys.has('authorization')
		) {
			const prefix = (
				snapshot.auth.oauth2.headerPrefix ||
				snapshot.auth.oauth2.tokenType ||
				'Bearer'
			).trim()
			rows.push({
				key: 'Authorization',
				value: `${prefix ? `${prefix} ` : ''}••••••••`,
				note: 'OAuth 2.0',
			})
		} else if (
			snapshot.auth.type === 'basic' &&
			(snapshot.auth.basicUsername || snapshot.auth.basicPassword) &&
			!explicitKeys.has('authorization')
		) {
			rows.push({
				key: 'Authorization',
				value: 'Basic ••••••••',
				note: t.common.auto,
			})
		} else if (
			snapshot.auth.type === 'api-key' &&
			snapshot.auth.apiKeyIn !== 'query' &&
			snapshot.auth.apiKeyName?.trim() &&
			!explicitKeys.has(snapshot.auth.apiKeyName.trim().toLowerCase())
		) {
			rows.push({
				key: snapshot.auth.apiKeyName.trim(),
				value: snapshot.auth.apiKeyValue ? '••••••••' : '',
				note: t.common.auto,
			})
		}

		const cookieHeader = getCookieHeaderForUrl(resolvedUrl)
		if (cookieHeader) {
			rows.push({
				key: 'Cookie',
				value: cookieHeader,
				note: 'Cookie Jar',
			})
		}

		return rows
	}, [
		snapshot.headers,
		snapshot.method,
		snapshot.body.type,
		snapshot.auth,
		resolvedUrl,
		getCookieHeaderForUrl,
		t.common.auto,
	])

	const handleMethodChange = (method: HttpMethod) => {
		if (getProtocolGroup(method) !== getProtocolGroup(snapshot.method)) {
			setActiveTab(defaultTabForMethod(method))
			void disconnectStream()
			setStreamError(null)
			setStreamLogs([])
		}
		setSnapshot((prev) => ({
			...prev,
			method,
		}))
	}

	const handleUrlChange = (nextUrl: string) => {
		setSnapshot((prev) => ({
			...prev,
			url: nextUrl,
			params: parseQueryFromUrl(nextUrl, prev.params),
		}))
	}

	const handleParamsChange = (nextParams: KeyValueItem[]) => {
		setSnapshot((prev) => ({
			...prev,
			params: nextParams,
			url: applyParamsToUrl(prev.url, nextParams),
		}))
	}

	const appendStreamLog = useCallback((item: StreamLogItem) => {
		setStreamLogs((prev) => [...prev, item].slice(-500))
	}, [])

	const handleConnectStream = useCallback(async () => {
		if (streamStatus === 'connected' || streamStatus === 'connecting') {
			await disconnectStream()
			return
		}

		await disconnectStream()
		setStreamError(null)
		setStreamStatus('connecting')

		try {
			const cookieHeader = getCookieHeaderForUrl(resolvedUrl)
			if (snapshot.method === 'WS') {
				const handle = await connectWebSocket({
					rawUrl: snapshot.url,
					baseUrl: activeEnvironment.baseUrl,
					params: snapshot.params,
					headers: snapshot.headers,
					auth: snapshot.auth,
					variables: activeEnvironment.variables,
					cookieHeader,
					onOpen: () => setStreamStatus('connected'),
					onMessage: appendStreamLog,
					onError: (msg) => {
						setStreamError(msg)
						setStreamStatus('error')
						appendStreamLog({
							id: generateId('err'),
							timestamp: Date.now(),
							direction: 'error',
							data: msg,
						})
					},
					onClose: () => {
						streamHandleRef.current = null
						setStreamStatus((prev) =>
							prev === 'error' ? 'error' : 'disconnected',
						)
					},
				})
				streamHandleRef.current = handle
			} else if (snapshot.method === 'SSE') {
				const handle = await connectSseStream({
					rawUrl: snapshot.url,
					baseUrl: activeEnvironment.baseUrl,
					params: snapshot.params,
					headers: snapshot.headers,
					auth: snapshot.auth,
					variables: activeEnvironment.variables,
					cookieHeader,
					onOpen: () => setStreamStatus('connected'),
					onMessage: appendStreamLog,
					onError: (msg) => {
						setStreamError(msg)
						setStreamStatus('error')
						appendStreamLog({
							id: generateId('err'),
							timestamp: Date.now(),
							direction: 'error',
							data: msg,
						})
					},
					onClose: () => {
						streamHandleRef.current = null
						setStreamStatus((prev) =>
							prev === 'error' ? 'error' : 'disconnected',
						)
					},
				})
				streamHandleRef.current = handle
			}
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			setStreamError(message)
			setStreamStatus('error')
			appendStreamLog({
				id: generateId('err'),
				timestamp: Date.now(),
				direction: 'error',
				data: message,
			})
		}
	}, [
		activeEnvironment.baseUrl,
		activeEnvironment.variables,
		appendStreamLog,
		disconnectStream,
		getCookieHeaderForUrl,
		resolvedUrl,
		snapshot.auth,
		snapshot.headers,
		snapshot.method,
		snapshot.params,
		snapshot.url,
		streamStatus,
	])

	const handleSendWsMessage = useCallback(async () => {
		const handle = streamHandleRef.current
		if (!handle || !('send' in handle)) {
			setStreamError('Connect to WebSocket first')
			return
		}
		try {
			await handle.send(snapshot.body.raw)
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			setStreamError(message)
		}
	}, [snapshot.body.raw])

	const handleSend = useCallback(async () => {
		if (isStreamingMethod(snapshot.method)) {
			if (snapshot.method === 'WS' && streamStatus === 'connected') {
				await handleSendWsMessage()
			} else {
				await handleConnectStream()
			}
			return
		}

		const targetId = activeId
		abortRef.current?.abort()
		const controller = new AbortController()
		abortRef.current = controller

		setLoadingRequestId(targetId)
		setResponsesById((prev) => ({
			...prev,
			[targetId]: { response: prev[targetId]?.response ?? null, error: null },
		}))

		try {
			const cookieHeader = getCookieHeaderForUrl(resolvedUrl)
			const result =
				snapshot.method === 'GRPC'
					? await invokeGrpcCall({
							rawUrl: snapshot.url,
							baseUrl: activeEnvironment.baseUrl,
							serviceMethod: snapshot.body.grpc?.serviceMethod ?? '',
							proto: snapshot.body.grpc?.proto ?? '',
							messageJson: snapshot.body.grpc?.message ?? '{}',
							headers: snapshot.headers,
							auth: snapshot.auth,
							variables: activeEnvironment.variables,
						})
					: await sendHttpRequest({
							method: snapshot.method,
							rawUrl: snapshot.url,
							baseUrl: activeEnvironment.baseUrl,
							params: snapshot.params,
							headers: snapshot.headers,
							body: snapshot.body,
							auth: snapshot.auth,
							variables: activeEnvironment.variables,
							cookieHeader,
							signal: controller.signal,
						})
			if (snapshot.method !== 'GRPC') {
				captureFromResponse(result.url || resolvedUrl, result.headers)
			}
			setResponsesById((prev) => ({
				...prev,
				[targetId]: { response: result, error: null },
			}))
			addEntry({
				method: snapshot.method,
				resolvedUrl: result.url || resolvedUrl || snapshot.url,
				requestName: snapshot.name.trim() || t.common.untitled,
				status: result.status,
				statusText: result.statusText,
				durationMs: result.durationMs,
				sizeBytes: result.sizeBytes,
				error: null,
				snapshot: structuredClone(snapshot),
				response: result,
			})
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') {
				return
			}
			const message = err instanceof Error ? err.message : 'Unknown error'
			setResponsesById((prev) => ({
				...prev,
				[targetId]: { response: null, error: message },
			}))
			addEntry({
				method: snapshot.method,
				resolvedUrl: resolvedUrl || snapshot.url,
				requestName: snapshot.name.trim() || 'Untitled',
				status: null,
				statusText: 'Error',
				durationMs: null,
				sizeBytes: null,
				error: message,
				snapshot: structuredClone(snapshot),
				response: null,
			})
		} finally {
			setLoadingRequestId((curr) => (curr === targetId ? null : curr))
		}
	}, [
		activeId,
		activeEnvironment.baseUrl,
		activeEnvironment.variables,
		addEntry,
		captureFromResponse,
		getCookieHeaderForUrl,
		handleConnectStream,
		handleSendWsMessage,
		resolvedUrl,
		snapshot,
		streamStatus,
		t.common.untitled,
	])

	const triggerSavedFeedback = () => {
		setJustSaved(true)
		window.setTimeout(() => setJustSaved(false), 1500)
	}

	const handleSave = useCallback(() => {
		if (!activeRequest || isDraft) {
			setIsSaveModalOpen(true)
			return
		}
		updateRequest({
			id: activeRequest.id,
			name: snapshot.name.trim() || t.common.untitled,
			method: snapshot.method,
			url: snapshot.url,
			params: snapshot.params,
			headers: snapshot.headers,
			body: snapshot.body,
			auth: snapshot.auth,
		})
		triggerSavedFeedback()
	}, [activeRequest, isDraft, snapshot, t.common.untitled, updateRequest])

	const handleSendRef = useRef(handleSend)
	handleSendRef.current = handleSend

	const handleSaveRef = useRef(handleSave)
	handleSaveRef.current = handleSave

	useEffect(() => {
		const onWindowKeyDown = (event: KeyboardEvent) => {
			if (document.querySelector('[role="dialog"]')) return

			const hasModifier = event.ctrlKey || event.metaKey
			if (!hasModifier) return

			if (
				event.key === 'Enter' ||
				event.code === 'Enter' ||
				event.code === 'NumpadEnter'
			) {
				event.preventDefault()
				void handleSendRef.current()
			} else if (
				event.code === 'KeyS' ||
				event.key.toLowerCase() === 's' ||
				event.key.toLowerCase() === 'ы'
			) {
				event.preventDefault()
				handleSaveRef.current()
			}
		}

		window.addEventListener('keydown', onWindowKeyDown, true)

		return () => window.removeEventListener('keydown', onWindowKeyDown, true)
	}, [])

	const handleUrlSubmit = (event: FormEvent) => {
		event.preventDefault()
		if (isStreamingMethod(snapshot.method)) {
			void handleConnectStream()
			return
		}
		if (loadingRequestId === activeId) return
		void handleSend()
	}

	const handleSaveConfirm = ({
		name,
		folderId,
	}: {
		name: string
		folderId: string
	}) => {
		createRequest(folderId, {
			name,
			method: snapshot.method,
			url: snapshot.url,
			params: snapshot.params,
			headers: snapshot.headers,
			body: snapshot.body,
			auth: snapshot.auth,
		})
		triggerSavedFeedback()
	}

	const handleOpenImportedRequest = useCallback((req: CollectionRequest) => {
		const nextSnap = toSnapshot(req)
		setSnapshot(nextSnap)
		setActiveTab(defaultTabForMethod(nextSnap.method))
	}, [])

	const clearStreamLogs = useCallback(() => {
		setStreamLogs([])
		setStreamError(null)
	}, [])

	const isStream = isStreamingMethod(snapshot.method)
	const isStreamActive =
		streamStatus === 'connected' || streamStatus === 'connecting'
	const isLoading = loadingRequestId === activeId
	const currentResponse = responsesById[activeId] ?? {
		response: null,
		error: null,
	}

	return {
		activeEnvironment,
		activeRequest,
		isDraft,
		snapshot,
		setSnapshot,
		activeTab,
		setActiveTab,
		isDirty,
		justSaved,
		showBaseUrlPrefix,
		autoHeaders,
		isStream,
		isStreamActive,
		isLoading,
		currentResponse,
		streamStatus,
		streamError,
		streamLogs,
		clearStreamLogs,
		isSaveModalOpen,
		setIsSaveModalOpen,
		isImportExportOpen,
		setIsImportExportOpen,
		deleteRequest,
		handleMethodChange,
		handleUrlChange,
		handleParamsChange,
		handleSendWsMessage,
		handleSave,
		handleSaveConfirm,
		handleOpenImportedRequest,
		handleUrlSubmit,
	}
}
