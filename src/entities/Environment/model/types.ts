import { isKeyValueItem, isRecord, type KeyValueItem } from '@/shared/lib'

export type ApiEnvironment = {
	id: string
	name: string
	baseUrl: string
	color: string
	variables?: KeyValueItem[]
}

type CreateEnvironmentInput = Omit<ApiEnvironment, 'id'>
export function isEnvironment(value: unknown): value is ApiEnvironment {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.name === 'string' &&
		typeof value.color === 'string' &&
		typeof value.baseUrl === 'string' &&
		(value.variables === undefined ||
			(Array.isArray(value.variables) && value.variables.every(isKeyValueItem)))
	)
}
export type EnvironmentState = {
	environments: ApiEnvironment[]
	activeEnvironmentId: string

	setActiveEnvironmentId: (id: string) => void
	createEnvironment: (input: CreateEnvironmentInput) => ApiEnvironment
	updateEnvironment: (environment: ApiEnvironment) => void
	deleteEnvironment: (id: string) => void
	replaceEnvironments: (next: ApiEnvironment[]) => void
}

export type EnvironmentPersistedState = {
	environments: ApiEnvironment[]
	activeEnvironmentId: string
}

export const ENVIRONMENT_COLORS = [
	'#ffffff',
	'#22c55e',
	'#3b82f6',
	'#f59e0b',
	'#a855f7',
	'#ef4444',
	'#14b8a6',
	'#666666',
]

export const DEFAULT_ENVIRONMENTS: ApiEnvironment[] = [
	{
		id: 'none',
		name: 'No Environment',
		baseUrl: '',
		color: '#666666',
		variables: [],
	},
	{
		id: 'local',
		name: 'Local',
		baseUrl: 'http://localhost:3000',
		color: '#22c55e',
		variables: [],
	},
	{
		id: 'staging',
		name: 'Staging',
		baseUrl: 'https://staging.api.example.com',
		color: '#f59e0b',
		variables: [],
	},
	{
		id: 'production',
		name: 'Production',
		baseUrl: 'https://api.example.com',
		color: '#ef4444',
		variables: [],
	},
]
