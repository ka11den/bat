import type { HttpMethod } from '../../model/types'

import cn from 'classnames'
import styles from './MethodBadge.module.css'

export interface MethodBadgeProps {
	method: HttpMethod
	className?: string
}

export function MethodBadge({ method, className }: MethodBadgeProps) {
	return (
		<span className={cn(styles.badge, styles[method.toLowerCase()], className)}>
			{method}
		</span>
	)
}
