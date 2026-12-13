import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { isRecord } from '@/shared/lib'

export { pickFolder as pickWorkspaceFolderDialog } from '@/shared/api'

export type DiskStorageFormat = 'json' | 'yaml'

export type WorkspaceDiskConfig = {
	enabled: boolean
	path: string
	format: DiskStorageFormat
	defaultPath: string
	supported: boolean
}

export type DiskFileEntry = {
	relativePath: string
	content: string
}

export function isDiskStorageSupported(): boolean {
	return isTauri() || import.meta.env.DEV
}

type WorkspaceAction =
	| { action: 'getConfig' }
	| {
			action: 'setConfig'
			enabled: boolean
			path: string
			format: DiskStorageFormat
	  }
	| { action: 'readFiles'; path: string }
	| { action: 'writeFiles'; path: string; files: DiskFileEntry[] }

async function devWorkspace(payload: WorkspaceAction) {
	const res = await fetch('/__bat_workspace', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(payload),
	})
	const data: unknown = await res.json()

	if (!isRecord(data)) throw new Error('Invalid workspace response')

	if (typeof data.error === 'string') throw new Error(data.error)

	if (!res.ok) throw new Error(`Workspace ${payload.action} failed (${res.status})`)

	return data
}

function normalizeConfig(raw: unknown): WorkspaceDiskConfig {
	if (
		!isRecord(raw) ||
		typeof raw.enabled !== 'boolean' ||
		typeof raw.path !== 'string' ||
		typeof raw.defaultPath !== 'string' ||
		(raw.format !== 'json' && raw.format !== 'yaml')
	)
		throw new Error('Invalid workspace configuration')
	return {
		enabled: raw.enabled,
		path: raw.path,
		format: raw.format,
		defaultPath: raw.defaultPath,
		supported: true,
	}
}

export async function fetchWorkspaceConfig(): Promise<WorkspaceDiskConfig> {
	if (isTauri()) return normalizeConfig(await invoke<unknown>('get_workspace_config'))

	if (import.meta.env.DEV)
		return normalizeConfig(await devWorkspace({ action: 'getConfig' }))

	return {
		enabled: false,
		path: '',
		format: 'json',
		defaultPath: '',
		supported: false,
	}
}

export async function saveWorkspaceConfig(
	enabled: boolean,
	path: string,
	format: DiskStorageFormat,
): Promise<WorkspaceDiskConfig> {
	const options = { enabled, path, format }
	if (isTauri())
		return normalizeConfig(await invoke<unknown>('set_workspace_config', options))

	if (import.meta.env.DEV)
		return normalizeConfig(await devWorkspace({ action: 'setConfig', ...options }))

	return { enabled: false, path: '', format, defaultPath: '', supported: false }
}

export async function openWorkspaceFolderExplorer(path: string): Promise<void> {
	if (!isTauri()) return

	await invoke('open_folder_in_explorer', { path })
}

function isDiskFile(value: unknown): value is DiskFileEntry {
	return (
		isRecord(value) &&
		typeof value.relativePath === 'string' &&
		value.relativePath.trim().length > 0 &&
		typeof value.content === 'string'
	)
}
export async function readWorkspaceFiles(path: string): Promise<DiskFileEntry[]> {
	if (!isDiskStorageSupported()) return []

	const files = isTauri()
		? await invoke<unknown>('read_workspace_files', { path })
		: (await devWorkspace({ action: 'readFiles', path })).files

	if (!Array.isArray(files) || !files.every(isDiskFile))
		throw new Error('Invalid workspace file list')

	return files
}

export async function writeWorkspaceFiles(
	path: string,
	files: DiskFileEntry[],
): Promise<void> {
	if (isTauri()) {
		await invoke('write_workspace_files', { path, files })
		return
	}

	if (import.meta.env.DEV) {
		const data = await devWorkspace({ action: 'writeFiles', path, files })

		if (data.ok !== true) throw new Error('Workspace write was not confirmed')
	}
}

export async function startWorkspaceWatcher(path: string): Promise<void> {
	if (!isTauri()) return

	await invoke('start_workspace_watcher', { path })
}

export async function stopWorkspaceWatcher(): Promise<void> {
	if (!isTauri()) return

	await invoke('stop_workspace_watcher')
}

export async function listenWorkspaceChanged(
	onChanged: (path: string) => void,
): Promise<() => void> {
	if (!isTauri()) return () => {}

	return listen<string>('bat://workspace-changed', (event) => {
		onChanged(event.payload)
	})
}
