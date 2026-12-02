import { invoke, isTauri } from '@tauri-apps/api/core'
import type { HttpMethod } from '@/shared/config'
import { generateId } from '@/shared/lib'
import type {
	HttpResponseData,
	HttpResponseHeader,
	KeyValueItem,
	RequestAuth,
	RequestBody,
} from './types'

export function createKeyValueItem(
	key = '',
	value = '',
	enabled = true,
): KeyValueItem {
	return {
		id: generateId('kv'),
		key,
		value,
		enabled,
	}
}

export function createDefaultBody(): RequestBody {
	return {
		type: 'none',
		raw: '',
		formData: [],
		graphql: {
			query: '',
			variables: '{}',
		},
		grpc: {
			serviceMethod: '',
			proto: '',
			message: '{}',
		},
	}
}

export function createDefaultAuth(): RequestAuth {
	return {
		type: 'none',
		bearerToken: '',
		basicUsername: '',
		basicPassword: '',
		apiKeyName: '',
		apiKeyValue: '',
		apiKeyIn: 'header',
		oauth2: {
			grantType: 'client_credentials',
			authUrl: '',
			tokenUrl: '',
			redirectUri: 'http://127.0.0.1:43819/callback',
			clientId: '',
			clientSecret: '',
			scope: '',
			audience: '',
			username: '',
			password: '',
			usePkce: true,
			clientAuthMethod: 'body',
			headerPrefix: 'Bearer',
			accessToken: '',
			refreshToken: '',
		},
	}
}

export function interpolateVariables(
	text: string,
	variables: KeyValueItem[] = [],
): string {
	if (!text || !text.includes('{{') || variables.length === 0) return text

	const map = new Map<string, string>()

	for (const item of variables) {
		const key = item.key.trim()

		if (item.enabled && key) map.set(key, item.value)
	}

	if (map.size === 0) return text

	return text.replace(
		/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
		(match, name: string) => (map.has(name) ? (map.get(name) ?? '') : match),
	)
}

function splitUrlParts(url: string): {
	path: string
	query: string
	hash: string
} {
	const hashIndex = url.indexOf('#')
	const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url
	const hash = hashIndex >= 0 ? url.slice(hashIndex) : ''

	const queryIndex = withoutHash.indexOf('?')
	const path = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash
	const query = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : ''

	return { path, query, hash }
}

export function parseQueryFromUrl(
	url: string,
	existingParams: KeyValueItem[] = [],
): KeyValueItem[] {
	const { query } = splitUrlParts(url)
	const searchParams = new URLSearchParams(query)

	const nextEnabled: KeyValueItem[] = []
	const existingEnabledByKey = new Map<string, KeyValueItem[]>()

	for (const item of existingParams) {
		if (item.enabled && item.key.trim() !== '') {
			const bucket = existingEnabledByKey.get(item.key) ?? []

			bucket.push(item)
			existingEnabledByKey.set(item.key, bucket)
		}
	}

	searchParams.forEach((value, key) => {
		const bucket = existingEnabledByKey.get(key)
		const reused = bucket?.shift()

		nextEnabled.push(
			reused ? { ...reused, value } : createKeyValueItem(key, value, true),
		)
	})

	const preservedExtras = existingParams.filter(
		(item) => !item.enabled || item.key.trim() === '',
	)

	return [...nextEnabled, ...preservedExtras]
}

export function applyParamsToUrl(url: string, params: KeyValueItem[]): string {
	const { path, hash } = splitUrlParts(url)
	const searchParams = new URLSearchParams()

	for (const item of params) {
		if (item.enabled && item.key.trim() !== '') {
			searchParams.append(item.key.trim(), item.value)
		}
	}

	const queryString = searchParams.toString()

	return `${path}${queryString ? `?${queryString}` : ''}${hash}`
}

