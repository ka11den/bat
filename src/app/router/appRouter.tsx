import { createBrowserRouter, Navigate } from 'react-router'
import { CollectionsPage } from '@/pages/collections'
import { EnvironmentsPage } from '@/pages/environments'
import { HistoryPage } from '@/pages/history'
import { ROUTES } from '@/shared/config'
import { MainLayout } from '../layouts/mainLayout'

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
				element: <HistoryPage />,
			},
			{
				path: ROUTES.ENVIRONMENTS,
				element: <EnvironmentsPage />,
			},
			{
				path: '*',
				element: <Navigate to={ROUTES.COLLECTIONS} replace />,
			},
		],
	},
])
