import { useState } from 'react'
import type {
	GraphqlPayload,
	KeyValueItem,
	RequestAuth,
	RequestSettings,
} from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { notify, tryFormatJson } from '@/shared/lib'
import { Button, Icon, JsonCodeEditor, type VariableSuggestion } from '@/shared/ui'
import { fetchGraphqlSchema, type GraphqlSchemaSummary } from '../../model/graphqlSchema'

import cn from 'classnames'
import bodyStyles from '../RequestBodyEditor/RequestBodyEditor.module.css'
import styles from './GraphqlEditor.module.css'

type Props = {
	value: GraphqlPayload
	rawUrl?: string
	baseUrl?: string
	headers?: KeyValueItem[]
	auth?: RequestAuth
	variables?: KeyValueItem[]
	settings?: RequestSettings
	variableSuggestions?: VariableSuggestion[]
	onChange: (next: GraphqlPayload) => void
}

export function GraphqlEditor({
	value,
	rawUrl = '',
	baseUrl = '',
	headers = [],
	auth = { type: 'none' },
	variables = [],
	settings,
	variableSuggestions,
	onChange,
}: Props) {
	const { t } = useTranslation()
	const varsCheck = tryFormatJson(value.variables)
	const [schema, setSchema] = useState<GraphqlSchemaSummary | null>(null)
	const [schemaLoading, setSchemaLoading] = useState(false)
	const [showDocs, setShowDocs] = useState(false)
	const [docSearch, setDocSearch] = useState('')

	const handleFormatVars = () => {
		if (varsCheck.valid) {
			onChange({ ...value, variables: varsCheck.formatted })
		}
	}

	const handleFetchSchema = async () => {
		setSchemaLoading(true)
		try {
			const res = await fetchGraphqlSchema({
				rawUrl,
				baseUrl,
				headers,
				auth,
				variables,
				settings,
			})
			setSchema(res)
			setShowDocs(true)
		} catch (err) {
			notify.error(err)
		} finally {
			setSchemaLoading(false)
		}
	}

	const filteredTypes = (schema?.types ?? []).filter((typeDoc) => {
		const q = docSearch.trim().toLowerCase()

		if (!q) return true

		return (
			typeDoc.name.toLowerCase().includes(q) ||
			typeDoc.fields.some((f) => f.name.toLowerCase().includes(q))
		)
	})

	return (
		<div className={styles.editor}>
			<div className={styles.toolbar}>
				<Button
					variant='outline'
					size='sm'
					leftIcon={<Icon name='refresh' size={13} />}
					onClick={handleFetchSchema}
					disabled={schemaLoading}
				>
					{schemaLoading
						? t.requestEditor.gqlFetchingSchema
						: t.requestEditor.gqlFetchSchema}
				</Button>
				{schema && (
					<Button
						variant={showDocs ? 'primary' : 'outline'}
						size='sm'
						leftIcon={<Icon name='layers' size={13} />}
						onClick={() => setShowDocs((prev) => !prev)}
					>
						{t.requestEditor.gqlSchemaDocs} ({schema.types.length})
					</Button>
				)}
			</div>

			{showDocs && schema && (
				<div className={styles.schemaPanel}>
					<input
						type='text'
						value={docSearch}
						onChange={(e) => setDocSearch(e.target.value)}
						placeholder={t.requestEditor.gqlSearchSchema}
						className={styles.schemaSearch}
					/>
					<div className={styles.typeList}>
						{filteredTypes.slice(0, 40).map((typeDoc) => (
							<div key={typeDoc.name} className={styles.typeDoc}>
								<div className={styles.typeTitle}>
									<span className={styles.typeKind}>{typeDoc.kind}</span>
									{typeDoc.name}
								</div>
								{typeDoc.fields.length > 0 && (
									<div className={styles.fields}>
										{typeDoc.fields.slice(0, 20).map((field) => (
											<button
												key={`${typeDoc.name}.${field.name}`}
												type='button'
												title={field.description || field.typeLabel}
												onClick={() =>
													onChange({
														...value,
														query: value.query
															? `${value.query}\n  ${field.name}`
															: `query {\n  ${field.name}\n}`,
													})
												}
												className={styles.fieldButton}
											>
												{field.name}: {field.typeLabel}
											</button>
										))}
									</div>
								)}
							</div>
						))}
					</div>
				</div>
			)}

			<div className={styles.grid}>
				<div className={styles.pane}>
					<span className={styles.paneLabel}>{t.requestEditor.gqlQuery}</span>
					<div className={bodyStyles.codeShell}>
						<JsonCodeEditor
							mode='graphql'
							value={value.query}
							variableSuggestions={variableSuggestions}
							extraCompletions={schema?.completionWords}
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
							variableSuggestions={variableSuggestions}
							onChange={(variables) => onChange({ ...value, variables })}
							ariaLabel={t.requestEditor.gqlVarsAria}
						/>
						<div className={bodyStyles.codeAside}>
							{value.variables.trim() && (
								<span
									role='status'
									className={cn(
										bodyStyles.statusIcon,
										varsCheck.valid ? bodyStyles.statusValid : bodyStyles.statusInvalid,
										bodyStyles.withTooltip,
									)}
									data-tooltip={
										varsCheck.valid
											? t.common.validJson
											: `${t.common.jsonError}${varsCheck.error ? `: ${varsCheck.error}` : ''}`
									}
									aria-label={varsCheck.valid ? t.common.validJson : t.common.jsonError}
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
		</div>
	)
}
