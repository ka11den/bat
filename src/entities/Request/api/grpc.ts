import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { generateId, getErrorMessage } from '@/shared/lib'
import { buildRequestHeaderList } from '../model/headers'
import type {
	HttpResponseData,
	HttpResponseHeader,
	KeyValueItem,
	RequestAuth,
} from '../model/types'
import { interpolateVariables } from '../model/url'
import type { GrpcStreamConnectionHandle, StreamLogItem } from './streamTypes'
export type GrpcMethodInfo = {
	fullName: string
	serviceName: string
	methodName: string
	sampleJson: string
	clientStreaming: boolean
	serverStreaming: boolean
}

type RustGrpcResponsePayload = {
	grpcCode: number
	grpcStatus: string
	headers: HttpResponseHeader[]
	body: string
	durationMs: number
	sizeBytes: number
	url: string
}

export async function listGrpcMethods(options: {
	rawUrl: string
	baseUrl: string
	proto: string
	protoPaths?: string[]
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
}): Promise<GrpcMethodInfo[]> {
	if (!isTauri()) throw new Error('gRPC is supported in the Tauri desktop app')

	const variables = options.variables ?? []
	const endpoint = buildGrpcEndpoint(options.rawUrl, options.baseUrl, variables)
	const { headerList } = buildRequestHeaderList(options.headers, options.auth, variables)

	try {
		return await invoke<GrpcMethodInfo[]>('grpc_list_methods', {
			url: endpoint,
			proto: options.proto,
			protoPaths: options.protoPaths ?? [],
			headers: headerList,
		})
	} catch (err) {
		throw new Error(getErrorMessage(err))
	}
}

