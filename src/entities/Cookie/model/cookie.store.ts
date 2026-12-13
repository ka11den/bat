import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { readStorageJson, readStorageString, storage } from '@/shared/config'
import { generateId, isRecord } from '@/shared/lib'
import { buildCookieHeaderValue, captureCookiesFromHeaders } from './cookieJar'
import type { CookieEntry, CookiePersistedState, CookieState } from './types'

const STORAGE_COOKIES_KEY = 'bat:cookie-jar:v1'
const STORAGE_COOKIE_JAR_ENABLED_KEY = 'bat:cookie-jar-enabled:v1'

function isValidCookie(item: unknown): item is CookieEntry {
	return (
		isRecord(item) &&
		['id', 'name', 'domain', 'path', 'value'].every(
			(key) => typeof item[key] === 'string',
		) &&
		['enabled', 'httpOnly', 'hostOnly', 'secure'].every(
			(key) => typeof item[key] === 'boolean',
		) &&
		typeof item.updatedAt === 'number' &&
		(item.expiresAt === undefined ||
			(typeof item.expiresAt === 'number' && item.expiresAt > Date.now()))
	)
}
export const useCookieStore = create<CookieState>()(
	persist(
		(set, get) => ({
			cookies: readStorageJson<CookieEntry[]>(STORAGE_COOKIES_KEY, [], (parsed) => {
				if (!Array.isArray(parsed)) return null

				return parsed.filter(isValidCookie)
			}),

			enabled: readStorageString(STORAGE_COOKIE_JAR_ENABLED_KEY) !== 'false',

			setEnabled: (next) => {
				set({ enabled: next })
			},

			upsertCookie: (input) => {
				const cleanDomain =
					input.domain.trim().replace(/^\.+/, '').toLowerCase() || 'localhost'

				const trimmedPath = input.path?.trim()

				const cleanPath = trimmedPath?.startsWith('/') ? trimmedPath : '/'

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

				const cookies = get().cookies

				const idx = input.id
					? cookies.findIndex((item) => item.id === input.id)
					: cookies.findIndex(
							(item) =>
								item.name === entry.name &&
								item.domain === entry.domain &&
								item.path === entry.path,
						)

				if (idx >= 0) {
					const updated = {
						...entry,
						id: cookies[idx].id,
					}

					set((state) => ({
						cookies: state.cookies.map((item, index) => (index === idx ? updated : item)),
					}))

					return updated
				}

				set((state) => ({
					cookies: [...state.cookies, entry],
				}))

				return entry
			},

			toggleCookie: (id) => {
				set((state) => ({
					cookies: state.cookies.map((item) =>
						item.id === id ? { ...item, enabled: !item.enabled } : item,
					),
				}))
			},

			deleteCookie: (id) => {
				set((state) => ({
					cookies: state.cookies.filter((item) => item.id !== id),
				}))
			},

			clearCookies: (domain) => {
				if (!domain) {
					set({ cookies: [] })
					return
				}

				const target = domain.toLowerCase()

				set((state) => ({
					cookies: state.cookies.filter((item) => item.domain.toLowerCase() !== target),
				}))
			},

			captureFromResponse: (requestUrl, headers) => {
				const { enabled } = get()

				if (!enabled) return 0

				const setCookieHeaders = headers.filter(
					(header) => header.key.toLowerCase() === 'set-cookie' && header.value.trim(),
				)

				if (setCookieHeaders.length === 0) return 0

				set((state) => ({
					cookies: captureCookiesFromHeaders(headers, requestUrl, state.cookies),
				}))

				return setCookieHeaders.length
			},

			getCookieHeaderForUrl: (requestUrl) => {
				const { cookies, enabled } = get()

				if (!enabled || !requestUrl) return ''

				return buildCookieHeaderValue(requestUrl, cookies)
			},
		}),
		{
			name: 'bat:cookie-store:v1',
			storage: createJSONStorage(() => storage),
			merge: (raw, current) =>
				isRecord(raw)
					? {
							...current,
							cookies: Array.isArray(raw.cookies)
								? raw.cookies.filter(isValidCookie)
								: current.cookies,
							enabled: typeof raw.enabled === 'boolean' ? raw.enabled : current.enabled,
						}
					: current,
			onRehydrateStorage: () => (_state, error) => {
				if (error) console.warn('[cookies] Invalid state', error)
			},
			partialize: (state): CookiePersistedState => ({
				cookies: state.cookies,
				enabled: state.enabled,
			}),
		},
	),
)
