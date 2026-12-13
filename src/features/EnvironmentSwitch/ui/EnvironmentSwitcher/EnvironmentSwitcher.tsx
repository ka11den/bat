import { useMemo, useState } from 'react'
import {
	useActiveEnvironment,
	useEnvironments,
	useSetActiveEnvironmentId,
} from '@/entities/Environment'
import { useTranslation } from '@/shared/config'
import { Icon, Select, type SelectOption } from '@/shared/ui'
import { EnvironmentModal } from '../EnvironmentModal/EnvironmentModal'

import styles from './EnvironmentSwitcher.module.css'

export function EnvironmentSwitcher() {
	const { t } = useTranslation()

	const environments = useEnvironments()
	const activeEnvironment = useActiveEnvironment()
	const setActiveEnvironmentId = useSetActiveEnvironmentId()

	const [isCreateOpen, setIsCreateOpen] = useState(false)

	const options = useMemo<SelectOption[]>(
		() =>
			environments.map((env) => ({
				value: env.id,
				label: env.id === 'none' ? t.environments.defaultNoneName : env.name,
				color: env.color,
				description: env.baseUrl || undefined,
			})),
		[environments, t.environments.defaultNoneName],
	)

	return (
		<div className={styles.wrap}>
			<Select
				value={activeEnvironment.id}
				options={options}
				onChange={setActiveEnvironmentId}
				size='sm'
				variant='surface'
				align='right'
				minMenuWidth={210}
				className={styles.root}
				triggerClassName={styles.trigger}
				aria-label={t.header.selectEnvironment}
				title={t.header.activeEnvironment}
			/>

			<button
				type='button'
				className={styles.addBtn}
				onClick={() => setIsCreateOpen(true)}
				title={t.header.createEnvironment}
				aria-label={t.header.createEnvironment}
			>
				<Icon name='plus' size={14} />
			</button>

			{isCreateOpen && <EnvironmentModal onClose={() => setIsCreateOpen(false)} />}
		</div>
	)
}
