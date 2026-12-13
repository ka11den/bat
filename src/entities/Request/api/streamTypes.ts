import type {
	HttpResponseHeader,
	KeyValueItem,
	RequestAuth,
	RequestSettings,
} from '../model/types'
export type StreamLogItem = {
	id: string
	timestamp: number
	direction: 'in' | 'out' | 'system' | 'error'
	eventName?: string
	eventId?: string
	data: string
}

export type StreamConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

export type ConnectStreamOptions = {
	rawUrl: string
	baseUrl: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	cookieHeader?: string
	settings?: RequestSettings
	onOpen?: (meta?: {
		status?: number
		statusText?: string
		headers?: HttpResponseHeader[]
	}) => void
	onMessage: (item: StreamLogItem) => void
	onError: (message: string) => void
	onClose: () => void
}

export type WsFrameType = 'text' | 'binary_text' | 'binary_base64' | 'ping'

export type WebSocketConnectionHandle = {
	send: (data: string, frameType?: WsFrameType) => Promise<void>
	close: () => Promise<void>
}

export type GrpcStreamConnectionHandle = {
	send: (messageJson: string) => Promise<void>
	finishInput: () => Promise<void>
	close: () => Promise<void>
}

export type SseConnectionHandle = {
	close: () => Promise<void>
}
