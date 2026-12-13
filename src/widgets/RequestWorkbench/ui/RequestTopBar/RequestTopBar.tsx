import { useTranslation } from '@/shared/config'
import { Button, Icon } from '@/shared/ui'

import styles from '../RequestWorkbench/RequestWorkbench.module.css'

type Props = {
	name: string
	canDelete: boolean
	isDirty: boolean
	isDraft: boolean
	justSaved: boolean
	onNameChange: (name: string) => void
	onDelete: () => void
	onOpenImportExport: () => void
	onOpenSnippets: () => void
	onSave: () => void
}

export function RequestTopBar({
	name,
	canDelete,
	isDirty,
	isDraft,
	justSaved,
	onNameChange,
	onDelete,
	onOpenImportExport,
	onOpenSnippets,
	onSave,
}: Props) {
	const { t } = useTranslation()
	return (
		<div className={styles.topBar}>
			<div className={styles.titleArea}>
				<div className={styles.nameRow}>
					<input
						type='text'
						value={name}
						size={Math.max(1, name.length)}
						spellCheck={false}
						className={styles.nameTitle}
						placeholder={t.workbench.requestNamePlaceholder}
						aria-label={t.workbench.requestNameAria}
						onChange={(event) => onNameChange(event.currentTarget.value)}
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
					{isDirty && (
						<span title={t.workbench.unsavedTooltip} className={styles.dirtyIndicator} />
					)}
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
					leftIcon={<Icon name='code' size={14} />}
					onClick={onOpenSnippets}
				>
					{t.workbench.codeSnippets}
				</Button>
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
					{justSaved ? t.common.saved : isDraft ? t.workbench.saveAs : t.common.save}
				</Button>
			</div>
		</div>
	)
}
