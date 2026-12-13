import { formatHotkeyParts } from '@/shared/lib'
import { Icon, type IconName } from '@/shared/ui'

import cn from 'classnames'
import styles from '../SettingsModal/SettingsModal.module.css'

type Props = {
	icon: IconName
	label: string
	description: string
	binding: string
	isRecording: boolean
	isModified: boolean
	pressKeysText: string
	unboundText: string
	resetTooltip: string
	onStartRecording: () => void
	onReset: () => void
}

export function HotkeyBindingRow({
	icon,
	label,
	description,
	binding,
	isRecording,
	isModified,
	pressKeysText,
	unboundText,
	resetTooltip,
	onStartRecording,
	onReset,
}: Props) {
	const parts = formatHotkeyParts(binding)

	return (
		<div className={styles.hotkeyRow}>
			<div className={styles.hotkeyLeft}>
				<div className={styles.hotkeyHeading}>
					<Icon name={icon} size={15} className={styles.hotkeyRowIcon} />
					<span className={styles.hotkeyLabel}>{label}</span>
				</div>
				<span className={styles.hotkeyDesc}>{description}</span>
			</div>

			<div className={styles.hotkeyControls}>
				<button
					type='button'
					className={cn(styles.hotkeyResetBtn, {
						[styles.hotkeyResetBtnHidden]: !isModified,
					})}
					onClick={onReset}
					disabled={!isModified}
					tabIndex={isModified ? 0 : -1}
					title={resetTooltip}
					aria-label={`${resetTooltip}: ${label}`}
				>
					<Icon name='refresh' size={13} />
				</button>

				<button
					type='button'
					className={cn(styles.hotkeyBtn, {
						[styles.hotkeyBtnRecording]: isRecording,
					})}
					onClick={onStartRecording}
					aria-label={label}
					aria-pressed={isRecording}
				>
					{isRecording ? (
						<span className={styles.hotkeyRecordingText}>{pressKeysText}</span>
					) : parts.length > 0 ? (
						<span>{parts.join(' + ')}</span>
					) : (
						<span className={styles.hotkeyEmpty}>{unboundText}</span>
					)}
				</button>
			</div>
		</div>
	)
}
