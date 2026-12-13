import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from '../Icon/Icon'
import { setLayoutVariables } from '../layoutVariables'

import cn from 'classnames'
import styles from './ContextMenu.module.css'

export type ContextMenuItem = {
	id: string
	label: string
	icon?: IconName
	danger?: boolean
	disabled?: boolean
	dividerBefore?: boolean
	onSelect: () => void
}

type Props = {
	isOpen: boolean
	x: number
	y: number
	items: ContextMenuItem[]
	onClose: () => void
}

const VIEWPORT_PADDING = 8

export function ContextMenu({ isOpen, x, y, items, onClose }: Props) {
	const menuRef = useRef<HTMLDivElement | null>(null)

	useLayoutEffect(() => {
		if (!isOpen || !items.length) return
		const menu = menuRef.current
		if (!menu) return
		const rect = menu.getBoundingClientRect()
		const maxLeft = window.innerWidth - rect.width - VIEWPORT_PADDING
		const maxTop = window.innerHeight - rect.height - VIEWPORT_PADDING
		setLayoutVariables(menu, {
			'--menu-x': Math.max(VIEWPORT_PADDING, Math.min(x, maxLeft)),
			'--menu-y': Math.max(VIEWPORT_PADDING, Math.min(y, maxTop)),
		})
	}, [isOpen, x, y, items.length])

	useEffect(() => {
		if (!isOpen) return

		const handlePointerDown = (event: PointerEvent) => {
			if (menuRef.current?.contains(event.target as Node)) return
			onClose()
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault()
				event.stopPropagation()
				onClose()
			}
		}

		const handleClose = () => onClose()

		document.addEventListener('pointerdown', handlePointerDown)
		window.addEventListener('keydown', handleKeyDown, true)
		window.addEventListener('resize', handleClose)
		window.addEventListener('scroll', handleClose, true)
		window.addEventListener('blur', handleClose)

		return () => {
			document.removeEventListener('pointerdown', handlePointerDown)
			window.removeEventListener('keydown', handleKeyDown, true)
			window.removeEventListener('resize', handleClose)
			window.removeEventListener('scroll', handleClose, true)
			window.removeEventListener('blur', handleClose)
		}
	}, [isOpen, onClose])

	if (!isOpen || items.length === 0) {
		return null
	}

	return createPortal(
		<div
			ref={menuRef}
			role='menu'
			className={styles.menu}
			onContextMenu={(event) => event.preventDefault()}
		>
			{items.map((item) => (
				<div key={item.id}>
					{item.dividerBefore && <hr className={styles.divider} />}
					<button
						type='button'
						role='menuitem'
						disabled={item.disabled}
						className={cn(styles.item, {
							[styles.danger]: item.danger,
						})}
						onClick={() => {
							if (item.disabled) return
							item.onSelect()
							onClose()
						}}
					>
						{item.icon && <Icon name={item.icon} size={14} className={styles.icon} />}
						<span>{item.label}</span>
					</button>
				</div>
			))}
		</div>,
		document.body,
	)
}
