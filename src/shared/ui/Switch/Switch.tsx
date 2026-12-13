import cn from 'classnames'
import styles from './Switch.module.css'

type Props = {
	checked: boolean
	onChange: (checked: boolean) => void
	disabled?: boolean
	className?: string
	'aria-label'?: string
}

export function Switch({
	checked,
	onChange,
	disabled = false,
	className,
	'aria-label': ariaLabel,
}: Props) {
	return (
		<label
			className={cn(styles.switch, className, {
				[styles.disabled]: disabled,
			})}
		>
			<input
				type='checkbox'
				checked={checked}
				onChange={(e) => onChange(e.target.checked)}
				disabled={disabled}
				aria-label={ariaLabel}
			/>
			<span className={styles.slider} />
		</label>
	)
}
