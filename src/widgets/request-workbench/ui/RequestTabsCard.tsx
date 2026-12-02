import { memo } from 'react'
import {
	KeyValueEditor,
	type AutoKeyValueRow,
	type KeyValueItem,
	type RequestAuth,
	type RequestBody,
} from '@/entities/request'
import {
	GraphqlEditor,
	GrpcEditor,
	RequestAuthEditor,
	RequestBodyEditor,
	WsMessageEditor,
} from '@/features/request-editor'
import { isStreamingMethod, useTranslation } from '@/shared/config'
import type { RequestSnapshot, RequestTab } from '../model/types'

import cn from 'classnames'
import styles from './RequestWorkbench.module.css'

const BODY_TYPE_LABELS: Record<RequestBody['type'], string> = {
	none: '',
	json: 'JSON',
	text: 'Text',
	'form-urlencoded': 'Form',
	'form-data': 'Multipart',
}

const AUTH_TYPE_LABELS: Record<RequestAuth['type'], string> = {
	none: '',
	bearer: 'Bearer',
	basic: 'Basic',
	'api-key': 'API Key',
	oauth2: 'OAuth 2.0',
}

export interface RequestTabsCardProps {
	snapshot: RequestSnapshot
	activeTab: RequestTab
	baseUrl: string
	variables?: KeyValueItem[]
	autoHeaders: AutoKeyValueRow[]
	isWsConnected: boolean
	onTabChange: (tab: RequestTab) => void
	onParamsChange: (params: KeyValueItem[]) => void
	onHeadersChange: (headers: KeyValueItem[]) => void
	onBodyChange: (body: RequestBody) => void
	onAuthChange: (auth: RequestAuth) => void
	onSendWsMessage: () => void
}

export const RequestTabsCard = memo(function RequestTabsCard({
	snapshot,
	activeTab,
	baseUrl,
	variables,
	autoHeaders,
	isWsConnected,
	onTabChange,
	onParamsChange,
	onHeadersChange,
	onBodyChange,
	onAuthChange,
	onSendWsMessage,
}: RequestTabsCardProps) {
	const { t } = useTranslation()
	const isStream = isStreamingMethod(snapshot.method)
	const isGrpc = snapshot.method === 'GRPC'
	const isGraphql = snapshot.method === 'GQL'
	const isWs = snapshot.method === 'WS'

	const enabledParamsCount = snapshot.params.filter(
		(p) => p.enabled && p.key.trim(),
	).length
	const enabledHeadersCount =
		snapshot.headers.filter((h) => h.enabled && h.key.trim()).length +
		autoHeaders.length

	return (
		<div className={styles.editorCard}>
			<div
				className={styles.tabBar}
				role='tablist'
				aria-label={t.workbench.tabParams}
			>
				{isGraphql && (
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'graphql'}
						className={cn(styles.tabBtn, {
							[styles.tabActive]: activeTab === 'graphql',
						})}
						onClick={() => onTabChange('graphql')}
					>
						{t.workbench.tabQuery}
					</button>
				)}

				{isWs && (
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'wsMessage'}
						className={cn(styles.tabBtn, {
							[styles.tabActive]: activeTab === 'wsMessage',
						})}
						onClick={() => onTabChange('wsMessage')}
					>
						{t.workbench.tabMessage}
					</button>
				)}

				{isGrpc && (
					<>
						<button
							type='button'
							role='tab'
							aria-selected={activeTab === 'grpcRequest'}
							className={cn(styles.tabBtn, {
								[styles.tabActive]: activeTab === 'grpcRequest',
							})}
							onClick={() => onTabChange('grpcRequest')}
						>
							Request
						</button>
						<button
							type='button'
							role='tab'
							aria-selected={activeTab === 'grpcProto'}
							className={cn(styles.tabBtn, {
								[styles.tabActive]: activeTab === 'grpcProto',
							})}
							onClick={() => onTabChange('grpcProto')}
						>
							Proto
						</button>
					</>
				)}

				{!isGrpc && (
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'params'}
						className={cn(styles.tabBtn, {
							[styles.tabActive]: activeTab === 'params',
						})}
						onClick={() => onTabChange('params')}
					>
						{t.workbench.tabParams}
						{enabledParamsCount > 0 && (
							<span className={styles.tabBadge}>{enabledParamsCount}</span>
						)}
					</button>
				)}

				<button
					type='button'
					role='tab'
					aria-selected={activeTab === 'headers'}
					className={cn(styles.tabBtn, {
						[styles.tabActive]: activeTab === 'headers',
					})}
					onClick={() => onTabChange('headers')}
				>
					{isGrpc ? 'Metadata' : t.workbench.tabHeaders}
					{enabledHeadersCount > 0 && (
						<span className={styles.tabBadge}>{enabledHeadersCount}</span>
					)}
				</button>

				{!isGraphql && !isStream && !isGrpc && (
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'body'}
						className={cn(styles.tabBtn, {
							[styles.tabActive]: activeTab === 'body',
						})}
						onClick={() => onTabChange('body')}
					>
						{t.workbench.tabBody}
						{snapshot.body.type !== 'none' && (
							<span className={styles.tabBadgeAccent}>
								{BODY_TYPE_LABELS[snapshot.body.type]}
							</span>
						)}
					</button>
				)}

				<button
					type='button'
					role='tab'
					aria-selected={activeTab === 'auth'}
					className={cn(styles.tabBtn, {
						[styles.tabActive]: activeTab === 'auth',
					})}
					onClick={() => onTabChange('auth')}
				>
					{t.workbench.tabAuth}
					{snapshot.auth.type !== 'none' && (
						<span className={styles.tabBadgeAccent}>
							{AUTH_TYPE_LABELS[snapshot.auth.type]}
						</span>
					)}
				</button>
			</div>

			<div className={styles.tabPanel}>
				{activeTab === 'graphql' && isGraphql && (
					<GraphqlEditor
						value={snapshot.body.graphql ?? { query: '', variables: '{}' }}
						onChange={(graphql) => onBodyChange({ ...snapshot.body, graphql })}
					/>
				)}

				{activeTab === 'wsMessage' && isWs && (
					<WsMessageEditor
						value={snapshot.body.raw}
						isConnected={isWsConnected}
						onChange={(raw) => onBodyChange({ ...snapshot.body, raw })}
						onSend={onSendWsMessage}
					/>
				)}

				{(activeTab === 'grpcRequest' || activeTab === 'grpcProto') &&
					isGrpc && (
						<GrpcEditor
							mode={activeTab === 'grpcProto' ? 'proto' : 'request'}
							rawUrl={snapshot.url}
							baseUrl={baseUrl}
							headers={snapshot.headers}
							auth={snapshot.auth}
							variables={variables}
							value={
								snapshot.body.grpc ?? {
									serviceMethod: '',
									proto: '',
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
})
