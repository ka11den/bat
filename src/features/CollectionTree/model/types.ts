export type DragState = {
	kind: 'folder' | 'request'
	id: string
	label: string
	x: number
	y: number
}

export type DropIndicator = {
	kind: 'folder' | 'request' | 'root'
	id: string
	position: 'before' | 'after' | 'inside'
}
