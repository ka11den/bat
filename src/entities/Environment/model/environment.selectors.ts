import { useEnvironmentStore } from './environment.store'

export const useEnvironments = () => useEnvironmentStore((state) => state.environments)

export const useActiveEnvironment = () =>
	useEnvironmentStore(
		(state) =>
			state.environments.find((env) => env.id === state.activeEnvironmentId) ??
			state.environments[0],
	)

export const useSetActiveEnvironmentId = () =>
	useEnvironmentStore((state) => state.setActiveEnvironmentId)

export const useCreateEnvironment = () =>
	useEnvironmentStore((state) => state.createEnvironment)

export const useUpdateEnvironment = () =>
	useEnvironmentStore((state) => state.updateEnvironment)

export const useDeleteEnvironment = () =>
	useEnvironmentStore((state) => state.deleteEnvironment)
