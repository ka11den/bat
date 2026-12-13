import { useEffect, useState } from 'react'
import {
	useHotkeys,
	useResetAllHotkeys,
	useResetHotkey,
	useSetHotkey,
	useTranslation,
} from '@/shared/config'
import {
	DEFAULT_HOTKEYS,
	eventToHotkey,
	findHotkeyConflict,
	HOTKEY_ACTION_ORDER,
	type HotkeyActionId,
	normalizeEventKey,
	notify,
} from '@/shared/lib'
import { Button, Icon, type IconName } from '@/shared/ui'
import { HotkeyBindingRow } from './HotkeyBindingRow'

import styles from '../SettingsModal/SettingsModal.module.css'

const HOTKEY_ACTION_ICONS: Record<HotkeyActionId, IconName> = {
	sendRequest: 'send',
	saveRequest: 'save',
	commandPalette: 'zap',
	searchResponse: 'search',
	newRequest: 'filePlus',
	toggleSidebar: 'panelLeftClose',
}

export function SettingsHotkeysSection() {
	const { t } = useTranslation()
	const hotkeys = useHotkeys()
	const setHotkey = useSetHotkey()
	const resetHotkey = useResetHotkey()
	const resetAllHotkeys = useResetAllHotkeys()

	const [recordingId, setRecordingId] = useState<HotkeyActionId | null>(null)

	const isAnyModified = HOTKEY_ACTION_ORDER.some(
		(id) => hotkeys[id] !== DEFAULT_HOTKEYS[id],
	)

	useEffect(() => {
		if (!recordingId) return

		const handleKeyDown = (event: KeyboardEvent) => {
			event.preventDefault()
			event.stopPropagation()

			if (
				event.key === 'Escape' &&
				!event.ctrlKey &&
				!event.metaKey &&
				!event.altKey &&
				!event.shiftKey
			) {
				setRecordingId(null)
				return
			}

			if (
				(event.key === 'Backspace' || event.key === 'Delete') &&
				!event.ctrlKey &&
				!event.metaKey &&
				!event.altKey &&
				!event.shiftKey
			) {
				setHotkey(recordingId, '')
				setRecordingId(null)

				notify.info(t.toast.hotkeyCleared)

				return
			}

			const normalizedKey = normalizeEventKey(event.code, event.key)

			if (!normalizedKey) return

			const combo = eventToHotkey(event)

			if (!combo) {
				notify.error(t.settings.hotkeyNeedModifier, { id: 'hotkey-error' })

				return
			}

			const conflictId = findHotkeyConflict(hotkeys, recordingId, combo)

			if (conflictId) {
				const conflictLabel = t.settings.hotkeyActions[conflictId].label

				notify.error(`${t.settings.hotkeyConflictPrefix} ${conflictLabel}`, {
					id: 'hotkey-error',
				})

				return
			}

			setHotkey(recordingId, combo)
			setRecordingId(null)

			notify.success(t.toast.hotkeyUpdated)
		}

		window.addEventListener('keydown', handleKeyDown, true)

		return () => window.removeEventListener('keydown', handleKeyDown, true)
	}, [
		hotkeys,
		recordingId,
		setHotkey,
		t.settings.hotkeyActions,
		t.settings.hotkeyConflictPrefix,
		t.settings.hotkeyNeedModifier,
		t.toast.hotkeyCleared,
		t.toast.hotkeyUpdated,
	])

	return (
		<div className={styles.tabStack}>
			<section className={styles.card}>
				<div className={styles.cardHeader}>
					<span className={styles.cardTitle}>{t.settings.hotkeysTitle}</span>
					<Button
						variant='ghost'
						size='sm'
						leftIcon={<Icon name='refresh' size={12} />}
						disabled={!isAnyModified}
						onClick={() => {
							resetAllHotkeys()
							setRecordingId(null)
							notify.success(t.toast.hotkeysReset)
						}}
					>
						{t.settings.resetDefaults}
					</Button>
				</div>

				<p className={styles.cardHint}>{t.settings.hotkeysHint}</p>

				<div className={styles.hotkeyList}>
					{HOTKEY_ACTION_ORDER.map((id) => {
						const actionMeta = t.settings.hotkeyActions[id]
						return (
							<HotkeyBindingRow
								key={id}
								icon={HOTKEY_ACTION_ICONS[id]}
								label={actionMeta.label}
								description={actionMeta.description}
								binding={hotkeys[id]}
								isRecording={recordingId === id}
								isModified={hotkeys[id] !== DEFAULT_HOTKEYS[id]}
								pressKeysText={t.settings.hotkeyPressKeys}
								unboundText={t.settings.hotkeyUnbound}
								resetTooltip={t.settings.hotkeyResetItem}
								onStartRecording={() => {
									setRecordingId((prev) => (prev === id ? null : id))
								}}
								onReset={() => {
									resetHotkey(id)
									if (recordingId === id) {
										setRecordingId(null)
									}
									notify.success(t.toast.hotkeysReset)
								}}
							/>
						)
					})}
				</div>
			</section>
		</div>
	)
}
