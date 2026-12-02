import { useRef } from 'react'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { useTranslation } from '@/shared/config'
import { formatBytes } from '@/shared/lib'
import { Button, Checkbox, Icon } from '@/shared/ui'
import { createKeyValueItem } from '../../model/httpClient'
import type { FormDataFieldType, KeyValueItem } from '../../model/types'

import cn from 'classnames'
import styles from './KeyValueEditor.module.css'

export interface AutoKeyValueRow {
	key: string
	value: string
	note?: string
}

export interface KeyValueEditorProps {
	items: KeyValueItem[]
	onChange: (next: KeyValueItem[]) => void
	keyPlaceholder?: string
	valuePlaceholder?: string
	addLabel?: string
	emptyText?: string
	autoRows?: AutoKeyValueRow[]
	allowFileField?: boolean
}

interface PickedUploadFile {
	path: string
	name: string
	size: number
	mimeType: string
}

function readFileAsBase64(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const res = typeof reader.result === 'string' ? reader.result : ''
			const commaIdx = res.indexOf(',')
			resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res)
		}
		reader.onerror = () => reject(new Error('Failed to read file'))
		reader.readAsDataURL(file)
	})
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
}: KeyValueEditorProps) {
	const { t, language } = useTranslation()
	const resolvedKeyPlaceholder = keyPlaceholder ?? t.common.key
	const resolvedValuePlaceholder = valuePlaceholder ?? t.common.value
	const resolvedAddLabel = addLabel ?? t.common.addRow
	const resolvedEmptyText = emptyText ?? t.common.emptyParams
	const fileInputRef = useRef<HTMLInputElement | null>(null)
	const pendingFileRowIdRef = useRef<string | null>(null)

	const handleToggle = (id: string) => {
		onChange(
			items.map((item) =>
				item.id === id ? { ...item, enabled: !item.enabled } : item,
			),
		)
	}

	const handleFieldChange = (id: string, field: 'key' | 'value', val: string) => {
		onChange(
			items.map((item) => (item.id === id ? { ...item, [field]: val } : item)),
		)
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
		if (isTauri()) {
			try {
				const picked = await invoke<PickedUploadFile | null>('pick_upload_file')
				if (!picked) return
				onChange(
					items.map((item) =>
						item.id === id
							? {
									...item,
									fieldType: 'file',
									value: picked.name,
									fileName: picked.name,
									filePath: picked.path,
									fileMimeType: picked.mimeType,
									fileSize: picked.size,
									fileDataBase64: undefined,
								}
							: item,
					),
				)
			} catch (err) {
				console.warn('[filePicker] Failed to pick file:', err)
			}
			return
		}

		pendingFileRowIdRef.current = id
		if (fileInputRef.current) {
			fileInputRef.current.value = ''
			fileInputRef.current.click()
		}
	}

	const handleBrowserFileSelected = async (
		event: React.ChangeEvent<HTMLInputElement>,
	) => {
		const rowId = pendingFileRowIdRef.current
		pendingFileRowIdRef.current = null
		const file = event.target.files?.[0]
		if (!rowId || !file) return
		try {
			const base64 = await readFileAsBase64(file)
			onChange(
				items.map((item) =>
					item.id === rowId
						? {
								...item,
								fieldType: 'file',
								value: file.name,
								fileName: file.name,
								filePath: undefined,
								fileMimeType: file.type || 'application/octet-stream',
								fileSize: file.size,
								fileDataBase64: base64,
							}
						: item,
				),
			)
		} catch (err) {
			console.warn('[filePicker] Failed to read selected file:', err)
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
			{allowFileField && (
				<input
					ref={fileInputRef}
					type='file'
					className={styles.hiddenFileInput}
					onChange={(e) => void handleBrowserFileSelected(e)}
				/>
			)}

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
									<input
										type='text'
										className={styles.cellInput}
										value={item.value}
										onChange={(e) => handleFieldChange(item.id, 'value', e.target.value)}
										placeholder={resolvedValuePlaceholder}
									/>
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
