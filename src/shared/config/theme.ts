export type ThemeCode = 'system' | 'dark' | 'vscode' | 'terminal' | 'light' | 'vesper'
type ThemeMeta = {
	code: ThemeCode
	label: string
	isLight: boolean
}

export const THEME_OPTIONS: ThemeMeta[] = [
	{
		code: 'dark',
		label: 'Dark',
		isLight: false,
	},
	{
		code: 'vscode',
		label: 'VScode',
		isLight: false,
	},
	{
		code: 'terminal',
		label: 'Terminal',
		isLight: false,
	},
	{
		code: 'light',
		label: 'Light',
		isLight: true,
	},
	{
		code: 'vesper',
		label: 'Vesper',
		isLight: true,
	},

	{
		code: 'system',
		label: 'System',
		isLight: false,
	},
]
export function isTheme(value: unknown): value is ThemeCode {
	return THEME_OPTIONS.some((option) => option.code === value)
}
export function resolveTheme(choice: ThemeCode, light: boolean) {
	return choice === 'system' ? (light ? 'light' : 'dark') : choice
}
