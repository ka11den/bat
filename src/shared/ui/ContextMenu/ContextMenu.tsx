import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from '../Icon/Icon'

import cn from 'classnames'
import styles from './ContextMenu.module.css'

export interface ContextMenuItem {
	id: string
	label: string
	icon?: IconName
	danger?: boolean
	disabled?: boolean
	dividerBefore?: boolean
	onSelect: () => void
}

export interface ContextMenuProps {
	isOpen: boolean
	x: number
	y: number
	items: ContextMenuItem[]
	onClose: () => void
}

const VIEWPORT_PADDING = 8

export function ContextMenu({
	isOpen,
	x,
	y,
	items,
	onClose,
}: ContextMenuProps) {
	const menuRef = useRef<HTMLDivElement | null>(null)
	const [coords, setCoords] = useState({ left: x, top: y })

	useLayoutEffect(() => {
		if (!isOpen) return
		const menu = menuRef.current
		if (!menu) {
			setCoords({ left: x, top: y })
			return
		}
		const rect = menu.getBoundingClientRect()
		const maxLeft = window.innerWidth - rect.width - VIEWPORT_PADDING
		const maxTop = window.innerHeight - rect.height - VIEWPORT_PADDING
		setCoords({
			left: Math.max(VIEWPORT_PADDING, Math.min(x, maxLeft)),
			top: Math.max(VIEWPORT_PADDING, Math.min(y, maxTop)),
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
			style={{ left: coords.left, top: coords.top }}
			onContextMenu={(event) => event.preventDefault()}
		>
			{items.map((item) => (
				<div key={item.id}>
					{item.dividerBefore && (
						<div className={styles.divider} role='separator' />
					)}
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
						{item.icon && (
							<Icon name={item.icon} size={14} className={styles.icon} />
						)}
						<span>{item.label}</span>
					</button>
				</div>
			))}
		</div>,
		document.body,
	)
}
