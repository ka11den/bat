import type { HttpMethod } from '@/entities/Request'

import styles from '../ui/HistoryPage/HistoryPage.module.css'

export type MethodFilter = 'ALL' | HttpMethod

export function getStatusTone(status: number | null, statusText?: string): string {
	if (status === null) return styles.statusError
	if (status === 0 && statusText === 'OK') return styles.statusSuccess
	if (status >= 200 && status < 300) return styles.statusSuccess
	if (status >= 300 && status < 400) return styles.statusRedirect
	if (status >= 400 && status < 500) return styles.statusClientError

	return styles.statusServerError
}

export function formatHistoryTime(timestamp: number, localeTag = 'en-US'): string {
	return new Date(timestamp).toLocaleString(localeTag, {
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	})
}
