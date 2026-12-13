import { generateId } from '@/shared/lib'
import type { KeyValueItem, OAuth2Config, RequestAuth, RequestBody } from './types'
export function createKeyValueItem(key = '', value = '', enabled = true): KeyValueItem {
	return {
		id: generateId('kv'),
		key,
		value,
		enabled,
	}
}

export function createDefaultBody(): RequestBody {
	return {
		type: 'none',
		raw: '',
		formData: [],
		graphql: {
			query: '',
			variables: '{}',
		},
		grpc: {
			serviceMethod: '',
			proto: '',
			protoPaths: [],
			message: '{}',
		},
	}
}

export function createDefaultAuth(): RequestAuth {
	return {
		type: 'none',
		bearerToken: '',
		basicUsername: '',
		basicPassword: '',
		apiKeyName: '',
		apiKeyValue: '',
		apiKeyIn: 'header',
		oauth2: createDefaultOAuth2Config(),
		awsSigV4: {
			accessKey: '',
			secretKey: '',
			sessionToken: '',
			region: 'us-east-1',
			service: 'execute-api',
		},
		digest: {
			username: '',
			password: '',
		},
	}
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
