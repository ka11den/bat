import { useEffect, type ReactNode } from 'react'
import { useTranslation } from '@/shared/config'
import { Icon } from '../Icon/Icon'

import cn from 'classnames'
import styles from './Modal.module.css'

export interface ModalProps {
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
}: ModalProps) {
	const { t } = useTranslation()

	useEffect(() => {
		if (!isOpen) return

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				onClose()
			}
		}

		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [isOpen, onClose])

	if (!isOpen) {
		return null
	}

	return (
		<div
			className={styles.backdrop}
			onClick={(event) => {
				if (event.target === event.currentTarget) {
					onClose()
				}
			}}
		>
			<div
				className={cn(styles.dialog, styles[size], {
					[styles.noHeader]: hideHeader,
				})}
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
