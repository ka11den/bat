import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react'
import { useTranslation } from '@/shared/config'
import { Icon } from '../Icon/Icon'

import cn from 'classnames'
import styles from './Modal.module.css'

type Props = {
	isOpen: boolean
	title: string
	size?: 'xs' | 'sm' | 'md' | 'lg' | 'full'
	hideHeader?: boolean
	onClose: () => void
	children: ReactNode
}

export function Modal({
	isOpen,
	title,
	size = 'sm',
	hideHeader = false,
	onClose,
	children,
}: Props) {
	const { t } = useTranslation()

	const dialogRef = useRef<HTMLDivElement>(null)
	const close = useEffectEvent(onClose)

	useEffect(() => {
		if (!isOpen) return

		const dialog = dialogRef.current
		const previous = document.activeElement
		const focusTarget = dialog?.querySelector<HTMLElement>(
			'[data-initial-focus="true"]:not(:disabled)',
		)
		;(focusTarget ?? dialog)?.focus()

		return () => {
			if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
		}
	}, [isOpen])

	useEffect(() => {
		if (!isOpen) return

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented || (event.key !== 'Escape' && event.key !== 'Tab'))
				return
			const dialog = dialogRef.current
			const dialogs = document.querySelectorAll('[role="dialog"]')
			if (!dialog || dialogs[dialogs.length - 1] !== dialog) return

			if (event.key === 'Escape') {
				event.preventDefault()
				close()
				return
			}

			const controls = Array.from(
				dialog.querySelectorAll<HTMLElement>(
					'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]',
				),
			).filter(
				(element) =>
					element.tabIndex >= 0 &&
					!element.matches(':disabled') &&
					!element.closest('[inert]') &&
					element.getClientRects().length > 0 &&
					getComputedStyle(element).visibility === 'visible',
			)
			const first = controls[0] ?? dialog
			const last = controls[controls.length - 1] ?? dialog
			const active = document.activeElement
			if (
				active === dialog ||
				!dialog.contains(active) ||
				active === (event.shiftKey ? first : last)
			) {
				event.preventDefault()
				;(event.shiftKey ? last : first).focus()
			}
		}

		window.addEventListener('keydown', handleKeyDown)

		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [isOpen])

	if (!isOpen) return null

	return (
		<div className={styles.backdrop}>
			<button
				type='button'
				className={styles.dismiss}
				tabIndex={-1}
				aria-label={t.common.close}
				onClick={onClose}
			/>
			<div
				className={cn(styles.dialog, styles[size], {
					[styles.noHeader]: hideHeader,
				})}
				ref={dialogRef}
				tabIndex={-1}
				role='dialog'
				aria-modal='true'
				aria-label={title}
			>
				{!hideHeader && (
					<div className={styles.header}>
						<h2 className={styles.title}>{title}</h2>
						<button
							type='button'
							className={styles.closeBtn}
							onClick={onClose}
							aria-label={t.common.close}
						>
							<Icon name='x' size={16} />
						</button>
					</div>
				)}
				<div className={styles.body}>{children}</div>
			</div>
		</div>
	)
}
