import { useSettingsStore } from './settings.store'
import { resolveTheme, THEME_OPTIONS } from './theme'

export function bindDocumentSettings() {
	const root = document.documentElement
	const scheme = window.matchMedia('(prefers-color-scheme: light)')

	let timer: number | undefined

	const resetTransition = () => {
		window.clearTimeout(timer)
		root.classList.remove('theme-transitioning')
	}
	function sync() {
		const { theme, language, layoutSettings } = useSettingsStore.getState()
		const resolved = resolveTheme(theme, scheme.matches)

		if (!layoutSettings.enableAnimation) resetTransition()
		if (root.dataset.theme !== resolved && layoutSettings.enableAnimation) {
			resetTransition()
			root.classList.add('theme-transitioning')
			timer = window.setTimeout(resetTransition, 340)
		}

		root.dataset.theme = resolved
		root.style.colorScheme = THEME_OPTIONS.find((option) => option.code === resolved)
			?.isLight
			? 'light'
			: 'dark'
		root.dataset.animations = layoutSettings.enableAnimation ? 'on' : 'off'
		root.lang = language
	}
	sync()
	const unsubscribe = useSettingsStore.subscribe((next, prev) => {
		if (
			next.theme !== prev.theme ||
			next.language !== prev.language ||
			next.layoutSettings.enableAnimation !== prev.layoutSettings.enableAnimation
		)
			sync()
	})

	const onSchemeChange = () => {
		if (useSettingsStore.getState().theme === 'system') sync()
	}

	scheme.addEventListener('change', onSchemeChange)

	return () => {
		resetTransition()
		unsubscribe()
		scheme.removeEventListener('change', onSchemeChange)
	}
}
