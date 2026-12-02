import { useCallback, type ReactNode } from 'react'
import type {
	HttpMethod,
	HttpResponseData,
	StreamConnectionStatus,
	StreamLogItem,
} from '@/entities/request'
import { SaveRequestModal } from '@/features/create-request'
import { ImportExportModal } from '@/features/import-export'
import { useRequestWorkbench } from '../model/useRequestWorkbench'
import { RequestTabsCard } from './RequestTabsCard'
import { RequestTopBar } from './RequestTopBar'
import { RequestUrlBar } from './RequestUrlBar'

import styles from './RequestWorkbench.module.css'

export interface RequestWorkbenchResponseProps {
	isStream: boolean
	method: HttpMethod
	streamStatus: StreamConnectionStatus
	streamError: string | null
	streamLogs: StreamLogItem[]
	onClearStreamLogs: () => void
	response: HttpResponseData | null
	error: string | null
	isLoading: boolean
	requestTitle?: string
}

export interface RequestWorkbenchProps {
	renderResponsePane?: (props: RequestWorkbenchResponseProps) => ReactNode
}

export function RequestWorkbench({
	renderResponsePane,
}: RequestWorkbenchProps) {
	const wb = useRequestWorkbench()

	const handleNameChange = useCallback(
		(name: string) => wb.setSnapshot((prev) => ({ ...prev, name })),
		[wb.setSnapshot],
	)

	const handleDeleteActive = useCallback(() => {
		if (wb.activeRequest) {
			wb.deleteRequest(wb.activeRequest.id)
		}
	}, [wb.activeRequest, wb.deleteRequest])

	const handleOpenImportExport = useCallback(
		() => wb.setIsImportExportOpen(true),
		[wb.setIsImportExportOpen],
	)

	const handleCloseImportExport = useCallback(
		() => wb.setIsImportExportOpen(false),
		[wb.setIsImportExportOpen],
	)

	const handleCloseSaveModal = useCallback(
		() => wb.setIsSaveModalOpen(false),
		[wb.setIsSaveModalOpen],
	)

	const handleHeadersChange = useCallback(
		(headers: typeof wb.snapshot.headers) =>
			wb.setSnapshot((prev) => ({ ...prev, headers })),
		[wb.setSnapshot],
	)

	const handleBodyChange = useCallback(
		(body: typeof wb.snapshot.body) =>
			wb.setSnapshot((prev) => ({ ...prev, body })),
		[wb.setSnapshot],
	)

	const handleAuthChange = useCallback(
		(auth: typeof wb.snapshot.auth) =>
			wb.setSnapshot((prev) => ({ ...prev, auth })),
		[wb.setSnapshot],
	)

	const handleSendWs = useCallback(
		() => void wb.handleSendWsMessage(),
		[wb.handleSendWsMessage],
	)

	return (
		<section className={styles.workbench}>
			<RequestTopBar
				name={wb.snapshot.name}
				canDelete={Boolean(wb.activeRequest)}
				isDirty={wb.isDirty}
				isDraft={wb.isDraft}
				justSaved={wb.justSaved}
				onNameChange={handleNameChange}
				onDelete={handleDeleteActive}
				onOpenImportExport={handleOpenImportExport}
				onSave={wb.handleSave}
			/>

			<RequestUrlBar
				method={wb.snapshot.method}
				url={wb.snapshot.url}
				baseUrl={wb.activeEnvironment.baseUrl}
				showBaseUrlPrefix={wb.showBaseUrlPrefix}
				isStream={wb.isStream}
				isStreamActive={wb.isStreamActive}
				isLoading={wb.isLoading}
				onMethodChange={wb.handleMethodChange}
				onUrlChange={wb.handleUrlChange}
				onSubmit={wb.handleUrlSubmit}
			/>

			<div className={styles.workspaceSplit}>
				<RequestTabsCard
					snapshot={wb.snapshot}
					activeTab={wb.activeTab}
					baseUrl={wb.activeEnvironment.baseUrl}
					variables={wb.activeEnvironment.variables}
					autoHeaders={wb.autoHeaders}
					isWsConnected={wb.streamStatus === 'connected'}
					onTabChange={wb.setActiveTab}
					onParamsChange={wb.handleParamsChange}
					onHeadersChange={handleHeadersChange}
					onBodyChange={handleBodyChange}
					onAuthChange={handleAuthChange}
					onSendWsMessage={handleSendWs}
				/>

				<div className={styles.responsePane}>
					{renderResponsePane?.({
						isStream: wb.isStream,
						method: wb.snapshot.method,
						streamStatus: wb.streamStatus,
						streamError: wb.streamError,
						streamLogs: wb.streamLogs,
						onClearStreamLogs: wb.clearStreamLogs,
						response: wb.currentResponse.response,
						error: wb.currentResponse.error,
						isLoading: wb.isLoading,
						requestTitle: wb.snapshot.name.trim() || undefined,
					})}
				</div>
			</div>

			<SaveRequestModal
				isOpen={wb.isSaveModalOpen}
				mode='save'
				initialName={wb.snapshot.name}
				initialMethod={wb.snapshot.method}
				initialUrl={wb.snapshot.url}
				onClose={handleCloseSaveModal}
				onConfirm={wb.handleSaveConfirm}
			/>

			<ImportExportModal
				isOpen={wb.isImportExportOpen}
				onOpenRequestDirect={wb.handleOpenImportedRequest}
				onClose={handleCloseImportExport}
			/>
		</section>
	)
}
