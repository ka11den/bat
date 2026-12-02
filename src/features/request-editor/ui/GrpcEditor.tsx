import { useRef, useState, type ChangeEvent } from 'react'
import {
	listGrpcMethods,
	type GrpcMethodInfo,
	type GrpcPayload,
	type KeyValueItem,
	type RequestAuth,
} from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { tryFormatJson } from '@/shared/lib'
import { Button, Icon, JsonCodeEditor, Select, type SelectOption } from '@/shared/ui'

import cn from 'classnames'
import bodyStyles from './RequestBodyEditor.module.css'
import styles from './GrpcEditor.module.css'

export interface GrpcEditorProps {
	mode: 'request' | 'proto'
	rawUrl: string
	baseUrl: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	value: GrpcPayload
	onChange: (next: GrpcPayload) => void
}

export function GrpcEditor({
	mode,
	rawUrl,
	baseUrl,
	headers,
	auth,
	variables,
	value,
	onChange,
}: GrpcEditorProps) {
	const { t } = useTranslation()
	const fileInputRef = useRef<HTMLInputElement | null>(null)
	const [methods, setMethods] = useState<GrpcMethodInfo[]>([])
	const [loadingMethods, setLoadingMethods] = useState(false)
	const [methodsError, setMethodsError] = useState<string | null>(null)

	const jsonCheck = tryFormatJson(value.message)

	const handleLoadMethods = async () => {
		setLoadingMethods(true)
		setMethodsError(null)
		try {
			const list = await listGrpcMethods({
				rawUrl,
				baseUrl,
				proto: value.proto,
				headers,
				auth,
				variables,
			})
			setMethods(list)
			if (list.length === 0) {
				setMethodsError(t.requestEditor.grpcNoMethods)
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
			setMethodsError(err instanceof Error ? err.message : String(err))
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
		const text = await file.text()
		const nextValue = { ...value, proto: text }
		onChange(nextValue)
		setLoadingMethods(true)
		setMethodsError(null)
		try {
			const list = await listGrpcMethods({
				rawUrl,
				baseUrl,
				proto: text,
				headers,
				auth,
				variables,
			})
			setMethods(list)
		} catch (err) {
			setMethodsError(err instanceof Error ? err.message : String(err))
		} finally {
			setLoadingMethods(false)
		}
	}

	const methodOptions: SelectOption[] = methods.map((m) => ({
		value: m.fullName,
		label: m.methodName,
		description: m.serviceName,
	}))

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
					{methods.length > 0 && !methodsError && (
						<span className={styles.hintText}>
							{t.requestEditor.grpcMethodsCount} {methods.length}
						</span>
					)}
				</div>

				{methodsError && <div className={styles.errorText}>{methodsError}</div>}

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
						minMenuWidth={240}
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
					{loadingMethods
						? t.requestEditor.grpcFetching
						: t.requestEditor.grpcMethodsBtn}
				</Button>
			</div>

			{methodsError && <div className={styles.errorText}>{methodsError}</div>}

			<div className={bodyStyles.codeShell}>
				<JsonCodeEditor
					mode='json'
					value={value.message}
					onChange={(message) => onChange({ ...value, message })}
					ariaLabel={t.requestEditor.grpcMessageAria}
				/>
				<div className={bodyStyles.codeAside}>
					{value.message.trim() && (
						<span
							tabIndex={0}
							className={cn(
								bodyStyles.statusIcon,
								jsonCheck.valid
									? bodyStyles.statusValid
									: bodyStyles.statusInvalid,
								bodyStyles.withTooltip,
							)}
							data-tooltip={
								jsonCheck.valid
									? t.common.validJson
									: `${t.common.jsonError}${jsonCheck.error ? `: ${jsonCheck.error}` : ''}`
							}
							aria-label={
								jsonCheck.valid ? t.common.validJson : t.common.jsonError
							}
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
