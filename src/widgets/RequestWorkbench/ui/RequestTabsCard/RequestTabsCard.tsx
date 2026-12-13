import {
	type AutoKeyValueRow,
	type GrpcMethodInfo,
	isStreamingMethod,
	KeyValueEditor,
	type KeyValueItem,
	type RequestAuth,
	type RequestBody,
	type RequestSettings,
	type WsFrameType,
} from '@/entities/Request'
import {
	GraphqlEditor,
	GrpcEditor,
	RequestAuthEditor,
	RequestBodyEditor,
	WsMessageEditor,
} from '@/features/RequestEditor'
import { useTranslation } from '@/shared/config'
import type { VariableSuggestion } from '@/shared/ui'
import type { RequestSnapshot, RequestTab } from '../../model/types'

import cn from 'classnames'
import styles from '../RequestWorkbench/RequestWorkbench.module.css'

const BODY_TYPE_LABELS: Record<RequestBody['type'], string> = {
	none: '',
	json: 'JSON',
	xml: 'XML',
	yaml: 'YAML',
	text: 'Text',
	'form-urlencoded': 'Form',
	'form-data': 'Multipart',
	binary: 'Binary',
}

const AUTH_TYPE_LABELS: Record<RequestAuth['type'], string> = {
	none: '',
	bearer: 'Bearer',
	basic: 'Basic',
	'api-key': 'API Key',
	oauth2: 'OAuth 2.0',
	'aws-sigv4': 'AWS v4',
	digest: 'Digest',
}

type Props = {
	snapshot: RequestSnapshot
	activeTab: RequestTab
	baseUrl: string
	variables?: KeyValueItem[]
	variableSuggestions?: VariableSuggestion[]
	autoHeaders: AutoKeyValueRow[]
	effectiveSettings: RequestSettings
	isWsConnected: boolean
	isGrpcStreamActive: boolean
	onTabChange: (tab: RequestTab) => void
	onParamsChange: (params: KeyValueItem[]) => void
	onHeadersChange: (headers: KeyValueItem[]) => void
	onBodyChange: (body: RequestBody) => void
	onAuthChange: (auth: RequestAuth) => void
	onSendWsMessage: (frameType?: WsFrameType) => void
	onFinishGrpcStreamInput: () => void
	onGrpcMethodsDiscovered: (methods: GrpcMethodInfo[]) => void
}

