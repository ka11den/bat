import { useState } from 'react'
import { useTranslation } from '@/shared/config'
import { Icon } from '@/shared/ui'

import styles from './QuickSearchBar.module.css'

export interface QuickSearchBarProps {
	onSearchChange?: (query: string) => void
}

export function QuickSearchBar({ onSearchChange }: QuickSearchBarProps) {
	const { t } = useTranslation()
	const [query, setQuery] = useState<string>('')

	return (
		<label className={styles.wrapper}>
			<Icon name='search' size={15} className={styles.icon} />
			<input
				type='search'
				value={query}
				onChange={(e) => {
					setQuery(e.target.value)
					onSearchChange?.(e.target.value)
				}}
				placeholder={t.header.searchPlaceholder}
				className={styles.input}
				aria-label={t.header.searchAria}
			/>
		</label>
	)
}
