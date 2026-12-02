import { useState } from 'react'
import { Outlet } from 'react-router'
import { Layout } from '@/shared/ui'
import { Header } from '@/widgets/header'
import { Sidebar } from '@/widgets/sidebar'

export function MainLayout() {
	const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false)
	const [searchQuery, setSearchQuery] = useState<string>('')

	return (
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
	)
}
