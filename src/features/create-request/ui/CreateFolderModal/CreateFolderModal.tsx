import { useId, useMemo, useState, type FormEvent } from 'react'
import { useCollections } from '@/entities/collection'
import { useTranslation } from '@/shared/config'
import { Button, Modal, Select, type SelectOption } from '@/shared/ui'

import styles from '../ModalForm.module.css'

type Props = {
	isOpen: boolean
	initialParentId?: string
	onClose: () => void
}

function CreateFolderModalContent({
	initialParentId = '',
	onClose,
}: Omit<Props, 'isOpen'>) {
	const { t } = useTranslation()
	const parentSelectId = useId()
	const { folderOptions, createFolder } = useCollections()
	const [name, setName] = useState('')
	const [parentId, setParentId] = useState(initialParentId)

	const parentSelectOptions = useMemo<SelectOption[]>(
		() => [
			{ value: '', label: t.modals.rootCollection },
			...folderOptions.map((folder) => ({
				value: folder.id,
				label: folder.name,
				indent: folder.depth,
			})),
		],
		[folderOptions, t.modals.rootCollection],
	)

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault()

		createFolder(
			name.trim() || t.modals.newCollectionDefault,
			parentId || undefined,
		)

		onClose()
	}

	return (
		<Modal isOpen title={t.modals.createFolderTitle} onClose={onClose}>
			<form className={styles.form} onSubmit={handleSubmit}>
				<label className={styles.field}>
					<span className={styles.label}>{t.modals.folderNameLabel}</span>
					<input
						type='text'
						className={styles.input}
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={t.modals.folderNamePlaceholder}
						autoFocus
					/>
				</label>

				<div className={styles.field}>
					<label htmlFor={parentSelectId} className={styles.label}>
						{t.modals.folderLocationLabel}
					</label>
					<Select
						id={parentSelectId}
						fullWidth
						size='md'
						variant='surface'
						value={parentId}
						options={parentSelectOptions}
						onChange={setParentId}
					/>
				</div>

				<div className={styles.actions}>
					<Button variant='ghost' size='md' onClick={onClose}>
						{t.common.cancel}
					</Button>
					<Button type='submit' variant='primary' size='md'>
						{t.common.create}
					</Button>
				</div>
			</form>
		</Modal>
	)
}

export function CreateFolderModal({
	isOpen,
	initialParentId = '',
	onClose,
}: Props) {
	if (!isOpen) return null

	return (
		<CreateFolderModalContent
			initialParentId={initialParentId}
			onClose={onClose}
		/>
	)
}
