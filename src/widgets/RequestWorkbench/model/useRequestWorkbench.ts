import {
	type SubmitEvent,
	useEffect,
	useEffectEvent,
	useMemo,
	useRef,
	useState,
} from 'react'
import {
	type CollectionRequest,
	useActiveRequest,
	useCreateRequest,
	useDeleteRequest,
	useIsDraftRequest,
	useRegisterUnsavedGuard,
	useUpdateRequest,
} from '@/entities/Collection'
import {
	useCaptureCookiesFromResponse,
	useGetCookieHeaderForUrl,
} from '@/entities/Cookie'
import { useActiveEnvironment } from '@/entities/Environment'
import { useAddHistoryEntry } from '@/entities/History'
import {
	applyParamsToUrl,
	buildResolvedUrl,
	DYNAMIC_VARIABLES_LIST,
	executeRequest,
	type HttpMethod,
	isStreamingMethod,
	type KeyValueItem,
	parseQueryFromUrl,
} from '@/entities/Request'
import { useHotkeys, useHttpSettings, useTranslation } from '@/shared/config'
import { getErrorMessage, matchesHotkey, notify } from '@/shared/lib'
import type { VariableSuggestion } from '@/shared/ui'
import { getAutoHeaders } from './autoHeaders'
import {
	defaultTabForMethod,
	getProtocolGroup,
	type RequestSnapshot,
	type RequestTab,
	type ResponseEntry,
	toSnapshot,
} from './types'
import { useRequestStreams } from './useRequestStreams'

function matchesSnapshot(left: RequestSnapshot, right: RequestSnapshot) {
	if (left === right) return true
	const omitId = (key: string, value: unknown) => (key === 'id' ? undefined : value)
	return JSON.stringify(left, omitId) === JSON.stringify(right, omitId)
}

