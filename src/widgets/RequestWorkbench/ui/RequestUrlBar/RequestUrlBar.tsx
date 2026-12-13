import type { SubmitEvent } from 'react'
import { type HttpMethod, MethodSelect } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { Button, Icon } from '@/shared/ui'

import styles from '../RequestWorkbench/RequestWorkbench.module.css'

type Props = {
	method: HttpMethod
	url: string
	baseUrl: string
	resolvedUrl: string
	showBaseUrlPrefix: boolean
	isStream: boolean
	isStreamActive: boolean
	isLoading: boolean
	onMethodChange: (method: HttpMethod) => void
	onUrlChange: (url: string) => void
	onSubmit: (event: SubmitEvent<HTMLFormElement>) => void
}

export function RequestUrlBar({
	method,
	url,
	baseUrl,
	resolvedUrl,
	showBaseUrlPrefix,
	isStream,
	isStreamActive,
	isLoading,
	onMethodChange,
	onUrlChange,
	onSubmit,
}: Props) {
	const { t } = useTranslation()

	const placeholder =
		method === 'GQL'
			? t.workbench.urlPlaceholderGql
			: method === 'WS'
				? t.workbench.urlPlaceholderWs
				: method === 'SSE'
					? t.workbench.urlPlaceholderSse
					: method === 'GRPC'
						? t.workbench.urlPlaceholderGrpc
						: t.workbench.urlPlaceholderDefault

	const primaryBtnLabel = isStream
		? isStreamActive
			? t.workbench.disconnect
			: t.workbench.connect
		: isLoading
			? t.common.cancel
			: method === 'GRPC'
				? t.workbench.invoke
				: t.workbench.send

	const hasVariables = /\{\{[^}]+\}\}/.test(url)

	return (
		<form className={styles.urlSection} onSubmit={onSubmit}>
			<div className={styles.urlBar}>
				<MethodSelect
					embedded
					value={method}
					onChange={onMethodChange}
					className={styles.methodSelectWrap}
					aria-label={t.workbench.methodOrProtocol}
				/>

				{showBaseUrlPrefix && (
					<span className={styles.baseUrlBadge} title={`Base URL: ${baseUrl}`}>
						{baseUrl}
					</span>
				)}

				<input
					type='text'
					className={styles.urlInput}
					value={url}
					onChange={(e) => onUrlChange(e.target.value)}
					placeholder={placeholder}
					title={hasVariables && resolvedUrl ? `Resolved: ${resolvedUrl}` : undefined}
					aria-label={t.workbench.requestUrlAria}
				/>

				<Button
					type='submit'
					variant={
						(!isStream && isLoading) || (isStream && isStreamActive)
							? 'outline'
							: 'primary'
					}
					size='md'
					className={styles.sendBtn}
					title={primaryBtnLabel}
					aria-label={primaryBtnLabel}
					leftIcon={
						<Icon
							name={
								(isStream && isStreamActive) || (!isStream && isLoading) ? 'x' : 'send'
							}
							size={14}
						/>
					}
				>
					{!isStream && isLoading ? t.common.cancel : undefined}
				</Button>
			</div>

			{hasVariables && resolvedUrl && (
				<div className={styles.resolvedPreview} title={resolvedUrl}>
					<span>→</span>
					<code>{resolvedUrl}</code>
				</div>
			)}
		</form>
	)
}
