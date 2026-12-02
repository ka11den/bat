import { useCallback } from 'react'
import {
	RequestWorkbench,
	type RequestWorkbenchResponseProps,
} from '@/widgets/request-workbench'
import { ResponseViewer, StreamViewer } from '@/widgets/response-viewer'

export function CollectionsPage() {
	const renderResponsePane = useCallback(
		({
			isStream,
			method,
			streamStatus,
			streamError,
			streamLogs,
			onClearStreamLogs,
			response,
			error,
			isLoading,
			requestTitle,
		}: RequestWorkbenchResponseProps) =>
			isStream ? (
				<StreamViewer
					protocol={method === 'WS' ? 'WS' : 'SSE'}
					status={streamStatus}
					error={streamError}
					items={streamLogs}
					onClear={onClearStreamLogs}
				/>
			) : (
				<ResponseViewer
					response={response}
					error={error}
					isLoading={isLoading}
					fullscreenTitle={requestTitle}
				/>
			),
		[],
	)

	return <RequestWorkbench renderResponsePane={renderResponsePane} />
}
