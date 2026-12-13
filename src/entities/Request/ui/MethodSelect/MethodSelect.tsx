import { Select } from '@/shared/ui'
import { HTTP_METHODS, type HttpMethod } from '../../model/http'

import cn from 'classnames'
import styles from '../Method.module.css'

type Props = {
	value: HttpMethod
	onChange: (method: HttpMethod) => void
	className?: string
	embedded?: boolean
	'aria-label': string
}

const METHOD_OPTIONS = HTTP_METHODS.map((method) => ({ value: method, label: method }))

export function MethodSelect({
	value,
	onChange,
	className,
	embedded = false,
	'aria-label': label,
}: Props) {
	return (
		<Select
			value={value}
			options={METHOD_OPTIONS}
			onChange={onChange}
			variant={embedded ? 'embedded' : 'surface'}
			size={embedded ? 'sm' : 'md'}
			minMenuWidth={132}
			className={className}
			triggerClassName={cn(styles.method, styles[value.toLowerCase()], {
				[styles.embedded]: embedded,
			})}
			renderOption={(option) => (
				<span className={cn(styles.method, styles[option.value.toLowerCase()])}>
					{option.label}
				</span>
			)}
			aria-label={label}
		/>
	)
}
