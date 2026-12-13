import type { CollectionRequest } from '@/entities/Collection'
import {
	buildRequestHeaderList,
	buildResolvedUrl,
	createDefaultAuth,
	createDefaultBody,
	createKeyValueItem,
	HTTP_METHODS,
	type HttpMethod,
	interpolateVariables,
	type KeyValueItem,
	parseQueryFromUrl,
	type RequestAuth,
	type RequestBody,
	requestContentType,
} from '@/entities/Request'
import { generateId } from '@/shared/lib'

function tokenizeShellCommand(raw: string): string[] {
	const normalized = raw.replace(/\\\r?\n/g, ' ').trim()
	const tokens: string[] = []
	let current = ''
	let inSingle = false
	let inDouble = false
	let hasToken = false

	for (let i = 0; i < normalized.length; i++) {
		const ch = normalized[i]

		if (inSingle) {
			if (ch === "'") {
				inSingle = false
			} else {
				current += ch
			}
			hasToken = true

			continue
		}

		if (inDouble) {
			if (ch === '\\' && i + 1 < normalized.length) {
				const next = normalized[i + 1]

				if (next === '"' || next === '\\' || next === '$' || next === '`') {
					current += next
					i += 1
					hasToken = true

					continue
				}
			}

			if (ch === '"') {
				inDouble = false
			} else {
				current += ch
			}

			hasToken = true

			continue
		}

		if (ch === '$' && normalized[i + 1] === "'") {
			i += 2
			hasToken = true
			while (i < normalized.length && normalized[i] !== "'") {
				if (normalized[i] === '\\' && i + 1 < normalized.length) {
					const esc = normalized[i + 1]
					i += 1
					if (esc === 'n') current += '\n'
					else if (esc === 'r') current += '\r'
					else if (esc === 't') current += '\t'
					else current += esc
				} else {
					current += normalized[i]
				}
				i += 1
			}

			continue
		}

		if (ch === "'") {
			inSingle = true
			hasToken = true

			continue
		}

		if (ch === '"') {
			inDouble = true
			hasToken = true

			continue
		}

		if (ch === '\\' && i + 1 < normalized.length) {
			current += normalized[i + 1]
			i += 1
			hasToken = true

			continue
		}

		if (/\s/.test(ch)) {
			if (hasToken) {
				tokens.push(current)
				current = ''
				hasToken = false
			}

			continue
		}

		current += ch
		hasToken = true
	}

	if (hasToken) tokens.push(current)

	return tokens
}

function decodeBase64Basic(encoded: string): { user: string; pass: string } | null {
	try {
		const decoded = atob(encoded.trim())
		const idx = decoded.indexOf(':')

		if (idx < 0) return { user: decoded, pass: '' }

		return { user: decoded.slice(0, idx), pass: decoded.slice(idx + 1) }
	} catch (err) {
		console.warn('[curl] Invalid Basic Auth base64 string:', err)

		return null
	}
}

export function looksLikeCurl(text: string): boolean {
	return /^\s*curl(?:\s|$)/i.test(text)
}

