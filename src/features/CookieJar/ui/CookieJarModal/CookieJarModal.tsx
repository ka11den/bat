import { type SubmitEvent, useMemo, useState } from 'react'
import {
	useClearCookies,
	useCookieJarEnabled,
	useCookies,
	useDeleteCookie,
	useSetCookieJarEnabled,
	useToggleCookie,
	useUpsertCookie,
} from '@/entities/Cookie'
import { useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { Button, Checkbox, Icon, Modal } from '@/shared/ui'

import cn from 'classnames'
import styles from './CookieJarModal.module.css'

type Props = {
	isOpen: boolean
	onClose: () => void
}

export function CookieJarModal({ isOpen, onClose }: Props) {
	const { t } = useTranslation()
	const cookies = useCookies()
	const enabled = useCookieJarEnabled()
	const setEnabled = useSetCookieJarEnabled()
	const upsertCookie = useUpsertCookie()
	const toggleCookie = useToggleCookie()
	const deleteCookie = useDeleteCookie()
	const clearCookies = useClearCookies()

	const [domainFilter, setDomainFilter] = useState('')
	const [isAdding, setIsAdding] = useState(false)
	const [name, setName] = useState('')
	const [value, setValue] = useState('')
	const [domain, setDomain] = useState('')
	const [path, setPath] = useState('/')
	const [secure, setSecure] = useState(false)

	const filteredCookies = useMemo(() => {
		const q = domainFilter.trim().toLowerCase()

		if (!q) return cookies

		return cookies.filter(
			(item) =>
				item.domain.toLowerCase().includes(q) ||
				item.name.toLowerCase().includes(q) ||
				item.value.toLowerCase().includes(q),
		)
	}, [cookies, domainFilter])

	const handleAddSubmit = (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault()

		if (!name.trim() || !domain.trim()) return

		upsertCookie({
			name,
			value,
			domain,
			path,
			secure,
			hostOnly: true,
			enabled: true,
		})
		notify.success(t.toast.cookieAdded, { description: name.trim() })
		setName('')
		setValue('')
		setIsAdding(false)
	}

	return (
		<Modal isOpen={isOpen} size='lg' title={t.cookies.title} onClose={onClose}>
			<div className={styles.wrap}>
				<div className={styles.topRow}>
					<div className={styles.enableToggle}>
						<Checkbox
							size='sm'
							checked={enabled}
							onCheckedChange={setEnabled}
							aria-label={t.cookies.enableLabel}
						/>
						<span>{t.cookies.enableLabel}</span>
					</div>

					<div className={styles.topActions}>
						<Button
							variant='outline'
							size='sm'
							leftIcon={<Icon name='plus' size={13} />}
							onClick={() => setIsAdding((prev) => !prev)}
						>
							{t.cookies.addCookie}
						</Button>
						{cookies.length > 0 && (
							<Button
								variant='outline'
								size='sm'
								leftIcon={<Icon name='trash' size={13} />}
								onClick={() => {
									clearCookies()
									notify.success(t.toast.cookiesCleared)
								}}
							>
								{t.cookies.clearAll} ({cookies.length})
							</Button>
						)}
					</div>
				</div>

				{isAdding && (
					<form className={styles.addForm} onSubmit={handleAddSubmit}>
						<div className={styles.addGrid}>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>{t.cookies.domainAria}</span>
								<input
									type='text'
									className={styles.input}
									value={domain}
									onChange={(e) => setDomain(e.target.value)}
									placeholder={t.cookies.domainPlaceholder}
									aria-label={t.cookies.domainAria}
									required
								/>
							</label>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>{t.cookies.pathAria}</span>
								<input
									type='text'
									className={styles.input}
									value={path}
									onChange={(e) => setPath(e.target.value)}
									placeholder={t.cookies.pathPlaceholder}
									aria-label={t.cookies.pathAria}
								/>
							</label>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>{t.cookies.nameAria}</span>
								<input
									type='text'
									className={styles.input}
									value={name}
									onChange={(e) => setName(e.target.value)}
									placeholder={t.cookies.namePlaceholder}
									aria-label={t.cookies.nameAria}
									required
								/>
							</label>
							<label className={styles.field}>
								<span className={styles.fieldLabel}>{t.cookies.valueAria}</span>
								<input
									type='text'
									className={styles.input}
									value={value}
									onChange={(e) => setValue(e.target.value)}
									placeholder={t.cookies.valuePlaceholder}
									aria-label={t.cookies.valueAria}
								/>
							</label>
						</div>
						<div className={styles.addFooter}>
							<Checkbox
								className={styles.secureCheck}
								size='sm'
								checked={secure}
								onCheckedChange={setSecure}
								label={t.cookies.secureOnly}
							/>
							<div className={styles.addButtons}>
								<Button variant='ghost' size='sm' onClick={() => setIsAdding(false)}>
									{t.common.cancel}
								</Button>
								<Button type='submit' variant='primary' size='sm'>
									{t.cookies.saveCookie}
								</Button>
							</div>
						</div>
					</form>
				)}

				{cookies.length > 0 && (
					<div className={styles.searchRow}>
						<Icon name='search' size={14} className={styles.searchIcon} />
						<input
							type='text'
							className={styles.searchInput}
							value={domainFilter}
							onChange={(e) => setDomainFilter(e.target.value)}
							placeholder={t.cookies.searchPlaceholder}
							aria-label={t.cookies.searchAria}
						/>
					</div>
				)}

				{filteredCookies.length === 0 ? (
					<div className={styles.empty}>
						{cookies.length === 0 ? t.cookies.empty : t.cookies.emptyFiltered}
					</div>
				) : (
					<div className={styles.list}>
						{filteredCookies.map((cookie) => (
							<div
								key={cookie.id}
								className={cn(styles.row, {
									[styles.rowDisabled]: !cookie.enabled,
								})}
							>
								<div className={styles.rowHeader}>
									<div className={styles.rowIdentity}>
										<Checkbox
											size='sm'
											checked={cookie.enabled}
											onCheckedChange={() => toggleCookie(cookie.id)}
											aria-label={`${t.cookies.enableCookieAria} ${cookie.name}`}
										/>
										<span className={styles.cookieName}>{cookie.name}</span>
										<span className={styles.cookieMeta}>
											{cookie.domain}
											{cookie.path}
										</span>
										{cookie.secure && <span className={styles.tag}>Secure</span>}
										{cookie.httpOnly && <span className={styles.tag}>HttpOnly</span>}
									</div>
									<button
										type='button'
										className={styles.deleteBtn}
										onClick={() => {
											deleteCookie(cookie.id)
											notify.success(t.toast.cookieDeleted, {
												description: cookie.name,
											})
										}}
										title={t.cookies.deleteCookieTitle}
										aria-label={`${t.cookies.deleteCookieTitle} ${cookie.name}`}
									>
										<Icon name='trash' size={14} />
									</button>
								</div>

								<input
									type='text'
									className={styles.valueInput}
									value={cookie.value}
									onChange={(e) =>
										upsertCookie({
											...cookie,
											value: e.target.value,
										})
									}
									aria-label={`${t.cookies.valueCookieAria} ${cookie.name}`}
								/>
							</div>
						))}
					</div>
				)}
			</div>
		</Modal>
	)
}
