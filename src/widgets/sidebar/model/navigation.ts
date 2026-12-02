import { ROUTES, type AppRoute } from '@/shared/config'
import type { IconName } from '@/shared/ui'

export interface SidebarNavItem {
	key: 'collections' | 'history' | 'environments'
	to: AppRoute
	icon: IconName
}

export const SIDEBAR_NAV_ITEMS: SidebarNavItem[] = [
	{
		key: 'collections',
		to: ROUTES.COLLECTIONS,
		icon: 'folder',
	},
	{
		key: 'history',
		to: ROUTES.HISTORY,
		icon: 'clock',
	},
	{
		key: 'environments',
		to: ROUTES.ENVIRONMENTS,
		icon: 'layers',
	},
]

export const SIDEBAR_SETTINGS_ITEM: { key: 'settings'; icon: IconName } = {
	key: 'settings',
	icon: 'settings',
}
