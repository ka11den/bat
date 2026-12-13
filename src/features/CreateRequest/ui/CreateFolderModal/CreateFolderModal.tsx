import { type SubmitEvent, useId, useMemo, useState } from 'react'
import { useCreateFolder, useFolderOptions } from '@/entities/Collection'
import { useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { Button, Modal, Select, type SelectOption } from '@/shared/ui'

import styles from '../ModalForm.module.css'

type Props = {
	initialParentId?: string
	onClose: () => void
}

export function CreateFolderModal({ initialParentId = '', onClose }: Props) {
	const { t } = useTranslation()
	const parentSelectId = useId()
	const folderOptions = useFolderOptions()
	const createFolder = useCreateFolder()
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

	const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault()

		const folderName = name.trim() || t.modals.newCollectionDefault
		createFolder(folderName, parentId || undefined)
		notify.success(t.toast.folderCreated, { description: folderName })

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
						data-initial-focus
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
