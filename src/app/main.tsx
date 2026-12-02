import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { RouterProvider } from 'react-router'
import { applyTheme, loadStoredTheme } from '@/shared/config'
import { AppProviders } from './providers/appProviders'
import { appRouter } from './router/appRouter'

import '@/shared/styles/tokens.css'
import '@/shared/styles/global.css'

applyTheme(loadStoredTheme())

function Root() {
	useEffect(() => {
		const handleGlobalContextMenu = (event: MouseEvent) => {
			event.preventDefault()
		}

		document.addEventListener('contextmenu', handleGlobalContextMenu)

		const loader = document.getElementById('app-boot-loader')
		let removeTimer: number | null = null

		const rafId = window.requestAnimationFrame(() => {
			if (isTauri()) {
				void invoke('show_main_window').catch((err) => {
					console.warn('[window] Failed to show main window:', err)
				})
			}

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
		<AppProviders>
			<RouterProvider router={appRouter} />
		</AppProviders>
	)
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
	<React.StrictMode>
		<Root />
	</React.StrictMode>,
)
