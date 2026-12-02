import type { ReactNode } from 'react'

import cn from 'classnames'
import styles from './Badge.module.css'

type Props = {
	children: ReactNode
	className?: string
}

export function Badge({ children, className }: Props) {
	return <span className={cn(styles.badge, className)}>{children}</span>
}
