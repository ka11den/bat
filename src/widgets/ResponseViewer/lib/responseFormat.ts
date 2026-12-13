import { tryFormatJson } from '@/shared/lib'
import type { SelectOption } from '@/shared/ui'

export type ResponseBodyFormat = 'json' | 'xml' | 'html' | 'javascript' | 'text'
export type ResponseViewMode = 'pretty' | 'raw' | 'preview'

export const RESPONSE_FORMAT_OPTIONS: ReadonlyArray<SelectOption<ResponseBodyFormat>> = [
	{ value: 'json', label: 'JSON' },
	{ value: 'xml', label: 'XML' },
	{ value: 'html', label: 'HTML' },
	{ value: 'javascript', label: 'JavaScript' },
	{ value: 'text', label: 'Text' },
]

const FORMAT_MAX_LEN = 200_000

export function detectResponseFormat(
	contentType: string,
	body: string,
): ResponseBodyFormat {
	const ct = contentType.toLowerCase()
	if (ct.includes('json')) return 'json'
	if (ct.includes('html')) return 'html'
	if (ct.includes('xml') || ct.includes('svg')) return 'xml'
	if (ct.includes('javascript') || ct.includes('ecmascript')) return 'javascript'

	const trimmed = body.trimStart()
	const lowerHead = trimmed.slice(0, 64).toLowerCase()

	if (lowerHead.startsWith('<!doctype html') || lowerHead.startsWith('<html'))
		return 'html'

	if (lowerHead.startsWith('<?xml') || lowerHead.startsWith('<svg')) return 'xml'

	if ((trimmed.startsWith('{') || trimmed.startsWith('[')) && tryFormatJson(body).valid) {
		return 'json'
	}

	if (trimmed.startsWith('<') && trimmed.endsWith('>')) return 'xml'

	return 'text'
}

function formatMarkup(raw: string): string {
	if (!raw.trim() || raw.length > FORMAT_MAX_LEN) return raw

	const tokens = raw
		.replace(/>\s+</g, '><')
		.split(/(<[^>]+>)/g)
		.filter((part) => part.length > 0)

	const lines: string[] = []
	let indent = 0
	const pad = (level: number) => '  '.repeat(Math.max(0, level))

	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i]
		const trimmed = token.trim()

		if (!trimmed) continue

		if (!trimmed.startsWith('<')) {
			lines.push(`${pad(indent)}${trimmed}`)

			continue
		}

		const isClosing = /^<\//.test(trimmed)
		const isSelfClosing =
			/\/>$/.test(trimmed) ||
			/^<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b/i.test(
				trimmed,
			)
		const isSpecial =
			trimmed.startsWith('<!--') || trimmed.startsWith('<!') || trimmed.startsWith('<?')

		if (isClosing) {
			indent = Math.max(0, indent - 1)
			lines.push(`${pad(indent)}${trimmed}`)
			continue
		}

		const next = tokens[i + 1]
		const afterNext = tokens[i + 2]

		if (
			!isSelfClosing &&
			!isSpecial &&
			next &&
			!next.trim().startsWith('<') &&
			afterNext &&
			/^<\//.test(afterNext.trim()) &&
			next.trim().length <= 80 &&
			!next.includes('\n')
		) {
			lines.push(`${pad(indent)}${trimmed}${next.trim()}${afterNext.trim()}`)
			i += 2

			continue
		}

		lines.push(`${pad(indent)}${trimmed}`)

		if (!isSelfClosing && !isSpecial) {
			indent += 1
		}
	}

	return lines.join('\n')
}

type FormattedResponseResult = {
	text: string
	jsonValid: boolean | null
}

export function formatResponseBody(
	body: string,
	format: ResponseBodyFormat,
	viewMode: ResponseViewMode,
): FormattedResponseResult {
	if (viewMode !== 'pretty') return { text: body, jsonValid: null }

	if (format === 'json') {
		const check = tryFormatJson(body)

		return {
			text: check.valid ? check.formatted : body,
			jsonValid: check.valid,
		}
	}

	if (format === 'xml' || format === 'html')
		return { text: formatMarkup(body), jsonValid: null }

	return { text: body, jsonValid: null }
}

export function getStatusTone(
	status: number,
	statusText?: string,
): 'success' | 'redirect' | 'clientError' | 'serverError' {
	if (status === 0 && statusText === 'OK') return 'success'
	if (status >= 200 && status < 300) return 'success'
	if (status >= 300 && status < 400) return 'redirect'
	if (status >= 400 && status < 500) return 'clientError'

	return 'serverError'
}

export function guessExtensionFromContentType(ct: string): string {
	const lower = ct.toLowerCase()
	if (lower.includes('json')) return 'json'
	if (lower.includes('html')) return 'html'
	if (lower.includes('xml')) return 'xml'
	if (lower.includes('png')) return 'png'
	if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg'
	if (lower.includes('gif')) return 'gif'
	if (lower.includes('webp')) return 'webp'
	if (lower.includes('pdf')) return 'pdf'
	if (lower.includes('zip')) return 'zip'

	return 'txt'
}

export function formatTime(ts: number, localeTag: string): string {
	return new Date(ts).toLocaleTimeString(localeTag, {
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	})
}

export function formatMessageData(raw: string): string {
	const check = tryFormatJson(raw)

	if (check.valid && (raw.trimStart().startsWith('{') || raw.trimStart().startsWith('[')))
		return check.formatted

	return raw
}