export function parseCurlCommand(rawCommand: string): CollectionRequest {
	const tokens = tokenizeShellCommand(rawCommand)

	if (tokens.length === 0) throw new Error('Empty cURL command')

	let startIdx = 0

	if (tokens[0].toLowerCase() === 'curl' || tokens[0].toLowerCase().endsWith('/curl')) {
		startIdx = 1
	}

	let explicitMethod: string | null = null
	let forceGet = false
	let url = ''

	const headers: KeyValueItem[] = []
	const dataParts: string[] = []
	const urlEncodedParts: string[] = []
	const formParts: KeyValueItem[] = []

	let auth: RequestAuth = createDefaultAuth()

	for (let i = startIdx; i < tokens.length; i++) {
		const token = tokens[i]

		const consumeNext = (): string => {
			if (i + 1 < tokens.length) {
				i += 1
				return tokens[i]
			}

			return ''
		}

		if (token === '-X' || token === '--request') {
			explicitMethod = consumeNext().trim().toUpperCase()
		} else if (token.startsWith('-X') && token.length > 2) {
			explicitMethod = token.slice(2).trim().toUpperCase()
		} else if (token === '-I' || token === '--head') {
			explicitMethod = 'HEAD'
		} else if (token === '-G' || token === '--get') {
			forceGet = true
		} else if (token === '--url') {
			url = consumeNext()
		} else if (token === '-H' || token === '--header') {
			const hdr = consumeNext()
			const colonIdx = hdr.indexOf(':')

			if (colonIdx > 0) {
				const key = hdr.slice(0, colonIdx).trim()
				const value = hdr.slice(colonIdx + 1).trim()

				if (key.toLowerCase() === 'authorization' && auth.type === 'none') {
					if (/^Bearer\s+/i.test(value)) {
						auth = {
							...createDefaultAuth(),
							type: 'bearer',
							bearerToken: value.replace(/^Bearer\s+/i, '').trim(),
						}

						continue
					}

					if (/^Basic\s+/i.test(value)) {
						const creds = decodeBase64Basic(value.replace(/^Basic\s+/i, ''))

						if (creds) {
							auth = {
								...createDefaultAuth(),
								type: 'basic',
								basicUsername: creds.user,
								basicPassword: creds.pass,
							}

							continue
						}
					}
				}
				headers.push(createKeyValueItem(key, value, true))
			}
		} else if (token === '-u' || token === '--user') {
			const creds = consumeNext()
			const sep = creds.indexOf(':')
			auth = {
				...createDefaultAuth(),
				type: 'basic',
				basicUsername: sep >= 0 ? creds.slice(0, sep) : creds,
				basicPassword: sep >= 0 ? creds.slice(sep + 1) : '',
			}
		} else if (token === '-A' || token === '--user-agent') {
			headers.push(createKeyValueItem('User-Agent', consumeNext(), true))
		} else if (token === '-b' || token === '--cookie') {
			headers.push(createKeyValueItem('Cookie', consumeNext(), true))
		} else if (
			token === '-d' ||
			token === '--data' ||
			token === '--data-raw' ||
			token === '--data-binary' ||
			token === '--data-ascii'
		) {
			dataParts.push(consumeNext())
		} else if (token === '--data-urlencode') {
			urlEncodedParts.push(consumeNext())
		} else if (token === '-F' || token === '--form' || token === '--form-string') {
			const rawForm = consumeNext()
			const eqIdx = rawForm.indexOf('=')

			if (eqIdx > 0) {
				const key = rawForm.slice(0, eqIdx).trim()
				const val = rawForm.slice(eqIdx + 1).trim()

				if (token !== '--form-string' && val.startsWith('@')) {
					const filePath = val.slice(1).split(';')[0].trim()
					const fileName = filePath.split(/[/\\]/).pop() || filePath

					formParts.push({
						id: generateId('kv'),
						key,
						value: fileName,
						enabled: true,
						fieldType: 'file',
						filePath,
						fileName,
					})
				} else {
					formParts.push(createKeyValueItem(key, val, true))
				}
			}
		} else if (token === '--json') {
			dataParts.push(consumeNext())

			if (!headers.some((h) => h.key.toLowerCase() === 'content-type')) {
				headers.push(createKeyValueItem('Content-Type', 'application/json', true))
			}
		} else if (
			token === '-k' ||
			token === '--insecure' ||
			token === '-L' ||
			token === '--location' ||
			token === '-s' ||
			token === '--silent' ||
			token === '-S' ||
			token === '--show-error' ||
			token === '-v' ||
			token === '--verbose' ||
			token === '--compressed' ||
			token === '-i' ||
			token === '--include'
		) {
		} else if (
			token === '--connect-timeout' ||
			token === '--max-time' ||
			token === '-m' ||
			token === '-o' ||
			token === '--output' ||
			token === '-x' ||
			token === '--proxy'
		) {
			consumeNext()
		} else if (!token.startsWith('-') && !url) {
			url = token
		}
	}

	if (!url) throw new Error('No request URL found in cURL command')

	let method: HttpMethod = 'GET'

	if (forceGet) {
		method = 'GET'
	} else if (explicitMethod && HTTP_METHODS.includes(explicitMethod as HttpMethod)) {
		method = explicitMethod as HttpMethod
	} else if (dataParts.length > 0 || urlEncodedParts.length > 0 || formParts.length > 0) {
		method = 'POST'
	}

	const body: RequestBody = createDefaultBody()
	const contentTypeHeader =
		headers.find((h) => h.key.toLowerCase() === 'content-type')?.value.toLowerCase() ?? ''

	if (formParts.length > 0) {
		body.type = 'form-data'
		body.formData = formParts
	} else if (urlEncodedParts.length > 0) {
		body.type = 'form-urlencoded'
		body.formData = urlEncodedParts.map((part) => {
			const idx = part.indexOf('=')

			return idx >= 0
				? createKeyValueItem(part.slice(0, idx), part.slice(idx + 1), true)
				: createKeyValueItem(part, '', true)
		})
	} else if (dataParts.length > 0) {
		const joined = dataParts.join('&')
		if (forceGet) {
			const extraParams = parseQueryFromUrl(`?${joined}`)

			url = url.includes('?') ? `${url}&${joined}` : `${url}?${joined}`

			void extraParams
		} else if (contentTypeHeader.includes('application/x-www-form-urlencoded')) {
			body.type = 'form-urlencoded'

			const sp = new URLSearchParams(joined)

			sp.forEach((value, key) => {
				body.formData.push(createKeyValueItem(key, value, true))
			})
		} else {
			let isJson = contentTypeHeader.includes('json')

			if (!isJson) {
				const trimmed = joined.trim()

				if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
					try {
						JSON.parse(trimmed)
						isJson = true
					} catch (err) {
						console.warn('[curl] Body looks like JSON but failed validation:', err)
						isJson = false
					}
				}
			}

			if (isJson) {
				try {
					const parsed = JSON.parse(joined) as Record<string, unknown>

					if (
						typeof parsed === 'object' &&
						parsed !== null &&
						!Array.isArray(parsed) &&
						typeof parsed.query === 'string' &&
						url.toLowerCase().includes('graphql')
					) {
						method = 'GQL'
						body.graphql = {
							query: parsed.query,
							variables: parsed.variables
								? JSON.stringify(parsed.variables, null, 2)
								: '{}',
						}
					} else {
						body.type = 'json'
						body.raw = JSON.stringify(parsed, null, 2)
					}
				} catch (err) {
					console.warn('[curl] Failed to parse JSON body:', err)
					body.type = 'json'
					body.raw = joined
				}
			} else {
				body.type = 'text'
				body.raw = joined
			}
		}
	}

	const params = parseQueryFromUrl(url)
	let name = `${method} ${url}`

	try {
		const parsedUrl = new URL(
			url.startsWith('http')
				? url
				: `https://example.com${url.startsWith('/') ? '' : '/'}${url}`,
		)
		name = `${method} ${parsedUrl.pathname || '/'}`
	} catch (err) {
		console.warn('[curl] Failed to extract URL path for request name:', err)
	}

	return {
		id: generateId('req'),
		name,
		method,
		url,
		params,
		headers,
		body,
		auth,
	}
}

