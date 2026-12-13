import {
	autocompletion,
	type CompletionContext,
	type CompletionResult,
	closeBrackets,
	closeBracketsKeymap,
} from '@codemirror/autocomplete'
import {
	history,
	historyKeymap,
	indentWithTab,
	insertNewlineAndIndent,
} from '@codemirror/commands'
import { json } from '@codemirror/lang-json'
import {
	bracketMatching,
	codeFolding,
	foldGutter,
	foldKeymap,
	indentOnInput,
	indentUnit,
	syntaxHighlighting,
} from '@codemirror/language'
import { linter, lintGutter, lintKeymap } from '@codemirror/lint'
import { EditorState, Prec } from '@codemirror/state'
import {
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	keymap,
	lineNumbers,
	placeholder as placeholderExt,
} from '@codemirror/view'
import { memo, useEffect, useRef } from 'react'
import {
	buildSearchHighlightExtension,
	codeHighlightStyle,
	filteredDefaultKeymap,
	graphqlStreamLanguage,
	jsonErrorIndentFallback,
	jsonLinter,
	jsStreamLanguage,
	xmlStreamLanguage,
	yamlStreamLanguage,
} from './editorExtensions'

import styles from './JsonCodeEditor.module.css'

type CodeEditorMode = 'json' | 'text' | 'xml' | 'yaml' | 'graphql' | 'javascript' | 'html'

export type VariableSuggestion = {
	name: string
	detail?: string
}

type Props = {
	value: string
	onChange?: (next: string) => void
	mode?: CodeEditorMode
	placeholder?: string
	ariaLabel?: string
	readOnly?: boolean
	variableSuggestions?: VariableSuggestion[]
	extraCompletions?: string[]
	searchTerm?: string
	activeSearchIndex?: number
}

export const JsonCodeEditor = memo(function JsonCodeEditor({
	value,
	onChange,
	mode = 'json',
	placeholder,
	ariaLabel = 'JSON request body',
	readOnly = false,
	variableSuggestions,
	extraCompletions,
	searchTerm = '',
	activeSearchIndex = 0,
}: Props) {
	const hostRef = useRef<HTMLDivElement | null>(null)
	const viewRef = useRef<EditorView | null>(null)
	const onChangeRef = useRef(onChange)
	onChangeRef.current = onChange
	const latestValueRef = useRef(value)
	latestValueRef.current = value
	const pendingLocalValuesRef = useRef<Set<string>>(new Set())
	const suggestionsRef = useRef(variableSuggestions ?? [])
	suggestionsRef.current = variableSuggestions ?? []
	const extraCompletionsRef = useRef(extraCompletions ?? [])
	extraCompletionsRef.current = extraCompletions ?? []

	useEffect(() => {
		const host = hostRef.current
		if (!host) return

		const languageExtensions = (() => {
			if (mode === 'json') {
				return [
					json(),
					jsonErrorIndentFallback,
					syntaxHighlighting(codeHighlightStyle),
					...(readOnly ? [] : [lintGutter(), linter(jsonLinter, { delay: 180 })]),
				]
			}

			if (mode === 'xml' || mode === 'html') {
				return [
					xmlStreamLanguage,
					syntaxHighlighting(codeHighlightStyle),
					jsonErrorIndentFallback,
				]
			}

			if (mode === 'yaml') {
				return [
					yamlStreamLanguage,
					syntaxHighlighting(codeHighlightStyle),
					jsonErrorIndentFallback,
				]
			}

			if (mode === 'graphql') {
				return [
					graphqlStreamLanguage,
					syntaxHighlighting(codeHighlightStyle),
					jsonErrorIndentFallback,
				]
			}

			if (mode === 'javascript') {
				return [
					jsStreamLanguage,
					syntaxHighlighting(codeHighlightStyle),
					jsonErrorIndentFallback,
				]
			}

			return [jsonErrorIndentFallback]
		})()

		const completionSource = (context: CompletionContext): CompletionResult | null => {
			const varMatch = context.matchBefore(/\{\{[^}\s]*/)

			if (varMatch && suggestionsRef.current.length > 0) {
				return {
					from: varMatch.from,
					options: suggestionsRef.current.map((item) => ({
						label: `{{${item.name}}}`,
						detail: item.detail,
						type: 'variable',
					})),
				}
			}

			if (extraCompletionsRef.current.length > 0) {
				const word = context.matchBefore(/[A-Za-z_][A-Za-z0-9_]*/)

				if (word) {
					return {
						from: word.from,
						options: extraCompletionsRef.current.map((label) => ({
							label,
							type: 'property',
						})),
					}
				}
			}

			return null
		}

		const extensions = [
			lineNumbers(),
			codeFolding(),
			foldGutter(),
			highlightActiveLineGutter(),
			highlightActiveLine(),
			bracketMatching(),
			...languageExtensions,
			...(readOnly
				? [
						EditorState.readOnly.of(true),
						EditorView.editable.of(false),
						buildSearchHighlightExtension(searchTerm, activeSearchIndex),
					]
				: [
						history(),
						closeBrackets(),
						indentOnInput(),
						indentUnit.of('  '),
						EditorState.tabSize.of(2),
						autocompletion({ override: [completionSource] }),
					]),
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
				...(readOnly
					? foldKeymap
					: [
							{
								key: 'Enter',
								run: insertNewlineAndIndent,
								shift: insertNewlineAndIndent,
							},
							...closeBracketsKeymap,
							...filteredDefaultKeymap,
							...historyKeymap,
							...foldKeymap,
							...(mode === 'json' ? lintKeymap : []),
							indentWithTab,
						]),
			]),
			...(!readOnly
				? [
						EditorView.updateListener.of((update) => {
							if (update.docChanged) {
								const next = update.state.doc.toString()
								pendingLocalValuesRef.current.add(next)
								onChangeRef.current?.(next)
							}
						}),
					]
				: []),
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
	}, [ariaLabel, mode, placeholder, readOnly, searchTerm, activeSearchIndex])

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
