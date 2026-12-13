import { invoke, isTauri } from '@tauri-apps/api/core'

type PickedUploadFile = {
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

function pickBrowserFile(accept = ''): Promise<File | null> {
	return new Promise((resolve) => {
		const input = document.createElement('input')
		input.type = 'file'
		input.accept = accept
		input.onchange = () => resolve(input.files?.[0] ?? null)
		input.oncancel = () => resolve(null)
		input.click()
	})
}
export async function pickUploadFile() {
	if (isTauri()) {
		const file = await invoke<PickedUploadFile | null>('pick_upload_file')
		return file
			? {
					fileName: file.name,
					fileSize: file.size,
					fileMimeType: file.mimeType,
					filePath: file.path,
					fileDataBase64: undefined,
				}
			: null
	}
	const file = await pickBrowserFile()
	return file
		? {
				fileName: file.name,
				fileSize: file.size,
				fileMimeType: file.type || 'application/octet-stream',
				filePath: undefined,
				fileDataBase64: await readFileAsBase64(file),
			}
		: null
}
export function pickFolder(initialPath?: string) {
	return isTauri()
		? invoke<string | null>('pick_workspace_folder', {
				initialPath: initialPath || null,
			})
		: Promise.resolve(null)
}
export async function pickTextFileForImport() {
	if (isTauri())
		return invoke<{ name: string; content: string } | null>('pick_and_read_text_file')
	const file = await pickBrowserFile('.json,.yaml,.yml,.txt,.sh,.curl')
	return file ? { name: file.name, content: await file.text() } : null
}
export async function saveFile(
	defaultName: string,
	content: string,
	contentType?: string,
	base64Data?: string,
) {
	if (isTauri())
		return base64Data === undefined
			? invoke<boolean>('save_export_file', { defaultName, content })
			: invoke<boolean>('save_binary_file', { defaultName, base64Data })
	const binary = base64Data !== undefined
	const data = binary
		? Uint8Array.from(atob(base64Data), (char) => char.charCodeAt(0))
		: content
	const blob = new Blob([data], {
		type:
			contentType || (binary ? 'application/octet-stream' : 'text/plain;charset=utf-8'),
	})
	const url = URL.createObjectURL(blob)
	try {
		const link = document.createElement('a')
		link.href = url
		link.download = defaultName
		link.click()
		return true
	} finally {
		URL.revokeObjectURL(url)
	}
}
