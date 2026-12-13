import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { initCollectionWorkspaceSync } from '@/features/Settings'
import { showMainWindow } from '@/shared/api'
import { bindDocumentSettings } from '@/shared/config'
import { Toaster } from '@/shared/ui'
import { appRouter } from './Router/appRouter'

import '@/shared/styles/global.css'

const unbindSettings = bindDocumentSettings()
if (import.meta.hot) import.meta.hot.dispose(unbindSettings)
void initCollectionWorkspaceSync()

function Root() {
	useEffect(() => {
		const handleGlobalContextMenu = (event: MouseEvent) => {
			event.preventDefault()
		}

		document.addEventListener('contextmenu', handleGlobalContextMenu)

		const loader = document.getElementById('app-boot-loader')
		let removeTimer: number | null = null

		const rafId = window.requestAnimationFrame(() => {
			void showMainWindow().catch((err) => {
				console.warn('[window] Failed to show main window:', err)
			})

			if (!loader) return

			loader.classList.add('is-hidden')

			removeTimer = window.setTimeout(() => {
				loader.remove()
			}, 260)
		})

		return () => {
			document.removeEventListener('contextmenu', handleGlobalContextMenu)
			window.cancelAnimationFrame(rafId)

			if (removeTimer !== null) window.clearTimeout(removeTimer)
		}
	}, [])

	return (
		<>
			<RouterProvider router={appRouter} />
			<Toaster />
		</>
	)
}

const root = document.getElementById('root')
if (!root) throw new Error('Missing React root')
ReactDOM.createRoot(root).render(
	<React.StrictMode>
		<Root />
	</React.StrictMode>,
)
