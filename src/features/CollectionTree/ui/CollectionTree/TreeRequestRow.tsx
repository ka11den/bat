import { type CollectionRequest, useCollectionStore } from '@/entities/Collection'
import { MethodBadge } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { Icon } from '@/shared/ui'
import { useTreeRow } from '../../model/treeContext'
import { TreeRenameForm } from './TreeRenameForm'

import cn from 'classnames'
import styles from './CollectionTree.module.css'

type Props = { request: CollectionRequest }

export function TreeRequestRow({ request }: Props) {
	const { t } = useTranslation()
	const { tree, isEditing, isContextOpen, isDragging, dropPosition } = useTreeRow(
		'request',
		request.id,
	)
	const { isCollapsed } = tree
	const isActive = useCollectionStore(
		(state) => !state.isDraft && state.activeRequest?.id === request.id,
	)
	const tooltip = `${request.method} · ${request.name}${request.url ? `\n${request.url}` : ''}`

	return (
		<li>
			{isEditing ? (
				<TreeRenameForm>
					<MethodBadge method={request.method} />
				</TreeRenameForm>
			) : (
				<fieldset
					data-dnd-kind='request'
					data-dnd-id={request.id}
					className={cn(styles.requestRow, {
						[styles.requestRowCollapsed]: isCollapsed,
						[styles.activeRequest]: isActive,
						[styles.contextActive]: isContextOpen,
						[styles.draggingSource]: isDragging,
						[styles.dropBefore]: dropPosition === 'before',
						[styles.dropAfter]: dropPosition === 'after',
					})}
					onContextMenu={(event) =>
						tree.showMenu(event, { kind: 'request', item: request })
					}
					onPointerDown={(event) =>
						tree.startDrag(event, 'request', request.id, request.name)
					}
				>
					<button
						type='button'
						className={cn(styles.requestBtn, {
							[styles.requestBtnCollapsed]: isCollapsed,
						})}
						onClick={() => {
							if (!tree.suppressClick()) tree.open(request)
						}}
						title={tooltip}
						aria-label={`${request.method} ${request.name}`}
					>
						<MethodBadge
							method={request.method}
							className={isCollapsed ? styles.compactBadge : undefined}
						/>
						{!isCollapsed && <span className={styles.requestName}>{request.name}</span>}
					</button>

					{!isCollapsed && (
						<div className={styles.rowActions}>
							<button
								type='button'
								data-action-btn='true'
								className={styles.actionButton}
								onClick={(event) => {
									event.stopPropagation()
									event.currentTarget.blur()
									tree.duplicate({ kind: 'request', item: request })
								}}
								title={t.common.duplicate}
								aria-label={`${t.common.duplicate} ${request.name}`}
							>
								<Icon name='copy' size={13} />
							</button>
							<button
								type='button'
								data-action-btn='true'
								className={cn(styles.actionButton, styles.danger)}
								onClick={(event) => {
									event.stopPropagation()
									event.currentTarget.blur()
									tree.remove({ kind: 'request', item: request })
								}}
								title={t.common.delete}
								aria-label={`${t.common.delete} ${request.name}`}
							>
								<Icon name='trash' size={13} />
							</button>
						</div>
					)}
				</fieldset>
			)}
		</li>
	)
}