export function useRequestWorkbench() {
	const { t } = useTranslation()
	const httpSettings = useHttpSettings()
	const hotkeys = useHotkeys()
	const activeEnvironment = useActiveEnvironment()
	const getCookieHeaderForUrl = useGetCookieHeaderForUrl()
	const captureFromResponse = useCaptureCookiesFromResponse()
	const addEntry = useAddHistoryEntry()
	const activeRequest = useActiveRequest()
	const isDraft = useIsDraftRequest()
	const createRequest = useCreateRequest()
	const updateRequest = useUpdateRequest()
	const deleteRequest = useDeleteRequest()
	const registerUnsavedGuard = useRegisterUnsavedGuard()

	const source = useMemo(() => toSnapshot(activeRequest), [activeRequest])
	const [snapshot, setSnapshot] = useState(source)
	const [activeTab, setActiveTab] = useState<RequestTab>(() =>
		defaultTabForMethod(source.method),
	)
	const [responsesById, setResponsesById] = useState<Record<string, ResponseEntry>>({})
	const [loadingRequestId, setLoadingRequestId] = useState<string | null>(null)
	const [justSaved, setJustSaved] = useState(false)

	const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)
	const [isImportExportOpen, setIsImportExportOpen] = useState(false)
	const [isSnippetsOpen, setIsSnippetsOpen] = useState(false)
	const [pendingUnsavedProceed, setPendingUnsavedProceed] = useState<(() => void) | null>(
		null,
	)

	const abortRef = useRef<AbortController | null>(null)
	const activeId = activeRequest?.id ?? 'none'
	const previous = useRef({ activeId, source })
	const afterSave = useRef<(() => void) | null>(null)

	useEffect(() => {
		const last = previous.current
		previous.current = { activeId, source }
		if (last.activeId !== activeId) {
			setSnapshot(source)
			setActiveTab(defaultTabForMethod(source.method))
			setJustSaved(false)
		} else if (last.source !== source) {
			setSnapshot((draft) => {
				if (matchesSnapshot(draft, last.source)) return source
				if (draft.name === last.source.name) return { ...draft, name: source.name }
				return draft
			})
		}
	}, [activeId, source])

	const isDirty = useMemo(
		() => !matchesSnapshot(snapshot, isDraft ? toSnapshot(null) : source),
		[isDraft, snapshot, source],
	)

	const mergedVariables = useMemo<KeyValueItem[]>(
		() => (activeEnvironment.variables ?? []).filter((v) => v.enabled && v.key.trim()),
		[activeEnvironment.variables],
	)

	const variableSuggestions = useMemo<VariableSuggestion[]>(() => {
		const list: VariableSuggestion[] = mergedVariables.map((v) => ({
			name: v.key.trim(),
			detail: v.secret ? '••••' : v.value,
		}))
		for (const dyn of DYNAMIC_VARIABLES_LIST) {
			list.push({ name: dyn.name, detail: dyn.description })
		}
		return list
	}, [mergedVariables])

	const isAbsoluteUrl = /^(https?|wss?|grpcs?):\/\//i.test(snapshot.url.trim())
	const showBaseUrlPrefix = Boolean(activeEnvironment.baseUrl) && !isAbsoluteUrl

	const resolvedUrl = useMemo(
		() =>
			buildResolvedUrl(
				snapshot.url,
				activeEnvironment.baseUrl,
				snapshot.params,
				snapshot.auth,
				mergedVariables,
				snapshot.method === 'WS' ? 'ws' : 'http',
			),
		[
			snapshot.url,
			snapshot.method,
			activeEnvironment.baseUrl,
			mergedVariables,
			snapshot.params,
			snapshot.auth,
		],
	)

	const cookieHeader = getCookieHeaderForUrl(resolvedUrl)
	const autoHeaders = useMemo(
		() => getAutoHeaders(snapshot, cookieHeader, t.common.auto),
		[snapshot, cookieHeader, t.common.auto],
	)
	const {
		streamStatus,
		streamError,
		streamLogs,
		isGrpcStreaming,
		clearStreamLogs,
		handleConnectStream,
		disconnectStreamForId,
		handleSendWsMessage,
		handleFinishGrpcStreamInput,
		handleGrpcMethodsDiscovered,
	} = useRequestStreams(
		activeId,
		snapshot,
		activeEnvironment.baseUrl,
		mergedVariables,
		httpSettings,
		cookieHeader,
	)

	const handleMethodChange = (method: HttpMethod) => {
		if (getProtocolGroup(method) !== getProtocolGroup(snapshot.method)) {
			setActiveTab(defaultTabForMethod(method))
			void disconnectStreamForId(activeId)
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

	const handleCancel = () => {
		if (isStreamingMethod(snapshot.method) || isGrpcStreaming) {
			void disconnectStreamForId(activeId)
			return
		}
		abortRef.current?.abort()
		abortRef.current = null
		setLoadingRequestId((curr) => (curr === activeId ? null : curr))
	}

	const handleSend = async () => {
		if (isStreamingMethod(snapshot.method) || isGrpcStreaming) {
			const currStatus = streamStatus
			if (snapshot.method === 'WS' && currStatus === 'connected') {
				await handleSendWsMessage('text')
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
			const result = await executeRequest(snapshot, {
				baseUrl: activeEnvironment.baseUrl,
				variables: mergedVariables,
				settings: httpSettings,
				signal: controller.signal,
				getCookieHeaderForUrl,
				captureFromResponse,
			})
			if (abortRef.current !== controller) return
			setResponsesById((prev) => ({
				...prev,
				[targetId]: {
					response: result,
					error: null,
				},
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
			if (abortRef.current !== controller || controller.signal.aborted) {
				return
			}
			const message = getErrorMessage(err)
			setResponsesById((prev) => ({
				...prev,
				[targetId]: {
					response: null,
					error: message,
				},
			}))
			notify.error(message)
			addEntry({
				method: snapshot.method,
				resolvedUrl: resolvedUrl || snapshot.url,
				requestName: snapshot.name.trim() || t.common.untitled,
				status: null,
				statusText: 'Error',
				durationMs: null,
				sizeBytes: null,
				error: message,
				snapshot: structuredClone(snapshot),
				response: null,
			})
		} finally {
			if (abortRef.current === controller) {
				abortRef.current = null
				setLoadingRequestId(null)
			}
		}
	}

	const feedbackTimer = useRef<number | undefined>(undefined)
	useEffect(
		() => () => {
			abortRef.current?.abort()
			window.clearTimeout(feedbackTimer.current)
		},
		[],
	)
	const triggerSavedFeedback = () => {
		setJustSaved(true)
		window.clearTimeout(feedbackTimer.current)
		feedbackTimer.current = window.setTimeout(() => setJustSaved(false), 1500)
	}

	const persistSnapshotToActive = (snapToSave: RequestSnapshot) => {
		if (!activeRequest || isDraft) return false
		const name = snapToSave.name.trim() || t.common.untitled
		if (name !== snapToSave.name) setSnapshot({ ...snapToSave, name })
		updateRequest({
			id: activeRequest.id,
			name,
			method: snapToSave.method,
			url: snapToSave.url,
			params: snapToSave.params,
			headers: snapToSave.headers,
			body: snapToSave.body,
			auth: snapToSave.auth,
		})
		return true
	}

	const handleSave = () => {
		if (!activeRequest || isDraft) {
			setIsSaveModalOpen(true)
			return
		}
		persistSnapshotToActive(snapshot)
		triggerSavedFeedback()
		notify.success(t.toast.requestSaved, {
			description: snapshot.name.trim() || t.common.untitled,
		})
	}

	useEffect(() => {
		registerUnsavedGuard((proceed) => {
			if (!isDirty) return true
			setPendingUnsavedProceed(() => proceed)
			return false
		})
		return () => registerUnsavedGuard(null)
	}, [isDirty, registerUnsavedGuard])

	const handleConfirmSaveAndLeave = () => {
		const proceed = pendingUnsavedProceed
		setPendingUnsavedProceed(null)
		if (!activeRequest || isDraft) {
			afterSave.current = proceed
			setIsSaveModalOpen(true)
			return
		}
		persistSnapshotToActive(snapshot)
		proceed?.()
	}

	const handleDiscardAndLeave = () => {
		const proceed = pendingUnsavedProceed
		setPendingUnsavedProceed(null)
		proceed?.()
	}

	const handleCancelLeave = () => {
		setPendingUnsavedProceed(null)
	}

	const onWindowKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (document.querySelector('[role="dialog"]')) return
		if (matchesHotkey(event, hotkeys.sendRequest)) {
			event.preventDefault()
			void handleSend()
		} else if (matchesHotkey(event, hotkeys.saveRequest)) {
			event.preventDefault()
			handleSave()
		}
	})
	useEffect(() => {
		const listener = (event: KeyboardEvent) => onWindowKeyDown(event)
		window.addEventListener('keydown', listener, true)
		return () => window.removeEventListener('keydown', listener, true)
	}, [])
	const handleUrlSubmit = (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (loadingRequestId === activeId) {
			handleCancel()
			return
		}
		if (isStreamingMethod(snapshot.method) || isGrpcStreaming) {
			void handleConnectStream()
			return
		}
		void handleSend()
	}

	const handleCloseSaveModal = () => {
		afterSave.current = null
		setIsSaveModalOpen(false)
	}

	const handleSaveConfirm = ({ name, folderId }: { name: string; folderId: string }) => {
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
		notify.success(t.toast.requestCreated, { description: name })
		afterSave.current?.()
	}

	const handleOpenImportedRequest = (req: CollectionRequest) => {
		const nextSnap = toSnapshot(req)
		setSnapshot(nextSnap)
		setActiveTab(defaultTabForMethod(nextSnap.method))
	}

	const isStream = isStreamingMethod(snapshot.method) || isGrpcStreaming
	const isStreamActive = streamStatus === 'connected' || streamStatus === 'connecting'
	const isLoading = loadingRequestId === activeId
	const currentResponse = responsesById[activeId] ?? {
		response: null,
		error: null,
	}

	return {
		activeId,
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
		resolvedUrl,
		autoHeaders,
		cookieHeader,
		mergedVariables,
		httpSettings,
		variableSuggestions,
		isStream,
		isGrpcStreaming,
		isStreamActive,
		isLoading,
		currentResponse,
		streamStatus,
		streamError,
		streamLogs,
		clearStreamLogs,
		isSaveModalOpen,
		handleCloseSaveModal,
		isImportExportOpen,
		setIsImportExportOpen,
		isSnippetsOpen,
		setIsSnippetsOpen,
		isUnsavedModalOpen: Boolean(pendingUnsavedProceed),
		handleConfirmSaveAndLeave,
		handleDiscardAndLeave,
		handleCancelLeave,
		deleteRequest,
		handleMethodChange,
		handleUrlChange,
		handleParamsChange,
		handleSendWsMessage,
		handleFinishGrpcStreamInput,
		handleGrpcMethodsDiscovered,
		handleCancel,
		handleSave,
		handleSaveConfirm,
		handleOpenImportedRequest,
		handleUrlSubmit,
	}
}
