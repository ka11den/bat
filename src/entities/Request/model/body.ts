import { isStreamingMethod } from './http'
import type { HttpMethod, HttpResponseHeader, KeyValueItem, RequestBody } from './types'
import { interpolateVariables } from './url'

type BackendFormDataField = {
	key: string
	value: string
	fieldType?: 'text' | 'file'
	filePath?: string
	fileName?: string
	fileMimeType?: string
	fileDataBase64?: string
}

export type BackendBodyPayload =
	| { kind: 'none' }
	| { kind: 'raw'; content: string }
	| { kind: 'formData'; fields: BackendFormDataField[] }
	| { kind: 'binaryFile'; filePath?: string; fileDataBase64?: string }

const rawTypes = {
	json: 'application/json',
	xml: 'application/xml; charset=utf-8',
	yaml: 'application/yaml; charset=utf-8',
	text: 'text/plain; charset=utf-8',
	'form-urlencoded': 'application/x-www-form-urlencoded; charset=utf-8',
}
export function requestContentType(method: HttpMethod, body: RequestBody) {
	if (method === 'GQL') return rawTypes.json
	if (
		method === 'GET' ||
		method === 'HEAD' ||
		method === 'GRPC' ||
		isStreamingMethod(method) ||
		body.type === 'none'
	)
		return
	if (body.type === 'binary')
		return body.binaryFile?.fileMimeType || 'application/octet-stream'
	if (body.type === 'form-data') return 'multipart/form-data (boundary)'
	return rawTypes[body.type]
}
export function prepareBody(
	options: { method: HttpMethod; body: RequestBody },
	variables: KeyValueItem[],
	headerList: HttpResponseHeader[],
	explicitHeaderKeys: Set<string>,
) {
	let backendBody: BackendBodyPayload = { kind: 'none' }
	let fetchBody: BodyInit | undefined
	let rawBodyForSigning = ''
	const isGraphql = options.method === 'GQL'
	const effectiveMethod = isGraphql ? 'POST' : options.method
	const allowsBody = effectiveMethod !== 'GET' && effectiveMethod !== 'HEAD'

	if (isGraphql) {
		const query = interpolateVariables(options.body.graphql?.query ?? '', variables)
		const rawVars = interpolateVariables(
			options.body.graphql?.variables ?? '',
			variables,
		).trim()
		let parsedVars: unknown
		if (rawVars) {
			try {
				parsedVars = JSON.parse(rawVars)
			} catch {
				throw new Error('GraphQL variables must be valid JSON')
			}
		}

		if (!explicitHeaderKeys.has('content-type'))
			headerList.push({ key: 'Content-Type', value: 'application/json' })

		const gqlPayload = JSON.stringify(
			parsedVars !== undefined ? { query, variables: parsedVars } : { query },
		)
		backendBody = { kind: 'raw', content: gqlPayload }
		fetchBody = gqlPayload
		rawBodyForSigning = gqlPayload
	} else if (allowsBody && options.body.type !== 'none') {
		const contentType = requestContentType(options.method, options.body)
		if (
			contentType &&
			options.body.type !== 'form-data' &&
			!explicitHeaderKeys.has('content-type')
		)
			headerList.push({ key: 'Content-Type', value: contentType })
		if (
			options.body.type === 'json' ||
			options.body.type === 'xml' ||
			options.body.type === 'yaml' ||
			options.body.type === 'text'
		) {
			const raw = interpolateVariables(options.body.raw, variables)
			backendBody = { kind: 'raw', content: raw }
			fetchBody = raw
			rawBodyForSigning = raw
		} else if (options.body.type === 'form-urlencoded') {
			const urlEncoded = new URLSearchParams()

			for (const item of options.body.formData) {
				const key = interpolateVariables(item.key, variables).trim()

				if (item.enabled && key)
					urlEncoded.append(key, interpolateVariables(item.value, variables))
			}

			const encoded = urlEncoded.toString()

			backendBody = { kind: 'raw', content: encoded }
			fetchBody = urlEncoded
			rawBodyForSigning = encoded
		} else if (options.body.type === 'form-data') {
			const fields: BackendFormDataField[] = []
			const formData = new FormData()

			for (const item of options.body.formData) {
				const key = interpolateVariables(item.key, variables).trim()

				if (!item.enabled || !key) continue

				if (item.fieldType === 'file') {
					fields.push({
						key,
						value: item.fileName || item.value || '',
						fieldType: 'file',
						filePath: item.filePath,
						fileName: item.fileName,
						fileMimeType: item.fileMimeType,
						fileDataBase64: item.fileDataBase64,
					})
					if (item.fileDataBase64) {
						const bin = atob(item.fileDataBase64)
						const bytes = new Uint8Array(bin.length)

						for (let i = 0; i < bin.length; i++) {
							bytes[i] = bin.charCodeAt(i)
						}

						const blob = new Blob([bytes], {
							type: item.fileMimeType || 'application/octet-stream',
						})

						formData.append(key, blob, item.fileName || 'file.bin')
					}
				} else {
					const val = interpolateVariables(item.value, variables)

					fields.push({ key, value: val, fieldType: 'text' })
					formData.append(key, val)
				}
			}

			for (let i = headerList.length - 1; i >= 0; i--) {
				if (headerList[i].key.toLowerCase() === 'content-type') headerList.splice(i, 1)
			}

			backendBody = { kind: 'formData', fields }
			fetchBody = formData
		} else if (options.body.type === 'binary' && options.body.binaryFile) {
			const binFile = options.body.binaryFile
			backendBody = {
				kind: 'binaryFile',
				filePath: binFile.filePath,
				fileDataBase64: binFile.fileDataBase64,
			}
			if (binFile.fileDataBase64) {
				const bin = atob(binFile.fileDataBase64)
				const bytes = new Uint8Array(bin.length)
				for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
				fetchBody = bytes
			}
		}
	}
	return { effectiveMethod, backendBody, fetchBody, rawBodyForSigning }
}
