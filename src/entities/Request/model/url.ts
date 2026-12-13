import { createKeyValueItem } from './defaults'
import type { KeyValueItem, RequestAuth } from './types'
export const DYNAMIC_VARIABLES_LIST: Array<{
	name: string
	description: string
}> = [
	{ name: '$uuid', description: 'Random UUID v4' },
	{ name: '$guid', description: 'Random GUID v4' },
	{ name: '$timestamp', description: 'Current Unix timestamp (seconds)' },
	{ name: '$isoTimestamp', description: 'Current ISO-8601 UTC timestamp' },
	{ name: '$randomInt', description: 'Random integer (0..999999)' },
	{ name: '$randomEmail', description: 'Random email address' },
	{ name: '$randomName', description: 'Random full name' },
	{ name: '$randomBoolean', description: 'Random true or false' },
]

function resolveDynamicVariable(name: string): string | null {
	switch (name) {
		case '$uuid':
		case '$guid':
			return typeof crypto !== 'undefined' && crypto.randomUUID
				? crypto.randomUUID()
				: `${Date.now().toString(16)}-4000-8000-${Math.random().toString(16).slice(2, 14)}`
		case '$timestamp':
			return String(Math.floor(Date.now() / 1000))
		case '$isoTimestamp':
			return new Date().toISOString()
		case '$randomInt':
			return String(Math.floor(Math.random() * 1_000_000))
		case '$randomEmail': {
			const id = Math.random().toString(36).slice(2, 9)
			return `user.${id}@example.com`
		}
		case '$randomName': {
			const first = ['Alex', 'Maya', 'Liam', 'Sofia', 'Noah', 'Elena', 'Max', 'Aria']
			const last = ['Morgan', 'Reed', 'Vance', 'Kovacs', 'Chen', 'Patel', 'Silva', 'Lind']
			return `${first[Math.floor(Math.random() * first.length)]} ${last[Math.floor(Math.random() * last.length)]}`
		}
		case '$randomBoolean':
			return Math.random() >= 0.5 ? 'true' : 'false'
		default:
			return null
	}
}

export function interpolateVariables(
	text: string,
	variables: KeyValueItem[] = [],
): string {
	if (!text?.includes('{{')) return text

	const map = new Map<string, string>()

	for (const item of variables) {
		const key = item.key.trim()

		if (item.enabled && key) map.set(key, item.value)
	}

	return text.replace(/\{\{\s*(\$?[a-zA-Z0-9_.-]+)\s*\}\}/g, (match, name: string) => {
		if (map.has(name)) return map.get(name) ?? ''
		if (name.startsWith('$')) {
			const dyn = resolveDynamicVariable(name)
			if (dyn !== null) return dyn
		}
		return match
	})
}

function splitUrlParts(url: string): {
	path: string
	query: string
	hash: string
} {
	const hashIndex = url.indexOf('#')
	const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url
	const hash = hashIndex >= 0 ? url.slice(hashIndex) : ''

	const queryIndex = withoutHash.indexOf('?')
	const path = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash
	const query = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : ''

	return { path, query, hash }
}

function encodeQueryComponentPreservingTemplates(value: string): string {
	const tokens: string[] = []
	const tokenized = value.replace(/\{\{[^}]*\}\}/g, (match) => {
		const idx = tokens.push(match) - 1
		return `__BAT_TPL_${idx}__`
	})
	const encoded = encodeURIComponent(tokenized).replace(/%20/g, '+')
	return encoded.replace(/__BAT_TPL_(\d+)__/g, (_, i: string) => tokens[Number(i)] ?? '')
}

