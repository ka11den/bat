import { pickUploadFile } from '@/shared/api'
import { useTranslation } from '@/shared/config'
import { formatBytes, notify } from '@/shared/lib'
import { Button, Checkbox, Icon } from '@/shared/ui'
import { createKeyValueItem } from '../../model/defaults'
import type { FormDataFieldType, KeyValueItem } from '../../model/types'

import cn from 'classnames'
import styles from './KeyValueEditor.module.css'

export type AutoKeyValueRow = {
	key: string
	value: string
	note?: string
}

type Props = {
	items: KeyValueItem[]
	onChange: (next: KeyValueItem[]) => void
	keyPlaceholder?: string
	valuePlaceholder?: string
	addLabel?: string
	emptyText?: string
	autoRows?: AutoKeyValueRow[]
	allowFileField?: boolean
	allowSecret?: boolean
}

export function KeyValueEditor({
	items,
	onChange,
	keyPlaceholder,
	valuePlaceholder,
	addLabel,
	emptyText,
	autoRows = [],
	allowFileField = false,
	allowSecret = false,
}: Props) {
	const { t, language } = useTranslation()
	const resolvedKeyPlaceholder = keyPlaceholder ?? t.common.key
	const resolvedValuePlaceholder = valuePlaceholder ?? t.common.value
	const resolvedAddLabel = addLabel ?? t.common.addRow
	const resolvedEmptyText = emptyText ?? t.common.emptyParams
	const handleToggle = (id: string) => {
		onChange(
			items.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)),
		)
	}

	const handleToggleSecret = (id: string) => {
		onChange(
			items.map((item) => (item.id === id ? { ...item, secret: !item.secret } : item)),
		)
	}

	const handleFieldChange = (id: string, field: 'key' | 'value', val: string) => {
		onChange(items.map((item) => (item.id === id ? { ...item, [field]: val } : item)))
	}

	const handleFieldTypeChange = (id: string, nextType: FormDataFieldType) => {
		onChange(
			items.map((item) => {
				if (item.id !== id) return item
				if (nextType === 'text') {
					return {
						id: item.id,
						key: item.key,
						value: item.fieldType === 'file' ? '' : item.value,
						enabled: item.enabled,
						fieldType: 'text',
					}
				}
				return {
					...item,
					fieldType: 'file',
				}
			}),
		)
	}

	const handleClearFile = (id: string) => {
		onChange(
			items.map((item) =>
				item.id === id
					? {
							id: item.id,
							key: item.key,
							value: '',
							enabled: item.enabled,
							fieldType: 'file',
						}
					: item,
			),
		)
	}

	const handlePickFile = async (id: string) => {
		try {
			const file = await pickUploadFile()
			if (file)
				onChange(
					items.map((item) =>
						item.id === id
							? { ...item, ...file, fieldType: 'file', value: file.fileName }
							: item,
					),
				)
		} catch (error) {
			notify.error(error)
		}
	}
	const handleDelete = (id: string) => {
		onChange(items.filter((item) => item.id !== id))
	}

	const handleAdd = () => {
		onChange([...items, createKeyValueItem()])
	}

	return (
		<div className={styles.wrapper}>
			{(items.length > 0 || autoRows.length > 0) && (
				<div className={styles.table}>
					<div
						className={cn(styles.headRow, {
							[styles.withTypeCol]: allowFileField,
						})}
					>
						<span className={styles.checkCol} />
						<span>{t.common.key}</span>
						{allowFileField && <span className={styles.typeHeader}>{t.common.type}</span>}
						<span>{t.common.value}</span>
						<span className={styles.actionCol} />
					</div>

					{autoRows.map((row) => (
						<div
							key={`auto-${row.key}`}
							className={cn(styles.row, styles.autoRow, {
								[styles.withTypeCol]: allowFileField,
							})}
						>
							<div className={styles.checkCol}>
								<Checkbox size='sm' checked disabled aria-label={t.common.auto} />
							</div>
							<input
								type='text'
								className={styles.cellInput}
								value={row.key}
								readOnly
								tabIndex={-1}
							/>
							{allowFileField && <span className={styles.typeCell}>Text</span>}
							<div className={styles.autoValueWrap}>
								<input
									type='text'
									className={styles.cellInput}
									value={row.value}
									readOnly
									tabIndex={-1}
								/>
								{row.note && <span className={styles.autoBadge}>{row.note}</span>}
							</div>
							<span className={styles.actionCol} />
						</div>
					))}

					{items.map((item) => {
						const isFile = allowFileField && item.fieldType === 'file'
						const hasFile = Boolean(item.fileName || item.filePath)
						return (
							<div
								key={item.id}
								className={cn(styles.row, {
									[styles.rowDisabled]: !item.enabled,
									[styles.withTypeCol]: allowFileField,
								})}
							>
								<div className={styles.checkCol}>
									<Checkbox
										size='sm'
										checked={item.enabled}
										onCheckedChange={() => handleToggle(item.id)}
										aria-label={`${t.common.enableItem} ${item.key || t.common.key}`}
									/>
								</div>
								<input
									type='text'
									className={styles.cellInput}
									value={item.key}
									onChange={(e) => handleFieldChange(item.id, 'key', e.target.value)}
									placeholder={resolvedKeyPlaceholder}
								/>
								{allowFileField && (
									<div className={styles.typeCell}>
										<button
											type='button'
											className={styles.typeToggleBtn}
											onClick={() =>
												handleFieldTypeChange(item.id, isFile ? 'text' : 'file')
											}
											title={t.common.switchTextFile}
										>
											{isFile ? 'File' : 'Text'}
										</button>
									</div>
								)}
								{isFile ? (
									<div className={styles.fileCell}>
										<button
											type='button'
											className={styles.filePickBtn}
											onClick={() => void handlePickFile(item.id)}
											title={item.filePath || item.fileName || t.common.chooseFile}
										>
											<Icon name='paperclip' size={13} />
											<span className={styles.fileNameText}>
												{hasFile ? item.fileName || item.filePath : t.common.chooseFile}
											</span>
											{typeof item.fileSize === 'number' && item.fileSize > 0 && (
												<span className={styles.fileSizeTag}>
													{formatBytes(item.fileSize, language)}
												</span>
											)}
										</button>
										{hasFile && (
											<button
												type='button'
												className={styles.clearFileBtn}
												onClick={() => handleClearFile(item.id)}
												title={t.common.removeFile}
												aria-label={t.common.removeFile}
											>
												<Icon name='x' size={12} />
											</button>
										)}
									</div>
								) : (
									<div className={styles.valueCell}>
										<input
											type={allowSecret && item.secret ? 'password' : 'text'}
											className={styles.cellInput}
											value={item.value}
											onChange={(e) =>
												handleFieldChange(item.id, 'value', e.target.value)
											}
											placeholder={resolvedValuePlaceholder}
										/>
										{allowSecret && (
											<button
												type='button'
												className={styles.deleteBtn}
												onClick={() => handleToggleSecret(item.id)}
												title={item.secret ? 'Secret (hidden)' : 'Mark as secret'}
												aria-label={item.secret ? 'Secret' : 'Mark as secret'}
											>
												<Icon name={item.secret ? 'eyeOff' : 'eye'} size={13} />
											</button>
										)}
									</div>
								)}
								<button
									type='button'
									className={styles.deleteBtn}
									onClick={() => handleDelete(item.id)}
									title={t.common.deleteRow}
									aria-label={t.common.deleteRow}
								>
									<Icon name='trash' size={13} />
								</button>
							</div>
						)
					})}
				</div>
			)}

			{items.length === 0 && autoRows.length === 0 && (
				<div className={styles.empty}>{resolvedEmptyText}</div>
			)}

			<div className={styles.footer}>
				<Button
					variant='ghost'
					size='sm'
					leftIcon={<Icon name='plus' size={13} />}
					onClick={handleAdd}
				>
					{resolvedAddLabel}
				</Button>
			</div>
		</div>
	)
}
