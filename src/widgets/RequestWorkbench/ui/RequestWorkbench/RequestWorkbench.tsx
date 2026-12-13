import { type ReactNode, useCallback } from 'react'
import { SaveRequestModal } from '@/features/CreateRequest'
import { ImportExportModal } from '@/features/ImportExport'
import { useLayoutSettings, useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { Button, Modal } from '@/shared/ui'
import type { RequestWorkbenchResponseProps } from '../../model/types'
import { useRequestWorkbench } from '../../model/useRequestWorkbench'
import { CodeSnippetsModal } from '../CodeSnippetsModal/CodeSnippetsModal'
import { RequestTabsCard } from '../RequestTabsCard/RequestTabsCard'
import { RequestTopBar } from '../RequestTopBar/RequestTopBar'
import { RequestUrlBar } from '../RequestUrlBar/RequestUrlBar'

import cn from 'classnames'
import styles from './RequestWorkbench.module.css'

type Props = {
	renderResponsePane?: (props: RequestWorkbenchResponseProps) => ReactNode
}

export function RequestWorkbench({ renderResponsePane }: Props) {
	const { t } = useTranslation()
	const layoutSettings = useLayoutSettings()

	const wb = useRequestWorkbench()

	const handleNameChange = (name: string) => wb.setSnapshot((prev) => ({ ...prev, name }))

	const handleDeleteActive = () => {
		if (wb.activeRequest) {
			const deletedName = wb.activeRequest.name

			wb.deleteRequest(wb.activeRequest.id)
			notify.success(t.toast.requestDeleted, { description: deletedName })
		}
	}

	const handleOpenImportExport = () => wb.setIsImportExportOpen(true)

	const handleCloseImportExport = () => wb.setIsImportExportOpen(false)

	const handleOpenSnippets = () => wb.setIsSnippetsOpen(true)

	const handleCloseSnippets = () => wb.setIsSnippetsOpen(false)

	const handleHeadersChange = (headers: typeof wb.snapshot.headers) =>
		wb.setSnapshot((prev) => ({ ...prev, headers }))

	const handleBodyChange = useCallback(
		(body: typeof wb.snapshot.body) => wb.setSnapshot((prev) => ({ ...prev, body })),
		[wb.setSnapshot],
	)

	const handleAuthChange = useCallback(
		(auth: typeof wb.snapshot.auth) => wb.setSnapshot((prev) => ({ ...prev, auth })),
		[wb.setSnapshot],
	)

	const handleSendWs = (frameType?: Parameters<typeof wb.handleSendWsMessage>[0]) =>
		void wb.handleSendWsMessage(frameType)

	const isVertical = layoutSettings.splitDirection === 'vertical'

	return (
		<section className={styles.workbench}>
			<RequestTopBar
				name={wb.snapshot.name}
				canDelete={Boolean(wb.activeRequest) && !wb.isDraft}
				isDirty={wb.isDirty}
				isDraft={wb.isDraft}
				justSaved={wb.justSaved}
				onNameChange={handleNameChange}
				onDelete={handleDeleteActive}
				onOpenImportExport={handleOpenImportExport}
				onOpenSnippets={handleOpenSnippets}
				onSave={wb.handleSave}
			/>

			<RequestUrlBar
				method={wb.snapshot.method}
				url={wb.snapshot.url}
				baseUrl={wb.activeEnvironment.baseUrl}
				resolvedUrl={wb.resolvedUrl}
				showBaseUrlPrefix={wb.showBaseUrlPrefix}
				isStream={wb.isStream}
				isStreamActive={wb.isStreamActive}
				isLoading={wb.isLoading}
				onMethodChange={wb.handleMethodChange}
				onUrlChange={wb.handleUrlChange}
				onSubmit={wb.handleUrlSubmit}
			/>

			<div
				className={cn(styles.workspaceSplit, {
					[styles.workspaceSplitVertical]: isVertical,
				})}
			>
				<div className={styles.editorPane}>
					<RequestTabsCard
						snapshot={wb.snapshot}
						activeTab={wb.activeTab}
						baseUrl={wb.activeEnvironment.baseUrl}
						variables={wb.mergedVariables}
						variableSuggestions={wb.variableSuggestions}
						autoHeaders={wb.autoHeaders}
						effectiveSettings={wb.httpSettings}
						isWsConnected={wb.streamStatus === 'connected'}
						isGrpcStreamActive={wb.isGrpcStreaming && wb.isStreamActive}
						onTabChange={wb.setActiveTab}
						onParamsChange={wb.handleParamsChange}
						onHeadersChange={handleHeadersChange}
						onBodyChange={handleBodyChange}
						onAuthChange={handleAuthChange}
						onSendWsMessage={handleSendWs}
						onFinishGrpcStreamInput={wb.handleFinishGrpcStreamInput}
						onGrpcMethodsDiscovered={wb.handleGrpcMethodsDiscovered}
					/>
				</div>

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

			{wb.isSaveModalOpen && (
				<SaveRequestModal
					mode='save'
					initialName={wb.snapshot.name}
					initialMethod={wb.snapshot.method}
					initialUrl={wb.snapshot.url}
					onClose={wb.handleCloseSaveModal}
					onConfirm={wb.handleSaveConfirm}
				/>
			)}

			{wb.isImportExportOpen && (
				<ImportExportModal
					onOpenRequestDirect={wb.handleOpenImportedRequest}
					onClose={handleCloseImportExport}
				/>
			)}

			<CodeSnippetsModal
				isOpen={wb.isSnippetsOpen}
				request={{ id: wb.activeId, ...wb.snapshot }}
				baseUrl={wb.activeEnvironment.baseUrl}
				variables={wb.mergedVariables}
				cookieHeader={wb.cookieHeader}
				onClose={handleCloseSnippets}
			/>

			{wb.isUnsavedModalOpen && (
				<Modal
					isOpen
					size='sm'
					title={t.workbench.unsavedModalTitle}
					onClose={wb.handleCancelLeave}
				>
					<div className={styles.unsavedContent}>
						<p className={styles.unsavedMessage}>{t.workbench.unsavedModalMessage}</p>
						<div className={styles.unsavedActions}>
							<Button variant='ghost' size='sm' onClick={wb.handleDiscardAndLeave}>
								{t.workbench.discardChanges}
							</Button>
							<Button variant='primary' size='sm' onClick={wb.handleConfirmSaveAndLeave}>
								{t.common.save}
							</Button>
						</div>
					</div>
				</Modal>
			)}
		</section>
	)
}
