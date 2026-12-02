import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from 'react'
import { generateId, type KeyValueHeader } from '@/shared/lib'
import {
	readStorageJson,
	readStorageString,
	writeStorageJson,
	writeStorageString,
} from '@/shared/config'
import {
	buildCookieHeaderValue,
	captureCookiesFromHeaders,
	isCookieExpired,
} from './cookieJar'
import type { CookieEntry } from './types'

const STORAGE_COOKIES_KEY = 'bat:cookie-jar:v1'
const STORAGE_COOKIE_JAR_ENABLED_KEY = 'bat:cookie-jar-enabled:v1'

export interface UpsertCookieInput {
	id?: string
	name: string
	value: string
	domain: string
	path?: string
	expiresAt?: number
	httpOnly?: boolean
	secure?: boolean
	hostOnly?: boolean
	enabled?: boolean
}

interface CookieContextValue {
	cookies: CookieEntry[]
	enabled: boolean
	setEnabled: (next: boolean) => void
	upsertCookie: (input: UpsertCookieInput) => CookieEntry
	toggleCookie: (id: string) => void
	deleteCookie: (id: string) => void
	clearCookies: (domain?: string) => void
	captureFromResponse: (
		requestUrl: string,
		headers: KeyValueHeader[],
	) => number
	getCookieHeaderForUrl: (requestUrl: string) => string
}

const CookieContext = createContext<CookieContextValue | null>(null)

function loadStoredCookies(): CookieEntry[] {
	return readStorageJson<CookieEntry[]>(STORAGE_COOKIES_KEY, [], (parsed) => {
		if (!Array.isArray(parsed)) return null
		const now = Date.now()
		return (parsed as CookieEntry[]).filter(
			(item) => !isCookieExpired(item, now),
		)
	})
}

function loadStoredEnabled(): boolean {
	return readStorageString(STORAGE_COOKIE_JAR_ENABLED_KEY) !== 'false'
}

export function CookieProvider({ children }: { children: ReactNode }) {
	const [cookies, setCookies] = useState<CookieEntry[]>(loadStoredCookies)
	const [enabled, setEnabled] = useState<boolean>(loadStoredEnabled)

	useEffect(() => {
		writeStorageJson(STORAGE_COOKIES_KEY, cookies)
	}, [cookies])

	useEffect(() => {
		writeStorageString(STORAGE_COOKIE_JAR_ENABLED_KEY, String(enabled))
	}, [enabled])

	const upsertCookie = useCallback((input: UpsertCookieInput): CookieEntry => {
		const cleanDomain =
			input.domain.trim().replace(/^\.+/, '').toLowerCase() || 'localhost'
		const cleanPath = input.path?.trim().startsWith('/')
			? input.path.trim()
			: '/'
		const entry: CookieEntry = {
			id: input.id || generateId('ck'),
			name: input.name.trim(),
			value: input.value,
			domain: cleanDomain,
			path: cleanPath,
			expiresAt: input.expiresAt,
			httpOnly: Boolean(input.httpOnly),
			secure: Boolean(input.secure),
			hostOnly: input.hostOnly ?? true,
			enabled: input.enabled ?? true,
			updatedAt: Date.now(),
		}

		setCookies((prev) => {
			const idx = input.id
				? prev.findIndex((item) => item.id === input.id)
				: prev.findIndex(
						(item) =>
							item.name === entry.name &&
							item.domain === entry.domain &&
							item.path === entry.path,
					)
			if (idx >= 0) {
				const copy = [...prev]
				copy[idx] = { ...entry, id: copy[idx].id }
				return copy
			}
			return [...prev, entry]
		})

		return entry
	}, [])

	const toggleCookie = useCallback((id: string) => {
		setCookies((prev) =>
			prev.map((item) =>
				item.id === id ? { ...item, enabled: !item.enabled } : item,
			),
		)
	}, [])

	const deleteCookie = useCallback((id: string) => {
		setCookies((prev) => prev.filter((item) => item.id !== id))
	}, [])

	const clearCookies = useCallback((domain?: string) => {
		if (!domain) {
			setCookies([])
			return
		}
		const target = domain.toLowerCase()
		setCookies((prev) =>
			prev.filter((item) => item.domain.toLowerCase() !== target),
		)
	}, [])

	const captureFromResponse = useCallback(
		(requestUrl: string, headers: KeyValueHeader[]): number => {
			if (!enabled) return 0
			const hasSetCookie = headers.some(
				(h) => h.key.toLowerCase() === 'set-cookie' && h.value.trim(),
			)
			if (!hasSetCookie) return 0
			let capturedCount = 0
			setCookies((prev) => {
				const next = captureCookiesFromHeaders(headers, requestUrl, prev)
				capturedCount = headers.filter(
					(h) => h.key.toLowerCase() === 'set-cookie' && h.value.trim(),
				).length
				return next
			})
			return capturedCount
		},
		[enabled],
	)

	const getCookieHeaderForUrl = useCallback(
		(requestUrl: string): string => {
			if (!enabled || !requestUrl) return ''
			return buildCookieHeaderValue(requestUrl, cookies)
		},
		[cookies, enabled],
	)

	const value = useMemo<CookieContextValue>(
		() => ({
			cookies,
			enabled,
			setEnabled,
			upsertCookie,
			toggleCookie,
			deleteCookie,
			clearCookies,
			captureFromResponse,
			getCookieHeaderForUrl,
		}),
		[
			cookies,
			enabled,
			upsertCookie,
			toggleCookie,
			deleteCookie,
			clearCookies,
			captureFromResponse,
			getCookieHeaderForUrl,
		],
	)

	return (
		<CookieContext.Provider value={value}>{children}</CookieContext.Provider>
	)
}

export function useCookies(): CookieContextValue {
	const context = useContext(CookieContext)

	if (!context) throw new Error('useCookies must be used within CookieProvider')

	return context
}
