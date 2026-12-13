export type HotkeyActionId =
	| 'sendRequest'
	| 'saveRequest'
	| 'commandPalette'
	| 'searchResponse'
	| 'newRequest'
	| 'toggleSidebar'

export type HotkeyMap = Record<HotkeyActionId, string>

export const HOTKEY_ACTION_ORDER: readonly HotkeyActionId[] = [
	'sendRequest',
	'saveRequest',
	'commandPalette',
	'searchResponse',
	'newRequest',
	'toggleSidebar',
]

export const DEFAULT_HOTKEYS: HotkeyMap = {
	sendRequest: 'Mod+Enter',
	saveRequest: 'Mod+S',
	commandPalette: 'Mod+K',
	searchResponse: 'Mod+F',
	newRequest: 'Mod+N',
	toggleSidebar: 'Mod+B',
}

const MODIFIER_KEYS = new Set([
	'Control',
	'Shift',
	'Alt',
	'Meta',
	'ControlLeft',
	'ControlRight',
	'ShiftLeft',
	'ShiftRight',
	'AltLeft',
	'AltRight',
	'MetaLeft',
	'MetaRight',
])

const CODE_KEY_MAP: Record<string, string> = {
	Enter: 'Enter',
	NumpadEnter: 'Enter',
	Space: 'Space',
	Tab: 'Tab',
	Backspace: 'Backspace',
	Delete: 'Delete',
	Escape: 'Escape',
	ArrowUp: 'ArrowUp',
	ArrowDown: 'ArrowDown',
	ArrowLeft: 'ArrowLeft',
	ArrowRight: 'ArrowRight',
	Home: 'Home',
	End: 'End',
	PageUp: 'PageUp',
	PageDown: 'PageDown',
	Comma: ',',
	Period: '.',
	Slash: '/',
	Backslash: '\\',
	BracketLeft: '[',
	BracketRight: ']',
	Minus: '-',
	Equal: '=',
	Backquote: '`',
	Semicolon: ';',
	Quote: "'",
}

const FUNCTION_KEY_RE = /^F([1-9]|1[0-2])$/i

function isMacPlatform(): boolean {
	if (typeof navigator === 'undefined') return false
	return /mac|iphone|ipad|ipod/i.test(navigator.platform)
}

export function normalizeEventKey(code: string, key: string): string | null {
	if (MODIFIER_KEYS.has(code) || MODIFIER_KEYS.has(key)) {
		return null
	}

	if (code.startsWith('Key') && code.length === 4) {
		return code.slice(3).toUpperCase()
	}

	if (code.startsWith('Digit') && code.length === 6) {
		return code.slice(5)
	}

	if (FUNCTION_KEY_RE.test(code)) {
		return code.toUpperCase()
	}

	if (code in CODE_KEY_MAP) {
		return CODE_KEY_MAP[code]
	}

	if (key in CODE_KEY_MAP) {
		return CODE_KEY_MAP[key]
	}

	if (key.length === 1) {
		return key.toUpperCase()
	}

	return key || null
}

export function eventToHotkey(event: KeyboardEvent): string | null {
	const normalizedKey = normalizeEventKey(event.code, event.key)

	if (!normalizedKey) return null

	const hasMod = event.ctrlKey || event.metaKey
	const hasAlt = event.altKey
	const hasShift = event.shiftKey
	const isFunctionKey = FUNCTION_KEY_RE.test(normalizedKey)

	if (!hasMod && !hasAlt && !isFunctionKey) return null

	const parts: string[] = []

	if (hasMod) parts.push('Mod')
	if (hasAlt) parts.push('Alt')
	if (hasShift) parts.push('Shift')

	parts.push(normalizedKey)

	return parts.join('+')
}

type ParsedHotkey = {
	mod: boolean
	alt: boolean
	shift: boolean
	key: string
}

function parseHotkey(binding: string): ParsedHotkey | null {
	const trimmed = binding.trim()

	if (!trimmed) return null

	const tokens = trimmed.split('+').filter(Boolean)

	if (tokens.length === 0) return null

	const key = tokens[tokens.length - 1]
	const modifiers = new Set(tokens.slice(0, -1).map((t) => t.toLowerCase()))

	return {
		mod: modifiers.has('mod') || modifiers.has('ctrl') || modifiers.has('meta'),
		alt: modifiers.has('alt'),
		shift: modifiers.has('shift'),
		key,
	}
}

export function matchesHotkey(event: KeyboardEvent, binding: string): boolean {
	const parsed = parseHotkey(binding)

	if (!parsed) return false

	const hasMod = event.ctrlKey || event.metaKey

	if (hasMod !== parsed.mod) return false
	if (event.altKey !== parsed.alt) return false
	if (event.shiftKey !== parsed.shift) return false

	const eventKey = normalizeEventKey(event.code, event.key)

	if (!eventKey) return false

	return eventKey.toUpperCase() === parsed.key.toUpperCase()
}

export function formatHotkeyParts(binding: string): string[] {
	const parsed = parseHotkey(binding)

	if (!parsed) return []

	const isMac = isMacPlatform()
	const parts: string[] = []

	if (parsed.mod) parts.push(isMac ? '⌘' : 'Ctrl')
	if (parsed.alt) parts.push(isMac ? '⌥' : 'Alt')
	if (parsed.shift) parts.push(isMac ? '⇧' : 'Shift')

	parts.push(parsed.key)

	return parts
}

export function findHotkeyConflict(
	hotkeys: HotkeyMap,
	targetId: HotkeyActionId,
	candidate: string,
): HotkeyActionId | null {
	const normalized = candidate.trim().toLowerCase()

	if (!normalized) return null

	for (const id of HOTKEY_ACTION_ORDER) {
		if (id === targetId) continue
		if (hotkeys[id].trim().toLowerCase() === normalized) return id
	}

	return null
}
