export type FormDataFieldType = 'text' | 'file'

export type FileMetadata = {
	fileName?: string
	filePath?: string
	fileDataBase64?: string
	fileMimeType?: string
	fileSize?: number
}

export type KeyValueItem = FileMetadata & {
	id: string
	key: string
	value: string
	enabled: boolean
	secret?: boolean
	fieldType?: FormDataFieldType
}

export type KeyValueHeader = {
	key: string
	value: string
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isFileMetadata(value: unknown): value is FileMetadata {
	return (
		isRecord(value) &&
		['fileName', 'filePath', 'fileDataBase64', 'fileMimeType'].every(
			(key) => value[key] === undefined || typeof value[key] === 'string',
		) &&
		(value.fileSize === undefined || typeof value.fileSize === 'number')
	)
}

export function isKeyValueItem(value: unknown): value is KeyValueItem {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.key === 'string' &&
		typeof value.value === 'string' &&
		typeof value.enabled === 'boolean' &&
		(value.secret === undefined || typeof value.secret === 'boolean') &&
		(value.fieldType === undefined ||
			value.fieldType === 'text' ||
			value.fieldType === 'file') &&
		isFileMetadata(value)
	)
}
