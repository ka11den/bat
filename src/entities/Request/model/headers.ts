import type { KeyValueItem, RequestAuth } from './types'
import { interpolateVariables } from './url'
export function encodeBase64Utf8(value: string): string {
	const bytes = new TextEncoder().encode(value)
	let binary = ''

	for (const byte of bytes) {
		binary += String.fromCharCode(byte)
	}

	return btoa(binary)
}

export function buildRequestHeaderList(
	headers: KeyValueItem[],
	auth: RequestAuth,
	variables: KeyValueItem[] = [],
	cookieHeader?: string,
): {
	headerList: Array<{ key: string; value: string }>
	explicitHeaderKeys: Set<string>
} {
	const headerList: Array<{ key: string; value: string }> = []
	const explicitHeaderKeys = new Set<string>()

	for (const item of headers) {
		const key = interpolateVariables(item.key, variables).trim()

		if (item.enabled && key) {
			const value = interpolateVariables(item.value, variables)

			headerList.push({ key, value })
			explicitHeaderKeys.add(key.toLowerCase())
		}
	}

	if (cookieHeader?.trim()) {
		const existingCookieIdx = headerList.findIndex(
			(h) => h.key.toLowerCase() === 'cookie',
		)

		if (existingCookieIdx >= 0) {
			const existingVal = headerList[existingCookieIdx].value.trim()

			headerList[existingCookieIdx] = {
				key: headerList[existingCookieIdx].key,
				value: existingVal ? `${cookieHeader}; ${existingVal}` : cookieHeader,
			}
		} else {
			headerList.push({ key: 'Cookie', value: cookieHeader })
			explicitHeaderKeys.add('cookie')
		}
	}

	if (
		auth.type === 'bearer' &&
		auth.bearerToken?.trim() &&
		!explicitHeaderKeys.has('authorization')
	) {
		const token = interpolateVariables(auth.bearerToken, variables).trim()

		headerList.push({ key: 'Authorization', value: `Bearer ${token}` })
		explicitHeaderKeys.add('authorization')
	} else if (
		auth.type === 'oauth2' &&
		auth.oauth2?.accessToken?.trim() &&
		!explicitHeaderKeys.has('authorization')
	) {
		const token = interpolateVariables(auth.oauth2.accessToken, variables).trim()
		const prefix = (auth.oauth2.headerPrefix || auth.oauth2.tokenType || 'Bearer').trim()

		headerList.push({
			key: 'Authorization',
			value: prefix ? `${prefix} ${token}` : token,
		})

		explicitHeaderKeys.add('authorization')
	} else if (
		auth.type === 'basic' &&
		(auth.basicUsername || auth.basicPassword) &&
		!explicitHeaderKeys.has('authorization')
	) {
		const user = interpolateVariables(auth.basicUsername ?? '', variables)
		const pass = interpolateVariables(auth.basicPassword ?? '', variables)

		headerList.push({
			key: 'Authorization',
			value: `Basic ${encodeBase64Utf8(`${user}:${pass}`)}`,
		})

		explicitHeaderKeys.add('authorization')
	} else if (
		auth.type === 'api-key' &&
		auth.apiKeyIn !== 'query' &&
		auth.apiKeyName?.trim()
	) {
		const keyName = interpolateVariables(auth.apiKeyName, variables).trim()

		if (!explicitHeaderKeys.has(keyName.toLowerCase())) {
			headerList.push({
				key: keyName,
				value: interpolateVariables(auth.apiKeyValue ?? '', variables),
			})
			explicitHeaderKeys.add(keyName.toLowerCase())
		}
	}

	return { headerList, explicitHeaderKeys }
}
