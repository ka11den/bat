import { memo, useMemo, useState } from 'react'
import type {
	StreamConnectionStatus,
	StreamLogItem,
} from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { tryFormatJson } from '@/shared/lib'
import { Button, Icon, Modal } from '@/shared/ui'

import cn from 'classnames'
import styles from './StreamViewer.module.css'

export interface StreamViewerProps {
	protocol: 'WS' | 'SSE'
	status: StreamConnectionStatus
	error: string | null
	items: StreamLogItem[]
	onClear: () => void
}

type DirectionFilter = 'all' | 'in' | 'out'

function formatTime(ts: number, localeTag: string): string {
	return new Date(ts).toLocaleTimeString(localeTag, {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	})
}

function formatMessageData(raw: string): string {
	const check = tryFormatJson(raw)
	if (
		check.valid &&
		(raw.trimStart().startsWith('{') || raw.trimStart().startsWith('['))
	) {
		return check.formatted
	}
	return raw
}

export const StreamViewer = memo(function StreamViewer({
	protocol,
	status,
	error,
	items,
	onClear,
}: StreamViewerProps) {
	const { t, localeTag } = useTranslation()
	const [filter, setFilter] = useState<DirectionFilter>('all')
	const [isFullscreenOpen, setIsFullscreenOpen] = useState(false)

	const statusLabels: Record<StreamConnectionStatus, string> = {
		disconnected: t.responseViewer.statusDisconnected,
		connecting: t.responseViewer.statusConnecting,
		connected: t.responseViewer.statusConnected,
		error: t.responseViewer.statusError,
	}

	const visibleItems = useMemo(() => {
		if (filter === 'all') return items
		return items.filter((item) => item.direction === filter)
	}, [filter, items])

	const renderCard = (inModal: boolean) => (
		<article
			className={cn(styles.card, {
				[styles.cardFullscreen]: inModal,
			})}
		>
			<div className={styles.headerBar}>
				<div className={styles.tabs}>
					<span className={styles.sectionLabel}>
						{protocol === 'WS'
							? t.responseViewer.streamMessages
							: t.responseViewer.streamEventsSse}
					</span>

					{protocol === 'WS' && (
						<>
							<button
								type='button'
								className={cn(styles.tabBtn, {
									[styles.tabActive]: filter === 'all',
								})}
								onClick={() => setFilter('all')}
							>
								{t.responseViewer.dirAll}
							</button>
							<button
								type='button'
								className={cn(styles.tabBtn, {
									[styles.tabActive]: filter === 'in',
								})}
								onClick={() => setFilter('in')}
							>
								{t.responseViewer.dirIn}
							</button>
							<button
								type='button'
								className={cn(styles.tabBtn, {
									[styles.tabActive]: filter === 'out',
								})}
								onClick={() => setFilter('out')}
							>
								{t.responseViewer.dirOut}
							</button>
						</>
					)}
				</div>

				<div className={styles.meta}>
					<span className={cn(styles.statusBadge, styles[status])}>
						<span className={styles.statusDot} aria-hidden='true' />
						{statusLabels[status]}
					</span>
					<span className={styles.metaItem}>{items.length}</span>
					{items.length > 0 && (
						<Button
							variant='ghost'
							size='sm'
							leftIcon={<Icon name='trash' size={13} />}
							onClick={onClear}
						>
							{t.common.clear}
						</Button>
					)}
				</div>
			</div>

			{error && (
				<div className={styles.errorBanner}>
					<Icon name='alertCircle' size={15} />
					<span>{error}</span>
				</div>
			)}

			<div className={styles.streamBodyBox}>
				{!inModal && (
					<button
						type='button'
						className={styles.fullscreenBtn}
						onClick={() => setIsFullscreenOpen(true)}
						title={t.responseViewer.openFullscreen}
						aria-label={t.responseViewer.openFullscreen}
					>
						<Icon name='maximize' size={15} />
					</button>
				)}

				{visibleItems.length === 0 ? (
					<div className={styles.stateBox}>
						<Icon name='zap' size={20} className={styles.emptyIcon} />
						<div className={styles.stateTitle}>
							{protocol === 'WS'
								? t.responseViewer.streamMessages
								: t.responseViewer.streamEventsSse}
						</div>
						<p className={styles.stateHint}>{t.responseViewer.emptyStream}</p>
					</div>
				) : (
					<div className={styles.logList}>
						{visibleItems.map((item) => {
							const dirLabel =
								item.direction === 'in'
									? `← ${t.responseViewer.dirIn}`
									: item.direction === 'out'
										? `→ ${t.responseViewer.dirOut}`
										: item.direction === 'error'
											? t.common.error
											: 'System'
							const dirClass =
								item.direction === 'in'
									? styles.dirIn
									: item.direction === 'out'
										? styles.dirOut
										: item.direction === 'error'
											? styles.dirError
											: styles.dirSystem

							return (
								<div key={item.id} className={styles.logRow}>
									<div className={styles.logMeta}>
										<div className={styles.logMetaLeft}>
											<span className={cn(styles.dirBadge, dirClass)}>
												{dirLabel}
											</span>
											{item.eventName && (
												<span className={styles.eventTag}>{item.eventName}</span>
											)}
											{item.eventId && (
												<span className={styles.eventTag}>
													id: {item.eventId}
												</span>
											)}
										</div>
										<span className={styles.timestamp}>
											{formatTime(item.timestamp, localeTag)}
										</span>
									</div>
									<pre className={styles.logBody}>
										{formatMessageData(item.data)}
									</pre>
								</div>
							)
						})}
					</div>
				)}
			</div>
		</article>
	)

	return (
		<>
			{renderCard(false)}

			{isFullscreenOpen && (
				<Modal
					isOpen
					size='full'
					title={
						protocol === 'WS'
							? t.responseViewer.fullscreenWs
							: t.responseViewer.fullscreenSse
					}
					onClose={() => setIsFullscreenOpen(false)}
				>
					{renderCard(true)}
				</Modal>
			)}
		</>
	)
})
