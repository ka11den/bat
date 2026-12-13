import { createContext, useContext } from 'react'
import type { useTreeDragDrop } from './useTreeDragDrop'
import type { useTreeMenu } from './useTreeMenu'

type TreeState = ReturnType<typeof useTreeMenu>['rows'] &
	Omit<ReturnType<typeof useTreeDragDrop>, 'ghostRef'> & {
		isCollapsed: boolean
		forceExpanded: boolean
	}

export const TreeContext = createContext<TreeState | null>(null)

export function useTreeRow(kind: 'folder' | 'request', id: string) {
	const tree = useContext(TreeContext)

	if (!tree) throw new Error('Tree rows require a CollectionTree')

	const { menu, editing, dragState, dropIndicator } = tree

	return {
		tree,
		isEditing: editing?.kind === kind && editing.item.id === id && !tree.isCollapsed,
		isContextOpen: menu?.kind === kind && menu.item.id === id,
		isDragging: dragState?.kind === kind && dragState.id === id,
		dropPosition:
			dropIndicator?.kind === kind && dropIndicator.id === id
				? dropIndicator.position
				: null,
	}
}
