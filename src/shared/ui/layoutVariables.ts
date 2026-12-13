export function setLayoutVariables(
	element: HTMLElement | null,
	values: Record<`--${string}`, number>,
) {
	if (!element) return

	for (const [name, value] of Object.entries(values)) {
		element.style.setProperty(name, String(value))
	}
}
