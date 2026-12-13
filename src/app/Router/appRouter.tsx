import { createBrowserRouter, Navigate } from 'react-router'
import { CollectionsPage } from '@/pages/Collections'
import { ROUTES } from '@/shared/config'
import { MainLayout } from '../Layouts/mainLayout'

export const appRouter = createBrowserRouter([
	{
		element: <MainLayout />,
		errorElement: <div>Error happened</div>,
		children: [
			{
				path: ROUTES.COLLECTIONS,
				element: <CollectionsPage />,
			},
			{
				path: ROUTES.HISTORY,
				lazy: async () => ({ Component: (await import('@/pages/History')).HistoryPage }),
			},
			{
				path: ROUTES.ENVIRONMENTS,
				lazy: async () => ({
					Component: (await import('@/pages/Environments')).EnvironmentsPage,
				}),
			},
			{
				path: '*',
				element: <Navigate to={ROUTES.COLLECTIONS} replace />,
			},
		],
	},
])
