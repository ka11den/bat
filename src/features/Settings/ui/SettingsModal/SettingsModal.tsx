import { type KeyboardEvent, useCallback, useId, useRef, useState } from 'react'
import { useTranslation } from '@/shared/config'
import { Icon, type IconName, Modal } from '@/shared/ui'
import { SettingsHotkeysSection } from '../SettingsHotkeysSection/SettingsHotkeysSection'
import { SettingsHttpSection } from '../SettingsHttpSection/SettingsHttpSection'
import { SettingsInterfaceSection } from '../SettingsInterface/SettingsInterfaceSection'
import { SettingsLanguageSection } from '../SettingsLanguageSection/SettingsLanguageSection'
import { SettingsStorageSection } from '../SettingsStorage/SettingsStorageSection'

import cn from 'classnames'
import styles from './SettingsModal.module.css'

type Props = {
	onClose: () => void
}

type SettingsTabId = 'interface' | 'language' | 'hotkeys' | 'http' | 'storage'

type SettingsTabMeta = {
	id: SettingsTabId
	icon: IconName
}

const SETTINGS_TABS: SettingsTabMeta[] = [
	{ id: 'interface', icon: 'layers' },
	{ id: 'language', icon: 'globe' },
	{ id: 'hotkeys', icon: 'keyboard' },
	{ id: 'http', icon: 'sliders' },
	{ id: 'storage', icon: 'hardDrive' },
]

export function SettingsModal({ onClose }: Props) {
	const { t } = useTranslation()
	const [activeTab, setActiveTab] = useState<SettingsTabId>('interface')
	const tabBaseId = useId()
	const tabRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({})

	const tabMeta: Record<
		SettingsTabId,
		{ label: string; title: string; subtitle: string }
	> = {
		interface: {
			label: t.settings.tabInterface,
			title: t.settings.tabInterface,
			subtitle: t.settings.interfaceSubtitle,
		},
		language: {
			label: t.settings.tabLanguage,
			title: t.settings.tabLanguage,
			subtitle: t.settings.languageSubtitle,
		},
		hotkeys: {
			label: t.settings.tabHotkeys,
			title: t.settings.tabHotkeys,
			subtitle: t.settings.hotkeysSubtitle,
		},
		http: {
			label: t.settings.tabHttp,
			title: t.settings.tabHttp,
			subtitle: t.settings.httpSubtitle,
		},
		storage: {
			label: t.settings.tabStorage,
			title: t.settings.tabStorage,
			subtitle: t.settings.diskSubtitle,
		},
	}

	const handleTabKeyDown = useCallback(
		(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
			let nextIndex: number | null = null

			if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
				nextIndex = (currentIndex + 1) % SETTINGS_TABS.length
			} else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
				nextIndex = (currentIndex - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length
			} else if (event.key === 'Home') {
				nextIndex = 0
			} else if (event.key === 'End') {
				nextIndex = SETTINGS_TABS.length - 1
			}

			if (nextIndex === null) return

			event.preventDefault()

			const nextTab = SETTINGS_TABS[nextIndex].id

			setActiveTab(nextTab)
			tabRefs.current[nextTab]?.focus()
		},
		[],
	)

	const currentMeta = tabMeta[activeTab]

	return (
		<Modal isOpen size='lg' hideHeader title={t.settings.title} onClose={onClose}>
			<div className={styles.shell}>
				<aside className={styles.sidebar}>
					<div className={styles.sidebarHeader}>
						<h2 className={styles.sidebarTitle}>{t.settings.title}</h2>
					</div>

					<div
						className={styles.navList}
						role='tablist'
						aria-label={t.settings.title}
						aria-orientation='vertical'
					>
						{SETTINGS_TABS.map((tab, index) => {
							const isActive = tab.id === activeTab
							const tabId = `${tabBaseId}-tab-${tab.id}`
							const panelId = `${tabBaseId}-panel-${tab.id}`
							return (
								<button
									key={tab.id}
									ref={(el) => {
										tabRefs.current[tab.id] = el
									}}
									id={tabId}
									type='button'
									role='tab'
									aria-selected={isActive}
									aria-controls={panelId}
									tabIndex={isActive ? 0 : -1}
									className={cn(styles.navItem, {
										[styles.navItemActive]: isActive,
									})}
									onClick={() => setActiveTab(tab.id)}
									onKeyDown={(e) => handleTabKeyDown(e, index)}
								>
									<Icon name={tab.icon} size={16} className={styles.navIcon} />
									<span className={styles.navLabel}>{tabMeta[tab.id].label}</span>
								</button>
							)
						})}
					</div>
				</aside>

				<div className={styles.main}>
					<header className={styles.mainHeader}>
						<div className={styles.mainHeaderText}>
							<h3 className={styles.mainTitle}>{currentMeta.title}</h3>
							<p className={styles.mainSubtitle}>{currentMeta.subtitle}</p>
						</div>
						<button
							type='button'
							className={styles.closeBtn}
							onClick={onClose}
							aria-label={t.common.close}
						>
							<Icon name='x' size={16} />
						</button>
					</header>

					<div className={styles.mainBody}>
						<div
							key={activeTab}
							id={`${tabBaseId}-panel-${activeTab}`}
							role='tabpanel'
							aria-labelledby={`${tabBaseId}-tab-${activeTab}`}
							className={styles.tabPanel}
						>
							{activeTab === 'interface' && <SettingsInterfaceSection />}
							{activeTab === 'language' && <SettingsLanguageSection />}
							{activeTab === 'hotkeys' && <SettingsHotkeysSection />}
							{activeTab === 'http' && <SettingsHttpSection />}
							{activeTab === 'storage' && <SettingsStorageSection />}
						</div>
					</div>
				</div>
			</div>
		</Modal>
	)
}
