import { type CollectionFolder, useOpenRequest } from '@/entities/Collection'
import { MethodBadge } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { formatBytes } from '@/shared/lib'
import { Button, Checkbox, Icon, Modal, Select } from '@/shared/ui'
import { useRequestTests } from '../../model/useRequestTests'

import cn from 'classnames'
import styles from './RequestTestingModal.module.css'

type Props = {
	folder: CollectionFolder
	onClose: () => void
}

export function RequestTestingModal({ folder, onClose }: Props) {
	const { t, language } = useTranslation()
	const openRequest = useOpenRequest()
	const {
		iterations,
		delayMs,
		requests,
		selectedIds,
		expectedStatus,
		setExpectedStatus,
		maxLatencyDraft,
		setMaxLatencyDraft,
		iterationsDraft,
		setIterationsDraft,
		delayDraft,
		setDelayDraft,
		running,
		results,
		cancel,
		statusOptions,
		selectedSet,
		selectedRequests,
		toggleSelectAll,
		toggleRequest,
		handleRun,
		totalPlanned,
		passedCount,
		failedCount,
		avgLatency,
		progressPct,
	} = useRequestTests(folder)

	return (
		<Modal
			isOpen
			size='lg'
			title={`${t.testing.title}: ${folder.name}`}
			onClose={() => {
				cancel()
				onClose()
			}}
		>
			<div className={styles.root}>
				<div className={styles.controlsGrid}>
					<div className={styles.controlField}>
						<span className={styles.controlLabel}>{t.testing.expectedStatus}</span>
						<Select
							aria-label={t.testing.expectedStatus}
							triggerClassName={styles.statusTrigger}
							size='md'
							fullWidth
							disabled={running}
							value={expectedStatus}
							options={statusOptions}
							onChange={setExpectedStatus}
						/>
					</div>

					<label className={styles.controlField}>
						<span className={styles.controlLabel}>{t.testing.maxLatencyMs}</span>
						<input
							type='number'
							min={50}
							step={100}
							className={styles.controlInput}
							value={maxLatencyDraft}
							disabled={running}
							placeholder={t.testing.noLimit}
							onChange={(e) => setMaxLatencyDraft(e.target.value)}
						/>
					</label>

					<label className={styles.controlField}>
						<span className={styles.controlLabel}>{t.testing.iterations}</span>
						<input
							type='number'
							min={1}
							max={50}
							className={styles.controlInput}
							value={iterationsDraft}
							disabled={running}
							onChange={(e) => setIterationsDraft(e.target.value)}
							onBlur={() => setIterationsDraft(String(iterations))}
						/>
					</label>

					<label className={styles.controlField}>
						<span className={styles.controlLabel}>{t.testing.delayMs}</span>
						<input
							type='number'
							min={0}
							max={10000}
							step={50}
							className={styles.controlInput}
							value={delayDraft}
							disabled={running}
							onChange={(e) => setDelayDraft(e.target.value)}
							onBlur={() => setDelayDraft(String(delayMs))}
						/>
					</label>

					<Button
						className={styles.runButton}
						variant={running ? 'outline' : 'primary'}
						size='sm'
						leftIcon={<Icon name={running ? 'x' : 'zap'} size={14} />}
						disabled={!running && selectedRequests.length === 0}
						onClick={running ? cancel : handleRun}
					>
						{running ? t.testing.stop : t.testing.start}
					</Button>
				</div>

				{requests.length === 0 ? (
					<div className={styles.emptyState}>{t.testing.emptyRequests}</div>
				) : (
					<div className={styles.selectorBox}>
						<div className={styles.selectorHeader}>
							<Checkbox
								size='sm'
								disabled={running}
								checked={selectedIds.length > 0 && selectedIds.length === requests.length}
								indeterminate={
									selectedIds.length > 0 && selectedIds.length < requests.length
								}
								onCheckedChange={toggleSelectAll}
								label={t.testing.selectAll}
							/>
							<span className={styles.selectorCount}>
								{selectedRequests.length}/{requests.length}
							</span>
						</div>

						<div className={styles.selectorList}>
							{requests.map((req) => {
								const isSelected = selectedSet.has(req.id)
								return (
									<button
										key={req.id}
										type='button'
										disabled={running}
										aria-pressed={isSelected}
										className={cn(styles.requestChip, {
											[styles.requestChipSelected]: isSelected,
										})}
										onClick={() => toggleRequest(req.id)}
									>
										<MethodBadge method={req.method} />
										<span className={styles.requestChipName}>{req.name}</span>
									</button>
								)
							})}
						</div>
					</div>
				)}

				{results.length > 0 && (
					<div className={styles.summaryWrap}>
						<div className={styles.summaryGrid}>
							<div className={styles.summaryCard}>
								<span className={styles.summaryLabel}>{t.testing.totalRuns}</span>
								<span className={styles.summaryValue}>
									{results.length} / {totalPlanned}
								</span>
							</div>
							<div className={styles.summaryCard}>
								<span className={styles.summaryLabel}>{t.testing.passed}</span>
								<span className={cn(styles.summaryValue, styles.summaryPass)}>
									{passedCount}
								</span>
							</div>
							<div className={styles.summaryCard}>
								<span className={styles.summaryLabel}>{t.testing.failed}</span>
								<span
									className={cn(styles.summaryValue, {
										[styles.summaryFail]: failedCount > 0,
									})}
								>
									{failedCount}
								</span>
							</div>
							<div className={styles.summaryCard}>
								<span className={styles.summaryLabel}>{t.testing.avgLatency}</span>
								<span className={styles.summaryValue}>
									{avgLatency} {t.responseViewer.msUnit}
								</span>
							</div>
						</div>

						<progress
							aria-label={t.testing.totalRuns}
							className={cn(styles.progressTrack, {
								[styles.progressFailed]: failedCount > 0,
							})}
							max={100}
							value={progressPct}
						/>
					</div>
				)}

				<div className={styles.resultsBox}>
					{results.length === 0
						? requests.length > 0 && (
								<div className={styles.emptyState}>{t.testing.emptyResults}</div>
							)
						: results.map((item) => (
								<button
									key={item.id}
									type='button'
									className={styles.resultRow}
									onClick={() => {
										openRequest(item.request)
										onClose()
									}}
								>
									<div className={styles.resultLeft}>
										<span className={item.passed ? styles.passPill : styles.failPill}>
											{item.passed ? t.testing.passBadge : t.testing.failBadge}
										</span>
										<MethodBadge method={item.request.method} />
										<div className={styles.resultInfo}>
											<div className={styles.resultTitleRow}>
												<span className={styles.resultName}>{item.request.name}</span>
												{iterations > 1 && (
													<span className={styles.resultIter}>#{item.iteration}</span>
												)}
											</div>
											{item.failureReason && (
												<span className={styles.resultReason}>{item.failureReason}</span>
											)}
										</div>
									</div>

									<div className={styles.resultRight}>
										{item.sizeBytes > 0 && (
											<span className={styles.resultMeta}>
												{formatBytes(item.sizeBytes, language)}
											</span>
										)}
										<span className={styles.resultMeta}>
											{item.durationMs} {t.responseViewer.msUnit}
										</span>
										<span
											className={cn(styles.statusPill, {
												[styles.statusOk]:
													item.status === 0 ||
													(item.status !== null &&
														item.status >= 200 &&
														item.status < 300),
												[styles.statusWarn]:
													item.status !== null &&
													item.status !== 0 &&
													(item.status < 200 || item.status >= 300) &&
													item.status < 500,
												[styles.statusErr]: item.status === null || item.status >= 500,
											})}
										>
											{item.status !== null
												? `${item.status} ${item.statusText}`
												: item.statusText}
										</span>
									</div>
								</button>
							))}
				</div>
			</div>
		</Modal>
	)
}
