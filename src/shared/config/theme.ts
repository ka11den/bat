import { readStorageString } from './storage'

export type LanguageCode = 'en' | 'ru' | 'de' | 'es' | 'fr' | 'zh'
export type ThemeCode = 'dark' | 'vscode' | 'terminal' | 'light' | 'vesper'

export interface ThemeMeta {
	code: ThemeCode
	label: string
	bg: string
	dots: [string, string, string]
	isLight: boolean
}

export const STORAGE_LANG_KEY = 'bat:lang:v1'
export const STORAGE_THEME_KEY = 'bat:theme:v1'

export const THEME_OPTIONS: ThemeMeta[] = [
	{
		code: 'dark',
		label: 'Dark',
		bg: '#000',
		dots: ['#3b7bf5', '#313131', '#fff'],
		isLight: false,
	},
	{
		code: 'vscode',
		label: 'VScode',
		bg: '#1e1e1e',
		dots: ['#007acc', '#4d4d4d', '#d4d4d4'],
		isLight: false,
	},
	{
		code: 'terminal',
		label: 'Terminal',
		bg: '#191a1b',
		dots: ['#79a617', '#48494b', '#e7eae0'],
		isLight: false,
	},
	{
		code: 'light',
		label: 'Light',
		bg: '#fff',
		dots: ['#3b7bf5', '#969696', '#1e1e1e'],
		isLight: true,
	},
	{
		code: 'vesper',
		label: 'Vesper',
		bg: '#fff',
		dots: ['#fb7100', '#a0a0a0', '#000'],
		isLight: true,
	},
]

const VALID_THEMES = new Set<ThemeCode>(THEME_OPTIONS.map((t) => t.code))
const VALID_LANGS = new Set<LanguageCode>(['en', 'ru', 'de', 'es', 'fr', 'zh'])

export function loadStoredTheme(): ThemeCode {
	const saved = readStorageString(STORAGE_THEME_KEY) as ThemeCode | null

	if (saved && VALID_THEMES.has(saved)) return saved

	return 'dark'
}

export function loadStoredLanguage(): LanguageCode {
	const saved = readStorageString(STORAGE_LANG_KEY) as LanguageCode | null

	if (saved && VALID_LANGS.has(saved)) return saved

	return 'en'
}

export function applyTheme(theme: ThemeCode): void {
	if (typeof document === 'undefined') return

	const meta =
		THEME_OPTIONS.find((item) => item.code === theme) ?? THEME_OPTIONS[0]

	document.documentElement.dataset.theme = meta.code
	document.documentElement.style.colorScheme = meta.isLight ? 'light' : 'dark'
}
