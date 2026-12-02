import { useState } from 'react'
import { useTranslation } from '@/shared/config'
import { tryFormatJson } from '@/shared/lib'
import { Button, Icon, JsonCodeEditor } from '@/shared/ui'

import cn from 'classnames'
import bodyStyles from './RequestBodyEditor.module.css'
import styles from './WsMessageEditor.module.css'

export interface WsMessageEditorProps {
	value: string
	isConnected: boolean
	onChange: (raw: string) => void
	onSend: () => void
}

export function WsMessageEditor({
	value,
	isConnected,
	onChange,
	onSend,
}: WsMessageEditorProps) {
	const { t } = useTranslation()
	const [mode, setMode] = useState<'json' | 'text'>('json')
	const jsonCheck = tryFormatJson(value)

	return (
		<div className={styles.composer}>
			<div className={styles.toolbar}>
				<div
					className={styles.modeGroup}
					role='radiogroup'
					aria-label={t.requestEditor.wsFormatAria}
				>
					<button
						type='button'
						role='radio'
						aria-checked={mode === 'json'}
						className={cn(styles.modeBtn, {
							[styles.modeBtnActive]: mode === 'json',
						})}
						onClick={() => setMode('json')}
					>
						{t.requestEditor.wsJsonMode}
					</button>
					<button
						type='button'
						role='radio'
						aria-checked={mode === 'text'}
						className={cn(styles.modeBtn, {
							[styles.modeBtnActive]: mode === 'text',
						})}
						onClick={() => setMode('text')}
					>
						{t.requestEditor.wsTextMode}
					</button>
				</div>

				<Button
					variant='primary'
					size='sm'
					leftIcon={<Icon name='send' size={13} />}
					onClick={onSend}
					disabled={!isConnected || !value}
				>
					{t.requestEditor.wsSend}
				</Button>
			</div>

			<div className={bodyStyles.codeShell}>
				<JsonCodeEditor
					mode={mode}
					value={value}
					onChange={onChange}
					ariaLabel={t.requestEditor.wsMessageAria}
				/>
				{mode === 'json' && (
					<div className={bodyStyles.codeAside}>
						{value.trim() && (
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
									onChange(jsonCheck.formatted)
								}
							}}
							disabled={!value.trim() || !jsonCheck.valid}
							data-tooltip={t.common.formatJson}
							aria-label={t.common.formatJson}
						>
							<Icon name='code' size={14} />
						</button>
						{value && (
							<button
								type='button'
								className={cn(
									bodyStyles.iconAction,
									bodyStyles.iconDanger,
									bodyStyles.withTooltip,
								)}
								onClick={() => onChange('')}
								data-tooltip={t.common.clear}
								aria-label={t.common.clear}
							>
								<Icon name='trash' size={14} />
							</button>
						)}
					</div>
				)}
			</div>
		</div>
	)
}
