import { invoke, isTauri } from '@tauri-apps/api/core'

export {
	pickFolder,
	pickTextFileForImport,
	pickUploadFile,
	saveFile,
} from './files'

export { isTauri as isDesktop }
export async function showMainWindow() {
	if (isTauri()) await invoke<void>('show_main_window')
}