export function parseQueryFromUrl(
	url: string,
	existingParams: KeyValueItem[] = [],
): KeyValueItem[] {
	const { query } = splitUrlParts(url)
	const pairs: Array<[string, string]> = []
	if (query) {
		for (const segment of query.split('&')) {
			if (!segment) continue
			const eqIdx = segment.indexOf('=')
			const rawKey = eqIdx >= 0 ? segment.slice(0, eqIdx) : segment
			const rawVal = eqIdx >= 0 ? segment.slice(eqIdx + 1) : ''
			try {
				pairs.push([
					decodeURIComponent(rawKey.replace(/\+/g, ' ')),
					decodeURIComponent(rawVal.replace(/\+/g, ' ')),
				])
			} catch {
				pairs.push([rawKey, rawVal])
			}
		}
	}

	const nextEnabled: KeyValueItem[] = []
	const existingEnabledByKey = new Map<string, KeyValueItem[]>()

	for (const item of existingParams) {
		if (item.enabled && item.key.trim() !== '') {
			const bucket = existingEnabledByKey.get(item.key) ?? []

			bucket.push(item)
			existingEnabledByKey.set(item.key, bucket)
		}
	}

	for (const [key, value] of pairs) {
		const bucket = existingEnabledByKey.get(key)
		const reused = bucket?.shift()

		nextEnabled.push(reused ? { ...reused, value } : createKeyValueItem(key, value, true))
	}

	const preservedExtras = existingParams.filter(
		(item) => !item.enabled || item.key.trim() === '',
	)

	return [...nextEnabled, ...preservedExtras]
}

export function applyParamsToUrl(url: string, params: KeyValueItem[]): string {
	const { path, hash } = splitUrlParts(url)
	const parts: string[] = []

	for (const item of params) {
		if (item.enabled && item.key.trim() !== '') {
			parts.push(
				`${encodeQueryComponentPreservingTemplates(item.key.trim())}=${encodeQueryComponentPreservingTemplates(item.value)}`,
			)
		}
	}

	const queryString = parts.join('&')

	return `${path}${queryString ? `?${queryString}` : ''}${hash}`
}

export function buildResolvedUrl(
	rawUrl: string,
	baseUrl: string,
	params: KeyValueItem[],
	auth?: RequestAuth,
	variables: KeyValueItem[] = [],
	defaultProtocol: 'http' | 'ws' = 'http',
): string {
	const trimmed = interpolateVariables(rawUrl, variables).trim()
	const cleanBase = interpolateVariables(baseUrl, variables).trim().replace(/\/+$/, '')

	let combined = ''

	if (/^(https?|wss?|grpcs?):\/\//i.test(trimmed)) {
		combined = trimmed
	} else if (cleanBase) {
		if (!trimmed) {
			combined = cleanBase
		} else if (trimmed.startsWith('?') || trimmed.startsWith('#')) {
			combined = `${cleanBase}${trimmed}`
		} else {
			combined = `${cleanBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
		}
	} else if (trimmed) {
		if (trimmed.startsWith('/')) {
			combined = trimmed
		} else if (/^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)) {
			combined = `${defaultProtocol === 'ws' ? 'ws' : 'http'}://${trimmed}`
		} else {
			combined = `${defaultProtocol === 'ws' ? 'wss' : 'https'}://${trimmed}`
		}
	}

	if (!combined) return ''

	if (defaultProtocol === 'ws') {
		combined = combined.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://')
	}

	const { path, hash } = splitUrlParts(combined)
	const searchParams = new URLSearchParams()

	const query = params.length
		? params
		: parseQueryFromUrl(rawUrl.includes('?') ? rawUrl : combined)
	for (const item of query) {
		const key = interpolateVariables(item.key, variables).trim()

		if (item.enabled && key !== '')
			searchParams.append(key, interpolateVariables(item.value, variables))
	}

	if (auth?.type === 'api-key' && auth.apiKeyIn === 'query' && auth.apiKeyName?.trim()) {
		searchParams.append(
			interpolateVariables(auth.apiKeyName, variables).trim(),
			interpolateVariables(auth.apiKeyValue ?? '', variables),
		)
	}

	const queryString = searchParams.toString()

	return `${path}${queryString ? `?${queryString}` : ''}${hash}`
}
