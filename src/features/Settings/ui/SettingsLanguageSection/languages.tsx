import type { ReactNode } from 'react'
import type { LanguageCode } from '@/shared/config'

import styles from '../SettingsModal/SettingsModal.module.css'

type LanguageOption = {
	code: LanguageCode
	label: string
	flag: ReactNode
}

export const LANGUAGES: LanguageOption[] = [
	{
		code: 'en',
		label: 'English',
		flag: (
			<svg
				className={styles.flag}
				viewBox='0 0 24 16'
				width='20'
				height='14'
				aria-hidden='true'
			>
				<rect width='24' height='16' fill='#012169' />
				<path d='M0 0 24 16M24 0 0 16' stroke='#fff' strokeWidth='3.2' />
				<path d='M0 0 24 16M24 0 0 16' stroke='#c8102e' strokeWidth='1.4' />
				<path d='M12 0v16M0 8h24' stroke='#fff' strokeWidth='5.4' />
				<path d='M12 0v16M0 8h24' stroke='#c8102e' strokeWidth='3.2' />
			</svg>
		),
	},
	{
		code: 'ru',
		label: 'Русский',
		flag: (
			<svg
				className={styles.flag}
				viewBox='0 0 24 16'
				width='20'
				height='14'
				aria-hidden='true'
			>
				<rect width='24' height='16' fill='#fff' />
				<rect y='5.33' width='24' height='5.34' fill='#0039a6' />
				<rect y='10.67' width='24' height='5.33' fill='#d52b1e' />
			</svg>
		),
	},
	{
		code: 'de',
		label: 'Deutsch',
		flag: (
			<svg
				className={styles.flag}
				viewBox='0 0 24 16'
				width='20'
				height='14'
				aria-hidden='true'
			>
				<rect width='24' height='16' fill='#000' />
				<rect y='5.33' width='24' height='5.34' fill='#dd0000' />
				<rect y='10.67' width='24' height='5.33' fill='#ffce00' />
			</svg>
		),
	},
	{
		code: 'es',
		label: 'Español',
		flag: (
			<svg
				className={styles.flag}
				viewBox='0 0 24 16'
				width='20'
				height='14'
				aria-hidden='true'
			>
				<rect width='24' height='16' fill='#aa151b' />
				<rect y='4' width='24' height='8' fill='#f1bf00' />
			</svg>
		),
	},
	{
		code: 'fr',
		label: 'Français',
		flag: (
			<svg
				className={styles.flag}
				viewBox='0 0 24 16'
				width='20'
				height='14'
				aria-hidden='true'
			>
				<rect width='24' height='16' fill='#fff' />
				<rect width='8' height='16' fill='#0055a4' />
				<rect x='16' width='8' height='16' fill='#ef4135' />
			</svg>
		),
	},
	{
		code: 'zh',
		label: '中文',
		flag: (
			<svg
				className={styles.flag}
				viewBox='0 0 24 16'
				width='20'
				height='14'
				aria-hidden='true'
			>
				<rect width='24' height='16' fill='#de2910' />
				<g fill='#ffde00'>
					<path
						d='m4.8 2 1.1 3.3H9.3L6.5 7.3l1.1 3.3-2.8-2-2.8 2 1.1-3.3L.3 5.3h3.4z'
						transform='translate(1.2 -.4) scale(.9)'
					/>
					<path
						d='m10 1.6.5 1.4h1.5l-1.2.9.5 1.4-1.3-.9-1.2.9.4-1.4-1.2-.9h1.5z'
						transform='scale(.85) translate(2.5 .5)'
					/>
					<path
						d='m10 1.6.5 1.4h1.5l-1.2.9.5 1.4-1.3-.9-1.2.9.4-1.4-1.2-.9h1.5z'
						transform='scale(.85) translate(5 3.4)'
					/>
					<path
						d='m10 1.6.5 1.4h1.5l-1.2.9.5 1.4-1.3-.9-1.2.9.4-1.4-1.2-.9h1.5z'
						transform='scale(.85) translate(5 6.6)'
					/>
					<path
						d='m10 1.6.5 1.4h1.5l-1.2.9.5 1.4-1.3-.9-1.2.9.4-1.4-1.2-.9h1.5z'
						transform='scale(.85) translate(2.5 9.2)'
					/>
				</g>
			</svg>
		),
	},
]