export function RequestTabsCard({
	snapshot,
	activeTab,
	baseUrl,
	variables,
	variableSuggestions,
	autoHeaders,
	effectiveSettings,
	isWsConnected,
	isGrpcStreamActive,
	onTabChange,
	onParamsChange,
	onHeadersChange,
	onBodyChange,
	onAuthChange,
	onSendWsMessage,
	onFinishGrpcStreamInput,
	onGrpcMethodsDiscovered,
}: Props) {
	const { t } = useTranslation()
	const isStream = isStreamingMethod(snapshot.method)
	const isGrpc = snapshot.method === 'GRPC'
	const isGraphql = snapshot.method === 'GQL'
	const isWs = snapshot.method === 'WS'

	const enabledParamsCount = snapshot.params.filter(
		(p) => p.enabled && p.key.trim(),
	).length
	const enabledHeadersCount =
		snapshot.headers.filter((h) => h.enabled && h.key.trim()).length + autoHeaders.length

	const labels = t.workbench
	const tabs: { id: RequestTab; label: string; badge?: number | string }[] = []

	if (isGraphql) tabs.push({ id: 'graphql', label: labels.tabQuery })
	if (isWs) tabs.push({ id: 'wsMessage', label: labels.tabMessage })
	if (isGrpc) {
		tabs.push(
			{ id: 'grpcRequest', label: labels.tabGrpcRequest },
			{ id: 'grpcProto', label: labels.tabGrpcProto },
		)
	} else
		tabs.push({
			id: 'params',
			label: labels.tabParams,
			badge: enabledParamsCount,
		})
	tabs.push({
		id: 'headers',
		label: isGrpc ? labels.tabMetadata : labels.tabHeaders,
		badge: enabledHeadersCount,
	})

	if (!isGraphql && !isStream && !isGrpc)
		tabs.push({
			id: 'body',
			label: labels.tabBody,
			badge: BODY_TYPE_LABELS[snapshot.body.type],
		})

	tabs.push({
		id: 'auth',
		label: labels.tabAuth,
		badge: AUTH_TYPE_LABELS[snapshot.auth.type],
	})

	return (
		<div className={styles.editorCard}>
			<div className={styles.tabBar} role='tablist' aria-label={labels.tabParams}>
				{tabs.map(({ id, label, badge }) => (
					<button
						key={id}
						type='button'
						role='tab'
						aria-selected={activeTab === id}
						className={cn(styles.tabBtn, {
							[styles.tabActive]: activeTab === id,
						})}
						onClick={() => onTabChange(id)}
					>
						{label}
						{Boolean(badge) && (
							<span
								className={
									typeof badge === 'number' ? styles.tabBadge : styles.tabBadgeAccent
								}
							>
								{badge}
							</span>
						)}
					</button>
				))}
			</div>

			<div className={styles.tabPanel}>
				{activeTab === 'graphql' && isGraphql && (
					<GraphqlEditor
						value={snapshot.body.graphql ?? { query: '', variables: '{}' }}
						rawUrl={snapshot.url}
						baseUrl={baseUrl}
						headers={snapshot.headers}
						auth={snapshot.auth}
						variables={variables}
						settings={effectiveSettings}
						variableSuggestions={variableSuggestions}
						onChange={(graphql) => onBodyChange({ ...snapshot.body, graphql })}
					/>
				)}

				{activeTab === 'wsMessage' && isWs && (
					<WsMessageEditor
						value={snapshot.body.raw}
						isConnected={isWsConnected}
						variableSuggestions={variableSuggestions}
						onChange={(raw) => onBodyChange({ ...snapshot.body, raw })}
						onSend={onSendWsMessage}
					/>
				)}

				{(activeTab === 'grpcRequest' || activeTab === 'grpcProto') && isGrpc && (
					<GrpcEditor
						mode={activeTab === 'grpcProto' ? 'proto' : 'request'}
						rawUrl={snapshot.url}
						baseUrl={baseUrl}
						headers={snapshot.headers}
						auth={snapshot.auth}
						variables={variables}
						variableSuggestions={variableSuggestions}
						isStreamActive={isGrpcStreamActive}
						onSendStreamMessage={() => onSendWsMessage('text')}
						onFinishStreamInput={onFinishGrpcStreamInput}
						onMethodsDiscovered={onGrpcMethodsDiscovered}
						value={
							snapshot.body.grpc ?? {
								serviceMethod: '',
								proto: '',
								protoPaths: [],
								message: '{}',
							}
						}
						onChange={(grpc) => onBodyChange({ ...snapshot.body, grpc })}
					/>
				)}

				{activeTab === 'params' && !isGrpc && (
					<KeyValueEditor
						items={snapshot.params}
						onChange={onParamsChange}
						keyPlaceholder={t.common.key}
						valuePlaceholder={t.common.value}
						addLabel={t.common.addRow}
						emptyText={t.common.emptyParams}
					/>
				)}

				{activeTab === 'headers' && (
					<KeyValueEditor
						items={snapshot.headers}
						onChange={onHeadersChange}
						autoRows={autoHeaders}
						keyPlaceholder={t.common.key}
						valuePlaceholder={t.common.value}
						addLabel={t.common.addRow}
						emptyText={t.common.emptyParams}
					/>
				)}

				{activeTab === 'body' && !isGraphql && !isStream && !isGrpc && (
					<RequestBodyEditor
						method={snapshot.method}
						body={snapshot.body}
						variableSuggestions={variableSuggestions}
						onChange={onBodyChange}
					/>
				)}

				{activeTab === 'auth' && (
					<RequestAuthEditor
						auth={snapshot.auth}
						variables={variables}
						onChange={onAuthChange}
					/>
				)}
			</div>
		</div>
	)
}
