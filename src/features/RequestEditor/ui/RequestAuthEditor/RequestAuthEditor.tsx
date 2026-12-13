import { memo, useId, useState } from 'react'
import {
	createDefaultOAuth2Config,
	type KeyValueItem,
	type RequestAuth,
	type RequestAuthType,
} from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { Icon, Select, type SelectOption } from '@/shared/ui'
import { OAuth2AuthForm } from './OAuth2AuthForm'

import cn from 'classnames'
import styles from './RequestAuthEditor.module.css'

const API_KEY_LOCATION_OPTIONS: SelectOption<'header' | 'query'>[] = [
	{ value: 'header', label: 'Header' },
	{ value: 'query', label: 'Query Params' },
]

type Props = {
	auth: RequestAuth
	variables?: KeyValueItem[]
	onChange: (next: RequestAuth) => void
}

export const RequestAuthEditor = memo(function RequestAuthEditor({
	auth,
	variables = [],
	onChange,
}: Props) {
	const { t } = useTranslation()
	const [showSecret, setShowSecret] = useState(false)
	const apiKeyInSelectId = useId()

	const authOptions: Array<{ value: RequestAuthType; label: string }> = [
		{ value: 'none', label: t.requestEditor.authNone },
		{ value: 'bearer', label: t.requestEditor.authBearer },
		{ value: 'basic', label: t.requestEditor.authBasic },
		{ value: 'api-key', label: t.requestEditor.authApiKey },
		{ value: 'oauth2', label: t.requestEditor.authOauth2 },
		{ value: 'aws-sigv4', label: 'AWS SigV4' },
		{ value: 'digest', label: 'Digest' },
	]

	const toggleSecret = () => {
		setShowSecret((prev) => !prev)
	}

	return (
		<div className={styles.wrapper}>
			<fieldset className={styles.typeGroup} aria-label={t.requestEditor.authTypeAria}>
				{authOptions.map((option) => (
					<button
						key={option.value}
						type='button'
						aria-pressed={auth.type === option.value}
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
								awsSigV4:
									option.value === 'aws-sigv4' && !auth.awsSigV4
										? {
												accessKey: '',
												secretKey: '',
												sessionToken: '',
												region: 'us-east-1',
												service: 'execute-api',
											}
										: auth.awsSigV4,
								digest:
									option.value === 'digest' && !auth.digest
										? { username: '', password: '' }
										: auth.digest,
							})
						}
					>
						{option.label}
					</button>
				))}
			</fieldset>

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
								onChange={(e) => onChange({ ...auth, bearerToken: e.target.value })}
								placeholder='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
							/>
							<button
								type='button'
								className={styles.eyeBtn}
								onClick={toggleSecret}
								aria-label={
									showSecret ? t.requestEditor.hideToken : t.requestEditor.showToken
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
							onChange={(e) => onChange({ ...auth, basicUsername: e.target.value })}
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
								onChange={(e) => onChange({ ...auth, basicPassword: e.target.value })}
								placeholder='password'
							/>
							<button
								type='button'
								className={styles.eyeBtn}
								onClick={toggleSecret}
								aria-label={
									showSecret ? t.requestEditor.hidePassword : t.requestEditor.showPassword
								}
							>
								<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
							</button>
						</div>
					</label>
				</div>
			)}

			{auth.type === 'digest' && (
				<div className={styles.grid}>
					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.username}</span>
						<input
							type='text'
							className={styles.input}
							value={auth.digest?.username ?? ''}
							onChange={(e) =>
								onChange({
									...auth,
									digest: {
										username: e.target.value,
										password: auth.digest?.password ?? '',
									},
								})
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
								value={auth.digest?.password ?? ''}
								onChange={(e) =>
									onChange({
										...auth,
										digest: {
											username: auth.digest?.username ?? '',
											password: e.target.value,
										},
									})
								}
								placeholder='password'
							/>
							<button
								type='button'
								className={styles.eyeBtn}
								onClick={toggleSecret}
								aria-label={
									showSecret ? t.requestEditor.hidePassword : t.requestEditor.showPassword
								}
							>
								<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
							</button>
						</div>
					</label>
				</div>
			)}

			{auth.type === 'aws-sigv4' && (
				<div className={styles.grid}>
					<label className={styles.field}>
						<span className={styles.label}>Access Key ID</span>
						<input
							type='text'
							className={styles.input}
							value={auth.awsSigV4?.accessKey ?? ''}
							onChange={(e) =>
								onChange({
									...auth,
									awsSigV4: {
										accessKey: e.target.value,
										secretKey: auth.awsSigV4?.secretKey ?? '',
										sessionToken: auth.awsSigV4?.sessionToken ?? '',
										region: auth.awsSigV4?.region ?? 'us-east-1',
										service: auth.awsSigV4?.service ?? 'execute-api',
									},
								})
							}
							placeholder='AKIA...'
						/>
					</label>

					<label className={styles.field}>
						<span className={styles.label}>Secret Access Key</span>
						<div className={styles.secretRow}>
							<input
								type={showSecret ? 'text' : 'password'}
								className={styles.input}
								value={auth.awsSigV4?.secretKey ?? ''}
								onChange={(e) =>
									onChange({
										...auth,
										awsSigV4: {
											accessKey: auth.awsSigV4?.accessKey ?? '',
											secretKey: e.target.value,
											sessionToken: auth.awsSigV4?.sessionToken ?? '',
											region: auth.awsSigV4?.region ?? 'us-east-1',
											service: auth.awsSigV4?.service ?? 'execute-api',
										},
									})
								}
								placeholder='••••••••'
							/>
							<button
								type='button'
								className={styles.eyeBtn}
								onClick={toggleSecret}
								aria-label={t.requestEditor.showToken}
							>
								<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
							</button>
						</div>
					</label>

					<label className={styles.field}>
						<span className={styles.label}>AWS Region</span>
						<input
							type='text'
							className={styles.input}
							value={auth.awsSigV4?.region ?? 'us-east-1'}
							onChange={(e) =>
								onChange({
									...auth,
									awsSigV4: {
										accessKey: auth.awsSigV4?.accessKey ?? '',
										secretKey: auth.awsSigV4?.secretKey ?? '',
										sessionToken: auth.awsSigV4?.sessionToken ?? '',
										region: e.target.value,
										service: auth.awsSigV4?.service ?? 'execute-api',
									},
								})
							}
							placeholder='us-east-1'
						/>
					</label>

					<label className={styles.field}>
						<span className={styles.label}>Service Name</span>
						<input
							type='text'
							className={styles.input}
							value={auth.awsSigV4?.service ?? 'execute-api'}
							onChange={(e) =>
								onChange({
									...auth,
									awsSigV4: {
										accessKey: auth.awsSigV4?.accessKey ?? '',
										secretKey: auth.awsSigV4?.secretKey ?? '',
										sessionToken: auth.awsSigV4?.sessionToken ?? '',
										region: auth.awsSigV4?.region ?? 'us-east-1',
										service: e.target.value,
									},
								})
							}
							placeholder='s3 / execute-api'
						/>
					</label>

					<label className={cn(styles.field, styles.fullWidth)}>
						<span className={styles.label}>Session Token (optional)</span>
						<input
							type='text'
							className={styles.input}
							value={auth.awsSigV4?.sessionToken ?? ''}
							onChange={(e) =>
								onChange({
									...auth,
									awsSigV4: {
										accessKey: auth.awsSigV4?.accessKey ?? '',
										secretKey: auth.awsSigV4?.secretKey ?? '',
										sessionToken: e.target.value,
										region: auth.awsSigV4?.region ?? 'us-east-1',
										service: auth.awsSigV4?.service ?? 'execute-api',
									},
								})
							}
							placeholder='FwoGZXIvYXdz...'
						/>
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
							onChange={(e) => onChange({ ...auth, apiKeyName: e.target.value })}
							placeholder='X-API-Key'
						/>
					</label>

					<label className={styles.field}>
						<span className={styles.label}>{t.requestEditor.apiKeyValue}</span>
						<input
							type='text'
							className={styles.input}
							value={auth.apiKeyValue ?? ''}
							onChange={(e) => onChange({ ...auth, apiKeyValue: e.target.value })}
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
