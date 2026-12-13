import { type ChangeEvent, useRef, useState } from 'react'
import {
	type GrpcMethodInfo,
	type GrpcPayload,
	type KeyValueItem,
	listGrpcMethods,
	type RequestAuth,
} from '@/entities/Request'
import { isDesktop, pickFolder } from '@/shared/api'
import { useTranslation } from '@/shared/config'
import { notify, tryFormatJson } from '@/shared/lib'
import {
	Button,
	Icon,
	JsonCodeEditor,
	Select,
	type SelectOption,
	type VariableSuggestion,
} from '@/shared/ui'

import cn from 'classnames'
import bodyStyles from '../RequestBodyEditor/RequestBodyEditor.module.css'
import styles from './GrpcEditor.module.css'

type Props = {
	mode: 'request' | 'proto'
	rawUrl: string
	baseUrl: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	variableSuggestions?: VariableSuggestion[]
	value: GrpcPayload
	isStreamActive?: boolean
	onSendStreamMessage?: () => void
	onFinishStreamInput?: () => void
	onMethodsDiscovered?: (methods: GrpcMethodInfo[]) => void
	onChange: (next: GrpcPayload) => void
}

export function GrpcEditor({
	mode,
	rawUrl,
	baseUrl,
	headers,
	auth,
	variables,
	variableSuggestions,
	value,
	isStreamActive = false,
	onSendStreamMessage,
	onFinishStreamInput,
	onMethodsDiscovered,
	onChange,
}: Props) {
	const { t } = useTranslation()
	const fileInputRef = useRef<HTMLInputElement | null>(null)
	const [methods, setMethods] = useState<GrpcMethodInfo[]>([])
	const [loadingMethods, setLoadingMethods] = useState(false)

	const jsonCheck = tryFormatJson(value.message)
	const activeMethodMeta = methods.find((m) => m.fullName === value.serviceMethod)
	const protoPaths = value.protoPaths ?? []

	const handleLoadMethods = async () => {
		setLoadingMethods(true)

		try {
			const list = await listGrpcMethods({
				rawUrl,
				baseUrl,
				proto: value.proto,
				protoPaths,
				headers,
				auth,
				variables,
			})

			setMethods(list)
			onMethodsDiscovered?.(list)

			if (list.length === 0) {
				notify.warning(t.requestEditor.grpcNoMethods)
			} else if (!value.serviceMethod.trim()) {
				const first = list[0]

				onChange({
					...value,
					serviceMethod: first.fullName,
					message:
						value.message.trim() === '' || value.message.trim() === '{}'
							? first.sampleJson
							: value.message,
				})
			}
		} catch (err) {
			notify.error(err)
		} finally {
			setLoadingMethods(false)
		}
	}

	const handlePickMethod = (fullName: string) => {
		const found = methods.find((m) => m.fullName === fullName)

		onChange({
			...value,
			serviceMethod: fullName,
			message:
				found && (value.message.trim() === '' || value.message.trim() === '{}')
					? found.sampleJson
					: value.message,
		})
	}

	const handleProtoFile = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]

		event.target.value = ''

		if (!file) return

		setLoadingMethods(true)

		try {
			const text = await file.text()
			const nextValue = { ...value, proto: text }

			onChange(nextValue)

			const list = await listGrpcMethods({
				rawUrl,
				baseUrl,
				proto: text,
				protoPaths,
				headers,
				auth,
				variables,
			})

			setMethods(list)
			onMethodsDiscovered?.(list)

			if (list.length === 0) notify.warning(t.requestEditor.grpcNoMethods)
		} catch (err) {
			notify.error(err)
		} finally {
			setLoadingMethods(false)
		}
	}

	const handleAddIncludeFolder = async () => {
		if (!isDesktop()) return

		try {
			const picked = await pickFolder(protoPaths[0])

			if (!picked || protoPaths.includes(picked)) return

			onChange({ ...value, protoPaths: [...protoPaths, picked] })
		} catch (err) {
			notify.error(err)
		}
	}

	const methodOptions: SelectOption[] = methods.map((m) => {
		const kind =
			m.clientStreaming && m.serverStreaming
				? 'Bidi Stream'
				: m.serverStreaming
					? 'Server Stream'
					: m.clientStreaming
						? 'Client Stream'
						: 'Unary'
		return {
			value: m.fullName,
			label: m.methodName,
			description: `${m.serviceName} · ${kind}`,
		}
	})

	if (mode === 'proto') {
		return (
			<div className={styles.wrapper}>
				<div className={styles.row}>
					<input
						ref={fileInputRef}
						type='file'
						accept='.proto,.txt'
						hidden
						onChange={handleProtoFile}
					/>
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name='filePlus' size={14} />}
						onClick={() => fileInputRef.current?.click()}
					>
						{t.requestEditor.grpcLoadProto}
					</Button>
					{isDesktop() && (
						<Button
							variant='outline'
							size='sm'
							leftIcon={<Icon name='folderPlus' size={14} />}
							onClick={handleAddIncludeFolder}
						>
							{t.requestEditor.grpcAddImportPath}
						</Button>
					)}
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name='zap' size={14} />}
						onClick={handleLoadMethods}
						disabled={loadingMethods}
					>
						{loadingMethods
							? t.requestEditor.grpcFetching
							: t.requestEditor.grpcFetchMethods}
					</Button>
					{methods.length > 0 && (
						<span className={styles.hintText}>
							{t.requestEditor.grpcMethodsCount} {methods.length}
						</span>
					)}
				</div>

				{protoPaths.length > 0 && (
					<div className={styles.protoPaths}>
						{protoPaths.map((p) => (
							<span key={p} className={styles.protoPath}>
								<span>{p}</span>
								<button
									type='button'
									onClick={() =>
										onChange({
											...value,
											protoPaths: protoPaths.filter((item) => item !== p),
										})
									}
									className={styles.removePath}
									aria-label={t.common.delete}
								>
									<Icon name='x' size={12} />
								</button>
							</span>
						))}
					</div>
				)}

				<div className={bodyStyles.codeShell}>
					<JsonCodeEditor
						mode='text'
						value={value.proto}
						onChange={(proto) => onChange({ ...value, proto })}
						ariaLabel={t.requestEditor.grpcProtoAria}
					/>
					{value.proto && (
						<div className={bodyStyles.codeAside}>
							<button
								type='button'
								className={cn(
									bodyStyles.iconAction,
									bodyStyles.iconDanger,
									bodyStyles.withTooltip,
								)}
								onClick={() => onChange({ ...value, proto: '' })}
								data-tooltip={t.common.clear}
								aria-label={t.common.clear}
							>
								<Icon name='trash' size={14} />
							</button>
						</div>
					)}
				</div>
			</div>
		)
	}

	return (
		<div className={styles.wrapper}>
			<div className={styles.row}>
				<input
					type='text'
					className={styles.input}
					value={value.serviceMethod}
					onChange={(e) => onChange({ ...value, serviceMethod: e.target.value })}
					placeholder={t.requestEditor.grpcMethodPlaceholder}
					aria-label={t.requestEditor.grpcMethodAria}
				/>

				{methodOptions.length > 0 && (
					<Select
						value={
							methodOptions.some((o) => o.value === value.serviceMethod)
								? value.serviceMethod
								: ''
						}
						options={methodOptions}
						placeholder={t.requestEditor.grpcSelectMethod}
						onChange={handlePickMethod}
						size='md'
						minMenuWidth={260}
						className={styles.methodSelect}
						aria-label={t.requestEditor.grpcSelectMethodAria}
					/>
				)}

				<Button
					variant='outline'
					size='sm'
					leftIcon={<Icon name='zap' size={14} />}
					onClick={handleLoadMethods}
					disabled={loadingMethods}
					title={t.requestEditor.grpcMethodsTooltip}
				>
					{loadingMethods ? t.requestEditor.grpcFetching : t.requestEditor.grpcMethodsBtn}
				</Button>

				{isStreamActive && activeMethodMeta?.clientStreaming && (
					<>
						<Button
							variant='primary'
							size='sm'
							leftIcon={<Icon name='send' size={13} />}
							onClick={onSendStreamMessage}
						>
							{t.requestEditor.wsSend}
						</Button>
						<Button variant='outline' size='sm' onClick={onFinishStreamInput}>
							{t.requestEditor.grpcFinishStream}
						</Button>
					</>
				)}
			</div>

			{activeMethodMeta &&
				(activeMethodMeta.clientStreaming || activeMethodMeta.serverStreaming) && (
					<span className={styles.hintText}>
						{activeMethodMeta.clientStreaming && activeMethodMeta.serverStreaming
							? 'Bidirectional Streaming gRPC'
							: activeMethodMeta.serverStreaming
								? 'Server Streaming gRPC'
								: 'Client Streaming gRPC'}
					</span>
				)}

			<div className={bodyStyles.codeShell}>
				<JsonCodeEditor
					mode='json'
					value={value.message}
					variableSuggestions={variableSuggestions}
					onChange={(message) => onChange({ ...value, message })}
					ariaLabel={t.requestEditor.grpcMessageAria}
				/>
				<div className={bodyStyles.codeAside}>
					{value.message.trim() && (
						<span
							role='status'
							className={cn(
								bodyStyles.statusIcon,
								jsonCheck.valid ? bodyStyles.statusValid : bodyStyles.statusInvalid,
								bodyStyles.withTooltip,
							)}
							data-tooltip={
								jsonCheck.valid
									? t.common.validJson
									: `${t.common.jsonError}${jsonCheck.error ? `: ${jsonCheck.error}` : ''}`
							}
							aria-label={jsonCheck.valid ? t.common.validJson : t.common.jsonError}
						>
							<Icon name={jsonCheck.valid ? 'check' : 'x'} size={14} />
						</span>
					)}

					<button
						type='button'
						className={cn(bodyStyles.iconAction, bodyStyles.withTooltip)}
						onClick={() => {
							if (jsonCheck.valid) {
								onChange({ ...value, message: jsonCheck.formatted })
							}
						}}
						disabled={!value.message.trim() || !jsonCheck.valid}
						data-tooltip={t.common.formatJson}
						aria-label={t.common.formatJson}
					>
						<Icon name='code' size={14} />
					</button>

					{value.message && (
						<button
							type='button'
							className={cn(
								bodyStyles.iconAction,
								bodyStyles.iconDanger,
								bodyStyles.withTooltip,
							)}
							onClick={() => onChange({ ...value, message: '' })}
							data-tooltip={t.common.clear}
							aria-label={t.common.clear}
						>
							<Icon name='trash' size={14} />
						</button>
					)}
				</div>
			</div>
		</div>
	)
}
