import { type MouseEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import {
	type CollectionFolder,
	type CollectionRequest,
	useDeleteFolder,
	useDeleteRequest,
	useDuplicateFolder,
	useDuplicateRequest,
	useOpenRequest,
} from '@/entities/Collection'
import { ROUTES, useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import type { ContextMenuItem } from '@/shared/ui'

export type TreeActions = {
	onCreateFolder: (parentId: string) => void
	onCreateRequestInFolder: (folderId: string) => void
	onExportFolder: (folderId: string) => void
	onTestRequests: (folder: CollectionFolder) => void
	onExportRequest: (request: CollectionRequest) => void
	onCopyRequestCurl: (request: CollectionRequest) => void
}

type Target =
	| { kind: 'folder'; item: CollectionFolder }
	| { kind: 'request'; item: CollectionRequest }
type Menu = Target & { x: number; y: number }

export function useTreeMenu(actions: TreeActions) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const openRequest = useOpenRequest()
	const duplicateRequest = useDuplicateRequest()
	const deleteRequest = useDeleteRequest()
	const duplicateFolder = useDuplicateFolder()
	const deleteFolder = useDeleteFolder()
	const [menu, setMenu] = useState<Menu | null>(null)
	const [editing, setEditing] = useState<Target | null>(null)

	function showMenu(event: MouseEvent<HTMLElement>, target: Target) {
		event.preventDefault()
		event.stopPropagation()

		setMenu({ ...target, x: event.clientX, y: event.clientY })
	}

	function open(request: CollectionRequest) {
		openRequest(request)
		navigate(ROUTES.COLLECTIONS)
	}

	function duplicate(target: Target) {
		if (target.kind === 'folder') {
			duplicateFolder(target.item.id)

			notify.success(t.toast.folderDuplicated, {
				description: target.item.name,
			})

			return
		}

		const copy = duplicateRequest(target.item.id)

		if (!copy) return

		notify.success(t.toast.requestDuplicated, { description: copy.name })

		navigate(ROUTES.COLLECTIONS)
	}

	function remove(target: Target) {
		const folder = target.kind === 'folder'

		if (folder) deleteFolder(target.item.id)
		else deleteRequest(target.item.id)

		notify.success(folder ? t.toast.folderDeleted : t.toast.requestDeleted, {
			description: target.item.name,
		})
	}

	const items: ContextMenuItem[] = []
	if (menu) {
		const { id } = menu.item

		if (menu.kind === 'folder') {
			items.push(
				{
					id: 'create-subfolder',
					label: t.sidebar.createFolder,
					icon: 'folderPlus',
					onSelect: () => actions.onCreateFolder(id),
				},
				{
					id: 'create-request',
					label: t.workbench.newRequest,
					icon: 'filePlus',
					onSelect: () => actions.onCreateRequestInFolder(id),
				},
			)
		}

		items.push(
			{
				id: 'rename',
				label: t.common.rename,
				icon: 'pencil',
				dividerBefore: items.length > 0,
				onSelect: () => setEditing(menu),
			},
			{
				id: 'duplicate',
				label: t.common.duplicate,
				icon: 'copy',
				onSelect: () => duplicate(menu),
			},
		)

		if (menu.kind === 'folder') {
			items.push(
				{
					id: 'test-requests',
					label: t.sidebar.testRequests,
					icon: 'zap',
					dividerBefore: true,
					onSelect: () => actions.onTestRequests(menu.item),
				},
				{
					id: 'export-folder',
					label: t.sidebar.exportFolder,
					icon: 'download',
					onSelect: () => actions.onExportFolder(id),
				},
			)
		} else {
			items.push(
				{
					id: 'copy-curl',
					label: t.sidebar.copyAsCurl,
					icon: 'code',
					dividerBefore: true,
					onSelect: () => actions.onCopyRequestCurl(menu.item),
				},
				{
					id: 'export-request',
					label: t.sidebar.exportRequest,
					icon: 'download',
					onSelect: () => actions.onExportRequest(menu.item),
				},
			)
		}

		items.push({
			id: 'delete',
			label: t.common.delete,
			icon: 'trash',
			danger: true,
			dividerBefore: true,
			onSelect: () => remove(menu),
		})
	}
	return {
		items,
		closeMenu: () => setMenu(null),
		rows: {
			menu,
			editing,
			finishEditing: () => setEditing(null),
			showMenu,
			open,
			duplicate,
			remove,
			createRequest: actions.onCreateRequestInFolder,
		},
	}
}
