import type { ReactNode } from 'react'
import { tryFormatJson } from '@/shared/lib'
import type { SelectOption } from '@/shared/ui'

export type ResponseBodyFormat = 'json' | 'xml' | 'html' | 'javascript' | 'text'
export type ResponseViewMode = 'pretty' | 'raw' | 'preview'

export const RESPONSE_FORMAT_OPTIONS: ReadonlyArray<
	SelectOption<ResponseBodyFormat>
> = [
	{ value: 'json', label: 'JSON' },
	{ value: 'xml', label: 'XML' },
	{ value: 'html', label: 'HTML' },
	{ value: 'javascript', label: 'JavaScript' },
	{ value: 'text', label: 'Text' },
]

const HIGHLIGHT_MAX_LEN = 100_000
const FORMAT_MAX_LEN = 200_000

const JSON_TOKEN_RE =
	/("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g

const JS_TOKEN_RE =
	/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|with|yield)\b|-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?)/g

const MARKUP_TOKEN_RE =
	/(<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![A-Za-z][^>]*>|<\/?[A-Za-z_][\w:.-]*(?:\s+[^<>]*?)?\/?>)/g

const TAG_ATTR_RE =
	/(\s+[A-Za-z_:][\w:.-]*)(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+)?/g

export function detectResponseFormat(
	contentType: string,
	body: string,
): ResponseBodyFormat {
	const ct = contentType.toLowerCase()
	if (ct.includes('json')) return 'json'
	if (ct.includes('html')) return 'html'
	if (ct.includes('xml') || ct.includes('svg')) return 'xml'
	if (ct.includes('javascript') || ct.includes('ecmascript')) {
		return 'javascript'
	}

	const trimmed = body.trimStart()
	const lowerHead = trimmed.slice(0, 64).toLowerCase()
	if (lowerHead.startsWith('<!doctype html') || lowerHead.startsWith('<html')) {
		return 'html'
	}
	if (lowerHead.startsWith('<?xml') || lowerHead.startsWith('<svg')) {
		return 'xml'
	}
	if (
		(trimmed.startsWith('{') || trimmed.startsWith('[')) &&
		tryFormatJson(body).valid
	) {
		return 'json'
	}
	if (trimmed.startsWith('<') && trimmed.endsWith('>')) {
		return 'xml'
	}

	return 'text'
}

