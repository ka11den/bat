import { memo, type FormEvent } from 'react'
import type { HttpMethod } from '@/entities/request'
import {
	HTTP_METHODS,
	HTTP_METHOD_COLORS,
	isStreamingMethod,
	useTranslation,
} from '@/shared/config'
import { Button, Icon, Select, type SelectOption } from '@/shared/ui'

import cn from 'classnames'
import styles from './RequestWorkbench.module.css'

const METHOD_OPTIONS: SelectOption<HttpMethod>[] = HTTP_METHODS.map(
	(method) => ({
		value: method,
		label: method,
	}),
)

export interface RequestUrlBarProps {
	method: HttpMethod
	url: string
	baseUrl: string
	showBaseUrlPrefix: boolean
	isStream: boolean
	isStreamActive: boolean
	isLoading: boolean
	onMethodChange: (method: HttpMethod) => void
	onUrlChange: (url: string) => void
	onSubmit: (event: FormEvent) => void
}

export const RequestUrlBar = memo(function RequestUrlBar({
	method,
	url,
	baseUrl,
	showBaseUrlPrefix,
	isStream,
	isStreamActive,
	isLoading,
	onMethodChange,
	onUrlChange,
	onSubmit,
}: RequestUrlBarProps) {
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

	const primaryBtnLabel = isStreamingMethod(method)
		? isStreamActive
			? t.workbench.disconnect
			: t.workbench.connect
		: method === 'GRPC'
			? isLoading
				? t.workbench.calling
				: t.workbench.invoke
			: isLoading
				? t.workbench.sending
				: t.workbench.send

	return (
		<form className={styles.urlSection} onSubmit={onSubmit}>
			<div className={styles.urlBar}>
				<Select
					value={method}
					options={METHOD_OPTIONS}
					onChange={onMethodChange}
					variant='embedded'
					size='sm'
					minMenuWidth={132}
					className={styles.methodSelectWrap}
					triggerClassName={cn(
						styles.methodSelect,
						styles[`method_${method.toLowerCase()}`],
					)}
					renderOption={(option) => (
						<span
							className={styles.methodOption}
							style={{ color: HTTP_METHOD_COLORS[option.value] }}
						>
							{option.label}
						</span>
					)}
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
					aria-label={t.workbench.requestUrlAria}
				/>

				<Button
					type='submit'
					variant='primary'
					size='md'
					className={styles.sendBtn}
					disabled={!isStream && isLoading}
					title={primaryBtnLabel}
					aria-label={primaryBtnLabel}
					leftIcon={
						<Icon name={isStream && isStreamActive ? 'x' : 'send'} size={14} />
					}
				/>
			</div>
		</form>
	)
})
