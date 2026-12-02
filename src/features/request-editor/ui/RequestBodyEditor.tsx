import { memo, useCallback, useMemo, type KeyboardEvent } from 'react'
import {
	KeyValueEditor,
	type HttpMethod,
	type RequestBody,
	type RequestBodyType,
} from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { tryFormatJson } from '@/shared/lib'
import { Icon, JsonCodeEditor } from '@/shared/ui'

import cn from 'classnames'
import styles from './RequestBodyEditor.module.css'

export interface RequestBodyEditorProps {
	method: HttpMethod
	body: RequestBody
	onChange: (next: RequestBody) => void
}

export const RequestBodyEditor = memo(function RequestBodyEditor({
	method,
	body,
	onChange,
}: RequestBodyEditorProps) {
	const { t } = useTranslation()
	const jsonStatus = body.type === 'json' ? tryFormatJson(body.raw) : null
	const bodyIgnored =
		(method === 'GET' || method === 'HEAD') && body.type !== 'none'

	const bodyTypeOptions = useMemo<
		Array<{ value: RequestBodyType; label: string }>
	>(
		() => [
			{ value: 'none', label: t.requestEditor.bodyNone },
			{ value: 'json', label: t.requestEditor.bodyJson },
			{ value: 'text', label: t.requestEditor.bodyText },
			{ value: 'form-urlencoded', label: t.requestEditor.bodyFormUrlencoded },
			{ value: 'form-data', label: t.requestEditor.bodyFormData },
		],
		[t.requestEditor],
	)

	const handleTypeChange = useCallback(
		(type: RequestBodyType) => {
			onChange({ ...body, type })
		},
		[body, onChange],
	)

	const handleFormatJson = useCallback(() => {
		const res = tryFormatJson(body.raw)
		if (res.valid) {
			onChange({ ...body, raw: res.formatted })
		}
	}, [body, onChange])

	const handleTextareaKeyDown = useCallback(
		(event: KeyboardEvent<HTMLTextAreaElement>) => {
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
		},
		[body, onChange],
	)

	return (
		<div className={styles.wrapper}>
			<div className={styles.toolbar}>
				<div
					className={styles.typeGroup}
					role='radiogroup'
					aria-label={t.requestEditor.bodyTypeAria}
				>
					{bodyTypeOptions.map((option) => (
						<button
							key={option.value}
							type='button'
							role='radio'
							aria-checked={body.type === option.value}
							className={cn(styles.typeBtn, {
								[styles.typeBtnActive]: body.type === option.value,
							})}
							onClick={() => handleTypeChange(option.value)}
						>
							{option.label}
						</button>
					))}
				</div>
			</div>

			{bodyIgnored && body.type !== 'json' && body.type !== 'text' && (
				<div className={styles.warning}>
					<Icon name='alertCircle' size={14} />
					<span>{t.requestEditor.bodyIgnoredNotice}</span>
				</div>
			)}

			{body.type === 'none' && (
				<div className={styles.empty}>{t.requestEditor.bodyNoneHint}</div>
			)}

			{body.type === 'json' && (
				<div className={styles.codeShell}>
					<JsonCodeEditor
						value={body.raw}
						onChange={(raw) => onChange({ ...body, raw })}
						ariaLabel={t.requestEditor.jsonAria}
					/>
					<div className={styles.codeAside}>
						{bodyIgnored && (
							<span
								tabIndex={0}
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

						{body.raw.trim() && (
							<span
								tabIndex={0}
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
								aria-label={
									jsonStatus?.valid ? t.common.validJson : t.common.jsonError
								}
							>
								<Icon name={jsonStatus?.valid ? 'check' : 'x'} size={14} />
							</span>
						)}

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

						{body.raw && (
							<button
								type='button'
								className={cn(
									styles.iconAction,
									styles.iconDanger,
									styles.withTooltip,
								)}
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
								tabIndex={0}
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
		</div>
	)
})
