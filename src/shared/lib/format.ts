interface JsonValidationResult {
	formatted: string
	valid: boolean
	error?: string
}

const BYTE_UNITS: Record<string, [string, string, string]> = {
	en: ['B', 'KB', 'MB'],
	ru: ['Б', 'КБ', 'МБ'],
	de: ['B', 'KB', 'MB'],
	es: ['B', 'KB', 'MB'],
	fr: ['o', 'Ko', 'Mo'],
	zh: ['B', 'KB', 'MB'],
}

export function tryFormatJson(raw: string): JsonValidationResult {
	if (!raw.trim()) return { formatted: raw, valid: true }

	try {
		const parsed: unknown = JSON.parse(raw)

		return {
			formatted: JSON.stringify(parsed, null, 2),
			valid: true,
		}
	} catch (err) {
		return {
			formatted: raw,
			valid: false,
			error: err instanceof Error ? err.message : 'Invalid JSON',
		}
	}
}

export function formatBytes(bytes: number, language = 'en'): string {
	const units = BYTE_UNITS[language] ?? BYTE_UNITS.en

	if (bytes < 1024) return `${bytes} ${units[0]}`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} ${units[1]}`

	return `${(bytes / (1024 * 1024)).toFixed(2)} ${units[2]}`
}
