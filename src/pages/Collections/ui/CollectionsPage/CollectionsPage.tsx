import { useCallback } from 'react'
import {
	RequestWorkbench,
	type RequestWorkbenchResponseProps,
} from '@/widgets/RequestWorkbench'
import { ResponseViewer, StreamViewer } from '@/widgets/ResponseViewer'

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
					protocol={method === 'WS' ? 'WS' : method === 'GRPC' ? 'GRPC' : 'SSE'}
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
