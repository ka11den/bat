export const ROUTES = {
	COLLECTIONS: '/',
	HISTORY: '/history',
	ENVIRONMENTS: '/environments',
} as const

export type AppRoute = (typeof ROUTES)[keyof typeof ROUTES]

export const ROUTE_TITLES: Record<AppRoute, string> = {
	[ROUTES.COLLECTIONS]: 'Collections & Requests',
	[ROUTES.HISTORY]: 'Request History',
	[ROUTES.ENVIRONMENTS]: 'Environments',
}
