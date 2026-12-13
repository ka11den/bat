import { useEffect, useMemo, useRef, useState } from 'react'
import {
	type CollectionFolder,
	type CollectionRequest,
	flattenRequests,
} from '@/entities/Collection'
import {
	useCaptureCookiesFromResponse,
	useGetCookieHeaderForUrl,
} from '@/entities/Cookie'
import { useActiveEnvironment } from '@/entities/Environment'
import { executeRequest, isStreamingMethod } from '@/entities/Request'
import { useHttpSettings, useTranslation } from '@/shared/config'
import { generateId } from '@/shared/lib'
import type { SelectOption } from '@/shared/ui'

type ExpectedStatusRule = '2xx' | 'under400' | 'any'

type TestStepResult = {
	id: string
	iteration: number
	request: CollectionRequest
	passed: boolean
	status: number | null
	statusText: string
	durationMs: number
	sizeBytes: number
	failureReason?: string
}

export function useRequestTests(folder: CollectionFolder) {
	const { t } = useTranslation()
	const httpSettings = useHttpSettings()
	const activeEnvironment = useActiveEnvironment()
	const getCookieHeaderForUrl = useGetCookieHeaderForUrl()
	const captureFromResponse = useCaptureCookiesFromResponse()
	const requests = useMemo(
		() => flattenRequests([folder]).filter((req) => !isStreamingMethod(req.method)),
		[folder],
	)
	const [selectedIds, setSelectedIds] = useState<string[]>(() =>
		requests.map((r) => r.id),
	)
	const [expectedStatus, setExpectedStatus] = useState<ExpectedStatusRule>('2xx')
	const [maxLatencyDraft, setMaxLatencyDraft] = useState('')
	const [iterationsDraft, setIterationsDraft] = useState('1')
	const [delayDraft, setDelayDraft] = useState('100')
	const [running, setRunning] = useState(false)
	const [results, setResults] = useState<TestStepResult[]>([])
	const cancelRef = useRef<AbortController | null>(null)

	useEffect(() => () => cancelRef.current?.abort(), [])

	const statusOptions = useMemo<SelectOption<ExpectedStatusRule>[]>(
		() => [
			{ value: '2xx', label: t.testing.status2xx },
			{ value: 'under400', label: t.testing.statusUnder400 },
			{ value: 'any', label: t.testing.statusAny },
		],
		[t.testing.status2xx, t.testing.statusAny, t.testing.statusUnder400],
	)

	const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
	const selectedRequests = useMemo(
		() => requests.filter((r) => selectedSet.has(r.id)),
		[requests, selectedSet],
	)

	const iterations = Math.min(50, Math.max(1, Math.round(Number(iterationsDraft) || 1)))
	const delayMs = Math.min(10000, Math.max(0, Math.round(Number(delayDraft) || 0)))
	const maxLatencyMs =
		maxLatencyDraft.trim() !== '' && Number(maxLatencyDraft) > 0
			? Math.round(Number(maxLatencyDraft))
			: null

	const toggleSelectAll = (checked: boolean) => {
		setSelectedIds(checked ? requests.map((r) => r.id) : [])
	}

	const toggleRequest = (id: string) => {
		if (running) return

		setSelectedIds((prev) =>
			prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
		)
	}

	const evaluateResult = (
		grpc: boolean,
		status: number,
		durationMs: number,
	): { passed: boolean; failureReason?: string } => {
		if (grpc && expectedStatus !== 'any' && status !== 0) {
			return {
				passed: false,
				failureReason: `${t.testing.statusMismatch}: ${status}`,
			}
		}

		if (
			!grpc &&
			expectedStatus !== 'any' &&
			(status < 200 || status >= (expectedStatus === '2xx' ? 300 : 400))
		) {
			return {
				passed: false,
				failureReason: `${t.testing.statusMismatch}: ${status}`,
			}
		}

		if (maxLatencyMs !== null && durationMs > maxLatencyMs) {
			return {
				passed: false,
				failureReason: `${t.testing.latencyExceeded}: ${durationMs}ms > ${maxLatencyMs}ms`,
			}
		}

		return { passed: true }
	}

	const handleRun = async () => {
		if (selectedRequests.length === 0) return

		const controller = new AbortController()
		const { signal } = controller

		cancelRef.current = controller

		setRunning(true)
		setResults([])

		const envVars = (activeEnvironment.variables ?? []).filter(
			(v) => v.enabled && v.key.trim(),
		)

		for (let iter = 1; iter <= iterations; iter++) {
			for (const [index, req] of selectedRequests.entries()) {
				if (signal.aborted) break

				try {
					const res = await executeRequest(req, {
						baseUrl: activeEnvironment.baseUrl,
						variables: envVars,
						settings: httpSettings,
						signal,
						getCookieHeaderForUrl,
						captureFromResponse,
					})

					if (signal.aborted) break

					const verdict = evaluateResult(
						req.method === 'GRPC',
						res.status,
						res.durationMs,
					)

					setResults((prev) => [
						...prev,
						{
							id: generateId('test'),
							iteration: iter,
							request: req,
							passed: verdict.passed,
							status: res.status,
							statusText: res.statusText,
							durationMs: res.durationMs,
							sizeBytes: res.sizeBytes,
							failureReason: verdict.failureReason,
						},
					])
				} catch (err) {
					if (signal.aborted) break

					setResults((prev) => [
						...prev,
						{
							id: generateId('test'),
							iteration: iter,
							request: req,
							passed: false,
							status: null,
							statusText: 'ERR',
							durationMs: 0,
							sizeBytes: 0,
							failureReason: err instanceof Error ? err.message : String(err),
						},
					])
				}

				const isLast = iter === iterations && index === selectedRequests.length - 1
				if (!isLast && delayMs > 0 && !signal.aborted) {
					await new Promise<void>((resolve) => {
						const finish = () => {
							clearTimeout(timer)

							signal.removeEventListener('abort', finish)

							resolve()
						}
						const timer = setTimeout(finish, delayMs)

						signal.addEventListener('abort', finish, { once: true })
					})
				}
			}
		}

		setRunning(false)
	}

	const totalPlanned = selectedRequests.length * iterations
	const passedCount = results.filter((r) => r.passed).length
	const failedCount = results.length - passedCount
	const avgLatency =
		results.length > 0
			? Math.round(
					results.reduce((acc, item) => acc + item.durationMs, 0) / results.length,
				)
			: 0
	const progressPct =
		totalPlanned > 0 ? Math.min(100, (results.length / totalPlanned) * 100) : 0
	return {
		iterations,
		delayMs,
		requests,
		selectedIds,
		expectedStatus,
		setExpectedStatus,
		maxLatencyDraft,
		setMaxLatencyDraft,
		iterationsDraft,
		setIterationsDraft,
		delayDraft,
		setDelayDraft,
		running,
		results,
		cancel: () => cancelRef.current?.abort(),
		statusOptions,
		selectedSet,
		selectedRequests,
		toggleSelectAll,
		toggleRequest,
		handleRun,
		totalPlanned,
		passedCount,
		failedCount,
		avgLatency,
		progressPct,
	}
}
