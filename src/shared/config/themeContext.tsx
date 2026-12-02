import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from 'react'
import { writeStorageString } from './storage'
import {
	applyTheme,
	loadStoredLanguage,
	loadStoredTheme,
	STORAGE_LANG_KEY,
	STORAGE_THEME_KEY,
	type LanguageCode,
	type ThemeCode,
} from './theme'

interface SettingsContextValue {
	theme: ThemeCode
	language: LanguageCode
	setTheme: (theme: ThemeCode) => void
	setLanguage: (language: LanguageCode) => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
	const [theme, setThemeState] = useState<ThemeCode>(loadStoredTheme)
	const [language, setLanguageState] =
		useState<LanguageCode>(loadStoredLanguage)
	const transitionTimerRef = useRef<number | null>(null)

	useEffect(() => {
		applyTheme(theme)
		document.documentElement.lang = language

		return () => {
			if (transitionTimerRef.current !== null) {
				window.clearTimeout(transitionTimerRef.current)
			}
			document.documentElement.classList.remove('theme-transitioning')
		}
	}, [])

	const setTheme = useCallback((next: ThemeCode) => {
		const root = document.documentElement
		root.classList.add('theme-transitioning')
		applyTheme(next)
		writeStorageString(STORAGE_THEME_KEY, next)

		if (transitionTimerRef.current !== null) {
			window.clearTimeout(transitionTimerRef.current)
		}

		transitionTimerRef.current = window.setTimeout(() => {
			root.classList.remove('theme-transitioning')
			transitionTimerRef.current = null
		}, 340)

		setThemeState(next)
	}, [])

	const setLanguage = useCallback((next: LanguageCode) => {
		document.documentElement.lang = next
		writeStorageString(STORAGE_LANG_KEY, next)
		setLanguageState(next)
	}, [])

	const value = useMemo<SettingsContextValue>(
		() => ({
			theme,
			language,
			setTheme,
			setLanguage,
		}),
		[theme, language, setTheme, setLanguage],
	)

	return (
		<SettingsContext.Provider value={value}>
			{children}
		</SettingsContext.Provider>
	)
}

export function useSettings(): SettingsContextValue {
	const context = useContext(SettingsContext)

	if (!context)
		throw new Error('useSettings must be used within SettingsProvider')

	return context
}
