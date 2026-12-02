let fallbackSeq = 0

export function generateId(prefix = 'id'): string {
	if (
		typeof crypto !== 'undefined' &&
		typeof crypto.randomUUID === 'function'
	) {
		return `${prefix}-${crypto.randomUUID()}`
	}

	fallbackSeq += 1

	return `${prefix}-${Date.now()}-${fallbackSeq}`
}
