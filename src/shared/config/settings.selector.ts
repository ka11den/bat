import type { HotkeyActionId } from '@/shared/lib'
import { useSettingsStore } from './settings.store'

export const useTheme = () => useSettingsStore((state) => state.theme)

export const useLanguage = () => useSettingsStore((state) => state.language)

export const useHttpSettings = () => useSettingsStore((state) => state.httpSettings)

export const useLayoutSettings = () => useSettingsStore((state) => state.layoutSettings)

export const useHotkeys = () => useSettingsStore((state) => state.hotkeys)

export const useHotkey = (id: HotkeyActionId) =>
	useSettingsStore((state) => state.hotkeys[id])

export const useSetTheme = () => useSettingsStore((state) => state.setTheme)

export const useSetLanguage = () => useSettingsStore((state) => state.setLanguage)

export const useUpdateHttpSettings = () =>
	useSettingsStore((state) => state.updateHttpSettings)

export const useUpdateLayoutSettings = () =>
	useSettingsStore((state) => state.updateLayoutSettings)

export const useSetHotkey = () => useSettingsStore((state) => state.setHotkey)

export const useResetHotkey = () => useSettingsStore((state) => state.resetHotkey)

export const useResetAllHotkeys = () => useSettingsStore((state) => state.resetAllHotkeys)
