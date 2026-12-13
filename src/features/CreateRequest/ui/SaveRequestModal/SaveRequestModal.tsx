import { type SubmitEvent, useMemo, useState } from 'react'
import { useCreateFolder, useFolderOptions } from '@/entities/Collection'
import { type HttpMethod, MethodSelect } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { Button, Modal, Select, type SelectOption } from '@/shared/ui'

import styles from '../ModalForm.module.css'

type Props = {
	mode?: 'save' | 'create'
	initialName?: string
	initialMethod?: HttpMethod
	initialUrl?: string
	initialFolderId?: string
	onClose: () => void
	onConfirm: (data: {
		name: string
		method: HttpMethod
		url: string
		folderId: string
	}) => void
}

export function SaveRequestModal({
	mode = 'save',
	initialName,
	initialMethod = 'GET',
	initialUrl = '',
	initialFolderId,
	onClose,
	onConfirm,
}: Props) {
	const { t } = useTranslation()
	const folderOptions = useFolderOptions()
	const createFolder = useCreateFolder()

	const resolvedInitialName = initialName ?? t.workbench.newRequest
	const [name, setName] = useState(resolvedInitialName)
	const [method, setMethod] = useState<HttpMethod>(initialMethod)
	const [url, setUrl] = useState(initialUrl)
	const [selectedFolderId, setSelectedFolderId] = useState(
		initialFolderId ?? folderOptions[0]?.id ?? '',
	)
	const [isNewFolder, setIsNewFolder] = useState(folderOptions.length === 0)
	const [newFolderName, setNewFolderName] = useState('')

	const folderSelectOptions = useMemo<SelectOption[]>(
		() =>
			folderOptions.map((folder) => ({
				value: folder.id,
				label: folder.name,
				indent: folder.depth,
			})),
		[folderOptions],
	)

	const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault()

		let targetFolderId = selectedFolderId

		if (isNewFolder) {
			const created = createFolder(newFolderName.trim() || t.modals.newCollectionDefault)

			notify.success(t.toast.folderCreated, { description: created.name })

			targetFolderId = created.id
		}

		onConfirm({
			name: name.trim() || t.workbench.newRequest,
			method,
			url: url.trim(),
			folderId: targetFolderId,
		})
		onClose()
	}

	return (
		<Modal
			isOpen
			title={mode === 'create' ? t.modals.createRequestTitle : t.modals.saveRequestTitle}
			onClose={onClose}
		>
			<form className={styles.form} onSubmit={handleSubmit}>
				<label className={styles.field}>
					<span className={styles.label}>{t.modals.requestNameLabel}</span>
					<input
						type='text'
						className={styles.input}
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={t.modals.requestNamePlaceholder}
						data-initial-focus
					/>
				</label>

				{mode === 'create' && (
					<div className={styles.field}>
						<span className={styles.label}>{t.modals.methodAndUrlLabel}</span>
						<div className={styles.row}>
							<MethodSelect
								value={method}
								onChange={setMethod}
								className={styles.methodSelect}
								aria-label={t.modals.methodAria}
							/>
							<input
								type='text'
								className={styles.input}
								value={url}
								onChange={(e) => setUrl(e.target.value)}
								placeholder='/api/v1/resource or https://...'
							/>
						</div>
					</div>
				)}

				<div className={styles.field}>
					<span className={styles.label}>
						{isNewFolder
							? t.modals.newCollectionNameLabel
							: t.modals.collectionFolderLabel}
					</span>

					{isNewFolder ? (
						<input
							type='text'
							className={styles.input}
							value={newFolderName}
							onChange={(e) => setNewFolderName(e.target.value)}
							placeholder={t.modals.newCollectionPlaceholder}
						/>
					) : (
						<Select
							fullWidth
							size='md'
							variant='surface'
							value={selectedFolderId}
							options={folderSelectOptions}
							onChange={setSelectedFolderId}
							aria-label={t.modals.selectCollectionAria}
						/>
					)}

					{folderOptions.length > 0 && (
						<button
							type='button'
							className={styles.inlineToggle}
							onClick={() => setIsNewFolder((prev) => !prev)}
						>
							{isNewFolder
								? t.modals.selectExistingCollection
								: t.modals.createNewCollection}
						</button>
					)}
				</div>

				<div className={styles.actions}>
					<Button variant='ghost' size='md' onClick={onClose}>
						{t.common.cancel}
					</Button>
					<Button type='submit' variant='primary' size='md'>
						{mode === 'create' ? t.common.create : t.common.save}
					</Button>
				</div>
			</form>
		</Modal>
	)
}
