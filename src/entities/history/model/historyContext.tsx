import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from 'react'
import {
	type HttpResponseData,
	type KeyValueItem,
	type RequestAuth,
	type RequestBody,
} from '@/entities/request'
import {
	readStorageJson,
	writeStorageJson,
	type HttpMethod,
} from '@/shared/config'
import { generateId } from '@/shared/lib'

const STORAGE_HISTORY_KEY = 'bat:history:v1'
const MAX_HISTORY_ENTRIES = 100

export interface HistoryRequestSnapshot {
	name: string
	method: HttpMethod
	url: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	body: RequestBody
	auth: RequestAuth
}

export interface HistoryEntry {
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
	snapshot: HistoryRequestSnapshot
	response: HttpResponseData | null
}

export type CreateHistoryEntryInput = Omit<HistoryEntry, 'id' | 'timestamp'>

interface HistoryContextValue {
	entries: HistoryEntry[]
	addEntry: (input: CreateHistoryEntryInput) => HistoryEntry
	deleteEntry: (id: string) => void
	clearHistory: () => void
}

const HistoryContext = createContext<HistoryContextValue | null>(null)

function loadStoredHistory(): HistoryEntry[] {
	return readStorageJson<HistoryEntry[]>(STORAGE_HISTORY_KEY, [], (parsed) =>
		Array.isArray(parsed) ? (parsed as HistoryEntry[]) : null,
	)
}

export function HistoryProvider({ children }: { children: ReactNode }) {
	const [entries, setEntries] = useState<HistoryEntry[]>(loadStoredHistory)

	useEffect(() => {
		writeStorageJson(STORAGE_HISTORY_KEY, entries)
	}, [entries])

	const addEntry = useCallback(
		(input: CreateHistoryEntryInput): HistoryEntry => {
			const entry: HistoryEntry = {
				...input,
				id: generateId('hist'),
				timestamp: Date.now(),
			}

			setEntries((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES))

			return entry
		},
		[],
	)

	const deleteEntry = useCallback((id: string) => {
		setEntries((prev) => prev.filter((item) => item.id !== id))
	}, [])

	const clearHistory = useCallback(() => {
		setEntries([])
	}, [])

	const value = useMemo<HistoryContextValue>(
		() => ({
			entries,
			addEntry,
			deleteEntry,
			clearHistory,
		}),
		[entries, addEntry, deleteEntry, clearHistory],
	)

	return (
		<HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>
	)
}

export function useHistory(): HistoryContextValue {
	const context = useContext(HistoryContext)

	if (!context)
		throw new Error('useHistory must be used within HistoryProvider')

	return context
}
