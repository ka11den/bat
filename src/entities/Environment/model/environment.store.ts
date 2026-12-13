import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { readStorageJson, readStorageString, storage } from '@/shared/config'
import { generateId, isRecord } from '@/shared/lib'
import {
	type ApiEnvironment,
	DEFAULT_ENVIRONMENTS,
	type EnvironmentPersistedState,
	type EnvironmentState,
	isEnvironment,
} from './types'

const STORAGE_ENVIRONMENTS_KEY = 'bat:environments:v1'
const STORAGE_ACTIVE_ENV_KEY = 'bat:active-environment:v1'

export const useEnvironmentStore = create<EnvironmentState>()(
	persist(
		(set) => ({
			environments: readStorageJson<ApiEnvironment[]>(
				STORAGE_ENVIRONMENTS_KEY,
				DEFAULT_ENVIRONMENTS,
				(parsed) =>
					Array.isArray(parsed) && parsed.length > 0 && parsed.every(isEnvironment)
						? parsed
						: null,
			),

			activeEnvironmentId: readStorageString(STORAGE_ACTIVE_ENV_KEY) || 'none',

			setActiveEnvironmentId: (id) => set({ activeEnvironmentId: id }),

			createEnvironment: (input) => {
				const created: ApiEnvironment = {
					id: generateId('env'),
					name: input.name.trim() || 'New Environment',
					baseUrl: input.baseUrl.trim(),
					color: input.color || '#ffffff',
					variables: input.variables ?? [],
				}

				set((state) => ({
					environments: [...state.environments, created],
					activeEnvironmentId: created.id,
				}))

				return created
			},

			updateEnvironment: (updated) => {
				set((state) => ({
					environments: state.environments.map((env) =>
						env.id === updated.id ? updated : env,
					),
				}))
			},

			deleteEnvironment: (id) => {
				if (id === 'none') return

				set((state) => {
					const next = state.environments.filter((env) => env.id !== id)

					return {
						environments: next.length > 0 ? next : DEFAULT_ENVIRONMENTS,
						activeEnvironmentId:
							state.activeEnvironmentId === id ? 'none' : state.activeEnvironmentId,
					}
				})
			},

			replaceEnvironments: (next) => {
				if (!Array.isArray(next) || next.length === 0) return

				const hasNone = next.some((env) => env.id === 'none')
				const normalized = hasNone ? next : [DEFAULT_ENVIRONMENTS[0], ...next]

				set((state) => ({
					environments: normalized,
					activeEnvironmentId: normalized.some(
						(env) => env.id === state.activeEnvironmentId,
					)
						? state.activeEnvironmentId
						: normalized[0].id,
				}))
			},
		}),
		{
			name: 'bat:environment-store:v1',
			storage: createJSONStorage(() => storage),
			merge: (raw, current) => {
				if (
					!isRecord(raw) ||
					!Array.isArray(raw.environments) ||
					!raw.environments.length ||
					!raw.environments.every(isEnvironment)
				)
					return current
				const environments = raw.environments.some((env) => env.id === 'none')
					? raw.environments
					: [DEFAULT_ENVIRONMENTS[0], ...raw.environments]
				const activeEnvironmentId =
					environments.find((env) => env.id === raw.activeEnvironmentId)?.id ?? 'none'
				return { ...current, environments, activeEnvironmentId }
			},
			onRehydrateStorage: () => (_state, error) => {
				if (error) console.warn('[environments] Invalid state', error)
			},
			partialize: (state): EnvironmentPersistedState => ({
				environments: state.environments,
				activeEnvironmentId: state.activeEnvironmentId,
			}),
		},
	),
)
