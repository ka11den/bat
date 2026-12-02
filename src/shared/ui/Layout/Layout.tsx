import type { ReactNode } from 'react'

import cn from 'classnames'
import styles from './Layout.module.css'

export interface LayoutProps {
	sidebar?: ReactNode
	header?: ReactNode
	isSidebarCollapsed?: boolean
	children: ReactNode
}

export function Layout({
	sidebar,
	header,
	isSidebarCollapsed = false,
	children,
}: LayoutProps) {
	return (
		<div
			className={cn(styles.root, {
				[styles.collapsed]: isSidebarCollapsed,
			})}
		>
			{sidebar && <div className={styles.sidebar}>{sidebar}</div>}
			<div className={styles.workspace}>
				{header && header}
				<main className={styles.content}>{children}</main>
			</div>
		</div>
	)
}
