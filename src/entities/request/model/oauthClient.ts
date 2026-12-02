import { invoke, isTauri } from '@tauri-apps/api/core'
import { interpolateVariables, sendHttpRequest } from './httpClient'
import type { KeyValueItem, OAuth2Config } from './types'

export interface OAuthTokenResult {
	accessToken: string
	refreshToken?: string
	tokenType?: string
	expiresAt?: number
	scope?: string
}

export interface OAuthCallbackResult {
	code?: string | null
	state?: string | null
	error?: string | null
	errorDescription?: string | null
	callbackUrl: string
}

export function createDefaultOAuth2Config(): OAuth2Config {
	return {
		grantType: 'client_credentials',
		authUrl: '',
		tokenUrl: '',
		redirectUri: 'http://127.0.0.1:43819/callback',
		clientId: '',
		clientSecret: '',
		scope: '',
		audience: '',
		username: '',
		password: '',
		usePkce: true,
		clientAuthMethod: 'body',
		headerPrefix: 'Bearer',
		accessToken: '',
		refreshToken: '',
	}
}

function randomUrlSafeString(length = 48): string {
	const bytes = new Uint8Array(length)

	crypto.getRandomValues(bytes)

	let binary = ''

	for (const b of bytes) {
		binary += String.fromCharCode(b)
	}

	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function createPkceChallenge(verifier: string): Promise<string> {
	const encoded = new TextEncoder().encode(verifier)
	const digest = await crypto.subtle.digest('SHA-256', encoded)
	const bytes = new Uint8Array(digest)
	let binary = ''

	for (const b of bytes) {
		binary += String.fromCharCode(b)
	}

	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function encodeBasicClientAuth(clientId: string, clientSecret: string): string {
	const bytes = new TextEncoder().encode(`${clientId}:${clientSecret}`)
	let binary = ''

	for (const b of bytes) {
		binary += String.fromCharCode(b)
	}

	return `Basic ${btoa(binary)}`
}

function buildTokenRequestForm(
	params: URLSearchParams,
	config: OAuth2Config,
	variables: KeyValueItem[],
): { body: string; headers: KeyValueItem[] } {
	const clientId = interpolateVariables(config.clientId, variables).trim()
	const clientSecret = interpolateVariables(config.clientSecret, variables)
	const headers: KeyValueItem[] = [
		{
			id: 'oauth-ct',
			key: 'Content-Type',
			value: 'application/x-www-form-urlencoded',
			enabled: true,
		},
		{
			id: 'oauth-accept',
			key: 'Accept',
			value: 'application/json',
			enabled: true,
		},
	]

	if (config.clientAuthMethod === 'basic') {
		headers.push({
			id: 'oauth-basic',
			key: 'Authorization',
			value: encodeBasicClientAuth(clientId, clientSecret),
			enabled: true,
		})
	} else {
		if (clientId) params.set('client_id', clientId)
		if (clientSecret) params.set('client_secret', clientSecret)
	}

	return {
		body: params.toString(),
		headers,
	}
}

function parseTokenResponse(
	bodyText: string,
	status: number,
	statusText: string,
): OAuthTokenResult {
	let parsed: Record<string, unknown> | null = null
	try {
		parsed = JSON.parse(bodyText) as Record<string, unknown>
	} catch (err) {
		console.warn('[oauth] Token response is not JSON, falling back to form-urlencoded:', err)
		const asForm = new URLSearchParams(bodyText)

		if (asForm.has('access_token') || asForm.has('error')) {
			parsed = Object.fromEntries(asForm.entries())
		}
	}

	if (!parsed) {
		throw new Error(
			`Server returned ${status} ${statusText}: ${bodyText.slice(0, 300)}`,
		)
	}

	if (typeof parsed.error === 'string' && parsed.error) {
		const desc =
			typeof parsed.error_description === 'string'
				? `: ${parsed.error_description}`
				: ''
		throw new Error(`OAuth 2.0 error (${parsed.error})${desc}`)
	}

	if (status < 200 || status >= 300) {
		throw new Error(
			`Failed to obtain token (${status} ${statusText}): ${bodyText.slice(0, 300)}`,
		)
	}

	const accessToken =
		typeof parsed.access_token === 'string' ? parsed.access_token : ''

	if (!accessToken) throw new Error('OAuth 2.0 response does not contain access_token')

	const expiresIn =
		typeof parsed.expires_in === 'number'
			? parsed.expires_in
			: typeof parsed.expires_in === 'string'
				? Number.parseInt(parsed.expires_in, 10)
				: undefined

	return {
		accessToken,
		refreshToken:
			typeof parsed.refresh_token === 'string'
				? parsed.refresh_token
				: undefined,
		tokenType:
			typeof parsed.token_type === 'string' ? parsed.token_type : 'Bearer',
		expiresAt:
			expiresIn && Number.isFinite(expiresIn) && expiresIn > 0
				? Date.now() + expiresIn * 1000
				: undefined,
		scope: typeof parsed.scope === 'string' ? parsed.scope : undefined,
	}
}

async function postTokenEndpoint(
	tokenUrl: string,
	params: URLSearchParams,
	config: OAuth2Config,
	variables: KeyValueItem[],
): Promise<OAuthTokenResult> {
	const resolvedTokenUrl = interpolateVariables(tokenUrl, variables).trim()

	if (!resolvedTokenUrl) throw new Error('Access Token URL is required')

	const { body, headers } = buildTokenRequestForm(params, config, variables)
	const response = await sendHttpRequest({
		method: 'POST',
		rawUrl: resolvedTokenUrl,
		baseUrl: '',
		params: [],
		headers,
		body: {
			type: 'text',
			raw: body,
			formData: [],
		},
		auth: { type: 'none' },
		variables,
	})

	return parseTokenResponse(response.body, response.status, response.statusText)
}

export async function requestClientCredentialsOrPasswordToken(
	config: OAuth2Config,
	variables: KeyValueItem[] = [],
): Promise<OAuthTokenResult> {
	const params = new URLSearchParams()
	const scope = interpolateVariables(config.scope, variables).trim()
	const audience = interpolateVariables(config.audience ?? '', variables).trim()

	if (config.grantType === 'client_credentials') {
		params.set('grant_type', 'client_credentials')
	} else if (config.grantType === 'password') {
		params.set('grant_type', 'password')
		params.set(
			'username',
			interpolateVariables(config.username ?? '', variables),
		)
		params.set(
			'password',
			interpolateVariables(config.password ?? '', variables),
		)
	} else {
		throw new Error('Unsupported OAuth 2.0 grant type for direct token exchange')
	}

	if (scope) params.set('scope', scope)
	if (audience) params.set('audience', audience)

	return postTokenEndpoint(config.tokenUrl, params, config, variables)
}

export async function refreshOAuth2Token(
	config: OAuth2Config,
	variables: KeyValueItem[] = [],
): Promise<OAuthTokenResult> {
	const refreshToken = interpolateVariables(
		config.refreshToken ?? '',
		variables,
	).trim()

	if (!refreshToken) throw new Error('Refresh Token is required to refresh')

	const params = new URLSearchParams()
	params.set('grant_type', 'refresh_token')
	params.set('refresh_token', refreshToken)

	const scope = interpolateVariables(config.scope, variables).trim()

	if (scope) params.set('scope', scope)

	return postTokenEndpoint(config.tokenUrl, params, config, variables)
}

export interface PreparedAuthCodeSession {
	authUrl: string
	redirectUri: string
	state: string
	codeVerifier?: string
}

function parseLocalhostPort(redirectUri: string): number | undefined {
	try {
		const url = new URL(redirectUri)

		if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
			const port = Number.parseInt(url.port, 10)

			if (Number.isFinite(port) && port > 0) return port
		}
	} catch (err) {
		console.warn('[oauth] Invalid redirect URI, falling back to default port:', err)
	}
	return 43819
}

export async function buildAuthorizationSession(
	config: OAuth2Config,
	variables: KeyValueItem[] = [],
	overrideRedirectUri?: string,
): Promise<PreparedAuthCodeSession> {
	const rawAuthUrl = interpolateVariables(config.authUrl, variables).trim()

	if (!rawAuthUrl)
		throw new Error('Authorization URL is required for Authorization Code flow')

	const clientId = interpolateVariables(config.clientId, variables).trim()

	if (!clientId) throw new Error('Client ID is required')

	const redirectUri =
		overrideRedirectUri ||
		interpolateVariables(config.redirectUri, variables).trim() ||
		'http://127.0.0.1:43819/callback'

	const state = randomUrlSafeString(24)
	const usePkce = config.usePkce !== false
	const codeVerifier = usePkce ? randomUrlSafeString(48) : undefined
	const codeChallenge = codeVerifier
		? await createPkceChallenge(codeVerifier)
		: undefined

	const authUrlObj = new URL(rawAuthUrl)
	authUrlObj.searchParams.set('response_type', 'code')
	authUrlObj.searchParams.set('client_id', clientId)
	authUrlObj.searchParams.set('redirect_uri', redirectUri)
	authUrlObj.searchParams.set('state', state)

	const scope = interpolateVariables(config.scope, variables).trim()

	if (scope) authUrlObj.searchParams.set('scope', scope)

	const audience = interpolateVariables(config.audience ?? '', variables).trim()

	if (audience) authUrlObj.searchParams.set('audience', audience)

	if (codeChallenge) {
		authUrlObj.searchParams.set('code_challenge', codeChallenge)
		authUrlObj.searchParams.set('code_challenge_method', 'S256')
	}

	return {
		authUrl: authUrlObj.toString(),
		redirectUri,
		state,
		codeVerifier,
	}
}

export async function exchangeAuthorizationCode(
	config: OAuth2Config,
	code: string,
	redirectUri: string,
	codeVerifier?: string,
	variables: KeyValueItem[] = [],
): Promise<OAuthTokenResult> {
	const params = new URLSearchParams()

	params.set('grant_type', 'authorization_code')
	params.set('code', code)
	params.set('redirect_uri', redirectUri)

	if (codeVerifier) params.set('code_verifier', codeVerifier)

	return postTokenEndpoint(config.tokenUrl, params, config, variables)
}

export async function authorizeWithBrowserCallback(
	config: OAuth2Config,
	variables: KeyValueItem[] = [],
): Promise<OAuthTokenResult> {
	if (!isTauri())
		throw new Error(
			'Automatic localhost callback is only available in the Tauri desktop app. Open the link manually and paste the callback URL.',
		)

	const preferredPort = parseLocalhostPort(
		interpolateVariables(config.redirectUri, variables).trim(),
	)

	const boundPort = await invoke<number>('oauth_prepare_listener', {
		preferredPort,
	})

	let effectiveRedirect = interpolateVariables(
		config.redirectUri,
		variables,
	).trim()

	if (!effectiveRedirect) {
		effectiveRedirect = `http://127.0.0.1:${boundPort}/callback`
	} else {
		try {
			const parsed = new URL(effectiveRedirect)

			if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
				parsed.port = String(boundPort)
				effectiveRedirect = parsed.toString()
			}
		} catch (err) {
			console.warn('[oauth] Invalid effectiveRedirect, using localhost callback:', err)
			effectiveRedirect = `http://127.0.0.1:${boundPort}/callback`
		}
	}

	const session = await buildAuthorizationSession(
		config,
		variables,
		effectiveRedirect,
	)

	await invoke('open_external_url', { url: session.authUrl })

	const callback = await invoke<OAuthCallbackResult>(
		'oauth_wait_for_callback',
		{
			expectedState: session.state,
			timeoutSecs: 180,
		},
	)

	if (callback.error) {
		const desc = callback.errorDescription
			? `: ${callback.errorDescription}`
			: ''

		throw new Error(`Provider returned error (${callback.error})${desc}`)
	}

	if (!callback.code)
		throw new Error('Callback response does not contain authorization code')

	return exchangeAuthorizationCode(
		config,
		callback.code,
		session.redirectUri,
		session.codeVerifier,
		variables,
	)
}

export async function cancelPendingOAuthCallback(): Promise<void> {
	if (!isTauri()) return
	try {
		await invoke('oauth_cancel_listener')
	} catch (err) {
		console.warn('[oauth] Failed to cancel pending OAuth callback:', err)
	}
}
