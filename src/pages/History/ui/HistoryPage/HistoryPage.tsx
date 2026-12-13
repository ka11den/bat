import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useStartDraftRequest } from '@/entities/Collection'
import {
	type HistoryEntry,
	useClearHistory,
	useDeleteHistoryEntry,
	useHistoryEntries,
} from '@/entities/History'
import { HTTP_METHODS } from '@/entities/Request'
import { ROUTES, useHotkey, useTranslation } from '@/shared/config'
import { matchesHotkey, notify } from '@/shared/lib'
import { Button, Icon, Select, type SelectOption } from '@/shared/ui'
import type { MethodFilter } from '../../lib/historyHelpers'
import { HistoryDetailsModal } from '../HistoryDetailsModal/HistoryDetailsModal'
import { HistoryEntryCard } from '../HistoryEntryCard/HistoryEntryCard'

import styles from './HistoryPage.module.css'

export function HistoryPage() {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const entries = useHistoryEntries()
	const deleteEntry = useDeleteHistoryEntry()
	const clearHistory = useClearHistory()
	const startDraftRequest = useStartDraftRequest()

	const searchHotkey = useHotkey('searchResponse')
	const searchInputRef = useRef<HTMLInputElement | null>(null)
	const [search, setSearch] = useState('')
	const [methodFilter, setMethodFilter] = useState<MethodFilter>('ALL')
	const [openedEntry, setOpenedEntry] = useState<HistoryEntry | null>(null)

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (document.querySelector('[role="dialog"]')) return

			if (matchesHotkey(event, searchHotkey)) {
				event.preventDefault()
				event.stopPropagation()
				searchInputRef.current?.focus()
				searchInputRef.current?.select()
			}
		}

		window.addEventListener('keydown', onKeyDown, true)

		return () => window.removeEventListener('keydown', onKeyDown, true)
	}, [searchHotkey])

	const handleDeleteEntry = useCallback(
		(id: string) => {
			deleteEntry(id)
			notify.success(t.toast.historyDeleted)
		},
		[deleteEntry, t.toast.historyDeleted],
	)

	const handleClearHistory = useCallback(() => {
		clearHistory()
		notify.success(t.toast.historyCleared)
	}, [clearHistory, t.toast.historyCleared])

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
						onClick={handleClearHistory}
					>
						{t.history.clearAll}
					</Button>
				)}
			</div>

			<div className={styles.filters}>
				<label className={styles.searchWrap}>
					<Icon name='search' size={15} className={styles.searchIcon} />
					<input
						ref={searchInputRef}
						type='search'
						className={styles.searchInput}
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder={t.history.searchPlaceholder}
						aria-label={t.history.searchAria}
					/>
					{search && (
						<button
							type='button'
							className={styles.clearSearchBtn}
							onClick={() => {
								setSearch('')
								searchInputRef.current?.focus()
							}}
							title={t.common.clear}
							aria-label={t.common.clear}
						>
							<Icon name='x' size={13} />
						</button>
					)}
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
						{entries.length === 0 ? t.history.emptyTitle : t.history.emptyFilteredTitle}
					</div>
					<p className={styles.emptyText}>
						{entries.length === 0 ? t.history.emptyText : t.history.emptyFilteredText}
					</p>
				</div>
			) : (
				<div className={styles.cards}>
					{filteredEntries.map((entry) => (
						<HistoryEntryCard
							key={entry.id}
							entry={entry}
							onOpen={setOpenedEntry}
							onDelete={handleDeleteEntry}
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
