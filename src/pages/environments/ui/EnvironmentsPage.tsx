import { useState } from 'react'
import { useEnvironment, type ApiEnvironment } from '@/entities/environment'
import { EnvironmentModal } from '@/features/environment-switch'
import { useTranslation } from '@/shared/config'
import { Button, Icon } from '@/shared/ui'

import cn from 'classnames'
import styles from './EnvironmentsPage.module.css'

export function EnvironmentsPage() {
	const { t } = useTranslation()
	const { environments, activeEnvironment, deleteEnvironment } =
		useEnvironment()

	const [modalState, setModalState] = useState<{
		isOpen: boolean
		environment: ApiEnvironment | null
	}>({ isOpen: false, environment: null })

	return (
		<section className={styles.page}>
			<div className={styles.header}>
				<div>
					<h1 className={styles.title}>{t.environments.title}</h1>
					<p className={styles.subtitle}>
						{t.environments.subtitlePrefix} <code>{'{{token}}'}</code>
						{t.environments.subtitleSuffix}
					</p>
				</div>
				<Button
					variant='primary'
					size='sm'
					leftIcon={<Icon name='plus' size={14} />}
					onClick={() => setModalState({ isOpen: true, environment: null })}
				>
					{t.environments.createBtn}
				</Button>
			</div>

			<div className={styles.cards}>
				{environments.map((env) => {
					const isActive = env.id === activeEnvironment.id
					const displayName =
						env.id === 'none' ? t.environments.defaultNoneName : env.name

					return (
						<div
							key={env.id}
							className={cn(styles.card, {
								[styles.cardActive]: isActive,
							})}
						>
							<button
								type='button'
								className={styles.cardMain}
								onClick={() =>
									setModalState({ isOpen: true, environment: env })
								}
							>
								<div className={styles.cardLeft}>
									<span
										className={styles.dot}
										style={{ backgroundColor: env.color }}
									/>
									<div className={styles.cardText}>
										<span className={styles.envName}>{displayName}</span>
										<span className={styles.envUrl}>
											{env.baseUrl || t.environments.noBaseUrl}
										</span>
									</div>
								</div>
							</button>

							{env.id !== 'none' && (
								<button
									type='button'
									className={styles.deleteBtn}
									onClick={() => deleteEnvironment(env.id)}
									title={t.environments.deleteTitle}
									aria-label={`${t.environments.deleteTitle} ${displayName}`}
								>
									<Icon name='trash' size={14} />
								</button>
							)}
						</div>
					)
				})}
			</div>

			<EnvironmentModal
				isOpen={modalState.isOpen}
				environment={modalState.environment}
				onClose={() => setModalState({ isOpen: false, environment: null })}
			/>
		</section>
	)
}
