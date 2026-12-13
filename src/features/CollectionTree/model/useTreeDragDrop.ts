import {
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { findFolderById, useCollectionStore } from '@/entities/Collection'
import { setLayoutVariables } from '@/shared/ui'
import type { DragState, DropIndicator } from './types'

export function useTreeDragDrop(disabled: boolean) {
	const ghostRef = useRef<HTMLDivElement>(null)
	const [dragState, setDragState] = useState<DragState | null>(null)
	const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null)

	useLayoutEffect(() => {
		if (dragState)
			setLayoutVariables(ghostRef.current, {
				'--pointer-x': dragState.x,
				'--pointer-y': dragState.y,
			})
	}, [dragState])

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
	const hoverExpandRef = useRef<{ folderId: string; timerId: number } | null>(null)

	useEffect(() => {
		const clearHoverExpand = () => {
			if (hoverExpandRef.current !== null) {
				window.clearTimeout(hoverExpandRef.current.timerId)
				hoverExpandRef.current = null
			}
		}

		const scheduleHoverExpand = (folderId: string) => {
			if (useCollectionStore.getState().isFolderExpanded(folderId)) {
				clearHoverExpand()
				return
			}

			if (hoverExpandRef.current?.folderId === folderId) return

			clearHoverExpand()

			const timerId = window.setTimeout(() => {
				useCollectionStore.getState().expandFolder(folderId)
				hoverExpandRef.current = null
			}, 550)

			hoverExpandRef.current = { folderId, timerId }
		}

		function updateDrop(next: DropIndicator | null) {
			const prev = dropIndicatorRef.current

			if (
				prev?.kind === next?.kind &&
				prev?.id === next?.id &&
				prev?.position === next?.position
			)
				return

			dropIndicatorRef.current = next

			setDropIndicator(next)
		}

		const handlePointerMove = (event: PointerEvent) => {
			const pending = pendingDragRef.current

			if (!pending) return

			const dx = event.clientX - pending.startX
			const dy = event.clientY - pending.startY

			if (Math.hypot(dx, dy) < 5 && !isDraggingRef.current) return

			if (!isDraggingRef.current) {
				isDraggingRef.current = true

				setDragState({
					kind: pending.kind,
					id: pending.id,
					label: pending.label,
					x: event.clientX,
					y: event.clientY,
				})
			} else {
				setLayoutVariables(ghostRef.current, {
					'--pointer-x': event.clientX,
					'--pointer-y': event.clientY,
				})
			}

			const underCursor = document.elementFromPoint(event.clientX, event.clientY)
			const targetEl = underCursor?.closest<HTMLElement>('[data-dnd-kind][data-dnd-id]')

			if (!targetEl) {
				clearHoverExpand()

				const rootEl = underCursor?.closest<HTMLElement>('[data-dnd-root="true"]')

				if (rootEl) {
					const nextDrop: DropIndicator = {
						kind: 'root',
						id: 'root',
						position: 'inside',
					}
					updateDrop(nextDrop)
				} else {
					updateDrop(null)
				}

				return
			}

			const targetKind = targetEl.dataset.dndKind
			const targetId = targetEl.dataset.dndId

			if (
				(targetKind !== 'folder' && targetKind !== 'request') ||
				!targetId ||
				targetId === pending.id ||
				(pending.kind === 'folder' &&
					targetKind === 'folder' &&
					findFolderById(
						findFolderById(useCollectionStore.getState().collections, pending.id)
							?.folders ?? [],
						targetId,
					))
			) {
				clearHoverExpand()
				updateDrop(null)

				return
			}

			const rect = targetEl.getBoundingClientRect()
			const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5
			const isTopHalf = ratio < 0.5

			let nextDrop: DropIndicator | null = null

			if (pending.kind === 'folder' && targetKind === 'folder') {
				const position = ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside'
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

			updateDrop(nextDrop)
		}

		const handlePointerUp = (event: PointerEvent) => {
			if (!pendingDragRef.current) return

			const { moveFolder, moveRequest } = useCollectionStore.getState()

			clearHoverExpand()

			const pending = pendingDragRef.current
			const drop = dropIndicatorRef.current
			const wasDragging = isDraggingRef.current

			if (pending && drop && event.type === 'pointerup') {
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
	}, [])

	function startDrag(
		event: ReactPointerEvent<HTMLElement>,
		kind: 'folder' | 'request',
		id: string,
		label: string,
	) {
		if (
			disabled ||
			event.button !== 0 ||
			(event.target instanceof Element && event.target.closest('button[data-action-btn]'))
		)
			return

		pendingDragRef.current = {
			kind,
			id,
			label,
			startX: event.clientX,
			startY: event.clientY,
		}
	}

	function suppressClick() {
		return Date.now() < suppressClickUntilRef.current
	}

	return { ghostRef, dragState, dropIndicator, startDrag, suppressClick }
}
