export const ROUTES = {
	COLLECTIONS: '/',
	HISTORY: '/history',
	ENVIRONMENTS: '/environments',
} as const

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES]