export async function invokeGrpcCall(options: {
	rawUrl: string
	baseUrl: string
	serviceMethod: string
	proto: string
	protoPaths?: string[]
	messageJson: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	timeoutMs?: number
}): Promise<HttpResponseData> {
	if (!isTauri()) throw new Error('gRPC is supported in the Tauri desktop app')

	const variables = options.variables ?? []
	const endpoint = buildGrpcEndpoint(options.rawUrl, options.baseUrl, variables)

	if (!endpoint) throw new Error('Enter a gRPC server address')

	const serviceMethod = interpolateVariables(options.serviceMethod, variables).trim()
	if (!serviceMethod)
		throw new Error('Specify gRPC method (e.g., package.Service/Method)')

	const messageJson = interpolateVariables(options.messageJson, variables)
	const { headerList } = buildRequestHeaderList(options.headers, options.auth, variables)

	try {
		const res = await invoke<RustGrpcResponsePayload>('grpc_invoke', {
			url: endpoint,
			serviceMethod,
			proto: options.proto,
			protoPaths: options.protoPaths ?? [],
			messageJson,
			headers: headerList,
			timeoutMs: options.timeoutMs,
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
		throw new Error(getErrorMessage(err))
	}
}

type RustGrpcStreamEvent = {
	streamId: string
	kind: 'open' | 'message' | 'status' | 'error' | 'close'
	data?: string | null
	headers?: HttpResponseHeader[] | null
	grpcCode?: number | null
	grpcStatus?: string | null
	error?: string | null
}

export async function startGrpcStream(options: {
	rawUrl: string
	baseUrl: string
	serviceMethod: string
	proto: string
	protoPaths?: string[]
	initialMessageJson: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	timeoutMs?: number
	onOpen?: (headers: HttpResponseHeader[]) => void
	onMessage: (item: StreamLogItem) => void
	onError: (message: string) => void
	onClose: () => void
}): Promise<GrpcStreamConnectionHandle> {
	if (!isTauri()) throw new Error('gRPC streaming is supported in the Tauri desktop app')

	const variables = options.variables ?? []
	const endpoint = buildGrpcEndpoint(options.rawUrl, options.baseUrl, variables)
	if (!endpoint) throw new Error('Enter a gRPC server address')

	const serviceMethod = interpolateVariables(options.serviceMethod, variables).trim()
	if (!serviceMethod)
		throw new Error('Specify gRPC method (e.g., package.Service/Method)')

	const initialMessageJson = interpolateVariables(options.initialMessageJson, variables)
	const { headerList } = buildRequestHeaderList(options.headers, options.auth, variables)

	const streamId = generateId('grpcsv')
	let closed = false

	const unlisten = await listen<RustGrpcStreamEvent>(
		'bat://grpc-stream-event',
		(event) => {
			const payload = event.payload
			if (payload.streamId !== streamId) return

			if (payload.kind === 'open') {
				options.onOpen?.(payload.headers ?? [])
				options.onMessage({
					id: generateId('grpc-msg'),
					timestamp: Date.now(),
					direction: 'system',
					data: `gRPC stream opened: ${serviceMethod}`,
				})
			} else if (payload.kind === 'message') {
				options.onMessage({
					id: generateId('grpc-msg'),
					timestamp: Date.now(),
					direction: 'in',
					eventName: 'message',
					data: payload.data ?? '',
				})
			} else if (payload.kind === 'status') {
				options.onMessage({
					id: generateId('grpc-msg'),
					timestamp: Date.now(),
					direction: 'system',
					data: `gRPC status: ${payload.grpcStatus ?? 'OK'} (${payload.grpcCode ?? 0})`,
				})
			} else if (payload.kind === 'error') {
				options.onError(
					payload.error
						? `${payload.grpcStatus ?? 'Error'}: ${payload.error}`
						: (payload.grpcStatus ?? 'gRPC stream error'),
				)
			} else if (payload.kind === 'close') {
				if (!closed) {
					closed = true
					unlisten()
					options.onClose()
				}
			}
		},
	)

	try {
		await invoke('grpc_start_stream', {
			payload: {
				streamId,
				url: endpoint,
				serviceMethod,
				proto: options.proto,
				protoPaths: options.protoPaths ?? [],
				initialMessageJson,
				headers: headerList,
				timeoutMs: options.timeoutMs,
			},
		})
	} catch (err) {
		unlisten()
		throw new Error(getErrorMessage(err))
	}

	options.onMessage({
		id: generateId('grpc-msg'),
		timestamp: Date.now(),
		direction: 'out',
		data: initialMessageJson || '{}',
	})

	return {
		send: async (messageJson: string) => {
			const interpolated = interpolateVariables(messageJson, variables)
			await invoke('grpc_send_stream_message', {
				streamId,
				messageJson: interpolated,
			})
			options.onMessage({
				id: generateId('grpc-msg'),
				timestamp: Date.now(),
				direction: 'out',
				data: interpolated || '{}',
			})
		},
		finishInput: async () => {
			await invoke('grpc_finish_stream_input', { streamId })
			options.onMessage({
				id: generateId('grpc-msg'),
				timestamp: Date.now(),
				direction: 'system',
				data: 'Client stream input closed',
			})
		},
		close: async () => {
			if (closed) return
			closed = true
			try {
				await invoke('grpc_cancel_stream', { streamId })
			} finally {
				unlisten()
				options.onClose()
			}
		},
	}
}

function buildGrpcEndpoint(
	rawUrl: string,
	baseUrl: string,
	variables: KeyValueItem[],
): string {
	const trimmed = interpolateVariables(rawUrl, variables).trim()
	const cleanBase = interpolateVariables(baseUrl, variables).trim().replace(/\/+$/, '')

	if (!trimmed && cleanBase) return cleanBase
	if (/^https?:\/\//i.test(trimmed)) return trimmed
	if (/^grpc:\/\//i.test(trimmed)) return trimmed.replace(/^grpc:\/\//i, 'http://')
	if (/^grpcs:\/\//i.test(trimmed)) return trimmed.replace(/^grpcs:\/\//i, 'https://')
	if (cleanBase && !trimmed.includes(':')) {
		return `${cleanBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
	}

	return trimmed
}
