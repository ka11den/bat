import { memo, useCallback, useId, useMemo, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import {
	authorizeWithBrowserCallback,
	buildAuthorizationSession,
	cancelPendingOAuthCallback,
	createDefaultOAuth2Config,
	exchangeAuthorizationCode,
	refreshOAuth2Token,
	requestClientCredentialsOrPasswordToken,
	type KeyValueItem,
	type OAuth2Config,
	type OAuth2GrantType,
	type PreparedAuthCodeSession,
	type RequestAuth,
} from '@/entities/request'
import { useTranslation } from '@/shared/config'
import { Button, Checkbox, Icon, Select, type SelectOption } from '@/shared/ui'

import styles from './RequestAuthEditor.module.css'

export interface OAuth2AuthFormProps {
	auth: RequestAuth
	variables: KeyValueItem[]
	showSecret: boolean
	onToggleSecret: () => void
	onChange: (next: RequestAuth) => void
}

export const OAuth2AuthForm = memo(function OAuth2AuthForm({
	auth,
	variables,
	showSecret,
	onToggleSecret,
	onChange,
}: OAuth2AuthFormProps) {
	const { t, localeTag } = useTranslation()
	const [oauthLoading, setOauthLoading] = useState(false)
	const [oauthError, setOauthError] = useState<string | null>(null)
	const [oauthStatus, setOauthStatus] = useState<string | null>(null)
	const [manualSession, setManualSession] =
		useState<PreparedAuthCodeSession | null>(null)
	const [manualCallbackInput, setManualCallbackInput] = useState('')

	const grantSelectId = useId()
	const clientAuthSelectId = useId()

	const oauth = auth.oauth2 ?? createDefaultOAuth2Config()

	const oauthGrantOptions = useMemo<SelectOption<OAuth2GrantType>[]>(
		() => [
			{
				value: 'client_credentials',
				label: t.requestEditor.oauthClientCredentials,
			},
			{
				value: 'authorization_code',
				label: t.requestEditor.oauthAuthCodePkce,
			},
			{ value: 'password', label: t.requestEditor.oauthPasswordCreds },
		],
		[t.requestEditor],
	)

	const oauthClientAuthOptions = useMemo<SelectOption<'body' | 'basic'>[]>(
		() => [
			{ value: 'body', label: t.requestEditor.oauthClientAuthBody },
			{ value: 'basic', label: t.requestEditor.oauthClientAuthBasic },
		],
		[t.requestEditor],
	)

	const updateOAuth = useCallback(
		(patch: Partial<OAuth2Config>) => {
			onChange({
				...auth,
				type: 'oauth2',
				oauth2: {
					...oauth,
					...patch,
				},
			})
		},
		[auth, oauth, onChange],
	)

	const applyTokenResult = useCallback(
		(res: {
			accessToken: string
			refreshToken?: string
			tokenType?: string
			expiresAt?: number
		}) => {
			updateOAuth({
				accessToken: res.accessToken,
				refreshToken: res.refreshToken ?? oauth.refreshToken,
				tokenType: res.tokenType || oauth.tokenType || 'Bearer',
				expiresAt: res.expiresAt,
			})
			setOauthError(null)
			setOauthStatus(t.requestEditor.oauthTokenSuccess)
		},
		[
			oauth.refreshToken,
			oauth.tokenType,
			t.requestEditor.oauthTokenSuccess,
			updateOAuth,
		],
	)

	const handleFetchToken = useCallback(async () => {
		setOauthError(null)
		setOauthStatus(null)
		setOauthLoading(true)

		try {
			if (oauth.grantType === 'authorization_code') {
				if (isTauri()) {
					const res = await authorizeWithBrowserCallback(oauth, variables)
					applyTokenResult(res)
				} else {
					const session = await buildAuthorizationSession(oauth, variables)
					setManualSession(session)
					window.open(session.authUrl, '_blank', 'noopener,noreferrer')
					setOauthStatus(t.requestEditor.oauthManualOpenStatus)
				}
			} else {
				const res = await requestClientCredentialsOrPasswordToken(
					oauth,
					variables,
				)
				applyTokenResult(res)
			}
		} catch (err) {
			setOauthError(err instanceof Error ? err.message : String(err))
		} finally {
			setOauthLoading(false)
		}
	}, [
		applyTokenResult,
		oauth,
		t.requestEditor.oauthManualOpenStatus,
		variables,
	])

	const handleExchangeManualCode = useCallback(async () => {
		if (!manualSession || !manualCallbackInput.trim()) return

		setOauthError(null)
		setOauthLoading(true)

		try {
			let code = manualCallbackInput.trim()

			if (/^https?:\/\//i.test(code) || code.includes('code=')) {
				const parsed = new URL(
					/^https?:\/\//i.test(code)
						? code
						: `http://localhost${code.startsWith('?') ? '' : '?'}${code}`,
				)
				const returnedErr = parsed.searchParams.get('error')

				if (returnedErr) {
					throw new Error(
						parsed.searchParams.get('error_description') || returnedErr,
					)
				}

				code = parsed.searchParams.get('code') || ''
			}

			if (!code) {
				throw new Error('Could not find code parameter in the provided value')
			}

			const res = await exchangeAuthorizationCode(
				oauth,
				code,
				manualSession.redirectUri,
				manualSession.codeVerifier,
				variables,
			)
			setManualSession(null)
			setManualCallbackInput('')
			applyTokenResult(res)
		} catch (err) {
			setOauthError(err instanceof Error ? err.message : String(err))
		} finally {
			setOauthLoading(false)
		}
	}, [applyTokenResult, manualCallbackInput, manualSession, oauth, variables])

	const handleRefreshToken = useCallback(async () => {
		setOauthError(null)
		setOauthStatus(null)
		setOauthLoading(true)

		try {
			const res = await refreshOAuth2Token(oauth, variables)
			applyTokenResult(res)
		} catch (err) {
			setOauthError(err instanceof Error ? err.message : String(err))
		} finally {
			setOauthLoading(false)
		}
	}, [applyTokenResult, oauth, variables])

	return (
		<div className={styles.oauthWrap}>
			<div className={styles.oauthGrid}>
				<div className={styles.field}>
					<label htmlFor={grantSelectId} className={styles.label}>
						{t.requestEditor.oauthGrantType}
					</label>
					<Select
						id={grantSelectId}
						fullWidth
						size='md'
						value={oauth.grantType}
						options={oauthGrantOptions}
						onChange={(grantType) => updateOAuth({ grantType })}
					/>
				</div>

				<div className={styles.field}>
					<label htmlFor={clientAuthSelectId} className={styles.label}>
						{t.requestEditor.oauthClientAuth}
					</label>
					<Select
						id={clientAuthSelectId}
						fullWidth
						size='md'
						value={oauth.clientAuthMethod ?? 'body'}
						options={oauthClientAuthOptions}
						onChange={(clientAuthMethod) => updateOAuth({ clientAuthMethod })}
					/>
				</div>

				{oauth.grantType === 'authorization_code' && (
					<>
						<label className={styles.field}>
							<span className={styles.label}>
								{t.requestEditor.oauthAuthUrl}
							</span>
							<input
								type='text'
								className={styles.input}
								value={oauth.authUrl}
								onChange={(e) => updateOAuth({ authUrl: e.target.value })}
								placeholder='https://auth.example.com/oauth/authorize'
							/>
						</label>

						<label className={styles.field}>
							<span className={styles.label}>
								{t.requestEditor.oauthRedirectUri}
							</span>
							<input
								type='text'
								className={styles.input}
								value={oauth.redirectUri}
								onChange={(e) => updateOAuth({ redirectUri: e.target.value })}
								placeholder='http://127.0.0.1:43819/callback'
							/>
						</label>
					</>
				)}

				<label className={styles.field}>
					<span className={styles.label}>{t.requestEditor.oauthTokenUrl}</span>
					<input
						type='text'
						className={styles.input}
						value={oauth.tokenUrl}
						onChange={(e) => updateOAuth({ tokenUrl: e.target.value })}
						placeholder='https://auth.example.com/oauth/token'
					/>
				</label>

				<label className={styles.field}>
					<span className={styles.label}>{t.requestEditor.oauthScope}</span>
					<input
						type='text'
						className={styles.input}
						value={oauth.scope}
						onChange={(e) => updateOAuth({ scope: e.target.value })}
						placeholder='openid profile email'
					/>
				</label>

				<label className={styles.field}>
					<span className={styles.label}>{t.requestEditor.oauthClientId}</span>
					<input
						type='text'
						className={styles.input}
						value={oauth.clientId}
						onChange={(e) => updateOAuth({ clientId: e.target.value })}
						placeholder='client-id'
					/>
				</label>

				<label className={styles.field}>
					<span className={styles.label}>
						{t.requestEditor.oauthClientSecret}
					</span>
					<div className={styles.secretRow}>
						<input
							type={showSecret ? 'text' : 'password'}
							className={styles.input}
							value={oauth.clientSecret}
							onChange={(e) => updateOAuth({ clientSecret: e.target.value })}
							placeholder={t.requestEditor.oauthClientSecretPlaceholder}
						/>
						<button
							type='button'
							className={styles.eyeBtn}
							onClick={onToggleSecret}
							aria-label={
								showSecret
									? t.requestEditor.hideSecret
									: t.requestEditor.showSecret
							}
						>
							<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
						</button>
					</div>
				</label>

				{oauth.grantType === 'password' && (
					<>
						<label className={styles.field}>
							<span className={styles.label}>{t.requestEditor.username}</span>
							<input
								type='text'
								className={styles.input}
								value={oauth.username ?? ''}
								onChange={(e) => updateOAuth({ username: e.target.value })}
								placeholder='user@example.com'
							/>
						</label>

						<label className={styles.field}>
							<span className={styles.label}>{t.requestEditor.password}</span>
							<input
								type={showSecret ? 'text' : 'password'}
								className={styles.input}
								value={oauth.password ?? ''}
								onChange={(e) => updateOAuth({ password: e.target.value })}
								placeholder='••••••••'
							/>
						</label>
					</>
				)}

				<label className={styles.field}>
					<span className={styles.label}>{t.requestEditor.oauthAudience}</span>
					<input
						type='text'
						className={styles.input}
						value={oauth.audience ?? ''}
						onChange={(e) => updateOAuth({ audience: e.target.value })}
						placeholder='https://api.example.com'
					/>
				</label>

				<label className={styles.field}>
					<span className={styles.label}>
						{t.requestEditor.oauthHeaderPrefix}
					</span>
					<input
						type='text'
						className={styles.input}
						value={oauth.headerPrefix ?? 'Bearer'}
						onChange={(e) => updateOAuth({ headerPrefix: e.target.value })}
						placeholder='Bearer'
					/>
				</label>
			</div>

			{oauth.grantType === 'authorization_code' && (
				<div className={styles.pkceRow}>
					<Checkbox
						size='sm'
						checked={oauth.usePkce !== false}
						onCheckedChange={(checked) => updateOAuth({ usePkce: checked })}
					/>
					<span>{t.requestEditor.oauthUsePkce}</span>
				</div>
			)}

			<div className={styles.oauthActions}>
				<Button
					variant='primary'
					size='sm'
					leftIcon={<Icon name='zap' size={14} />}
					onClick={() => void handleFetchToken()}
					disabled={oauthLoading}
				>
					{oauthLoading
						? oauth.grantType === 'authorization_code'
							? t.requestEditor.oauthWaitingBrowser
							: t.requestEditor.oauthFetchingToken
						: t.requestEditor.oauthFetchToken}
				</Button>

				{oauthLoading &&
					oauth.grantType === 'authorization_code' &&
					isTauri() && (
						<Button
							variant='outline'
							size='sm'
							onClick={() => {
								void cancelPendingOAuthCallback()
								setOauthLoading(false)
							}}
						>
							{t.common.cancel}
						</Button>
					)}

				{oauth.refreshToken && (
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name='refresh' size={14} />}
						onClick={() => void handleRefreshToken()}
						disabled={oauthLoading}
					>
						{t.requestEditor.oauthRefreshTokenBtn}
					</Button>
				)}

				{oauth.accessToken && (
					<Button
						variant='ghost'
						size='sm'
						leftIcon={<Icon name='trash' size={13} />}
						onClick={() =>
							updateOAuth({
								accessToken: '',
								refreshToken: '',
								expiresAt: undefined,
							})
						}
					>
						{t.requestEditor.oauthClearToken}
					</Button>
				)}
			</div>

			{manualSession && (
				<div className={styles.manualCallbackBox}>
					<span className={styles.label}>
						{t.requestEditor.oauthManualCallbackPrompt}
					</span>
					<div className={styles.manualRow}>
						<input
							type='text'
							className={styles.input}
							value={manualCallbackInput}
							onChange={(e) => setManualCallbackInput(e.target.value)}
							placeholder='http://127.0.0.1:43819/callback?code=...'
						/>
						<Button
							variant='primary'
							size='sm'
							onClick={() => void handleExchangeManualCode()}
							disabled={!manualCallbackInput.trim() || oauthLoading}
						>
							{t.requestEditor.oauthExchangeCode}
						</Button>
					</div>
				</div>
			)}

			{oauthError && <div className={styles.oauthError}>{oauthError}</div>}
			{oauthStatus && <div className={styles.oauthSuccess}>{oauthStatus}</div>}

			<div className={styles.oauthTokenBox}>
				<label className={styles.field}>
					<div className={styles.tokenHeader}>
						<span className={styles.label}>
							{t.requestEditor.oauthCurrentAccessToken}
						</span>
						{oauth.expiresAt && (
							<span className={styles.tokenExpiry}>
								{t.requestEditor.oauthExpires}{' '}
								{new Date(oauth.expiresAt).toLocaleTimeString(localeTag)}
							</span>
						)}
					</div>
					<div className={styles.secretRow}>
						<input
							type={showSecret ? 'text' : 'password'}
							className={styles.input}
							value={oauth.accessToken}
							onChange={(e) => updateOAuth({ accessToken: e.target.value })}
							placeholder={t.requestEditor.oauthAccessTokenPlaceholder}
						/>
						<button
							type='button'
							className={styles.eyeBtn}
							onClick={onToggleSecret}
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

				<label className={styles.field}>
					<span className={styles.label}>
						{t.requestEditor.oauthRefreshTokenLabel}
					</span>
					<input
						type={showSecret ? 'text' : 'password'}
						className={styles.input}
						value={oauth.refreshToken ?? ''}
						onChange={(e) => updateOAuth({ refreshToken: e.target.value })}
						placeholder='refresh_token'
					/>
				</label>
			</div>
		</div>
	)
})
