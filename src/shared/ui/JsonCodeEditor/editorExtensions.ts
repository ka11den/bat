import { defaultKeymap } from '@codemirror/commands'
import {
	HighlightStyle,
	indentService,
	StreamLanguage,
	syntaxTree,
} from '@codemirror/language'
import type { Diagnostic } from '@codemirror/lint'
import { type EditorState, Prec, RangeSetBuilder } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

export const codeHighlightStyle = HighlightStyle.define([
	{ tag: tags.propertyName, color: 'var(--tok-key)' },
	{ tag: tags.attributeName, color: 'var(--tok-key)' },
	{ tag: tags.tagName, color: 'var(--tok-bool)' },
	{ tag: tags.keyword, color: 'var(--tok-bool)' },
	{ tag: tags.string, color: 'var(--tok-string)' },
	{ tag: tags.number, color: 'var(--tok-number)' },
	{ tag: tags.bool, color: 'var(--tok-bool)' },
	{ tag: tags.null, color: 'var(--text-subtle)' },
	{ tag: tags.comment, color: 'var(--text-subtle)' },
	{
		tag: [tags.separator, tags.squareBracket, tags.brace],
		color: 'var(--text-muted)',
	},
])

export const xmlStreamLanguage = StreamLanguage.define({
	token(stream) {
		if (stream.match(/<!--[\s\S]*?-->/)) return 'comment'
		if (stream.match(/<\/?[A-Za-z0-9_:-]+/)) return 'tagName'
		if (stream.match(/\/?>/)) return 'bracket'
		if (stream.match(/"[^"]*"|'[^']*'/)) return 'string'
		if (stream.match(/[A-Za-z0-9_:-]+(?=\s*=)/)) return 'attributeName'
		stream.next()
		return null
	},
})

export const yamlStreamLanguage = StreamLanguage.define({
	token(stream) {
		if (stream.match(/#.*/)) return 'comment'
		if (stream.sol() && stream.match(/\s*[A-Za-z0-9_.-]+(?=\s*:)/)) return 'propertyName'
		if (stream.match(/"[^"]*"|'[^']*'/)) return 'string'
		if (stream.match(/\b(true|false|null|yes|no)\b/)) return 'bool'
		if (stream.match(/-?\d+(?:\.\d+)?\b/)) return 'number'
		stream.next()
		return null
	},
})

export const graphqlStreamLanguage = StreamLanguage.define({
	token(stream) {
		if (stream.match(/#.*/)) return 'comment'
		if (stream.match(/"[^"]*"/)) return 'string'
		if (
			stream.match(
				/\b(query|mutation|subscription|fragment|on|type|input|enum|interface|union|scalar|schema|extend|implements|directive)\b/,
			)
		)
			return 'keyword'
		if (stream.match(/\b(true|false|null)\b/)) return 'bool'
		if (stream.match(/\$[A-Za-z_][A-Za-z0-9_]*/)) return 'attributeName'
		if (stream.match(/-?\d+(?:\.\d+)?\b/)) return 'number'
		if (stream.match(/[A-Za-z_][A-Za-z0-9_]*(?=\s*:)/)) return 'propertyName'
		stream.next()
		return null
	},
})

export const jsStreamLanguage = StreamLanguage.define({
	token(stream) {
		if (stream.match(/\/\/.*/)) return 'comment'
		if (stream.match(/\/\*[\s\S]*?\*\//)) return 'comment'
		if (stream.match(/"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^`\\]|\\.)*`/)) return 'string'
		if (
			stream.match(
				/\b(const|let|var|function|return|if|else|for|while|try|catch|throw|new|typeof|true|false|null|undefined|async|await)\b/,
			)
		)
			return 'keyword'
		if (stream.match(/\b(bat|pm|console)\b/)) return 'tagName'
		if (stream.match(/-?\d+(?:\.\d+)?\b/)) return 'number'
		stream.next()
		return null
	},
})

function expandTokenRange(docText: string, pos: number): { from: number; to: number } {
	const safePos = Math.max(0, Math.min(pos, docText.length))
	const wordCharRe = /[A-Za-z0-9_$"'\\-]/

	let start = safePos
	let end = safePos

	if (start < docText.length && wordCharRe.test(docText[start])) {
		while (start > 0 && wordCharRe.test(docText[start - 1])) start--
		while (end < docText.length && wordCharRe.test(docText[end])) end++
		return { from: start, to: end }
	}

	if (start > 0 && wordCharRe.test(docText[start - 1])) {
		start--
		while (start > 0 && wordCharRe.test(docText[start - 1])) start--
		return { from: start, to: safePos }
	}

	if (safePos < docText.length) {
		return { from: safePos, to: safePos + 1 }
	}
	return { from: Math.max(0, safePos - 1), to: safePos }
}

function buildErrorMessage(snippet: string, fallback: string): string {
	const trimmed = snippet.trim()
	if (/^[A-Za-z_$][A-Za-z0-9_$-]*$/.test(trimmed)) {
		if (trimmed === 'undefined' || trimmed === 'NaN' || trimmed === 'Infinity') {
			return `Value "${trimmed}" is not valid JSON`
		}
		return `Key or string "${trimmed}" must be wrapped in double quotes`
	}
	if (trimmed.startsWith("'")) {
		return 'Only double quotes "..." are allowed in JSON'
	}
	return fallback
}

function getParseErrorPosition(error: SyntaxError, state: EditorState): number {
	const docText = state.doc.toString()
	const posMatch = error.message.match(/at position (\d+)/)
	if (posMatch) {
		return Math.min(Number(posMatch[1]), docText.length)
	}
	const lineColMatch = error.message.match(/at line (\d+) column (\d+)/)
	if (lineColMatch) {
		const lineNum = Math.min(Number(lineColMatch[1]), state.doc.lines)
		const colNum = Number(lineColMatch[2])
		return Math.min(
			state.doc.line(lineNum).from + Math.max(0, colNum - 1),
			docText.length,
		)
	}
	return Math.max(0, docText.trimEnd().length - 1)
}

export function jsonLinter(view: EditorView): Diagnostic[] {
	const text = view.state.doc.toString()
	if (!text.trim()) return []

	const sanitized = text.replace(/\{\{[^}]*\}\}/g, '0')

	let parseError: SyntaxError | null = null
	try {
		JSON.parse(sanitized)
		return []
	} catch (err) {
		if (err instanceof SyntaxError) {
			parseError = err
		} else {
			return []
		}
	}

	const diagnostics: Diagnostic[] = []
	const seen = new Set<string>()
	const cursor = syntaxTree(view.state).cursor()

	do {
		if (!cursor.type.isError) continue

		const range =
			cursor.from < cursor.to
				? { from: cursor.from, to: cursor.to }
				: expandTokenRange(text, cursor.from)

		if (range.from === range.to) continue
		const key = `${range.from}:${range.to}`
		if (seen.has(key)) continue
		seen.add(key)

		const snippet = view.state.doc.sliceString(range.from, range.to)
		diagnostics.push({
			from: range.from,
			to: range.to,
			severity: 'error',
			message: buildErrorMessage(snippet, parseError?.message ?? 'JSON syntax error'),
		})
	} while (cursor.next())

	if (diagnostics.length > 0) {
		return diagnostics
	}

	if (parseError) {
		const pos = getParseErrorPosition(parseError, view.state)
		const range = expandTokenRange(text, pos)
		const snippet = view.state.doc.sliceString(range.from, range.to)
		return [
			{
				from: range.from,
				to: range.to,
				severity: 'error',
				message: buildErrorMessage(snippet, parseError.message),
			},
		]
	}

	return []
}

function countNetOpenBrackets(lineText: string): number {
	let inString = false
	let escaped = false
	let balance = 0

	for (let i = 0; i < lineText.length; i++) {
		const ch = lineText[i]
		if (escaped) {
			escaped = false
			continue
		}
		if (ch === '\\' && inString) {
			escaped = true
			continue
		}
		if (ch === '"') {
			inString = !inString
			continue
		}
		if (!inString) {
			if (ch === '{' || ch === '[') {
				balance++
			} else if (ch === '}' || ch === ']') {
				balance = Math.max(0, balance - 1)
			}
		}
	}

	return balance
}

export const jsonErrorIndentFallback = Prec.low(
	indentService.of((context, pos) => {
		const line = context.lineAt(pos)
		if (line.from === 0) {
			return null
		}
		const prevLine = context.lineAt(line.from - 1)
		const match = prevLine.text.match(/^(\s*)/)
		const prevIndent = match ? match[1].length : 0
		if (countNetOpenBrackets(prevLine.text) > 0) {
			return prevIndent + 2
		}
		return prevIndent
	}),
)

export const filteredDefaultKeymap = defaultKeymap.filter(
	(binding) => binding.key !== 'Mod-Enter' && binding.key !== 'Enter',
)

const searchMatchMark = Decoration.mark({
	attributes: {
		style: 'background: rgba(250, 204, 21, 0.28); border-radius: 2px;',
	},
})
const activeSearchMatchMark = Decoration.mark({
	attributes: {
		style: 'background: rgba(250, 204, 21, 0.65); color: #000; border-radius: 2px;',
	},
})

export function buildSearchHighlightExtension(term: string, activeIdx: number) {
	const trimmed = term.trim()
	if (!trimmed) return []

	return EditorView.decorations.compute(['doc'], (state) => {
		const text = state.doc.toString()
		const lowerText = text.toLowerCase()
		const lowerTerm = trimmed.toLowerCase()
		const builder = new RangeSetBuilder<Decoration>()
		let pos = 0
		let matchCount = 0

		while (pos <= lowerText.length) {
			const idx = lowerText.indexOf(lowerTerm, pos)
			if (idx < 0) break
			const deco = matchCount === activeIdx ? activeSearchMatchMark : searchMatchMark
			builder.add(idx, idx + trimmed.length, deco)
			matchCount += 1
			pos = idx + trimmed.length
		}

		return builder.finish()
	})
}