export function formatMarkup(raw: string): string {
	if (!raw.trim() || raw.length > FORMAT_MAX_LEN) {
		return raw
	}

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
			trimmed.startsWith('<!--') ||
			trimmed.startsWith('<!') ||
			trimmed.startsWith('<?')

		if (isClosing) {
			indent = Math.max(0, indent - 1)
			lines.push(`${pad(indent)}${trimmed}`)
			continue
		}

		// Keep short inline <tag>text</tag> on one line when possible.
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

export interface FormattedResponseResult {
	text: string
	jsonValid: boolean | null
}

export function formatResponseBody(
	body: string,
	format: ResponseBodyFormat,
	viewMode: ResponseViewMode,
): FormattedResponseResult {
	if (viewMode !== 'pretty') {
		return { text: body, jsonValid: null }
	}

	if (format === 'json') {
		const check = tryFormatJson(body)
		return {
			text: check.valid ? check.formatted : body,
			jsonValid: check.valid,
		}
	}

	if (format === 'xml' || format === 'html') {
		return { text: formatMarkup(body), jsonValid: null }
	}

	return { text: body, jsonValid: null }
}

function renderHighlightedJson(
	text: string,
	styles: Record<string, string>,
): ReactNode {
	const nodes: ReactNode[] = []
	let lastIndex = 0
	let match: RegExpExecArray | null

	JSON_TOKEN_RE.lastIndex = 0
	while ((match = JSON_TOKEN_RE.exec(text)) !== null) {
		if (match.index > lastIndex) {
			nodes.push(text.slice(lastIndex, match.index))
		}
		const token = match[0]
		let cls = styles.tokNumber
		if (token.startsWith('"')) {
			cls = token.endsWith(':') ? styles.tokKey : styles.tokString
		} else if (token === 'true' || token === 'false') {
			cls = styles.tokBool
		} else if (token === 'null') {
			cls = styles.tokNull
		}
		nodes.push(
			<span key={match.index} className={cls}>
				{token}
			</span>,
		)
		lastIndex = JSON_TOKEN_RE.lastIndex
	}

	if (lastIndex < text.length) {
		nodes.push(text.slice(lastIndex))
	}

	return nodes
}

function renderTag(
	tag: string,
	baseKey: number,
	styles: Record<string, string>,
): ReactNode {
	const openMatch = tag.match(/^(<\/?)([A-Za-z_][\w:.-]*)([\s\S]*?)(\/?>)$/)
	if (!openMatch) {
		return (
			<span key={baseKey} className={styles.tokKey}>
				{tag}
			</span>
		)
	}

	const [, openBracket, tagName, attrChunk, closeBracket] = openMatch
	const attrNodes: ReactNode[] = []
	let lastIdx = 0
	let match: RegExpExecArray | null

	TAG_ATTR_RE.lastIndex = 0
	while ((match = TAG_ATTR_RE.exec(attrChunk)) !== null) {
		if (match.index > lastIdx) {
			attrNodes.push(attrChunk.slice(lastIdx, match.index))
		}
		const [, attrName, eq, attrVal] = match
		attrNodes.push(
			<span key={`${baseKey}-a-${match.index}`} className={styles.tokBool}>
				{attrName}
			</span>,
		)
		attrNodes.push(eq)
		if (attrVal) {
			attrNodes.push(
				<span key={`${baseKey}-v-${match.index}`} className={styles.tokString}>
					{attrVal}
				</span>,
			)
		}
		lastIdx = TAG_ATTR_RE.lastIndex
	}

	if (lastIdx < attrChunk.length) {
		attrNodes.push(attrChunk.slice(lastIdx))
	}

	return (
		<span key={baseKey}>
			<span className={styles.tokNull}>{openBracket}</span>
			<span className={styles.tokKey}>{tagName}</span>
			{attrNodes}
			<span className={styles.tokNull}>{closeBracket}</span>
		</span>
	)
}

function renderHighlightedMarkup(
	text: string,
	styles: Record<string, string>,
): ReactNode {
	const nodes: ReactNode[] = []
	let lastIndex = 0
	let match: RegExpExecArray | null

	MARKUP_TOKEN_RE.lastIndex = 0
	while ((match = MARKUP_TOKEN_RE.exec(text)) !== null) {
		if (match.index > lastIndex) {
			nodes.push(text.slice(lastIndex, match.index))
		}
		const token = match[0]
		if (token.startsWith('<!--')) {
			nodes.push(
				<span key={match.index} className={styles.tokNull}>
					{token}
				</span>,
			)
		} else if (
			token.startsWith('<!') ||
			token.startsWith('<?')
		) {
			nodes.push(
				<span key={match.index} className={styles.tokBool}>
					{token}
				</span>,
			)
		} else {
			nodes.push(renderTag(token, match.index, styles))
		}
		lastIndex = MARKUP_TOKEN_RE.lastIndex
	}

	if (lastIndex < text.length) {
		nodes.push(text.slice(lastIndex))
	}

	return nodes
}

function renderHighlightedJs(
	text: string,
	styles: Record<string, string>,
): ReactNode {
	const nodes: ReactNode[] = []
	let lastIndex = 0
	let match: RegExpExecArray | null

	JS_TOKEN_RE.lastIndex = 0
	while ((match = JS_TOKEN_RE.exec(text)) !== null) {
		if (match.index > lastIndex) {
			nodes.push(text.slice(lastIndex, match.index))
		}
		const token = match[0]
		let cls = styles.tokBool
		if (token.startsWith('//') || token.startsWith('/*')) {
			cls = styles.tokNull
		} else if (
			token.startsWith('"') ||
			token.startsWith("'") ||
			token.startsWith('`')
		) {
			cls = styles.tokString
		} else if (/^-?\d/.test(token)) {
			cls = styles.tokNumber
		} else if (
			token === 'true' ||
			token === 'false' ||
			token === 'null' ||
			token === 'undefined'
		) {
			cls = styles.tokKey
		}
		nodes.push(
			<span key={match.index} className={cls}>
				{token}
			</span>,
		)
		lastIndex = JS_TOKEN_RE.lastIndex
	}

	if (lastIndex < text.length) {
		nodes.push(text.slice(lastIndex))
	}

	return nodes
}

export function renderHighlightedResponse(
	text: string,
	format: ResponseBodyFormat,
	styles: Record<string, string>,
): ReactNode {
	if (text.length > HIGHLIGHT_MAX_LEN || format === 'text') {
		return text
	}

	if (format === 'json') {
		return renderHighlightedJson(text, styles)
	}

	if (format === 'xml' || format === 'html') {
		return renderHighlightedMarkup(text, styles)
	}

	if (format === 'javascript') {
		return renderHighlightedJs(text, styles)
	}

	return text
}
