import { useEffect, useState } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { useStartDraftRequest } from '@/entities/Collection'
import { CommandPaletteModal } from '@/features/CommandPalette'
import { ROUTES, useHotkeys } from '@/shared/config'
import { matchesHotkey } from '@/shared/lib'
import { Layout } from '@/shared/ui'
import { Header } from '@/widgets/Header'
import { Sidebar } from '@/widgets/Sidebar'

export function MainLayout() {
	const navigate = useNavigate()
	const startDraftRequest = useStartDraftRequest()
	const hotkeys = useHotkeys()

	const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false)
	const [searchQuery, setSearchQuery] = useState<string>('')
	const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false)

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (matchesHotkey(event, hotkeys.commandPalette)) {
				if (document.querySelector('[role="dialog"]') && !isPaletteOpen) return
				event.preventDefault()
				setIsPaletteOpen((prev) => !prev)
				return
			}

			if (document.querySelector('[role="dialog"]')) return

			if (matchesHotkey(event, hotkeys.newRequest)) {
				event.preventDefault()
				startDraftRequest()
				navigate(ROUTES.COLLECTIONS)
			} else if (matchesHotkey(event, hotkeys.toggleSidebar)) {
				event.preventDefault()
				setIsSidebarCollapsed((prev) => !prev)
			}
		}

		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [
		hotkeys.commandPalette,
		hotkeys.newRequest,
		hotkeys.toggleSidebar,
		isPaletteOpen,
		navigate,
		startDraftRequest,
	])

	return (
		<>
			<Layout
				isSidebarCollapsed={isSidebarCollapsed}
				sidebar={
					<Sidebar
						isCollapsed={isSidebarCollapsed}
						searchQuery={searchQuery}
						onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
					/>
				}
				header={<Header onSearchChange={setSearchQuery} />}
			>
				<Outlet />
			</Layout>

			<CommandPaletteModal
				isOpen={isPaletteOpen}
				onClose={() => setIsPaletteOpen(false)}
			/>
		</>
	)
}
