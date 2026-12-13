import {
	type KeyValueItem,
	type RequestAuth,
	type RequestSettings,
	sendHttpRequest,
} from '@/entities/Request'

const INTROSPECTION_QUERY = `query IntrospectionQuery {
  __schema {
    queryType { name }
    mutationType { name }
    subscriptionType { name }
    types {
      kind
      name
      description
      fields(includeDeprecated: true) {
        name
        description
        args {
          name
          description
          type { ...TypeRef }
        }
        type { ...TypeRef }
      }
      inputFields {
        name
        type { ...TypeRef }
      }
      enumValues(includeDeprecated: true) {
        name
      }
    }
  }
}

fragment TypeRef on __Type {
  kind
  name
  ofType {
    kind
    name
    ofType {
      kind
      name
      ofType {
        kind
        name
      }
    }
  }
}`

type RawTypeRef = {
	kind?: string
	name?: string | null
	ofType?: RawTypeRef | null
}

type GraphqlFieldDoc = {
	name: string
	description?: string
	typeLabel: string
	args: Array<{ name: string; typeLabel: string }>
}

type GraphqlTypeDoc = {
	kind: string
	name: string
	description?: string
	fields: GraphqlFieldDoc[]
}

export type GraphqlSchemaSummary = {
	queryType?: string
	mutationType?: string
	subscriptionType?: string
	types: GraphqlTypeDoc[]
	completionWords: string[]
}

function formatTypeRef(ref?: RawTypeRef | null): string {
	if (!ref) return 'Unknown'
	if (ref.kind === 'NON_NULL') return `${formatTypeRef(ref.ofType)}!`
	if (ref.kind === 'LIST') return `[${formatTypeRef(ref.ofType)}]`
	return ref.name || 'Unknown'
}

export async function fetchGraphqlSchema(params: {
	rawUrl: string
	baseUrl: string
	headers: KeyValueItem[]
	auth: RequestAuth
	variables?: KeyValueItem[]
	settings?: RequestSettings
}): Promise<GraphqlSchemaSummary> {
	const res = await sendHttpRequest({
		method: 'GQL',
		rawUrl: params.rawUrl,
		baseUrl: params.baseUrl,
		params: [],
		headers: params.headers,
		body: {
			type: 'none',
			raw: '',
			formData: [],
			graphql: {
				query: INTROSPECTION_QUERY,
				variables: '{}',
			},
		},
		auth: params.auth,
		variables: params.variables,
		settings: params.settings,
	})

	if (res.status < 200 || res.status >= 300) {
		throw new Error(`Introspection failed (${res.status} ${res.statusText})`)
	}

	const parsed = JSON.parse(res.body) as {
		data?: { __schema?: Record<string, unknown> }
		errors?: Array<{ message?: string }>
	}

	if (parsed.errors?.length) {
		throw new Error(
			parsed.errors
				.map((e) => e.message)
				.filter(Boolean)
				.join('; '),
		)
	}

	const schema = parsed.data?.__schema as
		| {
				queryType?: { name?: string } | null
				mutationType?: { name?: string } | null
				subscriptionType?: { name?: string } | null
				types?: Array<{
					kind?: string
					name?: string
					description?: string
					fields?: Array<{
						name: string
						description?: string
						args?: Array<{ name: string; type?: RawTypeRef }>
						type?: RawTypeRef
					}>
					inputFields?: Array<{ name: string; type?: RawTypeRef }>
					enumValues?: Array<{ name: string }>
				}>
		  }
		| undefined

	if (!schema || !Array.isArray(schema.types)) {
		throw new Error('Server did not return a valid GraphQL __schema')
	}

	const completionSet = new Set<string>([
		'query',
		'mutation',
		'subscription',
		'fragment',
		'on',
	])
	const types: GraphqlTypeDoc[] = []

	for (const rawType of schema.types) {
		if (!rawType.name || rawType.name.startsWith('__')) continue
		completionSet.add(rawType.name)

		const fields: GraphqlFieldDoc[] = []
		if (Array.isArray(rawType.fields)) {
			for (const f of rawType.fields) {
				completionSet.add(f.name)
				fields.push({
					name: f.name,
					description: f.description,
					typeLabel: formatTypeRef(f.type),
					args: (f.args ?? []).map((a) => {
						completionSet.add(a.name)
						return { name: a.name, typeLabel: formatTypeRef(a.type) }
					}),
				})
			}
		} else if (Array.isArray(rawType.inputFields)) {
			for (const f of rawType.inputFields) {
				completionSet.add(f.name)
				fields.push({
					name: f.name,
					typeLabel: formatTypeRef(f.type),
					args: [],
				})
			}
		}

		types.push({
			kind: rawType.kind ?? 'OBJECT',
			name: rawType.name,
			description: rawType.description,
			fields,
		})
	}

	return {
		queryType: schema.queryType?.name ?? undefined,
		mutationType: schema.mutationType?.name ?? undefined,
		subscriptionType: schema.subscriptionType?.name ?? undefined,
		types,
		completionWords: Array.from(completionSet),
	}
}
