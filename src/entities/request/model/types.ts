import type { HttpMethod } from '@/shared/config'
import type { FormDataFieldType, KeyValueItem } from '@/shared/lib'

export type { FormDataFieldType, HttpMethod, KeyValueItem }

export type RequestBodyType =
	| 'none'
	| 'json'
	| 'text'
	| 'form-urlencoded'
	| 'form-data'

export interface GraphqlPayload {
	query: string
	variables: string
}

export interface GrpcPayload {
	serviceMethod: string
	proto: string
	message: string
}

export interface RequestBody {
	type: RequestBodyType
	raw: string
	formData: KeyValueItem[]
	graphql?: GraphqlPayload
	grpc?: GrpcPayload
}

export type RequestAuthType = 'none' | 'bearer' | 'basic' | 'api-key' | 'oauth2'

export type OAuth2GrantType =
	| 'client_credentials'
	| 'password'
	| 'authorization_code'

export interface OAuth2Config {
	grantType: OAuth2GrantType
	authUrl: string
	tokenUrl: string
	redirectUri: string
	clientId: string
	clientSecret: string
	scope: string
	audience?: string
	username?: string
	password?: string
	usePkce?: boolean
	clientAuthMethod?: 'body' | 'basic'
	headerPrefix?: string
	accessToken: string
	refreshToken?: string
	tokenType?: string
	expiresAt?: number
}

export interface RequestAuth {
	type: RequestAuthType
	bearerToken?: string
	basicUsername?: string
	basicPassword?: string
	apiKeyName?: string
	apiKeyValue?: string
	apiKeyIn?: 'header' | 'query'
	oauth2?: OAuth2Config
}

export interface HttpResponseHeader {
	key: string
	value: string
}

export interface HttpResponseData {
	status: number
	statusText: string
	headers: HttpResponseHeader[]
	body: string
	contentType: string
	durationMs: number
	sizeBytes: number
	url: string
}

export interface ApiRequestItem {
	id: string
	name: string
	method: HttpMethod
	url: string
}

export const RECENT_REQUESTS: ApiRequestItem[] = [
	{
		id: 'req-users-list',
		name: 'Get Users',
		method: 'GET',
		url: '/api/v1/users',
	},
	{
		id: 'req-auth-login',
		name: 'Login',
		method: 'POST',
		url: '/api/v1/auth/login',
	},
	{
		id: 'req-user-update',
		name: 'Update Profile',
		method: 'PATCH',
		url: '/api/v1/users/me',
	},
	{
		id: 'req-session-delete',
		name: 'Revoke Session',
		method: 'DELETE',
		url: '/api/v1/sessions/current',
	},
]