export function buildResolvedUrl(
	rawUrl: string,
	baseUrl: string,
	params: KeyValueItem[],
	auth?: RequestAuth,
	variables: KeyValueItem[] = [],
	defaultProtocol: 'http' | 'ws' = 'http',
): string {
	const trimmed = interpolateVariables(rawUrl, variables).trim()
	const cleanBase = interpolateVariables(baseUrl, variables)
		.trim()
		.replace(/\/+$/, '')

	let combined = ''

	if (/^(https?|wss?|grpc):\/\//i.test(trimmed)) {
		combined = trimmed
	} else if (cleanBase) {
		if (!trimmed) {
			combined = cleanBase
		} else if (trimmed.startsWith('?') || trimmed.startsWith('#')) {
			combined = `${cleanBase}${trimmed}`
		} else {
			combined = `${cleanBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`
		}
	} else if (trimmed) {
		if (trimmed.startsWith('/')) {
			combined = trimmed
		} else if (/^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)) {
			combined = `${defaultProtocol === 'ws' ? 'ws' : 'http'}://${trimmed}`
		} else {
			combined = `${defaultProtocol === 'ws' ? 'wss' : 'https'}://${trimmed}`
		}
	}

	if (!combined) return ''

	if (defaultProtocol === 'ws') {
		combined = combined
			.replace(/^http:\/\//i, 'ws://')
			.replace(/^https:\/\//i, 'wss://')
	}

	const { path, hash } = splitUrlParts(combined)
	const searchParams = new URLSearchParams()

	for (const item of params) {
		const key = interpolateVariables(item.key, variables).trim()

		if (item.enabled && key !== '')
			searchParams.append(key, interpolateVariables(item.value, variables))
	}

	if (
		auth?.type === 'api-key' &&
		auth.apiKeyIn === 'query' &&
		auth.apiKeyName?.trim()
	) {
		searchParams.append(
			interpolateVariables(auth.apiKeyName, variables).trim(),
			interpolateVariables(auth.apiKeyValue ?? '', variables),
		)
	}

	const queryString = searchParams.toString()

	return `${path}${queryString ? `?${queryString}` : ''}${hash}`
}

export function encodeBase64Utf8(value: string): string {
	const bytes = new TextEncoder().encode(value)
	let binary = ''

	for (const byte of bytes) {
		binary += String.fromCharCode(byte)
	}

	return btoa(binary)
}

export interface SendHttpRequestOptions {
	method: HttpMethod
	rawUrl: string
	baseUrl: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	body: RequestBody
	auth: RequestAuth
	variables?: KeyValueItem[]
	cookieHeader?: string
	signal?: AbortSignal
}

type BackendFormDataField = {
	key: string
	value: string
	fieldType?: 'text' | 'file'
	filePath?: string
	fileName?: string
	fileMimeType?: string
	fileDataBase64?: string
}

type BackendBodyPayload =
	| { kind: 'none' }
	| { kind: 'raw'; content: string }
	| { kind: 'formData'; fields: BackendFormDataField[] }

function raceWithAbort<T>(
	promise: Promise<T>,
	signal?: AbortSignal,
): Promise<T> {
	if (!signal) return promise
	if (signal.aborted)
		return Promise.reject(new DOMException('Aborted', 'AbortError'))

	return new Promise<T>((resolve, reject) => {
		const onAbort = () => {
			reject(new DOMException('Aborted', 'AbortError'))
		}

		signal.addEventListener('abort', onAbort, { once: true })

		promise.then(
			(value) => {
				signal.removeEventListener('abort', onAbort)
				resolve(value)
			},
			(err) => {
				signal.removeEventListener('abort', onAbort)
				reject(err)
			},
		)
	})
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

	if (cookieHeader && cookieHeader.trim()) {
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
		const token = interpolateVariables(
			auth.oauth2.accessToken,
			variables,
		).trim()
		const prefix = (
			auth.oauth2.headerPrefix ||
			auth.oauth2.tokenType ||
			'Bearer'
		).trim()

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

export async function sendHttpRequest(
	options: SendHttpRequestOptions,
): Promise<HttpResponseData> {
	const variables = options.variables ?? []
	const resolvedUrl = buildResolvedUrl(
		options.rawUrl,
		options.baseUrl,
		options.params,
		options.auth,
		variables,
	)

	if (!resolvedUrl) throw new Error('Enter a request URL before sending')

	let parsedUrl: URL

	try {
		parsedUrl = new URL(resolvedUrl)
	} catch {
		throw new Error(
			`Invalid URL: "${resolvedUrl}". Include a protocol (https://) or select an environment with a Base URL.`,
		)
	}

	const { headerList, explicitHeaderKeys } = buildRequestHeaderList(
		options.headers,
		options.auth,
		variables,
		options.cookieHeader,
	)

	let backendBody: BackendBodyPayload = { kind: 'none' }
	let fetchBody: BodyInit | undefined
	const isGraphql = options.method === 'GQL'
	const effectiveMethod = isGraphql ? 'POST' : options.method
	const allowsBody = effectiveMethod !== 'GET' && effectiveMethod !== 'HEAD'

	if (isGraphql) {
		const query = interpolateVariables(
			options.body.graphql?.query ?? '',
			variables,
		)
		const rawVars = interpolateVariables(
			options.body.graphql?.variables ?? '',
			variables,
		).trim()
		let parsedVars: unknown = undefined
		if (rawVars) {
			try {
				parsedVars = JSON.parse(rawVars)
			} catch {
				throw new Error('GraphQL variables must be valid JSON')
			}
		}

		if (!explicitHeaderKeys.has('content-type'))
			headerList.push({ key: 'Content-Type', value: 'application/json' })

		const gqlPayload = JSON.stringify(
			parsedVars !== undefined ? { query, variables: parsedVars } : { query },
		)
		backendBody = { kind: 'raw', content: gqlPayload }
		fetchBody = gqlPayload
	} else if (allowsBody && options.body.type !== 'none') {
		if (options.body.type === 'json') {
			if (!explicitHeaderKeys.has('content-type'))
				headerList.push({ key: 'Content-Type', value: 'application/json' })

			const raw = interpolateVariables(options.body.raw, variables)
			backendBody = { kind: 'raw', content: raw }
			fetchBody = raw
		} else if (options.body.type === 'text') {
			if (!explicitHeaderKeys.has('content-type')) {
				headerList.push({
					key: 'Content-Type',
					value: 'text/plain; charset=utf-8',
				})
			}

			const raw = interpolateVariables(options.body.raw, variables)

			backendBody = { kind: 'raw', content: raw }
			fetchBody = raw
		} else if (options.body.type === 'form-urlencoded') {
			if (!explicitHeaderKeys.has('content-type')) {
				headerList.push({
					key: 'Content-Type',
					value: 'application/x-www-form-urlencoded; charset=utf-8',
				})
			}

			const urlEncoded = new URLSearchParams()

			for (const item of options.body.formData) {
				const key = interpolateVariables(item.key, variables).trim()

				if (item.enabled && key)
					urlEncoded.append(key, interpolateVariables(item.value, variables))
			}

			const encoded = urlEncoded.toString()

			backendBody = { kind: 'raw', content: encoded }
			fetchBody = urlEncoded
		} else if (options.body.type === 'form-data') {
			const fields: BackendFormDataField[] = []
			const formData = new FormData()

			for (const item of options.body.formData) {
				const key = interpolateVariables(item.key, variables).trim()

				if (!item.enabled || !key) continue

				if (item.fieldType === 'file') {
					fields.push({
						key,
						value: item.fileName || item.value || '',
						fieldType: 'file',
						filePath: item.filePath,
						fileName: item.fileName,
						fileMimeType: item.fileMimeType,
						fileDataBase64: item.fileDataBase64,
					})
					if (item.fileDataBase64) {
						const bin = atob(item.fileDataBase64)
						const bytes = new Uint8Array(bin.length)

						for (let i = 0; i < bin.length; i++) {
							bytes[i] = bin.charCodeAt(i)
						}

						const blob = new Blob([bytes], {
							type: item.fileMimeType || 'application/octet-stream',
						})

						formData.append(key, blob, item.fileName || 'file.bin')
					}
				} else {
					const val = interpolateVariables(item.value, variables)

					fields.push({ key, value: val, fieldType: 'text' })
					formData.append(key, val)
				}
			}

			for (let i = headerList.length - 1; i >= 0; i--) {
				if (headerList[i].key.toLowerCase() === 'content-type')
					headerList.splice(i, 1)
			}

			backendBody = { kind: 'formData', fields }
			fetchBody = formData
		}
	}

	if (isTauri()) {
		try {
			return await raceWithAbort(
				invoke<HttpResponseData>('send_http_request', {
					payload: {
						method: effectiveMethod,
						url: parsedUrl.toString(),
						headers: headerList,
						body: backendBody,
					},
				}),
				options.signal,
			)
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') throw err

			throw new Error(
				typeof err === 'string'
					? err
					: err instanceof Error
						? err.message
						: String(err),
			)
		}
	}

	if (import.meta.env.DEV) {
		try {
			const proxyRes = await fetch('/__bat_proxy', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					method: effectiveMethod,
					url: parsedUrl.toString(),
					headers: headerList,
					body: backendBody,
				}),
				signal: options.signal,
			})

			const data = (await proxyRes.json()) as HttpResponseData & {
				error?: string
			}

			if (!proxyRes.ok || data.error)
				throw new Error(data.error || `Proxy error (${proxyRes.status})`)

			return data
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') throw err

			const message = err instanceof Error ? err.message : String(err)

			throw new Error(message)
		}
	}

	const requestHeaders = new Headers()

	for (const item of headerList) {
		requestHeaders.append(item.key, item.value)
	}

	const startedAt = performance.now()
	let response: Response

	try {
		response = await fetch(parsedUrl.toString(), {
			method: effectiveMethod,
			headers: requestHeaders,
			body: fetchBody,
			signal: options.signal,
		})
	} catch (err) {
		if (err instanceof DOMException && err.name === 'AbortError') throw err

		const message = err instanceof Error ? err.message : String(err)

		throw new Error(
			`Request failed (${message}). Check the URL, server availability, or CORS configuration.`,
		)
	}

	const buffer = await response.arrayBuffer()
	const durationMs = Math.max(1, Math.round(performance.now() - startedAt))
	const bodyText = new TextDecoder('utf-8').decode(buffer)

	const responseHeaders: HttpResponseHeader[] = []

	response.headers.forEach((value, key) => {
		responseHeaders.push({ key, value })
	})

	return {
		status: response.status,
		statusText: response.statusText,
		headers: responseHeaders,
		body: bodyText,
		contentType: response.headers.get('content-type') ?? '',
		durationMs,
		sizeBytes: buffer.byteLength,
		url: parsedUrl.toString(),
	}
}
