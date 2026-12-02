import { memo, useEffect, useRef } from 'react'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import {
	defaultKeymap,
	history,
	historyKeymap,
	insertNewlineAndIndent,
	indentWithTab,
} from '@codemirror/commands'
import { json } from '@codemirror/lang-json'
import {
	bracketMatching,
	HighlightStyle,
	indentOnInput,
	indentService,
	indentUnit,
	syntaxHighlighting,
	syntaxTree,
} from '@codemirror/language'
import { linter, lintGutter, lintKeymap, type Diagnostic } from '@codemirror/lint'
import { EditorState, Prec } from '@codemirror/state'
import {
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	keymap,
	lineNumbers,
	placeholder as placeholderExt,
} from '@codemirror/view'
import { tags } from '@lezer/highlight'

import styles from './JsonCodeEditor.module.css'

export interface JsonCodeEditorProps {
	value: string
	onChange: (next: string) => void
	mode?: 'json' | 'text'
	placeholder?: string
	ariaLabel?: string
}

const jsonHighlightStyle = HighlightStyle.define([
	{ tag: tags.propertyName, color: 'var(--tok-key)' },
	{ tag: tags.string, color: 'var(--tok-string)' },
	{ tag: tags.number, color: 'var(--tok-number)' },
	{ tag: tags.bool, color: 'var(--tok-bool)' },
	{ tag: tags.null, color: 'var(--text-subtle)' },
	{
		tag: [tags.separator, tags.squareBracket, tags.brace],
		color: 'var(--text-muted)',
	},
])

function expandTokenRange(
	docText: string,
	pos: number,
): { from: number; to: number } {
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
		return Math.min(state.doc.line(lineNum).from + Math.max(0, colNum - 1), docText.length)
	}
	return Math.max(0, docText.trimEnd().length - 1)
}

function jsonLinter(view: EditorView): Diagnostic[] {
	const text = view.state.doc.toString()
	if (!text.trim()) return []

	let parseError: SyntaxError | null = null
	try {
		JSON.parse(text)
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
			message: buildErrorMessage(
				snippet,
				parseError?.message ?? 'JSON syntax error',
			),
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

const jsonErrorIndentFallback = Prec.low(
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

const filteredDefaultKeymap = defaultKeymap.filter(
	(binding) => binding.key !== 'Mod-Enter' && binding.key !== 'Enter',
)

export const JsonCodeEditor = memo(function JsonCodeEditor({
	value,
	onChange,
	mode = 'json',
	placeholder,
	ariaLabel = 'JSON request body',
}: JsonCodeEditorProps) {
	const hostRef = useRef<HTMLDivElement | null>(null)
	const viewRef = useRef<EditorView | null>(null)
	const onChangeRef = useRef(onChange)
	onChangeRef.current = onChange
	const latestValueRef = useRef(value)
	latestValueRef.current = value
	const pendingLocalValuesRef = useRef<Set<string>>(new Set())

	useEffect(() => {
		const host = hostRef.current
		if (!host) return

		const extensions = [
			lineNumbers(),
			highlightActiveLineGutter(),
			highlightActiveLine(),
			history(),
			bracketMatching(),
			closeBrackets(),
			indentOnInput(),
			indentUnit.of('  '),
			EditorState.tabSize.of(2),
			...(mode === 'json'
				? [
						json(),
						jsonErrorIndentFallback,
						syntaxHighlighting(jsonHighlightStyle),
						lintGutter(),
						linter(jsonLinter, { delay: 180 }),
					]
				: [jsonErrorIndentFallback]),
			...(placeholder ? [placeholderExt(placeholder)] : []),
			EditorView.contentAttributes.of({
				'aria-label': ariaLabel,
				spellcheck: 'false',
			}),
			Prec.highest(
				keymap.of([
					{
						key: 'Mod-Enter',
						run: () => false,
					},
					{
						key: 'Mod-s',
						run: () => false,
					},
				]),
			),
			keymap.of([
				{
					key: 'Enter',
					run: insertNewlineAndIndent,
					shift: insertNewlineAndIndent,
				},
				...closeBracketsKeymap,
				...filteredDefaultKeymap,
				...historyKeymap,
				...(mode === 'json' ? lintKeymap : []),
				indentWithTab,
			]),
			EditorView.updateListener.of((update) => {
				if (update.docChanged) {
					const next = update.state.doc.toString()
					pendingLocalValuesRef.current.add(next)
					onChangeRef.current(next)
				}
			}),
		]

		const state = EditorState.create({
			doc: latestValueRef.current,
			extensions,
		})

		const view = new EditorView({
			state,
			parent: host,
		})
		viewRef.current = view

		return () => {
			view.destroy()
			viewRef.current = null
		}
	}, [ariaLabel, mode, placeholder])

	useEffect(() => {
		const view = viewRef.current
		if (!view) return
		if (pendingLocalValuesRef.current.has(value)) {
			pendingLocalValuesRef.current.delete(value)
			return
		}
		const currentDoc = view.state.doc.toString()
		if (currentDoc !== value) {
			view.dispatch({
				changes: { from: 0, to: currentDoc.length, insert: value },
			})
		}
	}, [value])

	return (
		<div className={styles.wrapper}>
			<div ref={hostRef} className={styles.host} />
		</div>
	)
})
