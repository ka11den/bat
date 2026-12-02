import {
	memo,
	type FormEvent,
	type MouseEvent,
	type PointerEvent as ReactPointerEvent,
} from 'react'
import type { CollectionRequest } from '@/entities/collection'
import { MethodBadge } from '@/entities/request'
import { useTranslation } from '@/shared/config'

import cn from 'classnames'
import styles from './CollectionTree.module.css'

export interface TreeRequestRowProps {
	request: CollectionRequest
	isCollapsed: boolean
	paddingLeft: number
	isActive: boolean
	isEditing: boolean
	editingValue: string
	isContextOpen: boolean
	isDragging: boolean
	dropPosition: 'before' | 'after' | 'inside' | null
	onEditingChange: (value: string) => void
	onEditingCommit: () => void
	onEditingCancel: () => void
	onOpenRequest: (request: CollectionRequest) => void
	onRequestContextMenu: (
		event: MouseEvent<HTMLElement>,
		request: CollectionRequest,
	) => void
	onStartDrag: (
		event: ReactPointerEvent<HTMLElement>,
		kind: 'folder' | 'request',
		id: string,
		label: string,
	) => void
}

export const TreeRequestRow = memo(function TreeRequestRow({
	request,
	isCollapsed,
	paddingLeft,
	isActive,
	isEditing,
	editingValue,
	isContextOpen,
	isDragging,
	dropPosition,
	onEditingChange,
	onEditingCommit,
	onEditingCancel,
	onOpenRequest,
	onRequestContextMenu,
	onStartDrag,
}: TreeRequestRowProps) {
	const { t } = useTranslation()

	const handleRenameSubmit = (event: FormEvent) => {
		event.preventDefault()
		onEditingCommit()
	}

	const tooltip = `${request.method} · ${request.name}${request.url ? `\n${request.url}` : ''}`

	return (
		<li>
			{isEditing && !isCollapsed ? (
				<form
					className={styles.renameForm}
					style={{ paddingLeft: `${paddingLeft}px` }}
					onSubmit={handleRenameSubmit}
				>
					<MethodBadge method={request.method} />
					<input
						type='text'
						className={styles.renameInput}
						value={editingValue}
						onChange={(e) => onEditingChange(e.target.value)}
						onBlur={onEditingCommit}
						onKeyDown={(e) => {
							if (e.key === 'Escape') {
								e.preventDefault()
								onEditingCancel()
							}
						}}
						autoFocus
						aria-label={t.sidebar.renameRequestPlaceholder}
					/>
				</form>
			) : (
				<button
					type='button'
					data-dnd-kind='request'
					data-dnd-id={request.id}
					className={cn(styles.requestBtn, {
						[styles.requestBtnCollapsed]: isCollapsed,
						[styles.activeRequest]: isActive,
						[styles.contextActive]: isContextOpen,
						[styles.draggingSource]: isDragging,
						[styles.dropBefore]: dropPosition === 'before',
						[styles.dropAfter]: dropPosition === 'after',
					})}
					style={isCollapsed ? undefined : { paddingLeft: `${paddingLeft}px` }}
					onClick={() => onOpenRequest(request)}
					onContextMenu={(event) => onRequestContextMenu(event, request)}
					onPointerDown={(event) => {
						if (isCollapsed) return
						onStartDrag(event, 'request', request.id, request.name)
					}}
					title={tooltip}
					aria-label={`${request.method} ${request.name}`}
				>
					<MethodBadge
						method={request.method}
						className={isCollapsed ? styles.compactBadge : undefined}
					/>
					{!isCollapsed && (
						<span className={styles.requestName}>{request.name}</span>
					)}
				</button>
			)}
		</li>
	)
})
