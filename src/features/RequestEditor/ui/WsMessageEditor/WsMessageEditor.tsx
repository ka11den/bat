import { useState } from 'react'
import type { WsFrameType } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { tryFormatJson } from '@/shared/lib'
import { Button, Icon, JsonCodeEditor, type VariableSuggestion } from '@/shared/ui'

import cn from 'classnames'
import bodyStyles from '../RequestBodyEditor/RequestBodyEditor.module.css'
import styles from './WsMessageEditor.module.css'

type Props = {
	value: string
	isConnected: boolean
	variableSuggestions?: VariableSuggestion[]
	onChange: (raw: string) => void
	onSend: (frameType?: WsFrameType) => void
}

export function WsMessageEditor({
	value,
	isConnected,
	variableSuggestions,
	onChange,
	onSend,
}: Props) {
	const { t } = useTranslation()
	const [mode, setMode] = useState<'json' | 'text' | 'binary_base64'>('json')
	const jsonCheck = tryFormatJson(value)

	return (
		<div className={styles.composer}>
			<div className={styles.toolbar}>
				<fieldset className={styles.modeGroup} aria-label={t.requestEditor.wsFormatAria}>
					<button
						type='button'
						aria-pressed={mode === 'json'}
						className={cn(styles.modeBtn, {
							[styles.modeBtnActive]: mode === 'json',
						})}
						onClick={() => setMode('json')}
					>
						{t.requestEditor.wsJsonMode}
					</button>
					<button
						type='button'
						aria-pressed={mode === 'text'}
						className={cn(styles.modeBtn, {
							[styles.modeBtnActive]: mode === 'text',
						})}
						onClick={() => setMode('text')}
					>
						{t.requestEditor.wsTextMode}
					</button>
					<button
						type='button'
						aria-pressed={mode === 'binary_base64'}
						className={cn(styles.modeBtn, {
							[styles.modeBtnActive]: mode === 'binary_base64',
						})}
						onClick={() => setMode('binary_base64')}
					>
						Base64
					</button>
				</fieldset>

				<div className={styles.actions}>
					<Button
						variant='outline'
						size='sm'
						onClick={() => onSend('ping')}
						disabled={!isConnected}
					>
						Ping
					</Button>
					<Button
						variant='primary'
						size='sm'
						leftIcon={<Icon name='send' size={13} />}
						onClick={() => onSend(mode === 'binary_base64' ? 'binary_base64' : 'text')}
						disabled={!isConnected || !value}
					>
						{t.requestEditor.wsSend}
					</Button>
				</div>
			</div>

			<div className={bodyStyles.codeShell}>
				<JsonCodeEditor
					mode={mode === 'json' ? 'json' : 'text'}
					value={value}
					variableSuggestions={variableSuggestions}
					onChange={onChange}
					ariaLabel={t.requestEditor.wsMessageAria}
				/>
				{mode === 'json' && (
					<div className={bodyStyles.codeAside}>
						{value.trim() && (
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
