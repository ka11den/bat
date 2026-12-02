import { useCallback, useMemo, useState, type MouseEvent } from 'react'
import { NavLink, useNavigate } from 'react-router'
import { useCollections, type CollectionRequest } from '@/entities/collection'
import { useEnvironment } from '@/entities/environment'
import {
	createDefaultAuth,
	createDefaultBody,
	parseQueryFromUrl,
} from '@/entities/request'
import { CollectionTree } from '@/features/collection-tree'
import { CreateFolderModal, SaveRequestModal } from '@/features/create-request'
import {
	exportRequestToCurl,
	ImportExportModal,
} from '@/features/import-export'
import { SettingsModal } from '@/features/settings'
import { ROUTES, useTranslation } from '@/shared/config'
import { ContextMenu, Icon, type ContextMenuItem } from '@/shared/ui'
import { SIDEBAR_NAV_ITEMS, SIDEBAR_SETTINGS_ITEM } from '../model/navigation'

import cn from 'classnames'
import styles from './Sidebar.module.css'

export interface SidebarProps {
	isCollapsed?: boolean
	searchQuery?: string
	onToggleCollapse?: () => void
	onSelectRequest?: (requestId: string) => void
}

export function Sidebar({
	isCollapsed = false,
	searchQuery = '',
	onToggleCollapse,
	onSelectRequest,
}: SidebarProps) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const { createRequest } = useCollections()
	const { activeEnvironment } = useEnvironment()

	const [isSettingsOpen, setIsSettingsOpen] = useState(false)
	const [createFolderModal, setCreateFolderModal] = useState<{
		isOpen: boolean
		parentId: string
	}>({ isOpen: false, parentId: '' })
	const [createRequestModal, setCreateRequestModal] = useState<{
		isOpen: boolean
		folderId: string
	}>({ isOpen: false, folderId: '' })
	const [importExportModal, setImportExportModal] = useState<{
		isOpen: boolean
		mode: 'import' | 'export'
		folderId?: string
		request?: CollectionRequest
	}>({ isOpen: false, mode: 'import' })
	const [sidebarMenuPos, setSidebarMenuPos] = useState<{
		x: number
		y: number
	} | null>(null)

	const handleSidebarContextMenu = useCallback((event: MouseEvent<HTMLElement>) => {
		event.preventDefault()
		event.stopPropagation()
		setSidebarMenuPos({ x: event.clientX, y: event.clientY })
	}, [])

	const handleOpenCreateFolder = useCallback((parentId = '') => {
		setCreateFolderModal({ isOpen: true, parentId })
	}, [])

	const handleOpenCreateRequest = useCallback((folderId: string) => {
		setCreateRequestModal({ isOpen: true, folderId })
	}, [])

	const handleOpenExportFolder = useCallback((folderId: string) => {
		setImportExportModal({ isOpen: true, mode: 'export', folderId })
	}, [])

	const handleOpenExportRequest = useCallback((request: CollectionRequest) => {
		setImportExportModal({ isOpen: true, mode: 'export', request })
	}, [])

	const handleCopyRequestCurl = useCallback(
		(request: CollectionRequest) => {
			const curl = exportRequestToCurl(
				request,
				activeEnvironment.baseUrl,
				activeEnvironment.variables,
			)
			void navigator.clipboard?.writeText(curl)
		},
		[activeEnvironment.baseUrl, activeEnvironment.variables],
	)

	const handleConfirmCreateRequest = useCallback(
		({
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
			onSelectRequest?.(created.id)
			navigate(ROUTES.COLLECTIONS)
		},
		[createRequest, navigate, onSelectRequest],
	)

	const sidebarMenuItems = useMemo<ContextMenuItem[]>(
		() => [
			{
				id: 'sidebar-create-folder',
				label: t.sidebar.createFolder,
				icon: 'folderPlus',
				onSelect: () => setCreateFolderModal({ isOpen: true, parentId: '' }),
			},
			{
				id: 'sidebar-import-export',
				label: t.sidebar.importExport,
				icon: 'upload',
				onSelect: () => setImportExportModal({ isOpen: true, mode: 'import' }),
			},
		],
		[t.sidebar.createFolder, t.sidebar.importExport],
	)

	return (
		<aside
			className={cn(styles.aside, {
				[styles.collapsed]: isCollapsed,
			})}
		>
			<div className={styles.top}>
				<div className={styles.brandRow}>
					<div className={styles.brand}>
						<img
							src='/logo.png'
							alt=''
							className={styles.brandLogo}
							aria-hidden='true'
						/>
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
							<Icon
								name={isCollapsed ? 'panelLeftOpen' : 'panelLeftClose'}
								size={16}
							/>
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

				<div
					className={styles.section}
					onContextMenu={handleSidebarContextMenu}
				>
					<CollectionTree
						isCollapsed={isCollapsed}
						searchQuery={searchQuery}
						onSelectRequest={onSelectRequest}
						onCreateFolder={handleOpenCreateFolder}
						onCreateRequestInFolder={handleOpenCreateRequest}
						onExportFolder={handleOpenExportFolder}
						onExportRequest={handleOpenExportRequest}
						onCopyRequestCurl={handleCopyRequestCurl}
					/>
				</div>
			</nav>

			<div className={styles.footer}>
				<button
					type='button'
					onClick={() => setIsSettingsOpen(true)}
					title={t.sidebar[SIDEBAR_SETTINGS_ITEM.key]}
					aria-label={t.sidebar[SIDEBAR_SETTINGS_ITEM.key]}
					className={styles.collapseBtn}
				>
					<Icon
						name={SIDEBAR_SETTINGS_ITEM.icon}
						size={16}
						className={styles.navIcon}
					/>
				</button>
			</div>

			<ContextMenu
				isOpen={Boolean(sidebarMenuPos)}
				x={sidebarMenuPos?.x ?? 0}
				y={sidebarMenuPos?.y ?? 0}
				items={sidebarMenuItems}
				onClose={() => setSidebarMenuPos(null)}
			/>

			<CreateFolderModal
				isOpen={createFolderModal.isOpen}
				initialParentId={createFolderModal.parentId}
				onClose={() => setCreateFolderModal({ isOpen: false, parentId: '' })}
			/>

			<SaveRequestModal
				isOpen={createRequestModal.isOpen}
				mode='create'
				initialName={t.workbench.newRequest}
				initialMethod='GET'
				initialUrl=''
				initialFolderId={createRequestModal.folderId}
				onClose={() => setCreateRequestModal({ isOpen: false, folderId: '' })}
				onConfirm={handleConfirmCreateRequest}
			/>

			<ImportExportModal
				isOpen={importExportModal.isOpen}
				initialMode={importExportModal.mode}
				initialFolderId={importExportModal.folderId}
				initialRequest={importExportModal.request}
				onClose={() => setImportExportModal({ isOpen: false, mode: 'import' })}
			/>

			<SettingsModal
				isOpen={isSettingsOpen}
				onClose={() => setIsSettingsOpen(false)}
			/>
		</aside>
	)
}
