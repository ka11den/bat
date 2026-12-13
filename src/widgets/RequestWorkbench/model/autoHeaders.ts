import {
	type AutoKeyValueRow,
	type RequestSnapshot,
	requestContentType,
} from '@/entities/Request'
export function getAutoHeaders(
	snapshot: RequestSnapshot,
	cookieHeader: string,
	auto: string,
) {
	const effectiveAuth = snapshot.auth
	const rows: AutoKeyValueRow[] = []
	const explicitKeys = new Set(
		snapshot.headers
			.filter((h) => h.enabled && h.key.trim())
			.map((h) => h.key.trim().toLowerCase()),
	)

	const contentType = requestContentType(snapshot.method, snapshot.body)
	if (contentType && !explicitKeys.has('content-type'))
		rows.push({ key: 'Content-Type', value: contentType, note: auto })
	const authNote = auto

	if (
		effectiveAuth.type === 'bearer' &&
		effectiveAuth.bearerToken?.trim() &&
		!explicitKeys.has('authorization')
	) {
		rows.push({
			key: 'Authorization',
			value: 'Bearer ••••••••',
			note: authNote,
		})
	} else if (
		effectiveAuth.type === 'oauth2' &&
		effectiveAuth.oauth2?.accessToken?.trim() &&
		!explicitKeys.has('authorization')
	) {
		const prefix = (
			effectiveAuth.oauth2.headerPrefix ||
			effectiveAuth.oauth2.tokenType ||
			'Bearer'
		).trim()
		rows.push({
			key: 'Authorization',
			value: `${prefix ? `${prefix} ` : ''}••••••••`,
			note: 'OAuth 2.0',
		})
	} else if (
		effectiveAuth.type === 'basic' &&
		(effectiveAuth.basicUsername || effectiveAuth.basicPassword) &&
		!explicitKeys.has('authorization')
	) {
		rows.push({
			key: 'Authorization',
			value: 'Basic ••••••••',
			note: authNote,
		})
	} else if (
		effectiveAuth.type === 'aws-sigv4' &&
		effectiveAuth.awsSigV4?.accessKey &&
		!explicitKeys.has('authorization')
	) {
		rows.push({
			key: 'Authorization',
			value: 'AWS4-HMAC-SHA256 ••••••••',
			note: 'AWS SigV4',
		})
	} else if (
		effectiveAuth.type === 'digest' &&
		effectiveAuth.digest?.username &&
		!explicitKeys.has('authorization')
	) {
		rows.push({
			key: 'Authorization',
			value: 'Digest ••••••••',
			note: 'Digest',
		})
	} else if (
		effectiveAuth.type === 'api-key' &&
		effectiveAuth.apiKeyIn !== 'query' &&
		effectiveAuth.apiKeyName?.trim() &&
		!explicitKeys.has(effectiveAuth.apiKeyName.trim().toLowerCase())
	) {
		rows.push({
			key: effectiveAuth.apiKeyName.trim(),
			value: effectiveAuth.apiKeyValue ? '••••••••' : '',
			note: authNote,
		})
	}

	if (cookieHeader) {
		rows.push({
			key: 'Cookie',
			value: cookieHeader,
			note: 'Cookie Jar',
		})
	}

	return rows
}
