import { useState, type FormEvent } from 'react'
import {
	ENVIRONMENT_COLORS,
	useEnvironment,
	type ApiEnvironment,
} from '@/entities/environment'
import { KeyValueEditor } from '@/entities/request'
import { useTranslation } from '@/shared/config'
import type { KeyValueItem } from '@/shared/lib'
import { Button, Modal } from '@/shared/ui'

import cn from 'classnames'
import styles from './EnvironmentModal.module.css'

type Props = {
	isOpen: boolean
	environment?: ApiEnvironment | null
	onClose: () => void
	onCreated?: (environmentId: string) => void
}

function EnvironmentModalContent({
	environment = null,
	onClose,
	onCreated,
}: Omit<Props, 'isOpen'>) {
	const { t } = useTranslation()
	const { createEnvironment, updateEnvironment } = useEnvironment()

	const isEdit = Boolean(environment)
	const isBuiltinNone = environment?.id === 'none'
	const [name, setName] = useState(
		isBuiltinNone
			? t.environments.defaultNoneName
			: (environment?.name ?? ''),
	)
	const [baseUrl, setBaseUrl] = useState(environment?.baseUrl ?? '')
	const [color, setColor] = useState(environment?.color ?? '#22c55e')
	const [variables, setVariables] = useState<KeyValueItem[]>(
		environment?.variables ?? [],
	)

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault()

		if (environment) {
			updateEnvironment({
				...environment,
				name: isBuiltinNone
					? environment.name
					: name.trim() || environment.name,
				baseUrl: isBuiltinNone ? environment.baseUrl : baseUrl.trim(),
				color: isBuiltinNone ? environment.color : color,
				variables,
			})

			onClose()
			return
		}

		const created = createEnvironment({
			name: name.trim() || t.environments.defaultNewName,
			baseUrl: baseUrl.trim(),
			color,
			variables,
		})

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
						autoFocus={!isBuiltinNone}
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
					<div
						className={styles.colors}
						role='radiogroup'
						aria-label={t.environments.colorAria}
					>
						{ENVIRONMENT_COLORS.map((swatch) => (
							<button
								key={swatch}
								type='button'
								role='radio'
								disabled={isBuiltinNone}
								aria-checked={color === swatch}
								className={cn(styles.swatch, {
									[styles.swatchActive]: color === swatch,
								})}
								onClick={() => setColor(swatch)}
								title={swatch}
							>
								<span
									className={styles.swatchDot}
									style={{ backgroundColor: swatch }}
								/>
							</button>
						))}
					</div>
				</div>

				<div className={styles.field}>
					<div className={styles.varsHeader}>
						<span className={styles.label}>{t.environments.varsLabel}</span>
						<span className={styles.varsHint}>
							{t.environments.varsHintPrefix}{' '}
							<code>{'{{key}}'}</code>
						</span>
					</div>
					<KeyValueEditor
						items={variables}
						onChange={setVariables}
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

export function EnvironmentModal({ isOpen, ...rest }: Props) {
	if (!isOpen) return null

	return <EnvironmentModalContent {...rest} />
}
