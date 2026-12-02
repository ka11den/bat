import { memo } from 'react'
import type { HistoryEntry } from '@/entities/history'
import { MethodBadge } from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { formatBytes } from '@/shared/lib'
import { Icon } from '@/shared/ui'
import { formatHistoryTime, getStatusTone } from '../lib/historyHelpers'

import cn from 'classnames'
import styles from './HistoryPage.module.css'

interface HistoryEntryCardProps {
	entry: HistoryEntry
	onOpen: (entry: HistoryEntry) => void
	onDelete: (id: string) => void
}

export const HistoryEntryCard = memo(function HistoryEntryCard({
	entry,
	onOpen,
	onDelete,
}: HistoryEntryCardProps) {
	const { t, language, localeTag } = useTranslation()

	return (
		<div className={styles.card}>
			<button
				type='button'
				className={styles.cardMain}
				onClick={() => onOpen(entry)}
			>
				<div className={styles.cardLeft}>
					<MethodBadge method={entry.method} />

					<div className={styles.cardText}>
						<span className={styles.cardName}>{entry.requestName}</span>
						<span className={styles.cardUrl}>{entry.resolvedUrl}</span>
					</div>
				</div>

				<div className={styles.cardRight}>
					{entry.durationMs !== null && (
						<span className={styles.metaText}>
							{entry.durationMs} {t.responseViewer.msUnit}
						</span>
					)}
					{entry.sizeBytes !== null && (
						<span className={styles.metaText}>
							{formatBytes(entry.sizeBytes, language)}
						</span>
					)}
					<span className={styles.metaText}>
						{formatHistoryTime(entry.timestamp, localeTag)}
					</span>
					<span
						className={cn(
							styles.statusBadge,
							getStatusTone(entry.status, entry.statusText),
						)}
					>
						{entry.status ?? 'ERR'}
					</span>
				</div>
			</button>

			<button
				type='button'
				className={styles.deleteBtn}
				onClick={() => onDelete(entry.id)}
				title={t.history.deleteEntry}
				aria-label={t.history.deleteEntry}
			>
				<Icon name='trash' size={14} />
			</button>
		</div>
	)
})
