import { type ReactNode, useContext } from 'react'
import { useRenameFolder, useRenameRequest } from '@/entities/Collection'
import { useTranslation } from '@/shared/config'
import { TreeContext } from '../../model/treeContext'

import styles from './CollectionTree.module.css'

type Props = { children: ReactNode }

export function TreeRenameForm({ children }: Props) {
	const tree = useContext(TreeContext)
	const renameFolder = useRenameFolder()
	const renameRequest = useRenameRequest()
	const { t } = useTranslation()
	if (!tree?.editing) return null
	const { kind, item } = tree.editing
	const isFolder = kind === 'folder'
	return (
		<form className={styles.renameForm} onSubmit={(event) => event.preventDefault()}>
			{children}
			<input
				type='text'
				className={styles.renameInput}
				defaultValue={item.name}
				onBlur={(event) => {
					const name = event.currentTarget.value.trim()
					if (name && name !== item.name) {
						const rename = isFolder ? renameFolder : renameRequest
						rename(item.id, name)
					}
					tree.finishEditing()
				}}
				onKeyDown={(event) => {
					if (event.nativeEvent.isComposing) return
					if (event.key !== 'Enter' && event.key !== 'Escape') return
					event.preventDefault()
					if (event.key === 'Escape') event.currentTarget.value = item.name
					event.currentTarget.blur()
				}}
				ref={(input) => input?.focus()}
				aria-label={
					isFolder
						? t.sidebar.renameFolderPlaceholder
						: t.sidebar.renameRequestPlaceholder
				}
			/>
		</form>
	)
}
