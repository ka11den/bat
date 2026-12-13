export function readStorageString(key: string): string | null {
	try {
		return localStorage.getItem(key)
	} catch (err) {
		console.warn(`[storage] Failed to read key "${key}":`, err)

		return null
	}
}

function writeStorageString(key: string, value: string): void {
	try {
		localStorage.setItem(key, value)
	} catch (err) {
		console.warn(`[storage] Failed to write key "${key}":`, err)
	}
}

export function readStorageJson<T>(
	key: string,
	fallback: T,
	normalize: (parsed: unknown) => T | null,
): T {
	const raw = readStorageString(key)

	if (!raw) return fallback

	try {
		const parsed: unknown = JSON.parse(raw)

		return normalize(parsed) ?? fallback
	} catch (err) {
		console.warn(`[storage] Invalid JSON at key "${key}":`, err)

		return fallback
	}
}

export function writeStorageJson(key: string, value: unknown): void {
	try {
		localStorage.setItem(key, JSON.stringify(value))
	} catch (err) {
		console.warn(`[storage] Failed to save JSON at key "${key}":`, err)
	}
}

export const storage = {
	getItem: readStorageString,
	setItem: writeStorageString,
	removeItem(key: string) {
		try {
			localStorage.removeItem(key)
		} catch (error) {
			console.warn('[storage] Cannot remove', key, error)
		}
	},
}
