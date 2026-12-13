export type CookieEntry = {
	id: string
	name: string
	value: string
	domain: string
	path: string
	expiresAt?: number
	httpOnly: boolean
	secure: boolean
	hostOnly: boolean
	enabled: boolean
	updatedAt: number
}

type UpsertCookieInput = {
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

export type CookieState = {
	cookies: CookieEntry[]
	enabled: boolean

	setEnabled: (next: boolean) => void
	upsertCookie: (input: UpsertCookieInput) => CookieEntry
	toggleCookie: (id: string) => void
	deleteCookie: (id: string) => void
	clearCookies: (domain?: string) => void
	captureFromResponse: (
		requestUrl: string,
		headers: import('@/shared/lib').KeyValueHeader[],
	) => number
	getCookieHeaderForUrl: (requestUrl: string) => string
}

export type CookiePersistedState = {
	cookies: CookieEntry[]
	enabled: boolean
}
