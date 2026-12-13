import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useCollections, useRootRequests } from '@/entities/Collection'
import { useTranslation } from '@/shared/config'
import { ContextMenu, Icon } from '@/shared/ui'
import { filterFolderTree, filterRequests } from '../../lib/treeFilter'
import { TreeContext } from '../../model/treeContext'
import { useTreeDragDrop } from '../../model/useTreeDragDrop'
import { type TreeActions, useTreeMenu } from '../../model/useTreeMenu'
import { TreeFolderBranch } from './TreeFolderBranch'
import { TreeRequestRow } from './TreeRequestRow'

import cn from 'classnames'
import styles from './CollectionTree.module.css'

type Props = TreeActions & { isCollapsed?: boolean; searchQuery?: string }

export function CollectionTree({
	isCollapsed = false,
	searchQuery = '',
	...actions
}: Props) {
	const { t } = useTranslation()
	const collections = useCollections()
	const rootRequests = useRootRequests()
	const hasSearch = Boolean(searchQuery.trim())
	const visibleCollections = useMemo(
		() => filterFolderTree(collections, searchQuery),
		[collections, searchQuery],
	)
	const visibleRootRequests = useMemo(
		() => filterRequests(rootRequests, searchQuery),
		[rootRequests, searchQuery],
	)
	const { items, rows, closeMenu } = useTreeMenu(actions)
	const { ghostRef, ...drag } = useTreeDragDrop(isCollapsed || hasSearch)
	const { dragState } = drag
	return (
		<div
			data-dnd-root='true'
			className={cn(styles.tree, {
				[styles.treeCollapsed]: isCollapsed,
			})}
		>
			<button
				type='button'
				className={cn(styles.createFolderDashedBtn, {
					[styles.createFolderDashedCollapsed]: isCollapsed,
				})}
				onClick={() => actions.onCreateFolder('')}
				title={t.sidebar.createFolder}
				aria-label={t.sidebar.createFolder}
			>
				<svg className={styles.dashedSvg} aria-hidden='true'>
					<rect
						x='0.5'
						y='0.5'
						width='calc(100% - 1px)'
						height='calc(100% - 1px)'
						rx='5.5'
						ry='5.5'
					/>
				</svg>
				<Icon name='folderPlus' size={15} />
				{!isCollapsed && <span>{t.sidebar.createFolder}</span>}
			</button>

			{visibleCollections.length === 0 && visibleRootRequests.length === 0 ? (
				!isCollapsed && (
					<div className={styles.emptySearch}>
						{hasSearch ? t.sidebar.emptySearch : t.sidebar.noCollections}
					</div>
				)
			) : (
				<TreeContext value={{ ...rows, ...drag, isCollapsed, forceExpanded: hasSearch }}>
					<ul className={styles.list}>
						{visibleCollections.map((folder) => (
							<TreeFolderBranch key={folder.id} folder={folder} />
						))}
						{visibleRootRequests.map((request) => (
							<TreeRequestRow key={request.id} request={request} />
						))}
					</ul>
				</TreeContext>
			)}

			<div className={styles.rootDropZone} aria-hidden='true' />

			{dragState &&
				createPortal(
					<div className={styles.dragGhost} ref={ghostRef}>
						<Icon name={dragState.kind === 'folder' ? 'folder' : 'code'} size={13} />
						<span>{dragState.label}</span>
					</div>,
					document.body,
				)}

			<ContextMenu
				isOpen={Boolean(rows.menu)}
				x={rows.menu?.x ?? 0}
				y={rows.menu?.y ?? 0}
				items={items}
				onClose={closeMenu}
			/>
		</div>
	)
}
