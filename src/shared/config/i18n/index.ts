import type { LanguageCode } from '../theme'
import { useSettings } from '../themeContext'
import { de } from './locales/de'
import { en } from './locales/en'
import { es } from './locales/es'
import { fr } from './locales/fr'
import { ru } from './locales/ru'
import { zh } from './locales/zh'
import type { TranslationDictionary } from './types'

const LOCALES: Record<LanguageCode, TranslationDictionary> = {
	en,
	ru,
	de,
	es,
	fr,
	zh,
}

const LOCALE_BCP47: Record<LanguageCode, string> = {
	en: 'en-US',
	ru: 'ru-RU',
	de: 'de-DE',
	es: 'es-ES',
	fr: 'fr-FR',
	zh: 'zh-CN',
}

export function useTranslation() {
	const { language } = useSettings()

	return {
		t: LOCALES[language] ?? LOCALES.en,
		language,
		localeTag: LOCALE_BCP47[language] ?? 'en-US',
	}
}
