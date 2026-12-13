import { useState } from 'react'
import { useCookieJarEnabled, useCookies } from '@/entities/Cookie'
import { CookieJarModal } from '@/features/CookieJar'
import { EnvironmentSwitcher } from '@/features/EnvironmentSwitch'
import { QuickSearchBar } from '@/features/SearchRequests'
import { useTranslation } from '@/shared/config'
import { Icon } from '@/shared/ui'

import cn from 'classnames'
import styles from './Header.module.css'

type Props = {
	onSearchChange?: (query: string) => void
}

export function Header({ onSearchChange }: Props) {
	const { t } = useTranslation()
	const cookies = useCookies()
	const cookieJarEnabled = useCookieJarEnabled()

	const [isCookiesOpen, setIsCookiesOpen] = useState<boolean>(false)

	return (
		<header className={styles.header}>
			<QuickSearchBar onSearchChange={onSearchChange} />

			<div className={styles.right}>
				<button
					type='button'
					className={cn(styles.cookieBtn, {
						[styles.cookieBtnDisabled]: !cookieJarEnabled,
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

			<CookieJarModal isOpen={isCookiesOpen} onClose={() => setIsCookiesOpen(false)} />
		</header>
	)
}
