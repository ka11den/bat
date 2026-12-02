export type FormDataFieldType = 'text' | 'file'

export interface KeyValueItem {
	id: string
	key: string
	value: string
	enabled: boolean
	fieldType?: FormDataFieldType
	fileName?: string
	filePath?: string
	fileDataBase64?: string
	fileMimeType?: string
	fileSize?: number
}

export interface KeyValueHeader {
	key: string
	value: string
}
