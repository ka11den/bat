import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import {
	flattenRequests,
	useCollections,
	useOpenRequest,
	useRootRequests,
	useStartDraftRequest,
} from '@/entities/Collection'
import { useEnvironments, useSetActiveEnvironmentId } from '@/entities/Environment'
import { ROUTES, THEME_OPTIONS, useSetTheme, useTranslation } from '@/shared/config'
import { Icon, Modal } from '@/shared/ui'

import styles from './CommandPaletteModal.module.css'

type Props = {
	isOpen: boolean
	onClose: () => void
}

type PaletteAction = {
	id: string
	group: string
	label: string
	hint?: string
	run: () => void
}

export function CommandPaletteModal({ isOpen, onClose }: Props) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const collections = useCollections()
	const rootRequests = useRootRequests()
	const openRequest = useOpenRequest()
	const startDraftRequest = useStartDraftRequest()
	const environments = useEnvironments()
	const setActiveEnvironmentId = useSetActiveEnvironmentId()
	const setTheme = useSetTheme()
	const [query, setQuery] = useState('')

	const actions = useMemo<PaletteAction[]>(() => {
		const list: PaletteAction[] = [
			{
				id: 'new-request',
				group: t.palette.groupActions,
				label: t.workbench.newRequest,
				run: () => {
					startDraftRequest()
					navigate(ROUTES.COLLECTIONS)
				},
			},
			{
				id: 'nav-collections',
				group: t.palette.groupNavigation,
				label: t.sidebar.collections,
				run: () => navigate(ROUTES.COLLECTIONS),
			},
			{
				id: 'nav-history',
				group: t.palette.groupNavigation,
				label: t.sidebar.history,
				run: () => navigate(ROUTES.HISTORY),
			},
			{
				id: 'nav-environments',
				group: t.palette.groupNavigation,
				label: t.sidebar.environments,
				run: () => navigate(ROUTES.ENVIRONMENTS),
			},
		]

		const allReqs = [...flattenRequests(collections), ...rootRequests]
		for (const req of allReqs) {
			list.push({
				id: `req-${req.id}`,
				group: t.sidebar.collections,
				label: `${req.method} · ${req.name}`,
				hint: req.url,
				run: () => {
					openRequest(req)
					navigate(ROUTES.COLLECTIONS)
				},
			})
		}

		for (const env of environments) {
			list.push({
				id: `env-${env.id}`,
				group: t.sidebar.environments,
				label: `${t.palette.switchEnv}: ${env.id === 'none' ? t.environments.defaultNoneName : env.name}`,
				hint: env.baseUrl,
				run: () => setActiveEnvironmentId(env.id),
			})
		}

		for (const theme of THEME_OPTIONS) {
			list.push({
				id: `theme-${theme.code}`,
				group: t.settings.themes,
				label: `${t.palette.switchTheme}: ${theme.code === 'system' ? t.settings.systemTheme : theme.label}`,
				run: () => setTheme(theme.code),
			})
		}

		return list
	}, [
		collections,
		environments,
		navigate,
		openRequest,
		rootRequests,
		setActiveEnvironmentId,
		setTheme,
		startDraftRequest,
		t,
	])

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase()
		if (!q) return actions.slice(0, 24)
		return actions
			.filter(
				(a) =>
					a.label.toLowerCase().includes(q) ||
					(a.hint ?? '').toLowerCase().includes(q) ||
					a.group.toLowerCase().includes(q),
			)
			.slice(0, 30)
	}, [actions, query])

	if (!isOpen) return null

	return (
		<Modal
			isOpen
			size='md'
			title={t.palette.title}
			onClose={() => {
				setQuery('')
				onClose()
			}}
		>
			<div className={styles.content}>
				<div className={styles.search}>
					<Icon name='search' size={15} />
					<input
						type='text'
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder={t.palette.placeholder}
						data-initial-focus
						onKeyDown={(e) => {
							if (e.key === 'Enter' && filtered[0]) {
								e.preventDefault()
								filtered[0].run()
								setQuery('')
								onClose()
							}
						}}
						className={styles.searchInput}
					/>
				</div>

				<div className={styles.results}>
					{filtered.map((item) => (
						<button
							key={item.id}
							type='button'
							onClick={() => {
								item.run()
								setQuery('')
								onClose()
							}}
							className={styles.action}
						>
							<div className={styles.actionText}>
								<span className={styles.label}>{item.label}</span>
								{item.hint && <span className={styles.hint}>{item.hint}</span>}
							</div>
							<span className={styles.group}>{item.group}</span>
						</button>
					))}
				</div>
			</div>
		</Modal>
	)
}
