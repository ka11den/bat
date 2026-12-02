import { memo, useCallback, useId, useMemo, useState } from 'react'
import {
	createDefaultOAuth2Config,
	type KeyValueItem,
	type RequestAuth,
	type RequestAuthType,
} from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { Icon, Select, type SelectOption } from '@/shared/ui'
import { OAuth2AuthForm } from './OAuth2AuthForm'

import cn from 'classnames'
import styles from './RequestAuthEditor.module.css'

const API_KEY_LOCATION_OPTIONS: SelectOption<'header' | 'query'>[] = [
	{ value: 'header', label: 'Header' },
	{ value: 'query', label: 'Query Params' },
]

export interface RequestAuthEditorProps {
	auth: RequestAuth
	variables?: KeyValueItem[]
	onChange: (next: RequestAuth) => void
}

export const RequestAuthEditor = memo(function RequestAuthEditor({
	auth,
	variables = [],
	onChange,
}: RequestAuthEditorProps) {
	const { t } = useTranslation()
	const [showSecret, setShowSecret] = useState(false)
	const apiKeyInSelectId = useId()

	const authOptions = useMemo<Array<{ value: RequestAuthType; label: string }>>(
		() => [
			{ value: 'none', label: t.requestEditor.authNone },
			{ value: 'bearer', label: t.requestEditor.authBearer },
			{ value: 'basic', label: t.requestEditor.authBasic },
			{ value: 'api-key', label: t.requestEditor.authApiKey },
			{ value: 'oauth2', label: t.requestEditor.authOauth2 },
		],
		[t.requestEditor],
	)

	const toggleSecret = useCallback(() => {
		setShowSecret((prev) => !prev)
	}, [])

	return (
		<div className={styles.wrapper}>
			<div
				className={styles.typeGroup}
				role='radiogroup'
				aria-label={t.requestEditor.authTypeAria}
			>
				{authOptions.map((option) => (
					<button
						key={option.value}
						type='button'
						role='radio'
						aria-checked={auth.type === option.value}
						className={cn(styles.typeBtn, {
							[styles.typeBtnActive]: auth.type === option.value,
						})}
						onClick={() =>
							onChange({
								...auth,
								type: option.value,
								oauth2:
									option.value === 'oauth2' && !auth.oauth2
										? createDefaultOAuth2Config()
										: auth.oauth2,
							})
						}
					>
						{option.label}
					</button>
				))}
			</div>

			{auth.type === 'none' && (
				<div className={styles.empty}>{t.requestEditor.authNoneHint}</div>
			)}

			{auth.type === 'bearer' && (
				<div className={styles.form}>
					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.bearerToken}</span>
						<div className={styles.secretRow}>
							<input
								type={showSecret ? 'text' : 'password'}
								className={styles.input}
								value={auth.bearerToken ?? ''}
								onChange={(e) =>
									onChange({ ...auth, bearerToken: e.target.value })
								}
								placeholder='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
							/>
							<button
								type='button'
								className={styles.eyeBtn}
								onClick={toggleSecret}
								aria-label={
									showSecret
										? t.requestEditor.hideToken
										: t.requestEditor.showToken
								}
							>
								<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
							</button>
						</div>
					</label>
				</div>
			)}

			{auth.type === 'basic' && (
				<div className={styles.grid}>
					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.username}</span>
						<input
							type='text'
							className={styles.input}
							value={auth.basicUsername ?? ''}
							onChange={(e) =>
								onChange({ ...auth, basicUsername: e.target.value })
							}
							placeholder='username'
						/>
					</label>

					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.password}</span>
						<div className={styles.secretRow}>
							<input
								type={showSecret ? 'text' : 'password'}
								className={styles.input}
								value={auth.basicPassword ?? ''}
								onChange={(e) =>
									onChange({ ...auth, basicPassword: e.target.value })
								}
								placeholder='password'
							/>
							<button
								type='button'
								className={styles.eyeBtn}
								onClick={toggleSecret}
								aria-label={
									showSecret
										? t.requestEditor.hidePassword
										: t.requestEditor.showPassword
								}
							>
								<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
							</button>
						</div>
					</label>
				</div>
			)}

			{auth.type === 'api-key' && (
				<div className={styles.gridThree}>
					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.apiKeyName}</span>
						<input
							type='text'
							className={styles.input}
							value={auth.apiKeyName ?? ''}
							onChange={(e) =>
								onChange({ ...auth, apiKeyName: e.target.value })
							}
							placeholder='X-API-Key'
						/>
					</label>

					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.apiKeyValue}</span>
						<input
							type='text'
							className={styles.input}
							value={auth.apiKeyValue ?? ''}
							onChange={(e) =>
								onChange({ ...auth, apiKeyValue: e.target.value })
							}
							placeholder='your-api-key'
						/>
					</label>

					<div className={styles.field}>
						<label htmlFor={apiKeyInSelectId} className={styles.label}>
							{t.requestEditor.apiKeyPassIn}
						</label>
						<Select
							id={apiKeyInSelectId}
							fullWidth
							size='md'
							value={auth.apiKeyIn ?? 'header'}
							options={API_KEY_LOCATION_OPTIONS}
							onChange={(apiKeyIn) =>
								onChange({
									...auth,
									apiKeyIn,
								})
							}
						/>
					</div>
				</div>
			)}

			{auth.type === 'oauth2' && (
				<OAuth2AuthForm
					auth={auth}
					variables={variables}
					showSecret={showSecret}
					onToggleSecret={toggleSecret}
					onChange={onChange}
				/>
			)}
		</div>
	)
})
