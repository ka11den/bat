import type { HttpGlobalSettings } from '@/shared/config'
import type {
	FileMetadata,
	FormDataFieldType,
	KeyValueHeader,
	KeyValueItem,
} from '@/shared/lib'
import type { HttpMethod } from './http'

export type { FormDataFieldType, HttpMethod, KeyValueItem }

export type RequestBodyType =
	| 'none'
	| 'json'
	| 'xml'
	| 'yaml'
	| 'text'
	| 'form-urlencoded'
	| 'form-data'
	| 'binary'

type BinaryFilePayload = FileMetadata

export type GraphqlPayload = {
	query: string
	variables: string
}

export type GrpcPayload = {
	serviceMethod: string
	proto: string
	protoPaths?: string[]
	message: string
}

export type RequestBody = {
	type: RequestBodyType
	raw: string
	formData: KeyValueItem[]
	binaryFile?: BinaryFilePayload
	graphql?: GraphqlPayload
	grpc?: GrpcPayload
}

export type RequestAuthType =
	| 'none'
	| 'bearer'
	| 'basic'
	| 'api-key'
	| 'oauth2'
	| 'aws-sigv4'
	| 'digest'

export type OAuth2GrantType = 'client_credentials' | 'password' | 'authorization_code'

export type OAuth2Config = {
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

export type AwsSigV4Config = {
	accessKey: string
	secretKey: string
	sessionToken?: string
	region: string
	service: string
}

export type DigestAuthConfig = {
	username: string
	password: string
}

export type RequestAuth = {
	type: RequestAuthType
	bearerToken?: string
	basicUsername?: string
	basicPassword?: string
	apiKeyName?: string
	apiKeyValue?: string
	apiKeyIn?: 'header' | 'query'
	oauth2?: OAuth2Config
	awsSigV4?: AwsSigV4Config
	digest?: DigestAuthConfig
}

export type RequestSettings = Partial<HttpGlobalSettings>
export type HttpResponseHeader = KeyValueHeader

export type RequestSnapshot = {
	name: string
	method: HttpMethod
	url: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	body: RequestBody
	auth: RequestAuth
}

export type HttpResponseData = {
	status: number
	statusText: string
	httpVersion?: string
	headers: HttpResponseHeader[]
	body: string
	isBinary?: boolean
	bodyBase64?: string | null
	contentType: string
	durationMs: number
	timingTtfbMs?: number
	timingDownloadMs?: number
	sizeBytes: number
	url: string
	redirectCount?: number
	redirectUrls?: string[]
}
