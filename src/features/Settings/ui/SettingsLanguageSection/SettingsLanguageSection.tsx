import { useState } from 'react'
import { useSetLanguage, useTranslation } from '@/shared/config'
import { LANGUAGES } from './languages'

import cn from 'classnames'
import styles from '../SettingsModal/SettingsModal.module.css'

export function SettingsLanguageSection() {
	const { t, language } = useTranslation()
	const setLanguage = useSetLanguage()
	const [isLangOpen, setIsLangOpen] = useState(false)

	const handleToggleLang = () => {
		setIsLangOpen((prev) => !prev)
	}

	const currentLanguage = LANGUAGES.find((item) => item.code === language) ?? LANGUAGES[0]

	return (
		<div className={styles.tabStack}>
			<div className={styles.langSelectCard}>
				<button
					type='button'
					className={cn(styles.languageControl, styles.languageButton, {
						[styles.open]: isLangOpen,
					})}
					onClick={handleToggleLang}
					aria-expanded={isLangOpen}
				>
					<span>{t.settings.language}</span>
					<span className={styles.languageValue}>
						<span className={styles.flagContainer}>{currentLanguage.flag}</span>
						<span>{currentLanguage.label}</span>
						<svg aria-hidden='true' className={styles.languageIcon} viewBox='0 0 24 24'>
							<path d='m9 6 6 6-6 6' />
						</svg>
					</span>
				</button>

				<div
					inert={!isLangOpen}
					className={cn(styles.languageMenu, { [styles.open]: isLangOpen })}
				>
					<div>
						<div className={styles.languageList}>
							{LANGUAGES.map((lang) => {
								const isSelected = lang.code === language
								return (
									<button
										key={lang.code}
										type='button'
										className={cn(styles.languageOption, {
											[styles.selected]: isSelected,
										})}
										onClick={() => setLanguage(lang.code)}
									>
										<span className={styles.languageLabel}>
											{lang.flag}
											<span>{lang.label}</span>
										</span>
										<svg
											aria-hidden='true'
											className={styles.languageIcon}
											viewBox='0 0 24 24'
										>
											<path d='m5 12 5 5 9-10' />
										</svg>
									</button>
								)
							})}
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}
