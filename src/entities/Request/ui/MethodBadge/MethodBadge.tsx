import type { HttpMethod } from '../../model/types'

import cn from 'classnames'
import styles from '../Method.module.css'

type Props = {
	method: HttpMethod
	className?: string
}

export function MethodBadge({ method, className }: Props) {
	return (
		<span className={cn(styles.badge, styles[method.toLowerCase()], className)}>
			{method}
		</span>
	)
}
