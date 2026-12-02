import type { GraphqlPayload } from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { tryFormatJson } from '@/shared/lib'
import { Icon, JsonCodeEditor } from '@/shared/ui'

import cn from 'classnames'
import bodyStyles from './RequestBodyEditor.module.css'
import styles from './GraphqlEditor.module.css'

export interface GraphqlEditorProps {
	value: GraphqlPayload
	onChange: (next: GraphqlPayload) => void
}

export function GraphqlEditor({ value, onChange }: GraphqlEditorProps) {
	const { t } = useTranslation()
	const varsCheck = tryFormatJson(value.variables)

	const handleFormatVars = () => {
		if (varsCheck.valid) {
			onChange({ ...value, variables: varsCheck.formatted })
		}
	}

	return (
		<div className={styles.grid}>
			<div className={styles.pane}>
				<span className={styles.paneLabel}>{t.requestEditor.gqlQuery}</span>
				<div className={bodyStyles.codeShell}>
					<JsonCodeEditor
						mode='text'
						value={value.query}
						onChange={(query) => onChange({ ...value, query })}
						ariaLabel={t.requestEditor.gqlQueryAria}
					/>
					{value.query && (
						<div className={bodyStyles.codeAside}>
							<button
								type='button'
								className={cn(
									bodyStyles.iconAction,
									bodyStyles.iconDanger,
									bodyStyles.withTooltip,
								)}
								onClick={() => onChange({ ...value, query: '' })}
								data-tooltip={t.common.clear}
								aria-label={t.common.clear}
							>
								<Icon name='trash' size={14} />
							</button>
						</div>
					)}
				</div>
			</div>

			<div className={styles.pane}>
				<span className={styles.paneLabel}>{t.requestEditor.gqlVariables}</span>
				<div className={bodyStyles.codeShell}>
					<JsonCodeEditor
						mode='json'
						value={value.variables}
						onChange={(variables) => onChange({ ...value, variables })}
						ariaLabel={t.requestEditor.gqlVarsAria}
					/>
					<div className={bodyStyles.codeAside}>
						{value.variables.trim() && (
							<span
								tabIndex={0}
								className={cn(
									bodyStyles.statusIcon,
									varsCheck.valid
										? bodyStyles.statusValid
										: bodyStyles.statusInvalid,
									bodyStyles.withTooltip,
								)}
								data-tooltip={
									varsCheck.valid
										? t.common.validJson
										: `${t.common.jsonError}${varsCheck.error ? `: ${varsCheck.error}` : ''}`
								}
								aria-label={
									varsCheck.valid ? t.common.validJson : t.common.jsonError
								}
							>
								<Icon name={varsCheck.valid ? 'check' : 'x'} size={14} />
							</span>
						)}

						<button
							type='button'
							className={cn(bodyStyles.iconAction, bodyStyles.withTooltip)}
							onClick={handleFormatVars}
							disabled={!value.variables.trim() || !varsCheck.valid}
							data-tooltip={t.common.formatJson}
							aria-label={t.common.formatJson}
						>
							<Icon name='code' size={14} />
						</button>

						{value.variables && (
							<button
								type='button'
								className={cn(
									bodyStyles.iconAction,
									bodyStyles.iconDanger,
									bodyStyles.withTooltip,
								)}
								onClick={() => onChange({ ...value, variables: '' })}
								data-tooltip={t.common.clear}
								aria-label={t.common.clear}
							>
								<Icon name='trash' size={14} />
							</button>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}
