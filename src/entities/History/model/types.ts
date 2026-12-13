import type {
	HttpMethod,
	HttpResponseData,
	RequestSnapshot,
} from '@/entities/Request/@x/History'
export type HistoryEntry = {
	id: string
	timestamp: number
	method: HttpMethod
	resolvedUrl: string
	requestName: string
	status: number | null
	statusText: string
	durationMs: number | null
	sizeBytes: number | null
	error: string | null
	snapshot: RequestSnapshot
	response: HttpResponseData | null
}

type CreateHistoryEntryInput = Omit<HistoryEntry, 'id' | 'timestamp'>

export type HistoryState = {
	entries: HistoryEntry[]
	addEntry: (input: CreateHistoryEntryInput) => HistoryEntry
	deleteEntry: (id: string) => void
	clearHistory: () => void
}
