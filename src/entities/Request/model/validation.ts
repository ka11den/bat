import { isFileMetadata, isKeyValueItem, isRecord } from '@/shared/lib'
import { HTTP_METHODS } from './http'
import type { HttpResponseData, RequestSnapshot } from './types'

function validBody(body: unknown) {
	if (
		!isRecord(body) ||
		typeof body.type !== 'string' ||
		![
			'none',
			'json',
			'xml',
			'yaml',
			'text',
			'form-urlencoded',
			'form-data',
			'binary',
		].includes(body.type)
	)
		return false
	const { graphql, grpc, binaryFile } = body
	return (
		typeof body.raw === 'string' &&
		Array.isArray(body.formData) &&
		body.formData.every(isKeyValueItem) &&
		(graphql === undefined ||
			(isRecord(graphql) &&
				typeof graphql.query === 'string' &&
				typeof graphql.variables === 'string')) &&
		(grpc === undefined ||
			(isRecord(grpc) &&
				typeof grpc.proto === 'string' &&
				typeof grpc.message === 'string' &&
				typeof grpc.serviceMethod === 'string' &&
				(grpc.protoPaths === undefined ||
					(Array.isArray(grpc.protoPaths) &&
						grpc.protoPaths.every((path) => typeof path === 'string'))))) &&
		(binaryFile === undefined || isFileMetadata(binaryFile))
	)
}

function validAuth(auth: unknown) {
	if (
		!isRecord(auth) ||
		typeof auth.type !== 'string' ||
		!['none', 'bearer', 'basic', 'api-key', 'oauth2', 'aws-sigv4', 'digest'].includes(
			auth.type,
		)
	)
		return false
	if (
		!['bearerToken', 'basicUsername', 'basicPassword', 'apiKeyName', 'apiKeyValue'].every(
			(key) => auth[key] === undefined || typeof auth[key] === 'string',
		)
	)
		return false
	const { oauth2, awsSigV4, digest } = auth
	return (
		(auth.apiKeyIn === undefined ||
			auth.apiKeyIn === 'header' ||
			auth.apiKeyIn === 'query') &&
		(oauth2 === undefined ||
			(isRecord(oauth2) &&
				(oauth2.grantType === 'client_credentials' ||
					oauth2.grantType === 'password' ||
					oauth2.grantType === 'authorization_code') &&
				(oauth2.clientAuthMethod === undefined ||
					oauth2.clientAuthMethod === 'body' ||
					oauth2.clientAuthMethod === 'basic') &&
				(oauth2.usePkce === undefined || typeof oauth2.usePkce === 'boolean') &&
				(oauth2.expiresAt === undefined || typeof oauth2.expiresAt === 'number') &&
				[
					'audience',
					'username',
					'password',
					'headerPrefix',
					'refreshToken',
					'tokenType',
				].every((key) => oauth2[key] === undefined || typeof oauth2[key] === 'string') &&
				[
					'authUrl',
					'tokenUrl',
					'redirectUri',
					'clientId',
					'clientSecret',
					'scope',
					'accessToken',
				].every((key) => typeof oauth2[key] === 'string'))) &&
		(awsSigV4 === undefined ||
			(isRecord(awsSigV4) &&
				(awsSigV4.sessionToken === undefined ||
					typeof awsSigV4.sessionToken === 'string') &&
				['accessKey', 'secretKey', 'region', 'service'].every(
					(key) => typeof awsSigV4[key] === 'string',
				))) &&
		(digest === undefined ||
			(isRecord(digest) &&
				typeof digest.username === 'string' &&
				typeof digest.password === 'string'))
	)
}
export function isRequestDefinition(
	value: unknown,
): value is Pick<RequestSnapshot, 'name' | 'method' | 'url'> & Partial<RequestSnapshot> {
	return (
		isRecord(value) &&
		typeof value.name === 'string' &&
		typeof value.url === 'string' &&
		HTTP_METHODS.some((method) => method === value.method) &&
		(value.params === undefined ||
			(Array.isArray(value.params) && value.params.every(isKeyValueItem))) &&
		(value.headers === undefined ||
			(Array.isArray(value.headers) && value.headers.every(isKeyValueItem))) &&
		(value.body === undefined || validBody(value.body)) &&
		(value.auth === undefined || validAuth(value.auth))
	)
}

export function isRequestSnapshot(value: unknown): value is RequestSnapshot {
	return (
		isRequestDefinition(value) &&
		value.body !== undefined &&
		value.auth !== undefined &&
		value.params !== undefined &&
		value.headers !== undefined
	)
}
export function isHttpResponse(value: unknown): value is HttpResponseData {
	return (
		isRecord(value) &&
		typeof value.status === 'number' &&
		typeof value.statusText === 'string' &&
		typeof value.url === 'string' &&
		typeof value.body === 'string' &&
		typeof value.durationMs === 'number' &&
		typeof value.sizeBytes === 'number' &&
		typeof value.contentType === 'string' &&
		(value.httpVersion === undefined || typeof value.httpVersion === 'string') &&
		(value.isBinary === undefined || typeof value.isBinary === 'boolean') &&
		(value.bodyBase64 == null || typeof value.bodyBase64 === 'string') &&
		['timingTtfbMs', 'timingDownloadMs', 'redirectCount'].every(
			(key) => value[key] === undefined || typeof value[key] === 'number',
		) &&
		(value.redirectUrls === undefined ||
			(Array.isArray(value.redirectUrls) &&
				value.redirectUrls.every((url) => typeof url === 'string'))) &&
		Array.isArray(value.headers) &&
		value.headers.every(
			(h) => isRecord(h) && typeof h.key === 'string' && typeof h.value === 'string',
		)
	)
}
