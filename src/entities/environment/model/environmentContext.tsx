import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
	type ReactNode,
} from 'react'
import { generateId, type KeyValueItem } from '@/shared/lib'
import {
	readStorageJson,
	readStorageString,
	writeStorageJson,
	writeStorageString,
} from '@/shared/config'
import { DEFAULT_ENVIRONMENTS, type ApiEnvironment } from './types'

const STORAGE_ENVIRONMENTS_KEY = 'bat:environments:v1'
const STORAGE_ACTIVE_ENV_KEY = 'bat:active-environment:v1'

export interface CreateEnvironmentInput {
	name: string
	baseUrl: string
	color: string
	variables?: KeyValueItem[]
}

interface EnvironmentContextValue {
	environments: ApiEnvironment[]
	activeEnvironment: ApiEnvironment
	setActiveEnvironmentId: (id: string) => void
	createEnvironment: (input: CreateEnvironmentInput) => ApiEnvironment
	updateEnvironment: (environment: ApiEnvironment) => void
	deleteEnvironment: (id: string) => void
	replaceEnvironments: (next: ApiEnvironment[]) => void
}

const EnvironmentContext = createContext<EnvironmentContextValue | null>(null)

function loadStoredEnvironments(): ApiEnvironment[] {
	return readStorageJson<ApiEnvironment[]>(
		STORAGE_ENVIRONMENTS_KEY,
		DEFAULT_ENVIRONMENTS,
		(parsed) =>
			Array.isArray(parsed) && parsed.length > 0
				? (parsed as ApiEnvironment[])
				: null,
	)
}

function loadStoredActiveId(): string {
	return readStorageString(STORAGE_ACTIVE_ENV_KEY) || 'none'
}

export function EnvironmentProvider({ children }: { children: ReactNode }) {
	const [environments, setEnvironments] = useState<ApiEnvironment[]>(
		loadStoredEnvironments,
	)
	const [activeEnvironmentId, setActiveEnvironmentId] =
		useState<string>(loadStoredActiveId)

	useEffect(() => {
		writeStorageJson(STORAGE_ENVIRONMENTS_KEY, environments)
	}, [environments])

	useEffect(() => {
		writeStorageString(STORAGE_ACTIVE_ENV_KEY, activeEnvironmentId)
	}, [activeEnvironmentId])

	const createEnvironment = useCallback(
		(input: CreateEnvironmentInput): ApiEnvironment => {
			const created: ApiEnvironment = {
				id: generateId('env'),
				name: input.name.trim() || 'New Environment',
				baseUrl: input.baseUrl.trim(),
				color: input.color || '#ffffff',
				variables: input.variables ?? [],
			}
			setEnvironments((prev) => [...prev, created])
			setActiveEnvironmentId(created.id)
			return created
		},
		[],
	)

	const updateEnvironment = useCallback((updated: ApiEnvironment) => {
		setEnvironments((prev) =>
			prev.map((env) => (env.id === updated.id ? updated : env)),
		)
	}, [])

	const deleteEnvironment = useCallback((id: string) => {
		if (id === 'none') return

		setEnvironments((prev) => {
			const next = prev.filter((env) => env.id !== id)

			return next.length > 0 ? next : DEFAULT_ENVIRONMENTS
		})
		setActiveEnvironmentId((curr) => (curr === id ? 'none' : curr))
	}, [])

	const replaceEnvironments = useCallback((next: ApiEnvironment[]) => {
		if (!Array.isArray(next) || next.length === 0) return

		const hasNone = next.some((env) => env.id === 'none')
		const normalized = hasNone ? next : [DEFAULT_ENVIRONMENTS[0], ...next]

		setEnvironments(normalized)
		setActiveEnvironmentId((curr) =>
			normalized.some((env) => env.id === curr) ? curr : normalized[0].id,
		)
	}, [])

	const value = useMemo<EnvironmentContextValue>(() => {
		const activeEnvironment =
			environments.find((env) => env.id === activeEnvironmentId) ??
			environments[0]

		return {
			environments,
			activeEnvironment,
			setActiveEnvironmentId,
			createEnvironment,
			updateEnvironment,
			deleteEnvironment,
			replaceEnvironments,
		}
	}, [
		environments,
		activeEnvironmentId,
		createEnvironment,
		updateEnvironment,
		deleteEnvironment,
		replaceEnvironments,
	])

	return (
		<EnvironmentContext.Provider value={value}>
			{children}
		</EnvironmentContext.Provider>
	)
}

export function useEnvironment(): EnvironmentContextValue {
	const context = useContext(EnvironmentContext)

	if (!context)
		throw new Error('useEnvironment must be used within EnvironmentProvider')

	return context
}
