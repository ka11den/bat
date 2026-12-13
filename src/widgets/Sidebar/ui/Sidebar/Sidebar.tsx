import { type MouseEvent, useState } from 'react'
import { NavLink, useNavigate } from 'react-router'
import {
	type CollectionFolder,
	type CollectionRequest,
	useCreateRequest,
} from '@/entities/Collection'
import { useActiveEnvironment } from '@/entities/Environment'
import {
	createDefaultAuth,
	createDefaultBody,
	parseQueryFromUrl,
} from '@/entities/Request'
import { CollectionTree, RequestTestingModal } from '@/features/CollectionTree'
import { CreateFolderModal, SaveRequestModal } from '@/features/CreateRequest'
import { exportRequestToCurl, ImportExportModal } from '@/features/ImportExport'
import { SettingsModal } from '@/features/Settings'
import { ROUTES, useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { ContextMenu, type ContextMenuItem, Icon } from '@/shared/ui'
import { SIDEBAR_NAV_ITEMS, SIDEBAR_SETTINGS_ITEM } from '../../model/navigation'

import cn from 'classnames'
import styles from './Sidebar.module.css'

type Props = {
	isCollapsed?: boolean
	searchQuery?: string
	onToggleCollapse?: () => void
}

type Dialog =
	| { kind: 'settings' }
	| { kind: 'folder'; parentId: string }
	| { kind: 'request'; folderId: string }
	| {
			kind: 'transfer'
			mode: 'import' | 'export'
			folderId?: string
			request?: CollectionRequest
	  }
	| { kind: 'testing'; folder: CollectionFolder }

export function Sidebar({
	isCollapsed = false,
	searchQuery = '',
	onToggleCollapse,
}: Props) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const createRequest = useCreateRequest()
	const activeEnvironment = useActiveEnvironment()

	const [dialog, setDialog] = useState<Dialog | null>(null)
	const closeDialog = () => setDialog(null)
	const [sidebarMenuPos, setSidebarMenuPos] = useState<{
		x: number
		y: number
	} | null>(null)

	const handleSidebarContextMenu = (event: MouseEvent<HTMLElement>) => {
		event.preventDefault()
		event.stopPropagation()
		setSidebarMenuPos({ x: event.clientX, y: event.clientY })
	}

	const handleCopyRequestCurl = async (request: CollectionRequest) => {
		try {
			const curl = exportRequestToCurl(
				request,
				activeEnvironment.baseUrl,
				activeEnvironment.variables,
			)
			await navigator.clipboard.writeText(curl)
			notify.success(t.toast.copied)
		} catch (err) {
			notify.error(err)
		}
	}

	const handleConfirmCreateRequest = ({
		name,
		method,
		url,
		folderId,
	}: {
		name: string
		method: CollectionRequest['method']
		url: string
		folderId: string
	}) => {
		const created = createRequest(folderId, {
			name,
			method,
			url,
			params: parseQueryFromUrl(url),
			headers: [],
			body: createDefaultBody(),
			auth: createDefaultAuth(),
		})
		notify.success(t.toast.requestCreated, { description: created.name })

		navigate(ROUTES.COLLECTIONS)
	}

	const sidebarMenuItems: ContextMenuItem[] = [
		{
			id: 'sidebar-create-folder',
			label: t.sidebar.createFolder,
			icon: 'folderPlus',
			onSelect: () => setDialog({ kind: 'folder', parentId: '' }),
		},
		{
			id: 'sidebar-import-export',
			label: t.sidebar.importExport,
			icon: 'upload',
			onSelect: () => setDialog({ kind: 'transfer', mode: 'import' }),
		},
	]

	return (
		<aside
			className={cn(styles.aside, {
				[styles.collapsed]: isCollapsed,
			})}
		>
			<div className={styles.top}>
				<div className={styles.brandRow}>
					<div className={styles.brand}>
						<img src='/logo.png' alt='' className={styles.brandLogo} aria-hidden='true' />
						<span className={styles.brandTitle} aria-hidden={isCollapsed}>
							bat
						</span>
					</div>

					{onToggleCollapse && (
						<button
							type='button'
							className={styles.collapseBtn}
							onClick={onToggleCollapse}
							title={isCollapsed ? t.sidebar.expand : t.sidebar.collapse}
							aria-label={isCollapsed ? t.sidebar.expand : t.sidebar.collapse}
						>
							<Icon name={isCollapsed ? 'panelLeftOpen' : 'panelLeftClose'} size={16} />
						</button>
					)}
				</div>
			</div>

			<nav className={styles.nav} aria-label={t.sidebar.collections}>
				<ul className={styles.list}>
					{SIDEBAR_NAV_ITEMS.map((item) => (
						<li key={item.to}>
							<NavLink
								to={item.to}
								end={item.to === '/'}
								title={isCollapsed ? t.sidebar[item.key] : undefined}
								className={({ isActive }) =>
									cn(styles.navLink, { [styles.active]: isActive })
								}
							>
								<Icon name={item.icon} size={16} className={styles.navIcon} />
								<span className={styles.navLabel}>{t.sidebar[item.key]}</span>
							</NavLink>
						</li>
					))}
				</ul>

				<fieldset className={styles.section} onContextMenu={handleSidebarContextMenu}>
					<CollectionTree
						isCollapsed={isCollapsed}
						searchQuery={searchQuery}
						onCreateFolder={(parentId) => setDialog({ kind: 'folder', parentId })}
						onCreateRequestInFolder={(folderId) =>
							setDialog({ kind: 'request', folderId })
						}
						onExportFolder={(folderId) =>
							setDialog({ kind: 'transfer', mode: 'export', folderId })
						}
						onTestRequests={(folder) => setDialog({ kind: 'testing', folder })}
						onExportRequest={(request) =>
							setDialog({ kind: 'transfer', mode: 'export', request })
						}
						onCopyRequestCurl={handleCopyRequestCurl}
					/>
				</fieldset>
			</nav>

			<div className={styles.footer}>
				<button
					type='button'
					onClick={() => setDialog({ kind: 'settings' })}
					title={isCollapsed ? t.sidebar[SIDEBAR_SETTINGS_ITEM.key] : undefined}
					aria-label={t.sidebar[SIDEBAR_SETTINGS_ITEM.key]}
					className={styles.navLink}
				>
					<Icon name={SIDEBAR_SETTINGS_ITEM.icon} size={16} className={styles.navIcon} />
					<span className={styles.navLabel}>{t.sidebar[SIDEBAR_SETTINGS_ITEM.key]}</span>
				</button>
			</div>

			<ContextMenu
				isOpen={Boolean(sidebarMenuPos)}
				x={sidebarMenuPos?.x ?? 0}
				y={sidebarMenuPos?.y ?? 0}
				items={sidebarMenuItems}
				onClose={() => setSidebarMenuPos(null)}
			/>

			{dialog?.kind === 'folder' && (
				<CreateFolderModal initialParentId={dialog.parentId} onClose={closeDialog} />
			)}
			{dialog?.kind === 'request' && (
				<SaveRequestModal
					mode='create'
					initialFolderId={dialog.folderId}
					onClose={closeDialog}
					onConfirm={handleConfirmCreateRequest}
				/>
			)}
			{dialog?.kind === 'transfer' && (
				<ImportExportModal
					initialMode={dialog.mode}
					initialFolderId={dialog.folderId}
					initialRequest={dialog.request}
					onClose={closeDialog}
				/>
			)}
			{dialog?.kind === 'settings' && <SettingsModal onClose={closeDialog} />}
			{dialog?.kind === 'testing' && (
				<RequestTestingModal
					key={dialog.folder.id}
					folder={dialog.folder}
					onClose={closeDialog}
				/>
			)}
		</aside>
	)
}
