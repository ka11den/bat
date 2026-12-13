import {
	type SplitDirectionMode,
	THEME_OPTIONS,
	useLayoutSettings,
	useSetTheme,
	useTheme,
	useTranslation,
	useUpdateLayoutSettings,
} from '@/shared/config'
import { Switch } from '@/shared/ui'

import cn from 'classnames'
import styles from '../SettingsModal/SettingsModal.module.css'

export function SettingsInterfaceSection() {
	const { t } = useTranslation()
	const theme = useTheme()
	const layoutSettings = useLayoutSettings()
	const setTheme = useSetTheme()
	const updateLayoutSettings = useUpdateLayoutSettings()

	const currentTheme =
		THEME_OPTIONS.find((item) => item.code === theme) ?? THEME_OPTIONS[0]

	const interfaceOptions: Array<{
		code: SplitDirectionMode
		label: string
	}> = [
		{ code: 'vertical', label: t.settings.interfaceVertical },
		{ code: 'horizontal', label: t.settings.interfaceHorizontal },
	]

	const currentInterface =
		interfaceOptions.find((item) => item.code === layoutSettings.splitDirection) ??
		interfaceOptions[0]

	return (
		<div className={styles.tabStack}>
			<section className={styles.card}>
				<div className={styles.sectionHeading}>
					<span className={styles.cardTitle}>{t.settings.themes}</span>
					<span className={styles.currentValue}>
						<span>{t.settings.current}</span>{' '}
						<span>
							{currentTheme.code === 'system'
								? t.settings.systemTheme
								: currentTheme.label}
						</span>
					</span>
				</div>

				<fieldset className={styles.themeList} aria-label={t.settings.themes}>
					{THEME_OPTIONS.map((item) => {
						const isSelected = item.code === theme
						return (
							<button
								key={item.code}
								type='button'
								aria-pressed={isSelected}
								className={cn(styles.themeOption, {
									[styles.selected]: isSelected,
								})}
								onClick={() => setTheme(item.code)}
							>
								<span
									className={styles.themeSwatch}
									data-palette={item.code}
									aria-hidden='true'
								>
									<i />
									<i />
									<i />
								</span>
								<span>
									{item.code === 'system' ? t.settings.systemTheme : item.label}
								</span>
							</button>
						)
					})}
				</fieldset>
			</section>

			<section className={styles.card}>
				<div className={styles.sectionHeading}>
					<span className={styles.cardTitle}>{t.settings.interfaceTitle}</span>
					<span className={styles.currentValue}>
						<span>{t.settings.current}</span> <span>{currentInterface.label}</span>
					</span>
				</div>

				<p className={styles.cardHint}>{t.settings.interfaceHint}</p>

				<fieldset className={styles.themeList} aria-label={t.settings.interfaceTitle}>
					{interfaceOptions.map((item) => {
						const isSelected = item.code === layoutSettings.splitDirection

						return (
							<button
								key={item.code}
								type='button'
								aria-pressed={isSelected}
								className={cn(styles.themeOption, styles.layoutOption, {
									[styles.selected]: isSelected,
								})}
								onClick={() => updateLayoutSettings({ splitDirection: item.code })}
							>
								<span
									className={cn(styles.themeSwatch, styles.layoutSwatch)}
									data-layout={item.code}
									aria-hidden='true'
								/>
								<span>{item.label}</span>
							</button>
						)
					})}
				</fieldset>
			</section>

			<section className={styles.card}>
				<div className={styles.sectionHeading}>
					<span className={styles.cardTitle}>{t.settings.animationsTitle}</span>
					<Switch
						checked={layoutSettings.enableAnimation}
						onChange={(enableAnimation) => updateLayoutSettings({ enableAnimation })}
						aria-label={t.settings.animationsAria}
					/>
				</div>

				<p className={styles.cardHint}>{t.settings.animationsHint}</p>
			</section>
		</div>
	)
}
