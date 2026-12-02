import type {
	CollectionFolder,
	CollectionRequest,
} from '@/entities/collection'

export type ContextTarget =
	| { kind: 'folder'; folder: CollectionFolder; x: number; y: number }
	| { kind: 'request'; request: CollectionRequest; x: number; y: number }

export type EditingTarget =
	| { kind: 'folder'; id: string; value: string }
	| { kind: 'request'; id: string; value: string }
	| null

export interface DragState {
	kind: 'folder' | 'request'
	id: string
	label: string
	x: number
	y: number
}

export interface DropIndicator {
	kind: 'folder' | 'request' | 'root'
	id: string
	position: 'before' | 'after' | 'inside'
}
