import { type SubmitEvent, useState } from 'react'
import {
	type ApiEnvironment,
	ENVIRONMENT_COLORS,
	useCreateEnvironment,
	useUpdateEnvironment,
} from '@/entities/Environment'
import { KeyValueEditor } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { type KeyValueItem, notify } from '@/shared/lib'
import { Button, Icon, Modal } from '@/shared/ui'

import cn from 'classnames'
import styles from './EnvironmentModal.module.css'

type Props = {
	environment?: ApiEnvironment | null
	onClose: () => void
	onCreated?: (environmentId: string) => void
}

export function EnvironmentModal({ environment = null, onClose, onCreated }: Props) {
	const { t } = useTranslation()
	const createEnvironment = useCreateEnvironment()
	const updateEnvironment = useUpdateEnvironment()

	const isEdit = Boolean(environment)
	const isBuiltinNone = environment?.id === 'none'
	const [name, setName] = useState(
		isBuiltinNone ? t.environments.defaultNoneName : (environment?.name ?? ''),
	)
	const [baseUrl, setBaseUrl] = useState(environment?.baseUrl ?? '')
	const [color, setColor] = useState(environment?.color ?? '#22c55e')
	const [variables, setVariables] = useState<KeyValueItem[]>(environment?.variables ?? [])

	const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault()

		if (environment) {
			const nextName = isBuiltinNone ? environment.name : name.trim() || environment.name
			updateEnvironment({
				...environment,
				name: nextName,
				baseUrl: isBuiltinNone ? environment.baseUrl : baseUrl.trim(),
				color: isBuiltinNone ? environment.color : color,
				variables,
			})
			notify.success(t.toast.environmentSaved, { description: nextName })

			onClose()
			return
		}

		const created = createEnvironment({
			name: name.trim() || t.environments.defaultNewName,
			baseUrl: baseUrl.trim(),
			color,
			variables,
		})
		notify.success(t.toast.environmentCreated, { description: created.name })

		onCreated?.(created.id)
		onClose()
	}

	return (
		<Modal
			isOpen
			size='md'
			title={
				isEdit
					? `${t.environments.modalEditTitle} ${isBuiltinNone ? t.environments.defaultNoneName : environment?.name}`
					: t.environments.modalCreateTitle
			}
			onClose={onClose}
		>
			<form className={styles.form} onSubmit={handleSubmit}>
				<label className={styles.field}>
					<span className={styles.label}>{t.environments.nameLabel}</span>
					<input
						type='text'
						className={styles.input}
						value={name}
						disabled={isBuiltinNone}
						onChange={(e) => setName(e.target.value)}
						placeholder={t.environments.namePlaceholder}
						data-initial-focus={!isBuiltinNone}
					/>
				</label>

				<label className={styles.field}>
					<span className={styles.label}>{t.environments.baseUrlLabel}</span>
					<input
						type='text'
						className={styles.inputMono}
						value={baseUrl}
						disabled={isBuiltinNone}
						onChange={(e) => setBaseUrl(e.target.value)}
						placeholder='https://api.example.com'
					/>
				</label>

				<div className={styles.field}>
					<span className={styles.label}>{t.environments.colorLabel}</span>
					<fieldset className={styles.colors} aria-label={t.environments.colorAria}>
						{ENVIRONMENT_COLORS.map((swatch) => (
							<button
								key={swatch}
								type='button'
								disabled={isBuiltinNone}
								aria-pressed={color === swatch}
								className={cn(styles.swatch, {
									[styles.swatchActive]: color === swatch,
								})}
								onClick={() => setColor(swatch)}
								title={swatch}
							>
								<Icon name='dot' className={styles.swatchDot} fill={swatch} />
							</button>
						))}
					</fieldset>
				</div>

				<div className={styles.field}>
					<div className={styles.varsHeader}>
						<span className={styles.label}>{t.environments.varsLabel}</span>
						<span className={styles.varsHint}>
							{t.environments.varsHintPrefix} <code>{'{{key}}'}</code>
						</span>
					</div>
					<KeyValueEditor
						items={variables}
						onChange={setVariables}
						allowSecret
						keyPlaceholder={t.environments.varKeyPlaceholder}
						valuePlaceholder={t.environments.varValuePlaceholder}
						addLabel={t.environments.varAddBtn}
						emptyText={t.environments.varEmpty}
					/>
				</div>

				<div className={styles.actions}>
					<Button variant='ghost' size='md' onClick={onClose}>
						{t.common.cancel}
					</Button>
					<Button type='submit' variant='primary' size='md'>
						{isEdit ? t.common.save : t.common.create}
					</Button>
				</div>
			</form>
		</Modal>
	)
}
