import type { CollectionRequest } from '@/entities/Collection'
import {
	buildRequestHeaderList,
	buildResolvedUrl,
	createDefaultAuth,
	createDefaultBody,
	interpolateVariables,
	type KeyValueItem,
} from '@/entities/Request'
import { escapeShellSingleQuote, exportRequestToCurl } from './curlConverter'

export type SnippetLanguage =
	| 'curl'
	| 'fetch'
	| 'axios'
	| 'python'
	| 'go'
	| 'rust'
	| 'httpie'

export const SNIPPET_LANGUAGE_OPTIONS: Array<{
	value: SnippetLanguage
	label: string
}> = [
	{ value: 'curl', label: 'cURL' },
	{ value: 'fetch', label: 'JavaScript (fetch)' },
	{ value: 'axios', label: 'JavaScript (axios)' },
	{ value: 'python', label: 'Python (requests)' },
	{ value: 'go', label: 'Go (net/http)' },
	{ value: 'rust', label: 'Rust (reqwest)' },
	{ value: 'httpie', label: 'HTTPie' },
]

function escapeSingleQuote(str: string): string {
	return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function escapeDoubleQuote(str: string): string {
	return str
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"')
		.replace(/\n/g, '\\n')
		.replace(/\r/g, '\\r')
}

export function generateCodeSnippet(params: {
	language: SnippetLanguage
	request: CollectionRequest
	baseUrl: string
	variables: KeyValueItem[]
	cookieHeader?: string
}): string {
	const { language, request, baseUrl, variables, cookieHeader } = params

	if (language === 'curl') return exportRequestToCurl(request, baseUrl, variables)

	const auth = request.auth ?? createDefaultAuth()
	const body = request.body ?? createDefaultBody()
	const method = request.method === 'GQL' ? 'POST' : request.method
	const url =
		buildResolvedUrl(
			request.url,
			baseUrl,
			request.params ?? [],
			auth,
			variables,
			request.method === 'WS' ? 'ws' : 'http',
		) || request.url

	const { headerList, explicitHeaderKeys } = buildRequestHeaderList(
		request.headers ?? [],
		auth,
		variables,
		cookieHeader,
	)

	let bodyText = ''

	if (request.method === 'GQL') {
		const query = interpolateVariables(body.graphql?.query ?? '', variables)
		let parsedVars: unknown
		const rawVars = interpolateVariables(body.graphql?.variables ?? '', variables).trim()

		if (rawVars) {
			try {
				parsedVars = JSON.parse(rawVars)
			} catch {
				parsedVars = rawVars
			}
		}

		bodyText = JSON.stringify(
			parsedVars !== undefined ? { query, variables: parsedVars } : { query },
			null,
			2,
		)

		if (!explicitHeaderKeys.has('content-type'))
			headerList.push({ key: 'Content-Type', value: 'application/json' })
	} else if (method !== 'GET' && method !== 'HEAD' && body.type !== 'none') {
		if (
			body.type === 'json' ||
			body.type === 'xml' ||
			body.type === 'yaml' ||
			body.type === 'text'
		) {
			bodyText = interpolateVariables(body.raw, variables)
			if (!explicitHeaderKeys.has('content-type')) {
				const ct =
					body.type === 'json'
						? 'application/json'
						: body.type === 'xml'
							? 'application/xml'
							: body.type === 'yaml'
								? 'application/yaml'
								: 'text/plain'
				headerList.push({ key: 'Content-Type', value: ct })
			}
		} else if (body.type === 'form-urlencoded') {
			const sp = new URLSearchParams()

			for (const item of body.formData) {
				if (item.enabled && item.key.trim()) {
					sp.append(
						interpolateVariables(item.key, variables).trim(),
						interpolateVariables(item.value, variables),
					)
				}
			}
			bodyText = sp.toString()

			if (!explicitHeaderKeys.has('content-type')) {
				headerList.push({
					key: 'Content-Type',
					value: 'application/x-www-form-urlencoded',
				})
			}
		}
	}

	if (language === 'fetch') {
		const headersObj = Object.fromEntries(headerList.map((h) => [h.key, h.value]))
		const opts: string[] = [`  method: '${method}'`]

		if (headerList.length > 0) {
			opts.push(
				`  headers: ${JSON.stringify(headersObj, null, 4).replace(/\n/g, '\n  ')}`,
			)
		}

		if (bodyText) opts.push(`body: ${JSON.stringify(bodyText)}`)

		return `const response = await fetch('${escapeSingleQuote(url)}', {\n${opts.join(',\n')}\n});\n\nconst data = await response.text();\nconsole.log(response.status, data);`
	}

	if (language === 'axios') {
		const headersObj = Object.fromEntries(headerList.map((h) => [h.key, h.value]))
		const cfg: string[] = [`  method: '${method}'`, `  url: '${escapeSingleQuote(url)}'`]

		if (headerList.length > 0) {
			cfg.push(`  headers: ${JSON.stringify(headersObj, null, 4).replace(/\n/g, '\n  ')}`)
		}

		if (bodyText) {
			if (body.type === 'json' || request.method === 'GQL') {
				try {
					cfg.push(
						`  data: ${JSON.stringify(JSON.parse(bodyText), null, 4).replace(/\n/g, '\n  ')}`,
					)
				} catch {
					cfg.push(`  data: ${JSON.stringify(bodyText)}`)
				}
			} else {
				cfg.push(`  data: ${JSON.stringify(bodyText)}`)
			}
		}

		return `import axios from 'axios';\n\nconst { data, status } = await axios({\n${cfg.join(',\n')}\n});\nconsole.log(status, data);`
	}

	if (language === 'python') {
		const lines = ['import requests', '', `url = "${escapeDoubleQuote(url)}"`]

		if (headerList.length > 0) {
			lines.push('headers = {')

			for (const h of headerList) {
				lines.push(`    "${escapeDoubleQuote(h.key)}": "${escapeDoubleQuote(h.value)}",`)
			}

			lines.push('}')
		}
		const args = [`"${method}"`, 'url']

		if (headerList.length > 0) args.push('headers=headers')

		if (bodyText) {
			lines.push(`payload = ${JSON.stringify(bodyText)}`)
			args.push('data=payload')
		}

		lines.push(
			'',
			`response = requests.request(${args.join(', ')})`,
			'print(response.status_code, response.text)',
		)

		return lines.join('\n')
	}

	if (language === 'go') {
		const hasBody = Boolean(bodyText)
		const lines = [
			'package main',
			'',
			'import (',
			'	"fmt"',
			'	"io"',
			'	"net/http"',
			...(hasBody ? ['	"strings"'] : []),
			')',
			'',
			'func main() {',
			...(hasBody
				? [
						`	body := strings.NewReader("${escapeDoubleQuote(bodyText)}")`,
						`	req, err := http.NewRequest("${method}", "${escapeDoubleQuote(url)}", body)`,
					]
				: [
						`	req, err := http.NewRequest("${method}", "${escapeDoubleQuote(url)}", nil)`,
					]),
			'	if err != nil {',
			'		panic(err)',
			'	}',
		]

		for (const h of headerList) {
			lines.push(
				`	req.Header.Add("${escapeDoubleQuote(h.key)}", "${escapeDoubleQuote(h.value)}")`,
			)
		}

		lines.push(
			'	resp, err := http.DefaultClient.Do(req)',
			'	if err != nil {',
			'		panic(err)',
			'	}',
			'	defer resp.Body.Close()',
			'	resBody, _ := io.ReadAll(resp.Body)',
			'	fmt.Println(resp.StatusCode, string(resBody))',
			'}',
		)

		return lines.join('\n')
	}

	if (language === 'rust') {
		const lines = [
			'#[tokio::main]',
			'async fn main() -> Result<(), Box<dyn std::error::Error>> {',
			'    let client = reqwest::Client::new();',
			`    let mut req = client.request(reqwest::Method::${method}, "${escapeDoubleQuote(url)}");`,
		]

		for (const h of headerList) {
			lines.push(
				`    req = req.header("${escapeDoubleQuote(h.key)}", "${escapeDoubleQuote(h.value)}");`,
			)
		}

		if (bodyText) {
			lines.push(`    req = req.body("${escapeDoubleQuote(bodyText)}");`)
		}

		lines.push(
			'    let res = req.send().await?;',
			'    println!("{} {}", res.status(), res.text().await?);',
			'    Ok(())',
			'}',
		)
		return lines.join('\n')
	}

	const parts = [`http ${method} ${escapeShellSingleQuote(url)}`]

	for (const h of headerList) {
		parts.push(`  ${escapeShellSingleQuote(`${h.key}:${h.value}`)}`)
	}

	if (bodyText)
		return `printf '%s' ${escapeShellSingleQuote(bodyText)} | ${parts.join(' \\\n')}`

	return parts.join(' \\\n')
}
