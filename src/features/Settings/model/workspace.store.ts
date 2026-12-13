import { create } from 'zustand'
import { useCollectionStore } from '@/entities/Collection'
import { useEnvironmentStore } from '@/entities/Environment'
import { storage } from '@/shared/config'
import { getErrorMessage, notify } from '@/shared/lib'
import {
	type DiskStorageFormat,
	fetchWorkspaceConfig,
	isDiskStorageSupported,
	listenWorkspaceChanged,
	openWorkspaceFolderExplorer,
	pickWorkspaceFolderDialog,
	readWorkspaceFiles,
	saveWorkspaceConfig,
	startWorkspaceWatcher,
	stopWorkspaceWatcher,
	type WorkspaceDiskConfig,
	writeWorkspaceFiles,
} from '../api/diskStorage'
import { deserializeWorkspaceFiles, serializeWorkspaceToFiles } from './workspaceFiles'

type WorkspaceState = {
	config: WorkspaceDiskConfig
	status: {
		syncing: boolean
		lastSyncedAt: number | null
		error: string | null
	}
}
export const useWorkspaceStore = create<WorkspaceState>(() => ({
	config: {
		enabled: false,
		path: '',
		format: 'json',
		defaultPath: '',
		supported: isDiskStorageSupported(),
	},
	status: { syncing: false, lastSyncedAt: null, error: null },
}))

const SECRET_WORKSPACE = 'bat:environment-workspace:v1'
let lastFiles = new Map<string, string>()
let ready = false
let applying = false
let timer: ReturnType<typeof setTimeout> | undefined
let unlisten: (() => void) | undefined
let dispose: (() => void) | undefined
let pending = Promise.resolve()

function updateStatus(patch: Partial<WorkspaceState['status']>) {
	useWorkspaceStore.setState((state) => ({
		status: { ...state.status, ...patch },
	}))
}

function enqueue(task: () => Promise<void>) {
	pending = pending.then(async () => {
		updateStatus({ syncing: true, error: null })

		try {
			await task()

			updateStatus({ syncing: false })
		} catch (error) {
			const message = getErrorMessage(error)

			updateStatus({ syncing: false, error: message })

			notify.error(message, { id: 'disk-sync-error' })
		}
	})
	return pending
}

async function writeSnapshot(config: WorkspaceDiskConfig) {
	const { collections, rootRequests } = useCollectionStore.getState()
	const { environments } = useEnvironmentStore.getState()
	const files = serializeWorkspaceToFiles(
		{ folders: collections, rootRequests, environments },
		config.format,
	)

	// The writer removes stale files. Do not overwrite external edits between watcher ticks.
	const current = await readWorkspaceFiles(config.path)
	if (
		current.length !== lastFiles.size ||
		current.some((f) => lastFiles.get(f.relativePath) !== f.content)
	)
		throw new Error('Workspace changed on disk. Reload the folder before saving.')

	await writeWorkspaceFiles(config.path, files)
	lastFiles = new Map(files.map((f) => [f.relativePath, f.content]))
	storage.setItem(SECRET_WORKSPACE, config.path)

	updateStatus({ lastSyncedAt: Date.now() })
}

function scheduleWrite() {
	const { config } = useWorkspaceStore.getState()

	if (!ready || applying || !config.enabled || !config.path) return

	clearTimeout(timer)

	timer = setTimeout(() => {
		timer = undefined

		void enqueue(async () => {
			if (ready && config === useWorkspaceStore.getState().config)
				await writeSnapshot(config)
		})
	}, 350)
}

async function readSnapshot(config: WorkspaceDiskConfig, initial: boolean) {
	const files = await readWorkspaceFiles(config.path)
	const tree = deserializeWorkspaceFiles(files)
	const empty = !tree.folders.length && !tree.rootRequests.length

	lastFiles = new Map(files.map((f) => [f.relativePath, f.content]))
	if (initial && !files.length) {
		await writeSnapshot(config)
		return
	}

	if (empty && files.length && !tree.environments)
		throw new Error('No readable workspace data in this folder')

	applying = true

	try {
		useCollectionStore.getState().replaceTree(tree)

		if (tree.environments?.length) {
			const local = useEnvironmentStore.getState()
			if (storage.getItem(SECRET_WORKSPACE) === config.path) {
				for (const env of tree.environments) {
					const prior = local.environments.find(
						(item) => item.id === env.id && item.baseUrl === env.baseUrl,
					)
					for (const variable of env.variables ?? []) {
						if (!variable.secret || variable.value) continue
						const saved = prior?.variables?.find(
							(item) =>
								item.secret && item.id === variable.id && item.key === variable.key,
						)
						if (saved) variable.value = saved.value
					}
				}
			}
			local.replaceEnvironments(tree.environments)
			storage.setItem(SECRET_WORKSPACE, config.path)
		}
	} finally {
		applying = false
	}

	updateStatus({ lastSyncedAt: Date.now() })
}

async function activate(config: WorkspaceDiskConfig) {
	const previous = useWorkspaceStore.getState().config
	const samePath = ready && previous.path === config.path && previous.enabled

	ready = false

	clearTimeout(timer)

	timer = undefined

	if (unlisten) {
		unlisten()
		unlisten = undefined
		await stopWorkspaceWatcher()
	}

	useWorkspaceStore.setState({ config })

	if (!config.enabled || !config.path) return

	if (samePath) await writeSnapshot(config)
	else await readSnapshot(config, true)

	ready = true

	unlisten = await listenWorkspaceChanged((path) => {
		if (path === config.path && config === useWorkspaceStore.getState().config && !timer)
			void reloadWorkspaceFromDisk()
	})

	await startWorkspaceWatcher(config.path)
}

export function updateWorkspaceConfig(
	enabled: boolean,
	path: string,
	format: DiskStorageFormat,
) {
	return enqueue(async () => activate(await saveWorkspaceConfig(enabled, path, format)))
}

export async function chooseWorkspaceFolder() {
	const { config } = useWorkspaceStore.getState()
	const picked = await pickWorkspaceFolderDialog(config.path)

	if (picked) await updateWorkspaceConfig(true, picked, config.format)

	return picked
}

export async function openWorkspaceFolder() {
	const { path } = useWorkspaceStore.getState().config

	if (path) await openWorkspaceFolderExplorer(path)
}

export function reloadWorkspaceFromDisk() {
	return enqueue(async () => {
		const { config } = useWorkspaceStore.getState()

		if (!config.enabled || !config.path) return

		if (!ready) {
			await activate(config)
			return
		}
		try {
			await readSnapshot(config, false)
		} catch (error) {
			ready = false
			clearTimeout(timer)
			timer = undefined
			throw error
		}
	})
}

export function initCollectionWorkspaceSync() {
	if (dispose || !isDiskStorageSupported()) return pending

	const unsubscribeTree = useCollectionStore.subscribe((state, prev) => {
		if (
			state.collections !== prev.collections ||
			state.rootRequests !== prev.rootRequests
		)
			scheduleWrite()
	})

	const unsubscribeEnv = useEnvironmentStore.subscribe((state, prev) => {
		if (state.environments !== prev.environments) scheduleWrite()
	})

	dispose = () => {
		unsubscribeTree()
		unsubscribeEnv()
		clearTimeout(timer)
		ready = false
		unlisten?.()
		void stopWorkspaceWatcher().catch((error) => console.warn('[workspace]', error))
	}

	return enqueue(async () => activate(await fetchWorkspaceConfig()))
}

if (import.meta.hot) import.meta.hot.dispose(() => dispose?.())
