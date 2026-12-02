import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useCollections } from '@/entities/collection'
import { useHistory, type HistoryEntry } from '@/entities/history'
import { HTTP_METHODS, ROUTES, useTranslation } from '@/shared/config'
import { Button, Icon, Select, type SelectOption } from '@/shared/ui'
import type { MethodFilter } from '../lib/historyHelpers'
import { HistoryDetailsModal } from './HistoryDetailsModal'
import { HistoryEntryCard } from './HistoryEntryCard'

import styles from './HistoryPage.module.css'

export function HistoryPage() {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const { entries, deleteEntry, clearHistory } = useHistory()
	const { startDraftRequest } = useCollections()

	const [search, setSearch] = useState('')
	const [methodFilter, setMethodFilter] = useState<MethodFilter>('ALL')
	const [openedEntry, setOpenedEntry] = useState<HistoryEntry | null>(null)

	const methodFilterOptions = useMemo<SelectOption<MethodFilter>[]>(
		() => [
			{ value: 'ALL', label: t.history.allMethods },
			...HTTP_METHODS.map((method) => ({ value: method, label: method })),
		],
		[t.history.allMethods],
	)

	const filteredEntries = useMemo(() => {
		const q = search.trim().toLowerCase()

		return entries.filter((entry) => {
			if (methodFilter !== 'ALL' && entry.method !== methodFilter) {
				return false
			}
			if (!q) return true

			return (
				entry.resolvedUrl.toLowerCase().includes(q) ||
				entry.requestName.toLowerCase().includes(q) ||
				String(entry.status ?? '').includes(q)
			)
		})
	}, [entries, methodFilter, search])

	const handleOpenInEditor = useCallback(
		(entry: HistoryEntry) => {
			setOpenedEntry(null)
			startDraftRequest(entry.snapshot)
			navigate(ROUTES.COLLECTIONS)
		},
		[navigate, startDraftRequest],
	)

	return (
		<section className={styles.page}>
			<div className={styles.header}>
				<div>
					<h1 className={styles.title}>{t.history.title}</h1>
					<p className={styles.subtitle}>{t.history.subtitle}</p>
				</div>

				{entries.length > 0 && (
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name='trash' size={13} />}
						onClick={clearHistory}
					>
						{t.history.clearAll}
					</Button>
				)}
			</div>

			<div className={styles.filters}>
				<label className={styles.searchWrap}>
					<Icon name='search' size={15} className={styles.searchIcon} />
					<input
						type='search'
						className={styles.searchInput}
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder={t.history.searchPlaceholder}
						aria-label={t.history.searchAria}
					/>
				</label>

				<Select
					value={methodFilter}
					options={methodFilterOptions}
					onChange={setMethodFilter}
					size='md'
					align='right'
					minMenuWidth={150}
					className={styles.methodSelect}
					aria-label={t.history.methodFilterAria}
				/>
			</div>

			{filteredEntries.length === 0 ? (
				<div className={styles.emptyCard}>
					<Icon name='clock' size={22} className={styles.emptyIcon} />
					<div className={styles.emptyTitle}>
						{entries.length === 0
							? t.history.emptyTitle
							: t.history.emptyFilteredTitle}
					</div>
					<p className={styles.emptyText}>
						{entries.length === 0
							? t.history.emptyText
							: t.history.emptyFilteredText}
					</p>
				</div>
			) : (
				<div className={styles.cards}>
					{filteredEntries.map((entry) => (
						<HistoryEntryCard
							key={entry.id}
							entry={entry}
							onOpen={setOpenedEntry}
							onDelete={deleteEntry}
						/>
					))}
				</div>
			)}

			<HistoryDetailsModal
				entry={openedEntry}
				onClose={() => setOpenedEntry(null)}
				onOpenInEditor={handleOpenInEditor}
			/>
		</section>
	)
}
