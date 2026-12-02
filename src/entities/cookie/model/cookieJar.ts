import { generateId, type KeyValueHeader } from '@/shared/lib'
import type { CookieEntry } from './types'

function defaultCookiePath(urlPath: string): string {
	if (!urlPath || !urlPath.startsWith('/')) return '/'
	if (urlPath === '/') return '/'

	const idx = urlPath.lastIndexOf('/')

	if (idx <= 0) return '/'

	return urlPath.slice(0, idx)
}

function normalizeDomain(rawDomain: string): string {
	return rawDomain.trim().replace(/^\.+/, '').toLowerCase()
}

function domainMatches(
	reqHost: string,
	cookieDomain: string,
	hostOnly: boolean,
): boolean {
	const host = reqHost.toLowerCase()
	const domain = cookieDomain.toLowerCase()

	if (!host || !domain) return false
	if (hostOnly) return host === domain

	return host === domain || host.endsWith(`.${domain}`)
}

function pathMatches(reqPath: string, cookiePath: string): boolean {
	const normalizedReq = reqPath || '/'
	const normalizedCookie = cookiePath || '/'

	if (normalizedReq === normalizedCookie) return true
	if (normalizedCookie === '/') return normalizedReq.startsWith('/')
	if (!normalizedReq.startsWith(normalizedCookie)) return false
	if (normalizedCookie.endsWith('/')) return true

	return normalizedReq.charAt(normalizedCookie.length) === '/'
}

export function isCookieExpired(
	cookie: CookieEntry,
	now = Date.now(),
): boolean {
	return typeof cookie.expiresAt === 'number' && cookie.expiresAt <= now
}

export type ParsedSetCookieResult =
	| { kind: 'upsert'; cookie: CookieEntry }
	| { kind: 'delete'; name: string; domain: string; path: string }

export function parseSetCookieHeader(
	rawHeader: string,
	requestUrl: string,
): ParsedSetCookieResult | null {
	if (!/^https?:\/\/|^wss?:\/\//i.test(requestUrl)) return null

	let parsedUrl: URL
	try {
		parsedUrl = new URL(requestUrl)
	} catch (err) {
		console.warn('[cookieJar] Invalid URL for Set-Cookie:', requestUrl, err)
		return null
	}

	const parts = rawHeader
		.split(';')
		.map((part) => part.trim())
		.filter(Boolean)

	if (parts.length === 0) return null

	const nameVal = parts[0]
	const eqIdx = nameVal.indexOf('=')

	if (eqIdx <= 0) return null

	const name = nameVal.slice(0, eqIdx).trim()
	const value = nameVal.slice(eqIdx + 1).trim()

	if (!name) return null

	const reqHost = parsedUrl.hostname.toLowerCase()
	let domain = reqHost
	let hostOnly = true
	let path = defaultCookiePath(parsedUrl.pathname)
	let expiresAt: number | undefined
	let httpOnly = false
	let secure = false
	let maxAgeSeconds: number | undefined

	for (let i = 1; i < parts.length; i++) {
		const attr = parts[i]
		const attrEq = attr.indexOf('=')
		const attrKey = (attrEq >= 0 ? attr.slice(0, attrEq) : attr)
			.trim()
			.toLowerCase()
		const attrVal = attrEq >= 0 ? attr.slice(attrEq + 1).trim() : ''

		if (attrKey === 'domain' && attrVal) {
			const normalized = normalizeDomain(attrVal)

			if (!domainMatches(reqHost, normalized, false)) return null

			domain = normalized
			hostOnly = false
		} else if (attrKey === 'path' && attrVal.startsWith('/')) {
			path = attrVal
		} else if (attrKey === 'max-age') {
			const parsedAge = Number.parseInt(attrVal, 10)

			if (Number.isFinite(parsedAge)) maxAgeSeconds = parsedAge
		} else if (attrKey === 'expires' && maxAgeSeconds === undefined) {
			const ts = Date.parse(attrVal)

			if (Number.isFinite(ts)) expiresAt = ts
		} else if (attrKey === 'httponly') {
			httpOnly = true
		} else if (attrKey === 'secure') {
			secure = true
		}
	}

	if (maxAgeSeconds !== undefined) {
		if (maxAgeSeconds <= 0) {
			return { kind: 'delete', name, domain, path }
		}
		expiresAt = Date.now() + maxAgeSeconds * 1000
	} else if (expiresAt !== undefined && expiresAt <= Date.now()) {
		return { kind: 'delete', name, domain, path }
	}

	return {
		kind: 'upsert',
		cookie: {
			id: generateId('ck'),
			name,
			value,
			domain,
			path,
			expiresAt,
			httpOnly,
			secure,
			hostOnly,
			enabled: true,
			updatedAt: Date.now(),
		},
	}
}

export function captureCookiesFromHeaders(
	headers: KeyValueHeader[],
	requestUrl: string,
	existing: CookieEntry[],
): CookieEntry[] {
	const setCookieHeaders = headers.filter(
		(h) => h.key.toLowerCase() === 'set-cookie' && h.value.trim(),
	)

	if (setCookieHeaders.length === 0) return existing

	let next = [...existing]

	for (const header of setCookieHeaders) {
		const parsed = parseSetCookieHeader(header.value, requestUrl)

		if (!parsed) continue

		if (parsed.kind === 'delete') {
			next = next.filter(
				(item) =>
					!(
						item.name === parsed.name &&
						item.domain === parsed.domain &&
						item.path === parsed.path
					),
			)
		} else {
			const incoming = parsed.cookie
			const matchIdx = next.findIndex(
				(item) =>
					item.name === incoming.name &&
					item.domain === incoming.domain &&
					item.path === incoming.path,
			)
			if (matchIdx >= 0) {
				next[matchIdx] = {
					...incoming,
					id: next[matchIdx].id,
					enabled: next[matchIdx].enabled,
				}
			} else {
				next.push(incoming)
			}
		}
	}

	return next
}

export function matchCookiesForUrl(
	url: string,
	cookies: CookieEntry[],
): CookieEntry[] {
	if (!/^https?:\/\/|^wss?:\/\//i.test(url)) return []

	let parsedUrl: URL
	try {
		parsedUrl = new URL(url)
	} catch (err) {
		console.warn('[cookieJar] Invalid URL for Cookie:', url, err)
		return []
	}

	const host = parsedUrl.hostname.toLowerCase()
	const reqPath = parsedUrl.pathname || '/'
	const isSecureContext =
		parsedUrl.protocol === 'https:' ||
		parsedUrl.protocol === 'wss:' ||
		host === 'localhost' ||
		host === '127.0.0.1'
	const now = Date.now()

	return cookies
		.filter((cookie) => {
			if (!cookie.enabled) return false
			if (isCookieExpired(cookie, now)) return false
			if (cookie.secure && !isSecureContext) return false
			if (!domainMatches(host, cookie.domain, cookie.hostOnly)) return false
			if (!pathMatches(reqPath, cookie.path)) return false
			return true
		})
		.sort((a, b) => b.path.length - a.path.length || a.updatedAt - b.updatedAt)
}

export function buildCookieHeaderValue(
	url: string,
	cookies: CookieEntry[],
): string {
	const matched = matchCookiesForUrl(url, cookies)

	if (matched.length === 0) return ''

	return matched.map((c) => `${c.name}=${c.value}`).join('; ')
}
