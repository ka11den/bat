import type { HotkeyActionId, HotkeyMap } from '@/shared/lib'
import type { ThemeCode } from './theme'

export type LanguageCode = 'en' | 'ru' | 'de' | 'es' | 'fr' | 'zh'
export type SplitDirectionMode = 'vertical' | 'horizontal'

export type HttpGlobalSettings = {
	timeoutMs: number
	followRedirects: boolean
	maxRedirects: number
	allowInsecureTls: boolean
	proxyUrl: string
}

export type LayoutSettings = {
	splitDirection: SplitDirectionMode
	enableAnimation: boolean
}

export type SettingsPersistedState = {
	theme: ThemeCode
	language: LanguageCode
	httpSettings: HttpGlobalSettings
	layoutSettings: LayoutSettings
	hotkeys: HotkeyMap
}

export type SettingsState = SettingsPersistedState & {
	setTheme: (theme: ThemeCode) => void
	setLanguage: (language: LanguageCode) => void
	updateHttpSettings: (patch: Partial<HttpGlobalSettings>) => void
	updateLayoutSettings: (patch: Partial<LayoutSettings>) => void
	setHotkey: (id: HotkeyActionId, binding: string) => void
	resetHotkey: (id: HotkeyActionId) => void
	resetAllHotkeys: () => void
}
