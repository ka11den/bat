import type { AwsSigV4Config, DigestAuthConfig } from './types'

function toHex(bytes: ArrayBuffer | Uint8Array): string {
	const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
	let hex = ''
	for (let i = 0; i < arr.length; i++) {
		hex += arr[i].toString(16).padStart(2, '0')
	}
	return hex
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
	const bytes =
		typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data)
	const digest = await crypto.subtle.digest('SHA-256', bytes)
	return toHex(digest)
}

async function hmacSha256(
	key: Uint8Array | ArrayBuffer,
	message: string,
): Promise<ArrayBuffer> {
	const keyBytes = key instanceof Uint8Array ? new Uint8Array(key) : new Uint8Array(key)
	const cryptoKey = await crypto.subtle.importKey(
		'raw',
		keyBytes,
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign'],
	)
	return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(message))
}

function encodeRfc3986(str: string): string {
	return encodeURIComponent(str).replace(
		/[!'()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
	)
}

export async function computeAwsSigV4Headers(params: {
	method: string
	url: string
	headers: Array<{ key: string; value: string }>
	bodyText: string
	config: AwsSigV4Config
}): Promise<Array<{ key: string; value: string }>> {
	const accessKey = params.config.accessKey.trim()
	const secretKey = params.config.secretKey
	if (!accessKey || !secretKey) return []

	const region = params.config.region.trim() || 'us-east-1'
	const service = params.config.service.trim() || 'execute-api'

	const parsed = new URL(params.url)
	const now = new Date()
	const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
	const dateStamp = amzDate.slice(0, 8)

	const payloadHash = await sha256Hex(params.bodyText)
	const canonicalUri =
		parsed.pathname
			.split('/')
			.map((seg) => encodeRfc3986(decodeURIComponent(seg)))
			.join('/') || '/'

	const queryPairs: Array<[string, string]> = []
	parsed.searchParams.forEach((value, key) => {
		queryPairs.push([encodeRfc3986(key), encodeRfc3986(value)])
	})
	const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
	queryPairs.sort((a, b) => compare(a[0], b[0]) || compare(a[1], b[1]))
	const canonicalQuery = queryPairs.map(([k, v]) => `${k}=${v}`).join('&')

	const extraHeaders: Array<{ key: string; value: string }> = [
		{ key: 'X-Amz-Date', value: amzDate },
		{ key: 'X-Amz-Content-Sha256', value: payloadHash },
	]
	if (params.config.sessionToken?.trim()) {
		extraHeaders.push({
			key: 'X-Amz-Security-Token',
			value: params.config.sessionToken.trim(),
		})
	}

	const headerMap = new Map<string, string>()
	headerMap.set('host', parsed.host)
	for (const h of params.headers) {
		const lower = h.key.trim().toLowerCase()
		if (!lower || lower === 'authorization') continue
		headerMap.set(lower, h.value.trim().replace(/\s+/g, ' '))
	}
	for (const h of extraHeaders) {
		headerMap.set(h.key.toLowerCase(), h.value)
	}

	const sortedKeys = Array.from(headerMap.keys()).sort()
	const canonicalHeaders = sortedKeys
		.map((k) => `${k}:${headerMap.get(k) ?? ''}\n`)
		.join('')
	const signedHeaders = sortedKeys.join(';')

	const canonicalRequest = [
		params.method.toUpperCase(),
		canonicalUri,
		canonicalQuery,
		canonicalHeaders,
		signedHeaders,
		payloadHash,
	].join('\n')

	const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
	const stringToSign = [
		'AWS4-HMAC-SHA256',
		amzDate,
		credentialScope,
		await sha256Hex(canonicalRequest),
	].join('\n')

	const kDate = await hmacSha256(new TextEncoder().encode(`AWS4${secretKey}`), dateStamp)
	const kRegion = await hmacSha256(kDate, region)
	const kService = await hmacSha256(kRegion, service)
	const kSigning = await hmacSha256(kService, 'aws4_request')
	const signature = toHex(await hmacSha256(kSigning, stringToSign))

	return [
		...extraHeaders,
		{
			key: 'Authorization',
			value: `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
		},
	]
}

// Compact RFC 1321 MD5 for HTTP Digest auth challenge-response
function md5Hex(input: string): string {
	const bytes = new TextEncoder().encode(input)
	const len = bytes.length
	const paddedLen = (((len + 8) >>> 6) + 1) * 64
	const padded = new Uint8Array(paddedLen)
	padded.set(bytes)
	padded[len] = 0x80
	const bitLen = len * 8
	const view = new DataView(padded.buffer)
	view.setUint32(paddedLen - 8, bitLen >>> 0, true)
	view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000), true)

	let a0 = 0x67452301
	let b0 = 0xefcdab89
	let c0 = 0x98badcfe
	let d0 = 0x10325476

	const s = [
		7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14,
		20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11,
		16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
	]
	const K = Array.from(
		{ length: 64 },
		(_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0,
	)

	for (let offset = 0; offset < paddedLen; offset += 64) {
		const M = new Uint32Array(16)
		for (let j = 0; j < 16; j++) {
			M[j] = view.getUint32(offset + j * 4, true)
		}
		let A = a0
		let B = b0
		let C = c0
		let D = d0
		for (let i = 0; i < 64; i++) {
			let F: number
			let g: number
			if (i < 16) {
				F = (B & C) | (~B & D)
				g = i
			} else if (i < 32) {
				F = (D & B) | (~D & C)
				g = (5 * i + 1) % 16
			} else if (i < 48) {
				F = B ^ C ^ D
				g = (3 * i + 5) % 16
			} else {
				F = C ^ (B | ~D)
				g = (7 * i) % 16
			}
			const temp = D
			D = C
			C = B
			const sum = (A + F + K[i] + M[g]) >>> 0
			const rot = (sum << s[i]) | (sum >>> (32 - s[i]))
			B = (B + rot) >>> 0
			A = temp
		}
		a0 = (a0 + A) >>> 0
		b0 = (b0 + B) >>> 0
		c0 = (c0 + C) >>> 0
		d0 = (d0 + D) >>> 0
	}

	const out = new Uint8Array(16)
	const outView = new DataView(out.buffer)
	outView.setUint32(0, a0, true)
	outView.setUint32(4, b0, true)
	outView.setUint32(8, c0, true)
	outView.setUint32(12, d0, true)
	return toHex(out)
}

function parseDigestChallenge(headerValue: string): Record<string, string> | null {
	if (!/^\s*digest\s+/i.test(headerValue)) return null
	const body = headerValue.replace(/^\s*digest\s+/i, '')
	const map: Record<string, string> = {}
	const regex = /([a-zA-Z0-9_-]+)=(?:"([^"]*)"|([^,\s]+))/g
	for (const m of body.matchAll(regex)) {
		map[m[1].toLowerCase()] = m[2] ?? m[3] ?? ''
	}
	return map
}

export async function computeDigestAuthHeader(params: {
	wwwAuthenticate: string
	method: string
	url: string
	config: DigestAuthConfig
}): Promise<string | null> {
	const challenge = parseDigestChallenge(params.wwwAuthenticate)
	if (!challenge?.realm || !challenge.nonce) return null

	const algorithm = (challenge.algorithm ?? 'MD5').toUpperCase()
	const hashFn = async (val: string) =>
		algorithm.startsWith('SHA-256') ? sha256Hex(val) : md5Hex(val)

	const parsedUrl = new URL(params.url)
	const uri = `${parsedUrl.pathname}${parsedUrl.search}`
	const qopRaw = challenge.qop ?? ''
	const qop = qopRaw
		.split(',')
		.map((s) => s.trim())
		.includes('auth')
		? 'auth'
		: undefined

	const cnonceBytes = new Uint8Array(8)
	crypto.getRandomValues(cnonceBytes)
	const cnonce = toHex(cnonceBytes)
	const nc = '00000001'

	let ha1 = await hashFn(
		`${params.config.username}:${challenge.realm}:${params.config.password}`,
	)
	if (algorithm.endsWith('-SESS')) {
		ha1 = await hashFn(`${ha1}:${challenge.nonce}:${cnonce}`)
	}

	const ha2 = await hashFn(`${params.method.toUpperCase()}:${uri}`)

	const response = qop
		? await hashFn(`${ha1}:${challenge.nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
		: await hashFn(`${ha1}:${challenge.nonce}:${ha2}`)

	const parts = [
		`username="${params.config.username}"`,
		`realm="${challenge.realm}"`,
		`nonce="${challenge.nonce}"`,
		`uri="${uri}"`,
		`algorithm=${algorithm}`,
		`response="${response}"`,
	]
	if (challenge.opaque) parts.push(`opaque="${challenge.opaque}"`)
	if (qop) {
		parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`)
	}

	return `Digest ${parts.join(', ')}`
}
