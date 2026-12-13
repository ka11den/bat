import {
	type CollectionFolder,
	useIsFolderExpanded,
	useToggleFolder,
} from '@/entities/Collection'
import { useTranslation } from '@/shared/config'
import { Icon } from '@/shared/ui'
import { useTreeRow } from '../../model/treeContext'
import { TreeRenameForm } from './TreeRenameForm'
import { TreeRequestRow } from './TreeRequestRow'

import cn from 'classnames'
import styles from './CollectionTree.module.css'

type Props = { folder: CollectionFolder }

export function TreeFolderBranch({ folder }: Props) {
	const { t } = useTranslation()
	const { tree, isEditing, isContextOpen, isDragging, dropPosition } = useTreeRow(
		'folder',
		folder.id,
	)
	const { isCollapsed, forceExpanded } = tree
	const folderExpanded = useIsFolderExpanded(folder.id)
	const toggleFolder = useToggleFolder()
	const isExpanded = forceExpanded || folderExpanded
	return (
		<li className={styles.branch}>
			<fieldset
				data-dnd-kind='folder'
				data-dnd-id={folder.id}
				className={cn(styles.folderRow, {
					[styles.contextActive]: isContextOpen,
					[styles.draggingSource]: isDragging,
					[styles.dropBefore]: dropPosition === 'before',
					[styles.dropAfter]: dropPosition === 'after',
					[styles.dropInside]: dropPosition === 'inside',
				})}
				onContextMenu={(event) => tree.showMenu(event, { kind: 'folder', item: folder })}
				onPointerDown={(event) => {
					if (!isEditing) tree.startDrag(event, 'folder', folder.id, folder.name)
				}}
			>
				{isEditing ? (
					<TreeRenameForm>
						<Icon
							name={isExpanded ? 'folderOpen' : 'folder'}
							size={15}
							className={styles.folderIcon}
						/>
					</TreeRenameForm>
				) : (
					<>
						<button
							type='button'
							className={cn(styles.folderBtn, {
								[styles.folderBtnCollapsed]: isCollapsed,
							})}
							onClick={() => {
								if (!tree.suppressClick()) toggleFolder(folder.id)
							}}
							aria-expanded={isExpanded}
							title={folder.name}
							aria-label={folder.name}
						>
							{!isCollapsed && (
								<Icon
									name='chevronRight'
									size={13}
									className={cn(styles.chevron, {
										[styles.chevronExpanded]: isExpanded,
									})}
								/>
							)}
							<Icon
								name={isExpanded ? 'folderOpen' : 'folder'}
								size={isCollapsed ? 16 : 15}
								className={styles.folderIcon}
							/>
							{!isCollapsed && <span className={styles.folderName}>{folder.name}</span>}
						</button>

						{!isCollapsed && (
							<div className={styles.rowActions}>
								<button
									type='button'
									data-action-btn='true'
									className={styles.actionButton}
									onClick={() => tree.createRequest(folder.id)}
									title={t.sidebar.createRequestInFolder}
									aria-label={`${t.sidebar.createRequestInFolder} ${folder.name}`}
								>
									<Icon name='plus' size={13} />
								</button>
								<button
									type='button'
									data-action-btn='true'
									className={cn(styles.actionButton, styles.danger)}
									onClick={() => tree.remove({ kind: 'folder', item: folder })}
									title={t.common.delete}
									aria-label={`${t.common.delete} ${folder.name}`}
								>
									<Icon name='trash' size={13} />
								</button>
							</div>
						)}
					</>
				)}
			</fieldset>

			{isExpanded && (
				<ul
					className={cn(styles.children, {
						[styles.childrenCollapsed]: isCollapsed,
					})}
				>
					{folder.folders?.map((child) => (
						<TreeFolderBranch key={child.id} folder={child} />
					))}
					{folder.requests.map((request) => (
						<TreeRequestRow key={request.id} request={request} />
					))}
				</ul>
			)}
		</li>
	)
}
