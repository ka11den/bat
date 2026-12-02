import { memo, useCallback, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { useCollections, type DiskStorageFormat } from '@/entities/collection'
import { useTranslation } from '@/shared/config'
import { Button, Checkbox, Icon } from '@/shared/ui'

import cn from 'classnames'
import styles from './SettingsModal.module.css'

export const SettingsStorageSection = memo(function SettingsStorageSection() {
	const { t, localeTag } = useTranslation()
	const {
		workspaceConfig,
		diskSyncStatus,
		updateWorkspaceConfig,
		chooseWorkspaceFolder,
		openWorkspaceFolder,
		reloadWorkspaceFromDisk,
	} = useCollections()

	const [pathDraft, setPathDraft] = useState(
		() => workspaceConfig.path || workspaceConfig.defaultPath || '',
	)
	const [localErr, setLocalErr] = useState<string | null>(null)

	const handleToggleDisk = useCallback(
		async (enabled: boolean) => {
			setLocalErr(null)
			try {
				await updateWorkspaceConfig(
					enabled,
					pathDraft.trim() || workspaceConfig.defaultPath,
					workspaceConfig.format,
				)
			} catch (err) {
				setLocalErr(err instanceof Error ? err.message : String(err))
			}
		},
		[
			pathDraft,
			updateWorkspaceConfig,
			workspaceConfig.defaultPath,
			workspaceConfig.format,
		],
	)

	const handleFormatChange = useCallback(
		async (format: DiskStorageFormat) => {
			setLocalErr(null)
			try {
				await updateWorkspaceConfig(
					workspaceConfig.enabled,
					pathDraft.trim() || workspaceConfig.defaultPath,
					format,
				)
			} catch (err) {
				setLocalErr(err instanceof Error ? err.message : String(err))
			}
		},
		[
			pathDraft,
			updateWorkspaceConfig,
			workspaceConfig.defaultPath,
			workspaceConfig.enabled,
		],
	)

	const handleSavePath = useCallback(async () => {
		setLocalErr(null)
		try {
			await updateWorkspaceConfig(
				true,
				pathDraft.trim() || workspaceConfig.defaultPath,
				workspaceConfig.format,
			)
		} catch (err) {
			setLocalErr(err instanceof Error ? err.message : String(err))
		}
	}, [
		pathDraft,
		updateWorkspaceConfig,
		workspaceConfig.defaultPath,
		workspaceConfig.format,
	])

	const handlePickFolder = useCallback(async () => {
		setLocalErr(null)
		try {
			const picked = await chooseWorkspaceFolder()
			if (picked) {
				setPathDraft(picked)
			}
		} catch (err) {
			setLocalErr(err instanceof Error ? err.message : String(err))
		}
	}, [chooseWorkspaceFolder])

	return (
		<div className={styles.diskSection}>
			<div className={styles.diskHeader}>
				<span>{t.settings.diskTitle}</span>
				{workspaceConfig.supported && workspaceConfig.enabled && (
					<span className={styles.diskBadge}>
						{diskSyncStatus.syncing
							? t.settings.diskSaving
							: diskSyncStatus.lastSyncedAt
								? `${t.settings.diskSynced} (${new Date(
										diskSyncStatus.lastSyncedAt,
									).toLocaleTimeString(localeTag)})`
								: t.settings.diskEnabled}
					</span>
				)}
			</div>

			{!workspaceConfig.supported ? (
				<p className={styles.diskHint}>{t.settings.diskDesktopHint}</p>
			) : (
				<>
					<div className={styles.diskToggleRow}>
						<Checkbox
							size='sm'
							checked={workspaceConfig.enabled}
							onCheckedChange={(checked) => void handleToggleDisk(checked)}
							aria-label={t.settings.diskToggleAria}
						/>
						<span>{t.settings.diskToggleLabel}</span>
					</div>

					<div className={styles.diskRow}>
						<input
							type='text'
							className={styles.diskInput}
							value={pathDraft}
							onChange={(e) => setPathDraft(e.target.value)}
							placeholder={
								workspaceConfig.defaultPath || t.settings.diskPathPlaceholder
							}
							aria-label={t.settings.diskPathAria}
						/>
						{isTauri() ? (
							<Button
								variant='outline'
								size='md'
								leftIcon={<Icon name='folderOpen' size={14} />}
								onClick={() => void handlePickFolder()}
							>
								{t.settings.choose}
							</Button>
						) : (
							<Button
								variant='outline'
								size='md'
								onClick={() => void handleSavePath()}
							>
								{t.common.apply}
							</Button>
						)}
					</div>

					{pathDraft.trim() !== workspaceConfig.path && isTauri() && (
						<div className={styles.diskApplyRow}>
							<Button
								variant='outline'
								size='sm'
								onClick={() => void handleSavePath()}
							>
								{t.settings.applyPath}
							</Button>
						</div>
					)}

					<div className={styles.diskBottomRow}>
						<div
							className={styles.formatSwitch}
							role='radiogroup'
							aria-label={t.settings.formatAria}
						>
							<button
								type='button'
								role='radio'
								aria-checked={workspaceConfig.format === 'json'}
								className={cn(styles.formatBtn, {
									[styles.formatBtnActive]: workspaceConfig.format === 'json',
								})}
								onClick={() => void handleFormatChange('json')}
							>
								JSON
							</button>
							<button
								type='button'
								role='radio'
								aria-checked={workspaceConfig.format === 'yaml'}
								className={cn(styles.formatBtn, {
									[styles.formatBtnActive]: workspaceConfig.format === 'yaml',
								})}
								onClick={() => void handleFormatChange('yaml')}
							>
								YAML
							</button>
						</div>

						<div className={styles.diskActions}>
							<Button
								variant='ghost'
								size='sm'
								leftIcon={<Icon name='refresh' size={13} />}
								onClick={() => void reloadWorkspaceFromDisk()}
								disabled={!workspaceConfig.enabled}
								title={t.settings.reloadTooltip}
							>
								{t.settings.reloadFromDisk}
							</Button>
							{isTauri() && (
								<Button
									variant='ghost'
									size='sm'
									leftIcon={<Icon name='externalLink' size={13} />}
									onClick={() => void openWorkspaceFolder()}
									disabled={!workspaceConfig.enabled || !workspaceConfig.path}
								>
									{t.settings.openFolder}
								</Button>
							)}
						</div>
					</div>

					{(localErr || diskSyncStatus.error) && (
						<div className={styles.diskError}>
							{localErr || diskSyncStatus.error}
						</div>
					)}
				</>
			)}
		</div>
	)
})
