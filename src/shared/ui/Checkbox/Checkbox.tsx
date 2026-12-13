import {
	type ChangeEvent,
	type InputHTMLAttributes,
	type ReactNode,
	useEffect,
	useRef,
} from 'react'

import cn from 'classnames'
import styles from './Checkbox.module.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'onChange'> & {
	checked?: boolean
	indeterminate?: boolean
	size?: 'sm' | 'md'
	label?: ReactNode
	onChange?: (event: ChangeEvent<HTMLInputElement>) => void
	onCheckedChange?: (checked: boolean) => void
	boxClassName?: string
}

export function Checkbox({
	checked,
	defaultChecked,
	indeterminate = false,
	disabled = false,
	size = 'md',
	label,
	onChange,
	onCheckedChange,
	className,
	boxClassName,
	...rest
}: Props) {
	const inputRef = useRef<HTMLInputElement | null>(null)

	useEffect(() => {
		if (inputRef.current) {
			inputRef.current.indeterminate = indeterminate
		}
	}, [indeterminate])

	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		onChange?.(event)
		onCheckedChange?.(event.target.checked)
	}

	return (
		<label
			className={cn(
				styles.root,
				styles[size],
				{
					[styles.disabled]: disabled,
					[styles.hasLabel]: Boolean(label),
				},
				className,
			)}
		>
			<input
				ref={inputRef}
				type='checkbox'
				className={styles.input}
				checked={checked}
				defaultChecked={defaultChecked}
				disabled={disabled}
				onChange={handleChange}
				{...rest}
			/>
			<span
				className={cn(
					styles.box,
					{
						[styles.checked]: Boolean(checked) && !indeterminate,
						[styles.indeterminate]: indeterminate,
					},
					boxClassName,
				)}
				aria-hidden='true'
			>
				{indeterminate ? (
					<svg aria-hidden='true' className={styles.icon} viewBox='0 0 16 16' fill='none'>
						<line
							x1='3.5'
							y1='8'
							x2='12.5'
							y2='8'
							stroke='currentColor'
							strokeWidth='2.2'
							strokeLinecap='round'
						/>
					</svg>
				) : (
					<svg aria-hidden='true' className={styles.icon} viewBox='0 0 16 16' fill='none'>
						<polyline
							points='3.5 8.2 6.6 11.3 12.5 4.8'
							stroke='currentColor'
							strokeWidth='2.2'
							strokeLinecap='round'
							strokeLinejoin='round'
						/>
					</svg>
				)}
			</span>
			{label && <span className={styles.label}>{label}</span>}
		</label>
	)
}
