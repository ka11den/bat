import { useId } from 'react'
import type { KeyValueItem, OAuth2GrantType, RequestAuth } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { Button, Checkbox, Icon, Select, type SelectOption } from '@/shared/ui'
import { useOAuth } from '../../model/useOAuth'

import styles from './RequestAuthEditor.module.css'

type Props = {
	auth: RequestAuth
	variables: KeyValueItem[]
	showSecret: boolean
	onToggleSecret: () => void
	onChange: (next: RequestAuth) => void
}

export function OAuth2AuthForm({
	auth,
	variables,
	showSecret,
	onToggleSecret,
	onChange,
}: Props) {
	const { t, localeTag } = useTranslation()
	const {
		oauth,
		oauthLoading,
		updateOAuth,
		manualSession,
		manualCallbackInput,
		setManualCallbackInput,
		handleFetchToken,
		handleExchangeManualCode,
		handleRefreshToken,
		canCancel,
		cancel,
	} = useOAuth(auth, variables, onChange)
	const grantSelectId = useId()
	const clientAuthSelectId = useId()
	const oauthGrantOptions: SelectOption<OAuth2GrantType>[] = [
		{
			value: 'client_credentials',
			label: t.requestEditor.oauthClientCredentials,
		},
		{
			value: 'authorization_code',
			label: t.requestEditor.oauthAuthCodePkce,
		},
		{ value: 'password', label: t.requestEditor.oauthPasswordCreds },
	]

	const oauthClientAuthOptions: SelectOption<'body' | 'basic'>[] = [
		{ value: 'body', label: t.requestEditor.oauthClientAuthBody },
		{ value: 'basic', label: t.requestEditor.oauthClientAuthBasic },
	]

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
							<span className={styles.label}>{t.requestEditor.oauthAuthUrl}</span>
							<input
								type='text'
								className={styles.input}
								value={oauth.authUrl}
								onChange={(e) => updateOAuth({ authUrl: e.target.value })}
								placeholder='https://auth.example.com/oauth/authorize'
							/>
						</label>

						<label className={styles.field}>
							<span className={styles.label}>{t.requestEditor.oauthRedirectUri}</span>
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
					<span className={styles.label}>{t.requestEditor.oauthClientSecret}</span>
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
								showSecret ? t.requestEditor.hideSecret : t.requestEditor.showSecret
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
					<span className={styles.label}>{t.requestEditor.oauthHeaderPrefix}</span>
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

				{canCancel && (
					<Button variant='outline' size='sm' onClick={cancel}>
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
								showSecret ? t.requestEditor.hideToken : t.requestEditor.showToken
							}
						>
							<Icon name={showSecret ? 'eyeOff' : 'eye'} size={15} />
						</button>
					</div>
				</label>

				<label className={styles.field}>
					<span className={styles.label}>{t.requestEditor.oauthRefreshTokenLabel}</span>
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
}