export function escapeShellSingleQuote(val: string): string {
	return `'${val.replace(/'/g, `'\\''`)}'`
}

export function exportRequestToCurl(
	req: CollectionRequest,
	baseUrl = '',
	variables: KeyValueItem[] = [],
): string {
	const params = req.params ?? parseQueryFromUrl(req.url)
	const auth = req.auth ?? createDefaultAuth()
	const body = req.body ?? createDefaultBody()
	const resolvedUrl =
		buildResolvedUrl(req.url, baseUrl, params, auth, variables) ||
		interpolateVariables(req.url, variables)

	const isGraphql = req.method === 'GQL'
	const effectiveMethod = isGraphql
		? 'POST'
		: req.method === 'WS' || req.method === 'SSE' || req.method === 'GRPC'
			? 'GET'
			: req.method

	const { headerList, explicitHeaderKeys } = buildRequestHeaderList(
		req.headers ?? [],
		auth,
		variables,
	)

	const lines: string[] = [
		`curl -X ${effectiveMethod} ${escapeShellSingleQuote(resolvedUrl)}`,
	]

	const contentType = requestContentType(req.method, body)
	if (
		contentType &&
		(isGraphql || body.type !== 'form-data') &&
		!explicitHeaderKeys.has('content-type')
	) {
		headerList.push({ key: 'Content-Type', value: contentType })
	}

	for (const hdr of headerList) {
		if (
			!isGraphql &&
			body.type === 'form-data' &&
			hdr.key.toLowerCase() === 'content-type'
		)
			continue

		lines.push(`  -H ${escapeShellSingleQuote(`${hdr.key}: ${hdr.value}`)}`)
	}

	if (isGraphql) {
		const query = interpolateVariables(body.graphql?.query ?? '', variables)
		const rawVars = interpolateVariables(body.graphql?.variables ?? '', variables).trim()

		let parsedVars: unknown

		try {
			parsedVars = rawVars ? JSON.parse(rawVars) : undefined
		} catch (err) {
			console.warn('[curl] Invalid GraphQL variables JSON on export:', err)
			parsedVars = undefined
		}

		const gqlJson = JSON.stringify(
			parsedVars !== undefined ? { query, variables: parsedVars } : { query },
		)

		lines.push(`-d ${escapeShellSingleQuote(gqlJson)}`)
	} else if (effectiveMethod !== 'GET' && effectiveMethod !== 'HEAD') {
		if (body.type === 'binary' && body.binaryFile) {
			const file = body.binaryFile.filePath || body.binaryFile.fileName || 'file.bin'
			lines.push(`  --data-binary ${escapeShellSingleQuote(`@${file}`)}`)
		} else if (['json', 'text', 'xml', 'yaml'].includes(body.type)) {
			const content = interpolateVariables(body.raw, variables)

			if (content) lines.push(`  --data-raw ${escapeShellSingleQuote(content)}`)
		} else if (body.type === 'form-urlencoded') {
			for (const item of body.formData) {
				const k = interpolateVariables(item.key, variables).trim()

				if (item.enabled && k) {
					const v = interpolateVariables(item.value, variables)

					lines.push(`  --data-urlencode ${escapeShellSingleQuote(`${k}=${v}`)}`)
				}
			}
		} else if (body.type === 'form-data') {
			for (const item of body.formData) {
				const k = interpolateVariables(item.key, variables).trim()

				if (!item.enabled || !k) continue

				if (item.fieldType === 'file') {
					const fileRef = item.filePath || item.fileName || 'file.bin'

					lines.push(`  -F ${escapeShellSingleQuote(`${k}=@${fileRef}`)}`)
				} else {
					const v = interpolateVariables(item.value, variables)

					lines.push(`  --form-string ${escapeShellSingleQuote(`${k}=${v}`)}`)
				}
			}
		}
	}

	return lines.join(' \\\n')
}
