import { useMemo, useState, type FormEvent } from 'react'
import { useCollections } from '@/entities/collection'
import {
	HTTP_METHODS,
	HTTP_METHOD_COLORS,
	useTranslation,
	type HttpMethod,
} from '@/shared/config'
import { Button, Modal, Select, type SelectOption } from '@/shared/ui'

import cn from 'classnames'
import styles from '../ModalForm.module.css'

const METHOD_OPTIONS: SelectOption<HttpMethod>[] = HTTP_METHODS.map(
	(method) => ({
		value: method,
		label: method,
	}),
)

type Props = {
	isOpen: boolean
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

function SaveRequestModalContent({
	mode = 'save',
	initialName,
	initialMethod = 'GET',
	initialUrl = '',
	initialFolderId,
	onClose,
	onConfirm,
}: Omit<Props, 'isOpen'>) {
	const { t } = useTranslation()
	const { folderOptions, createFolder } = useCollections()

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

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault()

		let targetFolderId = selectedFolderId

		if (isNewFolder) {
			const created = createFolder(
				newFolderName.trim() || t.modals.newCollectionDefault,
			)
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
			title={
				mode === 'create'
					? t.modals.createRequestTitle
					: t.modals.saveRequestTitle
			}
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
						autoFocus
					/>
				</label>

				{mode === 'create' && (
					<div className={styles.field}>
						<span className={styles.label}>{t.modals.methodAndUrlLabel}</span>
						<div className={styles.row}>
							<Select
								value={method}
								options={METHOD_OPTIONS}
								onChange={setMethod}
								size='md'
								variant='surface'
								minMenuWidth={132}
								className={styles.methodSelect}
								triggerClassName={cn(
									styles.methodTrigger,
									styles[`method_${method.toLowerCase()}`],
								)}
								renderOption={(option) => (
									<span
										className={styles.methodOption}
										style={{ color: HTTP_METHOD_COLORS[option.value] }}
									>
										{option.label}
									</span>
								)}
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

export function SaveRequestModal({ isOpen, ...rest }: Props) {
	if (!isOpen) return null

	return <SaveRequestModalContent {...rest} />
}
