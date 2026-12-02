import { useCallback, useState } from 'react'
import { THEME_OPTIONS, useSettings, useTranslation } from '@/shared/config'
import { Modal } from '@/shared/ui'
import { LANGUAGES } from '../model/languages'
import { SettingsStorageSection } from './SettingsStorageSection'

import cn from 'classnames'
import styles from './SettingsModal.module.css'

export interface SettingsModalProps {
	isOpen: boolean
	onClose: () => void
}

function SettingsModalContent({ onClose }: { onClose: () => void }) {
	const { t } = useTranslation()
	const { language, theme, setLanguage, setTheme } = useSettings()
	const [isLangOpen, setIsLangOpen] = useState(false)

	const handleToggleLang = useCallback(() => {
		setIsLangOpen((prev) => !prev)
	}, [])

	const currentLanguage =
		LANGUAGES.find((item) => item.code === language) ?? LANGUAGES[0]
	const currentTheme =
		THEME_OPTIONS.find((item) => item.code === theme) ?? THEME_OPTIONS[0]

	return (
		<Modal isOpen size='sm' title={t.settings.title} onClose={onClose}>
			<button
				type='button'
				className={cn(styles.pr, styles.lgb, {
					[styles.open]: isLangOpen,
				})}
				onClick={handleToggleLang}
				aria-expanded={isLangOpen}
			>
				<span>{t.settings.language}</span>
				<span className={styles.lgv}>
					<span className={styles.lgf}>{currentLanguage.flag}</span>
					<span>{currentLanguage.label}</span>
					<svg
						className={styles.i}
						viewBox='0 0 24 24'
						style={{ width: 14, height: 14, marginLeft: 4 }}
					>
						<path d='m9 6 6 6-6 6' />
					</svg>
				</span>
			</button>

			<div className={cn(styles.tree, { [styles.open]: isLangOpen })}>
				<div>
					<div className={styles.lgl}>
						{LANGUAGES.map((lang) => {
							const isSelected = lang.code === language
							return (
								<button
									key={lang.code}
									type='button'
									className={cn(styles.lgo, {
										[styles.on]: isSelected,
									})}
									onClick={() => setLanguage(lang.code)}
								>
									<span className={styles.lgt2}>
										{lang.flag}
										<span>{lang.label}</span>
									</span>
									<svg
										className={styles.i}
										viewBox='0 0 24 24'
										style={{ strokeWidth: 2.2 }}
									>
										<path d='m5 12 5 5 9-10' />
									</svg>
								</button>
							)
						})}
					</div>
				</div>
			</div>

			<div className={styles.thh}>
				<span>{t.settings.themes}</span>
				<span className={styles.thc}>
					<span>{t.settings.current}</span> <span>{currentTheme.label}</span>
				</span>
			</div>

			<div className={styles.ths}>
				{THEME_OPTIONS.map((item) => {
					const isSelected = item.code === theme
					return (
						<button
							key={item.code}
							type='button'
							className={cn(styles.tho, {
								[styles.on]: isSelected,
							})}
							onClick={() => setTheme(item.code)}
						>
							<span className={styles.sw2} style={{ background: item.bg }}>
								<i style={{ background: item.dots[0] }} />
								<i style={{ background: item.dots[1] }} />
								<i style={{ background: item.dots[2] }} />
							</span>
							<span>{item.label}</span>
						</button>
					)
				})}
			</div>

			<SettingsStorageSection />
		</Modal>
	)
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
	if (!isOpen) return null

	return <SettingsModalContent onClose={onClose} />
}
