import { create } from 'zustand'
import { isHttpResponse, isRequestSnapshot } from '@/entities/Request/@x/History'
import { readStorageJson, writeStorageJson } from '@/shared/config'
import { generateId, isRecord } from '@/shared/lib'
import type { HistoryEntry, HistoryState } from './types'

const STORAGE_HISTORY_KEY = 'bat:history:v1'
const MAX_HISTORY_ENTRIES = 100

function isHistoryEntry(value: unknown): value is HistoryEntry {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.timestamp === 'number' &&
		typeof value.requestName === 'string' &&
		typeof value.resolvedUrl === 'string' &&
		typeof value.statusText === 'string' &&
		isRequestSnapshot(value.snapshot) &&
		value.method === value.snapshot.method &&
		(value.response === null || isHttpResponse(value.response)) &&
		(value.error === null || typeof value.error === 'string') &&
		['status', 'durationMs', 'sizeBytes'].every(
			(key) => value[key] === null || typeof value[key] === 'number',
		)
	)
}
export const useHistoryStore = create<HistoryState>()((set) => ({
	entries: readStorageJson<HistoryEntry[]>(STORAGE_HISTORY_KEY, [], (parsed) =>
		Array.isArray(parsed)
			? parsed.filter(isHistoryEntry).slice(0, MAX_HISTORY_ENTRIES)
			: null,
	),

	addEntry: (input) => {
		const newEntry: HistoryEntry = {
			...input,
			id: generateId('history'),
			timestamp: Date.now(),
		}

		set((state) => {
			const updatedEntries = [newEntry, ...state.entries].slice(0, MAX_HISTORY_ENTRIES)

			writeStorageJson(STORAGE_HISTORY_KEY, updatedEntries)

			return { entries: updatedEntries }
		})

		return newEntry
	},

	deleteEntry: (id) => {
		set((state) => {
			const updatedEntries = state.entries.filter((entry) => entry.id !== id)

			writeStorageJson(STORAGE_HISTORY_KEY, updatedEntries)

			return { entries: updatedEntries }
		})
	},

	clearHistory: () => {
		set(() => {
			writeStorageJson(STORAGE_HISTORY_KEY, [])

			return { entries: [] }
		})
	},
}))
