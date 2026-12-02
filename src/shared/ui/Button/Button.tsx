import type { ButtonHTMLAttributes, ReactNode } from 'react'

import cn from 'classnames'
import styles from './Button.module.css'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: 'primary' | 'ghost' | 'outline'
	size?: 'sm' | 'md'
	fullWidth?: boolean
	leftIcon?: ReactNode
}

export function Button({
	variant = 'ghost',
	size = 'md',
	fullWidth = false,
	leftIcon,
	children,
	className,
	type = 'button',
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={cn(
				styles.button,
				styles[variant],
				styles[size],
				{ [styles.fullWidth]: fullWidth },
				className,
			)}
			{...rest}
		>
			{leftIcon && <span className={styles.icon}>{leftIcon}</span>}
			{children && <span className={styles.label}>{children}</span>}
		</button>
	)
}
