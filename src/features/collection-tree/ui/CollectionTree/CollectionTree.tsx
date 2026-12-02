import {
	useCallback,
	useMemo,
	useState,
	type MouseEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import {
	useCollections,
	type CollectionFolder,
	type CollectionRequest,
} from '@/entities/collection'
import { ROUTES, useTranslation } from '@/shared/config'
import { ContextMenu, Icon, type ContextMenuItem } from '@/shared/ui'
import { filterFolderTree, filterRequests } from '../../lib/treeFilter'
import type { ContextTarget, EditingTarget } from '../../model/types'
import { useTreeDragDrop } from '../../model/useTreeDragDrop'
import { TreeFolderBranch } from './TreeFolderBranch'
import { TreeRequestRow } from './TreeRequestRow'

import cn from 'classnames'
import styles from './CollectionTree.module.css'

export interface CollectionTreeProps {
	isCollapsed?: boolean
	searchQuery?: string
	onSelectRequest?: (requestId: string) => void
	onCreateFolder?: (parentId: string) => void
	onCreateRequestInFolder?: (folderId: string) => void
	onExportFolder?: (folderId: string) => void
	onExportRequest?: (request: CollectionRequest) => void
	onCopyRequestCurl?: (request: CollectionRequest) => void
}

export function CollectionTree({
	isCollapsed = false,
	searchQuery = '',
	onSelectRequest,
	onCreateFolder,
	onCreateRequestInFolder,
	onExportFolder,
	onExportRequest,
	onCopyRequestCurl,
}: CollectionTreeProps) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const {
		collections,
		rootRequests,
		activeRequest,
		isDraft,
		isFolderExpanded,
		expandFolder,
		openRequest,
		renameRequest,
		duplicateRequest,
		deleteRequest,
		moveRequest,
		renameFolder,
		duplicateFolder,
		deleteFolder,
		moveFolder,
	} = useCollections()

	const [contextTarget, setContextTarget] = useState<ContextTarget | null>(null)
	const [editingTarget, setEditingTarget] = useState<EditingTarget>(null)

	const hasSearch = searchQuery.trim().length > 0

	const visibleCollections = useMemo(
		() => filterFolderTree(collections, searchQuery),
		[collections, searchQuery],
	)

	const visibleRootRequests = useMemo(
		() => filterRequests(rootRequests, searchQuery),
		[rootRequests, searchQuery],
	)

	const {
		dragState,
		dropIndicator,
		handleStartDrag,
		shouldSuppressClick,
	} = useTreeDragDrop({
		collections,
		hasSearch,
		isFolderExpanded,
		expandFolder,
		moveFolder,
		moveRequest,
	})

	const handleOpenRequest = useCallback(
		(request: CollectionRequest) => {
			if (shouldSuppressClick()) return
			openRequest(request)
			onSelectRequest?.(request.id)
			navigate(ROUTES.COLLECTIONS)
		},
		[navigate, onSelectRequest, openRequest, shouldSuppressClick],
	)

	const handleFolderContextMenu = useCallback(
		(event: MouseEvent<HTMLElement>, folder: CollectionFolder) => {
			event.preventDefault()
			event.stopPropagation()
			setContextTarget({
				kind: 'folder',
				folder,
				x: event.clientX,
				y: event.clientY,
			})
		},
		[],
	)

	const handleRequestContextMenu = useCallback(
		(event: MouseEvent<HTMLElement>, request: CollectionRequest) => {
			event.preventDefault()
			event.stopPropagation()
			setContextTarget({
				kind: 'request',
				request,
				x: event.clientX,
				y: event.clientY,
			})
		},
		[],
	)

	const handleEditingChange = useCallback((value: string) => {
		setEditingTarget((prev) => (prev ? { ...prev, value } : null))
	}, [])

	const handleEditingCommit = useCallback(() => {
		if (!editingTarget) return

		const trimmed = editingTarget.value.trim()
		if (trimmed) {
			if (editingTarget.kind === 'folder') {
				renameFolder(editingTarget.id, trimmed)
			} else {
				renameRequest(editingTarget.id, trimmed)
			}
		}

		setEditingTarget(null)
	}, [editingTarget, renameFolder, renameRequest])

	const handleEditingCancel = useCallback(() => {
		setEditingTarget(null)
	}, [])

	const handleCreateRequestInFolder = useCallback(
		(folderId: string) => {
			onCreateRequestInFolder?.(folderId)
		},
		[onCreateRequestInFolder],
	)

	const handleCloseContextMenu = useCallback(() => {
		setContextTarget(null)
	}, [])

	const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
		if (!contextTarget) return []

		if (contextTarget.kind === 'folder') {
			const { folder } = contextTarget
			const items: ContextMenuItem[] = []

			if (onCreateFolder) {
				items.push({
					id: 'create-subfolder',
					label: t.sidebar.createFolder,
					icon: 'folderPlus',
					onSelect: () => onCreateFolder(folder.id),
				})
			}

			if (onCreateRequestInFolder) {
				items.push({
					id: 'create-request',
					label: t.workbench.newRequest,
					icon: 'filePlus',
					onSelect: () => onCreateRequestInFolder(folder.id),
				})
			}

			items.push(
				{
					id: 'rename-folder',
					label: t.common.rename,
					icon: 'pencil',
					dividerBefore: items.length > 0,
					onSelect: () =>
						setEditingTarget({
							kind: 'folder',
							id: folder.id,
							value: folder.name,
						}),
				},
				{
					id: 'duplicate-folder',
					label: t.common.duplicate,
					icon: 'copy',
					onSelect: () => {
						duplicateFolder(folder.id)
					},
				},
			)

			if (onExportFolder) {
				items.push({
					id: 'export-folder',
					label: t.sidebar.exportFolder,
					icon: 'download',
					onSelect: () => onExportFolder(folder.id),
				})
			}

			items.push({
				id: 'delete-folder',
				label: t.common.delete,
				icon: 'trash',
				danger: true,
				dividerBefore: true,
				onSelect: () => {
					deleteFolder(folder.id)
				},
			})

			return items
		}

		const { request } = contextTarget
		const items: ContextMenuItem[] = [
			{
				id: 'rename-request',
				label: t.common.rename,
				icon: 'pencil',
				onSelect: () =>
					setEditingTarget({
						kind: 'request',
						id: request.id,
						value: request.name,
					}),
			},
			{
				id: 'duplicate-request',
				label: t.common.duplicate,
				icon: 'copy',
				onSelect: () => {
					const duplicated = duplicateRequest(request.id)
					if (duplicated) {
						onSelectRequest?.(duplicated.id)
						navigate(ROUTES.COLLECTIONS)
					}
				},
			},
		]

		if (onCopyRequestCurl) {
			items.push({
				id: 'copy-curl',
				label: t.sidebar.copyAsCurl,
				icon: 'code',
				dividerBefore: true,
				onSelect: () => onCopyRequestCurl(request),
			})
		}

		if (onExportRequest) {
			items.push({
				id: 'export-request',
				label: t.sidebar.exportRequest,
				icon: 'download',
				onSelect: () => onExportRequest(request),
			})
		}

		items.push({
			id: 'delete-request',
			label: t.common.delete,
			icon: 'trash',
			danger: true,
			dividerBefore: true,
			onSelect: () => {
				deleteRequest(request.id)
			},
		})

		return items
	}, [
		contextTarget,
		deleteFolder,
		deleteRequest,
		duplicateFolder,
		duplicateRequest,
		navigate,
		onCopyRequestCurl,
		onCreateFolder,
		onCreateRequestInFolder,
		onExportFolder,
		onExportRequest,
		onSelectRequest,
		t,
	])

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
				onClick={() => onCreateFolder?.('')}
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
				<ul className={styles.list}>
					{visibleCollections.map((folder) => (
						<TreeFolderBranch
							key={folder.id}
							folder={folder}
							depth={0}
							isCollapsed={isCollapsed}
							forceExpanded={hasSearch}
							contextTarget={contextTarget}
							editingTarget={editingTarget}
							dragState={dragState}
							dropIndicator={dropIndicator}
							onEditingChange={handleEditingChange}
							onEditingCommit={handleEditingCommit}
							onEditingCancel={handleEditingCancel}
							onOpenRequest={handleOpenRequest}
							onCreateRequestInFolder={handleCreateRequestInFolder}
							onFolderContextMenu={handleFolderContextMenu}
							onRequestContextMenu={handleRequestContextMenu}
							onStartDrag={handleStartDrag}
						/>
					))}

					{visibleRootRequests.map((req) => (
						<TreeRequestRow
							key={req.id}
							request={req}
							isCollapsed={isCollapsed}
							paddingLeft={10}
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
							onEditingChange={handleEditingChange}
							onEditingCommit={handleEditingCommit}
							onEditingCancel={handleEditingCancel}
							onOpenRequest={handleOpenRequest}
							onRequestContextMenu={handleRequestContextMenu}
							onStartDrag={handleStartDrag}
						/>
					))}
				</ul>
			)}

			<div className={styles.rootDropZone} aria-hidden='true' />

			{dragState &&
				createPortal(
					<div
						className={styles.dragGhost}
						style={{ left: dragState.x + 12, top: dragState.y + 10 }}
					>
						<Icon
							name={dragState.kind === 'folder' ? 'folder' : 'code'}
							size={13}
						/>
						<span>{dragState.label}</span>
					</div>,
					document.body,
				)}

			<ContextMenu
				isOpen={Boolean(contextTarget)}
				x={contextTarget?.x ?? 0}
				y={contextTarget?.y ?? 0}
				items={contextMenuItems}
				onClose={handleCloseContextMenu}
			/>
		</div>
	)
}
