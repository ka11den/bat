import { dispatchSingleRequest } from '../api/httpTransport'
import { computeAwsSigV4Headers, computeDigestAuthHeader } from './authSigners'
import { prepareBody } from './body'
import { buildRequestHeaderList } from './headers'
import type { HttpMethod } from './http'
import type {
	HttpResponseData,
	KeyValueItem,
	RequestAuth,
	RequestBody,
	RequestSettings,
} from './types'
import { buildResolvedUrl, interpolateVariables } from './url'

type SendHttpRequestOptions = {
	method: HttpMethod
	rawUrl: string
	baseUrl: string
	params: KeyValueItem[]
	headers: KeyValueItem[]
	body: RequestBody
	auth: RequestAuth
	variables?: KeyValueItem[]
	cookieHeader?: string | ((url: string) => string)
	settings?: RequestSettings
	signal?: AbortSignal
}

export async function sendHttpRequest(
	options: SendHttpRequestOptions,
): Promise<HttpResponseData> {
	const variables = options.variables ?? []
	const resolvedUrl = buildResolvedUrl(
		options.rawUrl,
		options.baseUrl,
		options.params,
		options.auth,
		variables,
	)

	if (!resolvedUrl) throw new Error('Enter a request URL before sending')

	let parsedUrl: URL

	try {
		parsedUrl = new URL(resolvedUrl)
	} catch {
		throw new Error(
			`Invalid URL: "${resolvedUrl}". Include a protocol (https://) or select an environment with a Base URL.`,
		)
	}

	const { headerList, explicitHeaderKeys } = buildRequestHeaderList(
		options.headers,
		options.auth,
		variables,
		typeof options.cookieHeader === 'function'
			? options.cookieHeader(resolvedUrl)
			: options.cookieHeader,
	)

	const { effectiveMethod, backendBody, fetchBody, rawBodyForSigning } = prepareBody(
		options,
		variables,
		headerList,
		explicitHeaderKeys,
	)

	if (
		options.auth.type === 'aws-sigv4' &&
		options.auth.awsSigV4 &&
		!explicitHeaderKeys.has('authorization')
	) {
		const signedHeaders = await computeAwsSigV4Headers({
			method: effectiveMethod,
			url: parsedUrl.toString(),
			headers: headerList,
			bodyText: rawBodyForSigning,
			config: {
				accessKey: interpolateVariables(options.auth.awsSigV4.accessKey, variables),
				secretKey: interpolateVariables(options.auth.awsSigV4.secretKey, variables),
				sessionToken: options.auth.awsSigV4.sessionToken
					? interpolateVariables(options.auth.awsSigV4.sessionToken, variables)
					: undefined,
				region: interpolateVariables(options.auth.awsSigV4.region, variables),
				service: interpolateVariables(options.auth.awsSigV4.service, variables),
			},
		})
		for (const sh of signedHeaders) {
			if (!explicitHeaderKeys.has(sh.key.toLowerCase())) {
				headerList.push(sh)
				explicitHeaderKeys.add(sh.key.toLowerCase())
			}
		}
	}

	const dispatchOptions = {
		effectiveMethod,
		url: parsedUrl.toString(),
		headerList,
		backendBody,
		fetchBody,
		settings: options.settings,
		signal: options.signal,
	}
	const firstResponse = await dispatchSingleRequest(dispatchOptions)

	if (
		firstResponse.status === 401 &&
		options.auth.type === 'digest' &&
		options.auth.digest &&
		!explicitHeaderKeys.has('authorization')
	) {
		const wwwAuth = firstResponse.headers.find(
			(h) => h.key.toLowerCase() === 'www-authenticate',
		)?.value
		if (wwwAuth) {
			const digestHeader = await computeDigestAuthHeader({
				wwwAuthenticate: wwwAuth,
				method: effectiveMethod,
				url: parsedUrl.toString(),
				config: {
					username: interpolateVariables(options.auth.digest.username, variables),
					password: interpolateVariables(options.auth.digest.password, variables),
				},
			})
			if (digestHeader) {
				const retryHeaders = [
					...headerList,
					{ key: 'Authorization', value: digestHeader },
				]
				return dispatchSingleRequest({ ...dispatchOptions, headerList: retryHeaders })
			}
		}
	}

	return firstResponse
}
