import { memo, useEffect, useRef } from 'react'
import { useTranslation } from '@/shared/config'
import { Button, Icon } from '@/shared/ui'

import styles from './RequestWorkbench.module.css'

export interface RequestTopBarProps {
	name: string
	canDelete: boolean
	isDirty: boolean
	isDraft: boolean
	justSaved: boolean
	onNameChange: (name: string) => void
	onDelete: () => void
	onOpenImportExport: () => void
	onSave: () => void
}

export const RequestTopBar = memo(function RequestTopBar({
	name,
	canDelete,
	isDirty,
	isDraft,
	justSaved,
	onNameChange,
	onDelete,
	onOpenImportExport,
	onSave,
}: RequestTopBarProps) {
	const { t } = useTranslation()
	const nameTitleRef = useRef<HTMLHeadingElement | null>(null)

	useEffect(() => {
		const el = nameTitleRef.current
		if (!el) return
		if (document.activeElement !== el && el.textContent !== name) {
			el.textContent = name
		}
	}, [name])

	return (
		<div className={styles.topBar}>
			<div className={styles.titleArea}>
				<div className={styles.nameRow}>
					<h1
						ref={nameTitleRef}
						contentEditable
						suppressContentEditableWarning
						role='textbox'
						spellCheck={false}
						className={styles.nameTitle}
						data-placeholder={t.workbench.requestNamePlaceholder}
						aria-label={t.workbench.requestNameAria}
						onInput={(e) => {
							const el = e.currentTarget
							const text = (el.textContent ?? '').replace(/[\r\n]+/g, ' ')
							if (text === '' && el.innerHTML !== '') {
								el.innerHTML = ''
							}
							onNameChange(text)
						}}
						onPaste={(e) => {
							e.preventDefault()
							const plain = e.clipboardData
								.getData('text/plain')
								.replace(/[\r\n]+/g, ' ')
							const sel = window.getSelection()
							if (!sel || sel.rangeCount === 0) return
							const range = sel.getRangeAt(0)
							range.deleteContents()
							const node = document.createTextNode(plain)
							range.insertNode(node)
							range.setStartAfter(node)
							range.collapse(true)
							sel.removeAllRanges()
							sel.addRange(range)
							const nextText = (e.currentTarget.textContent ?? '').replace(
								/[\r\n]+/g,
								' ',
							)
							onNameChange(nextText)
						}}
						onKeyDown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault()
								onSave()
								e.currentTarget.blur()
							} else if (e.key === 'Escape') {
								e.preventDefault()
								e.currentTarget.blur()
							}
						}}
					/>
				</div>
			</div>

			<div className={styles.topActions}>
				{canDelete && (
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name='trash' size={14} />}
						onClick={onDelete}
					>
						{t.common.delete}
					</Button>
				)}
				<Button
					variant='outline'
					size='sm'
					leftIcon={<Icon name='upload' size={14} />}
					onClick={onOpenImportExport}
				>
					{t.workbench.importExport}
				</Button>
				<Button
					variant={isDirty || isDraft ? 'primary' : 'outline'}
					size='sm'
					leftIcon={<Icon name={justSaved ? 'check' : 'save'} size={14} />}
					onClick={onSave}
				>
					{justSaved
						? t.common.saved
						: isDraft
							? t.workbench.saveAs
							: t.common.save}
				</Button>
			</div>
		</div>
	)
})
