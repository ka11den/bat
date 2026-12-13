import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_HOTKEYS, HOTKEY_ACTION_ORDER, isRecord } from '@/shared/lib'
import type {
	HttpGlobalSettings,
	LanguageCode,
	LayoutSettings,
	SettingsPersistedState,
	SettingsState,
} from './settings.types'
import { readStorageJson, readStorageString, storage } from './storage'
import { isTheme } from './theme'

const STORAGE_LANG_KEY = 'bat:lang:v1'
const STORAGE_THEME_KEY = 'bat:theme:v1'
const STORAGE_HTTP_SETTINGS_KEY = 'bat:http-settings:v1'
const STORAGE_LAYOUT_SETTINGS_KEY = 'bat:layout-settings:v1'

export const DEFAULT_HTTP_SETTINGS: HttpGlobalSettings = {
	timeoutMs: 30000,
	followRedirects: true,
	maxRedirects: 10,
	allowInsecureTls: false,
	proxyUrl: '',
}

const DEFAULT_LAYOUT_SETTINGS: LayoutSettings = {
	splitDirection: 'horizontal',
	enableAnimation: true,
}

function isLanguage(value: unknown): value is LanguageCode {
	return (
		value === 'en' ||
		value === 'ru' ||
		value === 'es' ||
		value === 'de' ||
		value === 'fr' ||
		value === 'zh'
	)
}

const defaults: SettingsPersistedState = {
	theme: 'dark',
	language: 'en',
	httpSettings: DEFAULT_HTTP_SETTINGS,
	layoutSettings: DEFAULT_LAYOUT_SETTINGS,
	hotkeys: DEFAULT_HOTKEYS,
}

function normalizeSettings(raw: unknown, base = defaults): SettingsPersistedState {
	if (!isRecord(raw)) return base
	const http = isRecord(raw.httpSettings) ? raw.httpSettings : {}
	const layout = isRecord(raw.layoutSettings) ? raw.layoutSettings : {}
	const hotkeys = { ...base.hotkeys }
	if (isRecord(raw.hotkeys)) {
		for (const id of HOTKEY_ACTION_ORDER) {
			const binding = raw.hotkeys[id]
			if (typeof binding === 'string') hotkeys[id] = binding
		}
	}
	const { timeoutMs, maxRedirects, proxyUrl, allowInsecureTls, followRedirects } = http
	const { splitDirection, enableAnimation } = layout
	return {
		theme: isTheme(raw.theme) ? raw.theme : base.theme,
		language: isLanguage(raw.language) ? raw.language : base.language,
		hotkeys,
		layoutSettings: {
			splitDirection:
				splitDirection === 'vertical' || splitDirection === 'horizontal'
					? splitDirection
					: base.layoutSettings.splitDirection,
			enableAnimation:
				typeof enableAnimation === 'boolean'
					? enableAnimation
					: base.layoutSettings.enableAnimation,
		},
		httpSettings: {
			timeoutMs:
				typeof timeoutMs === 'number' &&
				Number.isSafeInteger(timeoutMs) &&
				timeoutMs >= 500
					? timeoutMs
					: base.httpSettings.timeoutMs,
			maxRedirects:
				typeof maxRedirects === 'number' &&
				Number.isInteger(maxRedirects) &&
				maxRedirects >= 1 &&
				maxRedirects <= 30
					? maxRedirects
					: base.httpSettings.maxRedirects,
			proxyUrl: typeof proxyUrl === 'string' ? proxyUrl : base.httpSettings.proxyUrl,
			allowInsecureTls:
				typeof allowInsecureTls === 'boolean'
					? allowInsecureTls
					: base.httpSettings.allowInsecureTls,
			followRedirects:
				typeof followRedirects === 'boolean'
					? followRedirects
					: base.httpSettings.followRedirects,
		},
	}
}
function legacySettings() {
	const read = (key: string) =>
		readStorageJson(key, {}, (data) => (isRecord(data) ? data : null))
	return normalizeSettings({
		theme: readStorageString(STORAGE_THEME_KEY),
		language: readStorageString(STORAGE_LANG_KEY),
		layoutSettings: read(STORAGE_LAYOUT_SETTINGS_KEY),
		httpSettings: read(STORAGE_HTTP_SETTINGS_KEY),
	})
}
export const useSettingsStore = create<SettingsState>()(
	persist(
		(set) => ({
			...legacySettings(),
			setTheme: (theme) => set({ theme }),
			setLanguage: (language) => set({ language }),
			updateHttpSettings: (patch) =>
				set((state) => ({ httpSettings: { ...state.httpSettings, ...patch } })),
			updateLayoutSettings: (patch) =>
				set((state) => ({
					layoutSettings: { ...state.layoutSettings, ...patch },
				})),
			setHotkey: (id, binding) => {
				set((state) => ({
					hotkeys: { ...state.hotkeys, [id]: binding },
				}))
			},

			resetHotkey: (id) => {
				set((state) => ({
					hotkeys: { ...state.hotkeys, [id]: DEFAULT_HOTKEYS[id] },
				}))
			},

			resetAllHotkeys: () => {
				set({ hotkeys: { ...DEFAULT_HOTKEYS } })
			},
		}),
		{
			name: 'bat:settings-store:v1',
			storage: createJSONStorage(() => storage),
			partialize: (state): SettingsPersistedState => ({
				theme: state.theme,
				language: state.language,
				httpSettings: state.httpSettings,
				layoutSettings: state.layoutSettings,
				hotkeys: state.hotkeys,
			}),

			merge: (data, current) => ({
				...current,
				...normalizeSettings(data, current),
			}),
			onRehydrateStorage: () => (_state, error) => {
				if (error) console.warn('[settings] Invalid saved settings', error)
			},
		},
	),
)
