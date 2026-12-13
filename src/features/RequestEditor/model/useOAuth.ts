import { useState } from 'react'
import {
	authorizeWithBrowserCallback,
	buildAuthorizationSession,
	cancelPendingOAuthCallback,
	createDefaultOAuth2Config,
	exchangeAuthorizationCode,
	type KeyValueItem,
	type OAuth2Config,
	type OAuthTokenResult,
	type PreparedAuthCodeSession,
	type RequestAuth,
	refreshOAuth2Token,
	requestClientCredentialsOrPasswordToken,
} from '@/entities/Request'
import { isDesktop } from '@/shared/api'
import { useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'

function parseManualCode(input: string) {
	let code = input.trim()

	if (/^https?:\/\//i.test(code) || code.includes('code=')) {
		const parsed = new URL(
			/^https?:\/\//i.test(code)
				? code
				: `http://localhost${code.startsWith('?') ? '' : '?'}${code}`,
		)
		const returnedErr = parsed.searchParams.get('error')

		if (returnedErr) {
			throw new Error(parsed.searchParams.get('error_description') || returnedErr)
		}

		code = parsed.searchParams.get('code') || ''
	}

	if (!code) {
		throw new Error('Could not find code parameter in the provided value')
	}

	return code
}

export function useOAuth(
	auth: RequestAuth,
	variables: KeyValueItem[],
	onChange: (next: RequestAuth) => void,
) {
	const { t } = useTranslation()
	const [oauthLoading, setOauthLoading] = useState(false)
	const [manualSession, setManualSession] = useState<PreparedAuthCodeSession | null>(null)
	const [manualCallbackInput, setManualCallbackInput] = useState('')

	const oauth = auth.oauth2 ?? createDefaultOAuth2Config()
	const desktop = isDesktop()
	function updateOAuth(patch: Partial<OAuth2Config>) {
		onChange({ ...auth, type: 'oauth2', oauth2: { ...oauth, ...patch } })
	}
	async function run(operation: () => Promise<OAuthTokenResult | undefined>) {
		setOauthLoading(true)
		try {
			const result = await operation()
			if (!result) return
			updateOAuth({
				accessToken: result.accessToken,
				refreshToken: result.refreshToken ?? oauth.refreshToken,
				tokenType: result.tokenType || oauth.tokenType || 'Bearer',
				expiresAt: result.expiresAt,
			})
			notify.success(t.requestEditor.oauthTokenSuccess)
		} catch (error) {
			notify.error(error)
		} finally {
			setOauthLoading(false)
		}
	}
	function handleFetchToken() {
		return run(async () => {
			if (oauth.grantType !== 'authorization_code')
				return requestClientCredentialsOrPasswordToken(oauth, variables)
			if (desktop) return authorizeWithBrowserCallback(oauth, variables)
			const session = await buildAuthorizationSession(oauth, variables)
			setManualSession(session)
			window.open(session.authUrl, '_blank', 'noopener,noreferrer')
			notify.info(t.requestEditor.oauthManualOpenStatus)
			return undefined
		})
	}
	function handleExchangeManualCode() {
		if (!manualSession || !manualCallbackInput.trim()) return
		return run(async () => {
			const result = await exchangeAuthorizationCode(
				oauth,
				parseManualCode(manualCallbackInput),
				manualSession.redirectUri,
				manualSession.codeVerifier,
				variables,
			)
			setManualSession(null)
			setManualCallbackInput('')
			return result
		})
	}
	return {
		oauth,
		oauthLoading,
		updateOAuth,
		manualSession,
		manualCallbackInput,
		setManualCallbackInput,
		handleFetchToken,
		handleExchangeManualCode,
		handleRefreshToken: () => run(() => refreshOAuth2Token(oauth, variables)),
		canCancel: oauthLoading && oauth.grantType === 'authorization_code' && desktop,
		cancel: () => {
			void cancelPendingOAuthCallback()
			setOauthLoading(false)
		},
	}
}
