export interface CookieEntry {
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
