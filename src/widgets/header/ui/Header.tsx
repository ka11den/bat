import { useState } from 'react'
import { useCookies } from '@/entities/cookie'
import { CookieJarModal } from '@/features/cookie-jar'
import { EnvironmentSwitcher } from '@/features/environment-switch'
import { QuickSearchBar } from '@/features/search-requests'
import { useTranslation } from '@/shared/config'
import { Icon } from '@/shared/ui'

import cn from 'classnames'
import styles from './Header.module.css'

export interface HeaderProps {
	onSearchChange?: (query: string) => void
}

export function Header({ onSearchChange }: HeaderProps) {
	const { t } = useTranslation()
	const { cookies, enabled } = useCookies()
	const [isCookiesOpen, setIsCookiesOpen] = useState(false)

	return (
		<header className={styles.header}>
			<QuickSearchBar onSearchChange={onSearchChange} />

			<div className={styles.right}>
				<button
					type='button'
					className={cn(styles.cookieBtn, {
						[styles.cookieBtnDisabled]: !enabled,
					})}
					onClick={() => setIsCookiesOpen(true)}
					title={t.header.manageCookies}
				>
					<Icon name='cookie' size={14} />
					<span>Cookies</span>
					{cookies.length > 0 && (
						<span className={styles.cookieCount}>{cookies.length}</span>
					)}
				</button>
				<EnvironmentSwitcher />
			</div>

			<CookieJarModal
				isOpen={isCookiesOpen}
				onClose={() => setIsCookiesOpen(false)}
			/>
		</header>
	)
}
