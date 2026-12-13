import { useHistoryStore } from './history.store'

export const useHistoryEntries = () => useHistoryStore((state) => state.entries)

export const useAddHistoryEntry = () => useHistoryStore((state) => state.addEntry)

export const useDeleteHistoryEntry = () => useHistoryStore((state) => state.deleteEntry)

export const useClearHistory = () => useHistoryStore((state) => state.clearHistory)
