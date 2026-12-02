import {
	useCallback,
	useEffect,
	useRef,
	useState,
	type PointerEvent as ReactPointerEvent,
} from 'react'
import type {
	CollectionFolder,
	MoveRequestTarget,
} from '@/entities/collection'
import { folderTreeContainsId } from '../lib/treeFilter'
import type { DragState, DropIndicator } from './types'

interface UseTreeDragDropOptions {
	collections: CollectionFolder[]
	hasSearch: boolean
	isFolderExpanded: (folderId: string) => boolean
	expandFolder: (folderId: string) => void
	moveFolder: (
		sourceFolderId: string,
		targetFolderId: string | null,
		position: 'before' | 'after' | 'inside' | 'root',
	) => void
	moveRequest: (sourceRequestId: string, target: MoveRequestTarget) => void
}

export function useTreeDragDrop({
	collections,
	hasSearch,
	isFolderExpanded,
	expandFolder,
	moveFolder,
	moveRequest,
}: UseTreeDragDropOptions) {
	const [dragState, setDragState] = useState<DragState | null>(null)
	const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null)

	const pendingDragRef = useRef<{
		kind: 'folder' | 'request'
		id: string
		label: string
		startX: number
		startY: number
	} | null>(null)
	const isDraggingRef = useRef(false)
	const dropIndicatorRef = useRef<DropIndicator | null>(null)
	const suppressClickUntilRef = useRef<number>(0)
	const collectionsRef = useRef(collections)
	collectionsRef.current = collections
	const isFolderExpandedRef = useRef(isFolderExpanded)
	isFolderExpandedRef.current = isFolderExpanded
	const hoverExpandRef = useRef<{ folderId: string; timerId: number } | null>(
		null,
	)

	useEffect(() => {
		const clearHoverExpand = () => {
			if (hoverExpandRef.current !== null) {
				window.clearTimeout(hoverExpandRef.current.timerId)
				hoverExpandRef.current = null
			}
		}

		const scheduleHoverExpand = (folderId: string) => {
			if (isFolderExpandedRef.current(folderId)) {
				clearHoverExpand()
				return
			}
			if (hoverExpandRef.current?.folderId === folderId) {
				return
			}

			clearHoverExpand()
			const timerId = window.setTimeout(() => {
				expandFolder(folderId)
				hoverExpandRef.current = null
			}, 550)
			hoverExpandRef.current = { folderId, timerId }
		}

		const handlePointerMove = (event: PointerEvent) => {
			const pending = pendingDragRef.current
			if (!pending) return

			const dx = event.clientX - pending.startX
			const dy = event.clientY - pending.startY
			if (Math.hypot(dx, dy) < 5 && !isDraggingRef.current) {
				return
			}

			isDraggingRef.current = true
			setDragState({
				kind: pending.kind,
				id: pending.id,
				label: pending.label,
				x: event.clientX,
				y: event.clientY,
			})

			const underCursor = document.elementFromPoint(
				event.clientX,
				event.clientY,
			)
			const targetEl = underCursor?.closest<HTMLElement>(
				'[data-dnd-kind][data-dnd-id]',
			)
			if (!targetEl) {
				clearHoverExpand()
				const rootEl = underCursor?.closest<HTMLElement>(
					'[data-dnd-root="true"]',
				)
				if (rootEl) {
					const nextDrop: DropIndicator = {
						kind: 'root',
						id: 'root',
						position: 'inside',
					}
					dropIndicatorRef.current = nextDrop
					setDropIndicator(nextDrop)
				} else {
					dropIndicatorRef.current = null
					setDropIndicator(null)
				}
				return
			}

			const targetKind = targetEl.dataset.dndKind as
				| 'folder'
				| 'request'
				| undefined
			const targetId = targetEl.dataset.dndId

			if (
				!targetKind ||
				!targetId ||
				targetId === pending.id ||
				(pending.kind === 'folder' &&
					targetKind === 'folder' &&
					folderTreeContainsId(collectionsRef.current, pending.id, targetId))
			) {
				clearHoverExpand()
				dropIndicatorRef.current = null
				setDropIndicator(null)
				return
			}

			const rect = targetEl.getBoundingClientRect()
			const ratio =
				rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5
			const isTopHalf = ratio < 0.5

			let nextDrop: DropIndicator | null = null
			if (pending.kind === 'folder' && targetKind === 'folder') {
				const position =
					ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside'
				nextDrop = { kind: 'folder', id: targetId, position }
			} else if (pending.kind === 'request') {
				if (targetKind === 'request') {
					nextDrop = {
						kind: 'request',
						id: targetId,
						position: isTopHalf ? 'before' : 'after',
					}
				} else if (targetKind === 'folder') {
					nextDrop = { kind: 'folder', id: targetId, position: 'inside' }
				}
			}

			if (nextDrop?.kind === 'folder' && nextDrop.position === 'inside') {
				scheduleHoverExpand(nextDrop.id)
			} else {
				clearHoverExpand()
			}

			dropIndicatorRef.current = nextDrop
			setDropIndicator(nextDrop)
		}

		const handlePointerUp = () => {
			clearHoverExpand()
			const pending = pendingDragRef.current
			const drop = dropIndicatorRef.current
			const wasDragging = isDraggingRef.current

			if (pending && drop) {
				suppressClickUntilRef.current = Date.now() + 200
				if (drop.kind === 'root') {
					if (pending.kind === 'folder') {
						moveFolder(pending.id, null, 'root')
					} else if (pending.kind === 'request') {
						moveRequest(pending.id, { kind: 'root' })
					}
				} else if (pending.kind === 'folder' && drop.kind === 'folder') {
					moveFolder(pending.id, drop.id, drop.position)
				} else if (pending.kind === 'request') {
					if (drop.kind === 'request' && drop.position !== 'inside') {
						moveRequest(pending.id, {
							kind: 'request',
							id: drop.id,
							position: drop.position,
						})
					} else if (drop.kind === 'folder') {
						moveRequest(pending.id, { kind: 'folder', id: drop.id })
					}
				}
			} else if (wasDragging) {
				suppressClickUntilRef.current = Date.now() + 200
			}

			isDraggingRef.current = false
			pendingDragRef.current = null
			dropIndicatorRef.current = null
			setDragState(null)
			setDropIndicator(null)
		}

		window.addEventListener('pointermove', handlePointerMove)
		window.addEventListener('pointerup', handlePointerUp)
		window.addEventListener('pointercancel', handlePointerUp)

		return () => {
			clearHoverExpand()
			window.removeEventListener('pointermove', handlePointerMove)
			window.removeEventListener('pointerup', handlePointerUp)
			window.removeEventListener('pointercancel', handlePointerUp)
		}
	}, [expandFolder, moveFolder, moveRequest])

	const handleStartDrag = useCallback(
		(
			event: ReactPointerEvent<HTMLElement>,
			kind: 'folder' | 'request',
			id: string,
			label: string,
		) => {
			if (event.button !== 0 || hasSearch) return

			pendingDragRef.current = {
				kind,
				id,
				label,
				startX: event.clientX,
				startY: event.clientY,
			}
		},
		[hasSearch],
	)

	const shouldSuppressClick = useCallback(
		() => Date.now() < suppressClickUntilRef.current,
		[],
	)

	return {
		dragState,
		dropIndicator,
		handleStartDrag,
		shouldSuppressClick,
	}
}
