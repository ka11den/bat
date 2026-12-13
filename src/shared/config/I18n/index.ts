import { useLanguage } from '../settings.selector'
import type { LanguageCode } from '../settings.types'
import { de } from './Locales/de'
import { en } from './Locales/en'
import { es } from './Locales/es'
import { fr } from './Locales/fr'
import { ru } from './Locales/ru'
import { zh } from './Locales/zh'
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
	const language = useLanguage()

	return {
		t: LOCALES[language] ?? LOCALES.en,
		language,
		localeTag: LOCALE_BCP47[language] ?? 'en-US',
	}
}
