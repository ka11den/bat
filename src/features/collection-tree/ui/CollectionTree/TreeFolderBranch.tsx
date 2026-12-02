import {
	memo,
	type FormEvent,
	type MouseEvent,
	type PointerEvent as ReactPointerEvent,
} from 'react'
import {
	useCollections,
	type CollectionFolder,
	type CollectionRequest,
} from '@/entities/collection'
import { useTranslation } from '@/shared/config'
import { Icon } from '@/shared/ui'
import type {
	ContextTarget,
	DragState,
	DropIndicator,
	EditingTarget,
} from '../../model/types'
import { TreeRequestRow } from './TreeRequestRow'

import cn from 'classnames'
import styles from './CollectionTree.module.css'

export interface TreeFolderBranchProps {
	folder: CollectionFolder
	depth: number
	isCollapsed: boolean
	forceExpanded: boolean
	contextTarget: ContextTarget | null
	editingTarget: EditingTarget
	dragState: DragState | null
	dropIndicator: DropIndicator | null
	onEditingChange: (value: string) => void
	onEditingCommit: () => void
	onEditingCancel: () => void
	onOpenRequest: (request: CollectionRequest) => void
	onCreateRequestInFolder: (folderId: string) => void
	onFolderContextMenu: (
		event: MouseEvent<HTMLElement>,
		folder: CollectionFolder,
	) => void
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

export const TreeFolderBranch = memo(function TreeFolderBranch({
	folder,
	depth,
	isCollapsed,
	forceExpanded,
	contextTarget,
	editingTarget,
	dragState,
	dropIndicator,
	onEditingChange,
	onEditingCommit,
	onEditingCancel,
	onOpenRequest,
	onCreateRequestInFolder,
	onFolderContextMenu,
	onRequestContextMenu,
	onStartDrag,
}: TreeFolderBranchProps) {
	const { t } = useTranslation()
	const { activeRequest, isDraft, isFolderExpanded, toggleFolder } =
		useCollections()

	const isExpanded = forceExpanded || isFolderExpanded(folder.id)
	const isEditingFolder =
		editingTarget?.kind === 'folder' && editingTarget.id === folder.id
	const isFolderContextOpen =
		contextTarget?.kind === 'folder' && contextTarget.folder.id === folder.id
	const isDraggingFolder =
		dragState?.kind === 'folder' && dragState.id === folder.id
	const folderDropPos =
		dropIndicator?.kind === 'folder' && dropIndicator.id === folder.id
			? dropIndicator.position
			: null

	const handleRenameSubmit = (event: FormEvent) => {
		event.preventDefault()
		onEditingCommit()
	}

	return (
		<li className={styles.branch}>
			<div
				data-dnd-kind='folder'
				data-dnd-id={folder.id}
				className={cn(styles.folderRow, {
					[styles.folderRowCollapsed]: isCollapsed,
					[styles.contextActive]: isFolderContextOpen,
					[styles.draggingSource]: isDraggingFolder,
					[styles.dropBefore]: folderDropPos === 'before',
					[styles.dropAfter]: folderDropPos === 'after',
					[styles.dropInside]: folderDropPos === 'inside',
				})}
				onContextMenu={(event) => onFolderContextMenu(event, folder)}
				onPointerDown={(event) => {
					if (isCollapsed || isEditingFolder) return
					if ((event.target as HTMLElement).closest('button[data-action-btn]')) {
						return
					}
					onStartDrag(event, 'folder', folder.id, folder.name)
				}}
			>
				{isEditingFolder && !isCollapsed ? (
					<form
						className={styles.renameForm}
						style={{ paddingLeft: `${8 + depth * 12}px` }}
						onSubmit={handleRenameSubmit}
					>
						<Icon
							name={isExpanded ? 'folderOpen' : 'folder'}
							size={15}
							className={styles.folderIcon}
						/>
						<input
							type='text'
							className={styles.renameInput}
							value={editingTarget.value}
							onChange={(e) => onEditingChange(e.target.value)}
							onBlur={onEditingCommit}
							onKeyDown={(e) => {
								if (e.key === 'Escape') {
									e.preventDefault()
									onEditingCancel()
								}
							}}
							autoFocus
							aria-label={t.sidebar.renameFolderPlaceholder}
						/>
					</form>
				) : (
					<>
						<button
							type='button'
							className={cn(styles.folderBtn, {
								[styles.folderBtnCollapsed]: isCollapsed,
							})}
							style={
								isCollapsed
									? undefined
									: { paddingLeft: `${8 + depth * 12}px` }
							}
							onClick={() => toggleFolder(folder.id)}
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
							{!isCollapsed && (
								<span className={styles.folderName}>{folder.name}</span>
							)}
						</button>

						{!isCollapsed && (
							<button
								type='button'
								data-action-btn='true'
								className={styles.folderActionBtn}
								onClick={(event) => {
									event.stopPropagation()
									onCreateRequestInFolder(folder.id)
								}}
								title={t.sidebar.createRequestInFolder}
								aria-label={`${t.sidebar.createRequestInFolder} ${folder.name}`}
							>
								<Icon name='plus' size={13} />
							</button>
						)}
					</>
				)}
			</div>

			{isExpanded && (
				<ul
					className={cn(styles.children, {
						[styles.childrenCollapsed]: isCollapsed,
					})}
				>
					{folder.folders?.map((subFolder) => (
						<TreeFolderBranch
							key={subFolder.id}
							folder={subFolder}
							depth={depth + 1}
							isCollapsed={isCollapsed}
							forceExpanded={forceExpanded}
							contextTarget={contextTarget}
							editingTarget={editingTarget}
							dragState={dragState}
							dropIndicator={dropIndicator}
							onEditingChange={onEditingChange}
							onEditingCommit={onEditingCommit}
							onEditingCancel={onEditingCancel}
							onOpenRequest={onOpenRequest}
							onCreateRequestInFolder={onCreateRequestInFolder}
							onFolderContextMenu={onFolderContextMenu}
							onRequestContextMenu={onRequestContextMenu}
							onStartDrag={onStartDrag}
						/>
					))}

					{folder.requests.map((req) => (
						<TreeRequestRow
							key={req.id}
							request={req}
							isCollapsed={isCollapsed}
							paddingLeft={22 + depth * 12}
							isActive={!isDraft && activeRequest?.id === req.id}
							isEditing={
								editingTarget?.kind === 'request' && editingTarget.id === req.id
							}
							editingValue={
								editingTarget?.kind === 'request' && editingTarget.id === req.id
									? editingTarget.value
									: ''
							}
							isContextOpen={
								contextTarget?.kind === 'request' &&
								contextTarget.request.id === req.id
							}
							isDragging={
								dragState?.kind === 'request' && dragState.id === req.id
							}
							dropPosition={
								dropIndicator?.kind === 'request' && dropIndicator.id === req.id
									? dropIndicator.position
									: null
							}
							onEditingChange={onEditingChange}
							onEditingCommit={onEditingCommit}
							onEditingCancel={onEditingCancel}
							onOpenRequest={onOpenRequest}
							onRequestContextMenu={onRequestContextMenu}
							onStartDrag={onStartDrag}
						/>
					))}
				</ul>
			)}
		</li>
	)
})
