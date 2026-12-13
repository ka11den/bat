import { useState } from 'react'
import { isDesktop } from '@/shared/api'
import { useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { Button, Checkbox, Icon } from '@/shared/ui'
import type { DiskStorageFormat } from '../../api/diskStorage'
import {
	chooseWorkspaceFolder,
	openWorkspaceFolder,
	reloadWorkspaceFromDisk,
	updateWorkspaceConfig,
	useWorkspaceStore,
} from '../../model/workspace.store'

import cn from 'classnames'
import styles from '../SettingsModal/SettingsModal.module.css'

export function SettingsStorageSection() {
	const { t, localeTag } = useTranslation()
	const workspaceConfig = useWorkspaceStore((s) => s.config)
	const diskSyncStatus = useWorkspaceStore((s) => s.status)
	const [pathDraft, setPathDraft] = useState(
		() => workspaceConfig.path || workspaceConfig.defaultPath || '',
	)

	const path = pathDraft.trim() || workspaceConfig.defaultPath
	const handleToggleDisk = (enabled: boolean) =>
		updateWorkspaceConfig(enabled, path, workspaceConfig.format)
	const handleFormatChange = (format: DiskStorageFormat) =>
		updateWorkspaceConfig(workspaceConfig.enabled, path, format)
	const handleSavePath = () => handleToggleDisk(true)
	const handlePickFolder = async () => {
		try {
			const picked = await chooseWorkspaceFolder()

			if (picked) setPathDraft(picked)
		} catch (error) {
			notify.error(error)
		}
	}
	const handleOpenFolder = () =>
		openWorkspaceFolder().catch((error) => notify.error(error))

	return (
		<div className={styles.tabStack}>
			<section className={styles.card}>
				<div className={styles.cardHeader}>
					<span className={styles.cardTitle}>{t.settings.diskTitle}</span>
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
					<p className={styles.cardHint}>{t.settings.diskDesktopHint}</p>
				) : (
					<>
						<div className={styles.diskToggleRow}>
							<Checkbox
								size='sm'
								checked={workspaceConfig.enabled}
								onCheckedChange={(checked) => void handleToggleDisk(checked)}
								label={t.settings.diskToggleLabel}
								aria-label={t.settings.diskToggleAria}
							/>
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
							{isDesktop() ? (
								<Button
									variant='outline'
									size='md'
									leftIcon={<Icon name='folderOpen' size={14} />}
									onClick={() => void handlePickFolder()}
								>
									{t.settings.choose}
								</Button>
							) : (
								<Button variant='outline' size='md' onClick={() => void handleSavePath()}>
									{t.common.apply}
								</Button>
							)}
						</div>

						{pathDraft.trim() !== workspaceConfig.path && isDesktop() && (
							<div className={styles.diskApplyRow}>
								<Button variant='outline' size='sm' onClick={() => void handleSavePath()}>
									{t.settings.applyPath}
								</Button>
							</div>
						)}

						<div className={styles.diskBottomRow}>
							<fieldset
								className={styles.formatSwitch}
								aria-label={t.settings.formatAria}
							>
								<button
									type='button'
									aria-pressed={workspaceConfig.format === 'json'}
									className={cn(styles.formatBtn, {
										[styles.formatBtnActive]: workspaceConfig.format === 'json',
									})}
									onClick={() => void handleFormatChange('json')}
								>
									JSON
								</button>
								<button
									type='button'
									aria-pressed={workspaceConfig.format === 'yaml'}
									className={cn(styles.formatBtn, {
										[styles.formatBtnActive]: workspaceConfig.format === 'yaml',
									})}
									onClick={() => void handleFormatChange('yaml')}
								>
									YAML
								</button>
							</fieldset>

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
								{isDesktop() && (
									<Button
										variant='ghost'
										size='sm'
										leftIcon={<Icon name='externalLink' size={13} />}
										onClick={() => void handleOpenFolder()}
										disabled={!workspaceConfig.enabled || !workspaceConfig.path}
									>
										{t.settings.openFolder}
									</Button>
								)}
							</div>
						</div>
					</>
				)}
			</section>
		</div>
	)
}
