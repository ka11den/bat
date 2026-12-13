import { type KeyboardEvent, memo } from 'react'
import {
	type HttpMethod,
	KeyValueEditor,
	type RequestBody,
	type RequestBodyType,
} from '@/entities/Request'
import { pickUploadFile } from '@/shared/api'
import { useTranslation } from '@/shared/config'
import { formatBytes, notify, tryFormatJson } from '@/shared/lib'
import { Button, Icon, JsonCodeEditor, type VariableSuggestion } from '@/shared/ui'

import cn from 'classnames'
import styles from './RequestBodyEditor.module.css'

type Props = {
	method: HttpMethod
	body: RequestBody
	variableSuggestions?: VariableSuggestion[]
	onChange: (next: RequestBody) => void
}

export const RequestBodyEditor = memo(function RequestBodyEditor({
	method,
	body,
	variableSuggestions,
	onChange,
}: Props) {
	const { t, language } = useTranslation()

	const jsonStatus = body.type === 'json' ? tryFormatJson(body.raw) : null
	const bodyIgnored = (method === 'GET' || method === 'HEAD') && body.type !== 'none'

	const bodyTypeOptions: Array<{ value: RequestBodyType; label: string }> = [
		{ value: 'none', label: t.requestEditor.bodyNone },
		{ value: 'json', label: t.requestEditor.bodyJson },
		{ value: 'xml', label: 'XML' },
		{ value: 'yaml', label: 'YAML' },
		{ value: 'text', label: t.requestEditor.bodyText },
		{ value: 'form-urlencoded', label: t.requestEditor.bodyFormUrlencoded },
		{ value: 'form-data', label: t.requestEditor.bodyFormData },
		{ value: 'binary', label: t.requestEditor.bodyBinary },
	]

	const handleTypeChange = (type: RequestBodyType) => {
		onChange({ ...body, type })

		if ((method === 'GET' || method === 'HEAD') && type !== 'none') {
			notify.warning(t.requestEditor.bodyIgnoredNotice, {
				id: 'body-ignored-warning',
			})
		}
	}

	const handleFormatJson = () => {
		const res = tryFormatJson(body.raw)

		if (res.valid) {
			onChange({ ...body, raw: res.formatted })
		} else if (res.error) {
			notify.error(`${t.common.jsonError}: ${res.error}`)
		}
	}

	const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.key !== 'Tab') return

		event.preventDefault()

		const textarea = event.currentTarget
		const start = textarea.selectionStart
		const end = textarea.selectionEnd
		const nextRaw = `${body.raw.slice(0, start)}  ${body.raw.slice(end)}`

		onChange({ ...body, raw: nextRaw })

		requestAnimationFrame(() => {
			textarea.selectionStart = start + 2
			textarea.selectionEnd = start + 2
		})
	}

	const handlePickBinaryFile = async () => {
		try {
			const binaryFile = await pickUploadFile()
			if (binaryFile) onChange({ ...body, binaryFile })
		} catch (error) {
			notify.error(error)
		}
	}
	return (
		<div className={styles.wrapper}>
			<div className={styles.toolbar}>
				<fieldset className={styles.typeGroup} aria-label={t.requestEditor.bodyTypeAria}>
					{bodyTypeOptions.map((option) => (
						<button
							key={option.value}
							type='button'
							aria-pressed={body.type === option.value}
							className={cn(styles.typeBtn, {
								[styles.typeBtnActive]: body.type === option.value,
							})}
							onClick={() => handleTypeChange(option.value)}
						>
							{option.label}
						</button>
					))}
				</fieldset>
			</div>

			{body.type === 'none' && (
				<div className={styles.empty}>{t.requestEditor.bodyNoneHint}</div>
			)}

			{(body.type === 'json' || body.type === 'xml' || body.type === 'yaml') && (
				<div className={styles.codeShell}>
					<JsonCodeEditor
						mode={body.type}
						value={body.raw}
						variableSuggestions={variableSuggestions}
						onChange={(raw) => onChange({ ...body, raw })}
						ariaLabel={t.requestEditor.jsonAria}
					/>
					<div className={styles.codeAside}>
						{bodyIgnored && (
							<span
								role='status'
								className={cn(
									styles.statusIcon,
									styles.statusWarning,
									styles.withTooltip,
								)}
								data-tooltip={t.requestEditor.bodyIgnoredNotice}
								aria-label={t.requestEditor.bodyIgnoredNotice}
							>
								<Icon name='alertCircle' size={14} />
							</span>
						)}

						{body.type === 'json' && body.raw.trim() && (
							<span
								role='status'
								className={cn(
									styles.statusIcon,
									jsonStatus?.valid ? styles.statusValid : styles.statusInvalid,
									styles.withTooltip,
								)}
								data-tooltip={
									jsonStatus?.valid
										? t.common.validJson
										: `${t.common.jsonError}${jsonStatus?.error ? `: ${jsonStatus.error}` : ''}`
								}
								aria-label={jsonStatus?.valid ? t.common.validJson : t.common.jsonError}
							>
								<Icon name={jsonStatus?.valid ? 'check' : 'x'} size={14} />
							</span>
						)}

						{body.type === 'json' && (
							<button
								type='button'
								className={cn(styles.iconAction, styles.withTooltip)}
								onClick={handleFormatJson}
								disabled={!body.raw.trim() || !jsonStatus?.valid}
								data-tooltip={t.common.formatJson}
								aria-label={t.common.formatJson}
							>
								<Icon name='code' size={14} />
							</button>
						)}

						{body.raw && (
							<button
								type='button'
								className={cn(styles.iconAction, styles.iconDanger, styles.withTooltip)}
								onClick={() => onChange({ ...body, raw: '' })}
								data-tooltip={t.common.clear}
								aria-label={t.common.clear}
							>
								<Icon name='trash' size={14} />
							</button>
						)}
					</div>
				</div>
			)}

			{body.type === 'text' && (
				<div className={styles.codeShell}>
					<textarea
						className={styles.textarea}
						value={body.raw}
						onChange={(e) => onChange({ ...body, raw: e.target.value })}
						onKeyDown={handleTextareaKeyDown}
						spellCheck={false}
						placeholder={t.requestEditor.bodyTextPlaceholder}
						aria-label={t.requestEditor.bodyTextPlaceholder}
					/>
					{bodyIgnored && (
						<div className={styles.codeAside}>
							<span
								role='status'
								className={cn(
									styles.statusIcon,
									styles.statusWarning,
									styles.withTooltip,
								)}
								data-tooltip={t.requestEditor.bodyIgnoredNotice}
								aria-label={t.requestEditor.bodyIgnoredNotice}
							>
								<Icon name='alertCircle' size={14} />
							</span>
						</div>
					)}
				</div>
			)}

			{(body.type === 'form-urlencoded' || body.type === 'form-data') && (
				<KeyValueEditor
					items={body.formData}
					onChange={(formData) => onChange({ ...body, formData })}
					keyPlaceholder={t.requestEditor.formFieldPlaceholder}
					valuePlaceholder={t.requestEditor.formValuePlaceholder}
					addLabel={t.requestEditor.formAddField}
					emptyText={t.requestEditor.formEmptyFields}
					allowFileField={body.type === 'form-data'}
				/>
			)}

			{body.type === 'binary' && (
				<div className={styles.binaryPicker}>
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name='paperclip' size={14} />}
						onClick={handlePickBinaryFile}
					>
						{t.common.chooseFile}
					</Button>
					{body.binaryFile?.fileName ? (
						<>
							<span className={styles.binaryFileName}>
								{body.binaryFile.fileName}
								{typeof body.binaryFile.fileSize === 'number'
									? ` (${formatBytes(body.binaryFile.fileSize, language)})`
									: ''}
							</span>
							<Button
								variant='ghost'
								size='sm'
								leftIcon={<Icon name='x' size={13} />}
								onClick={() => onChange({ ...body, binaryFile: undefined })}
							>
								{t.common.removeFile}
							</Button>
						</>
					) : (
						<span className={styles.binaryHint}>{t.requestEditor.binaryHint}</span>
					)}
				</div>
			)}
		</div>
	)
})
