import type { KeyValueItem } from '@/shared/lib'

export interface ApiEnvironment {
	id: string
	name: string
	baseUrl: string
	color: string
	variables?: KeyValueItem[]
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
