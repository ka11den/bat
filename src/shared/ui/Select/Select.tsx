import {
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from '@/shared/config'
import { Icon } from '../Icon/Icon'

import cn from 'classnames'
import styles from './Select.module.css'

export interface SelectOption<T extends string = string> {
	value: T
	label: string
	disabled?: boolean
	color?: string
	leading?: ReactNode
	description?: string
	indent?: number
}

export interface SelectProps<T extends string = string> {
	value: T
	options: ReadonlyArray<SelectOption<T>>
	onChange: (value: T) => void
	placeholder?: string
	disabled?: boolean
	size?: 'sm' | 'md'
	variant?: 'default' | 'surface' | 'embedded'
	fullWidth?: boolean
	showCheck?: boolean
	matchTriggerWidth?: boolean
	minMenuWidth?: number
	align?: 'left' | 'right' | 'auto'
	leading?: ReactNode
	renderValue?: (option: SelectOption<T> | undefined) => ReactNode
	renderOption?: (option: SelectOption<T>, isSelected: boolean) => ReactNode
	id?: string
	className?: string
	triggerClassName?: string
	menuClassName?: string
	'aria-label'?: string
	'aria-labelledby'?: string
	title?: string
}

interface MenuPosition {
	top?: number
	bottom?: number
	left: number
	minWidth: number
	maxWidth: number
	maxHeight: number
	placement: 'bottom' | 'top'
}

const VIEWPORT_PADDING = 8
const MENU_GAP = 4
const MAX_MENU_HEIGHT = 260

export function Select<T extends string = string>({
	value,
	options,
	onChange,
	placeholder,
	disabled = false,
	size = 'md',
	variant = 'default',
	fullWidth = false,
	showCheck = true,
	matchTriggerWidth = false,
	minMenuWidth,
	align = 'auto',
	leading,
	renderValue,
	renderOption,
	id,
	className,
	triggerClassName,
	menuClassName,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	title,
}: SelectProps<T>) {
	const { t } = useTranslation()
	const resolvedPlaceholder = placeholder ?? t.common.selectPlaceholder
	const generatedId = useId()
	const listboxId = `${generatedId}-listbox`

	const triggerRef = useRef<HTMLButtonElement | null>(null)
	const menuRef = useRef<HTMLDivElement | null>(null)
	const optionRefs = useRef<Array<HTMLButtonElement | null>>([])

	const [isOpen, setIsOpen] = useState(false)
	const [highlightedIndex, setHighlightedIndex] = useState(-1)
	const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null)

	const selectedIndex = useMemo(
		() => options.findIndex((option) => option.value === value),
		[options, value],
	)
	const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined

	const findNextEnabledIndex = useCallback(
		(startIndex: number, direction: 1 | -1) => {
			if (options.length === 0) return -1
			for (let step = 1; step <= options.length; step++) {
				const nextIndex =
					(startIndex + direction * step + options.length) % options.length
				if (!options[nextIndex]?.disabled) {
					return nextIndex
				}
			}
			return -1
		},
		[options],
	)

	const findEdgeEnabledIndex = useCallback(
		(fromEnd: boolean) => {
			if (options.length === 0) return -1
			if (!fromEnd) {
				return options.findIndex((option) => !option.disabled)
			}
			for (let i = options.length - 1; i >= 0; i--) {
				if (!options[i]?.disabled) return i
			}
			return -1
		},
		[options],
	)

	const updateMenuPosition = useCallback(() => {
		const trigger = triggerRef.current
		if (!trigger) return

		const rect = trigger.getBoundingClientRect()
		const viewportWidth = window.innerWidth
		const viewportHeight = window.innerHeight

		const spaceBelow =
			viewportHeight - rect.bottom - VIEWPORT_PADDING - MENU_GAP
		const spaceAbove = rect.top - VIEWPORT_PADDING - MENU_GAP
		const estimatedHeight = Math.min(MAX_MENU_HEIGHT, options.length * 34 + 10)

		const placement: 'bottom' | 'top' =
			spaceBelow < estimatedHeight && spaceAbove > spaceBelow ? 'top' : 'bottom'

		const availableVertical = placement === 'bottom' ? spaceBelow : spaceAbove
		const maxHeight = Math.max(
			110,
			Math.min(MAX_MENU_HEIGHT, availableVertical),
		)

		const desiredMinWidth = matchTriggerWidth
			? rect.width
			: Math.max(rect.width, minMenuWidth ?? 0)
		const maxAllowedWidth = Math.max(
			rect.width,
			viewportWidth - VIEWPORT_PADDING * 2,
		)
		const minWidth = Math.min(desiredMinWidth, maxAllowedWidth)
		const maxWidth = matchTriggerWidth
			? rect.width
			: Math.min(320, maxAllowedWidth)
		const measuredWidth =
			menuRef.current?.getBoundingClientRect().width ?? minWidth
		const effectiveWidth = Math.max(minWidth, Math.min(measuredWidth, maxWidth))

		let left = align === 'right' ? rect.right - effectiveWidth : rect.left
		if (left + effectiveWidth > viewportWidth - VIEWPORT_PADDING) {
			left = viewportWidth - VIEWPORT_PADDING - effectiveWidth
		}
		left = Math.max(VIEWPORT_PADDING, left)

		setMenuPosition({
			top: placement === 'bottom' ? rect.bottom + MENU_GAP : undefined,
			bottom:
				placement === 'top' ? viewportHeight - rect.top + MENU_GAP : undefined,
			left,
			minWidth,
			maxWidth,
			maxHeight,
			placement,
		})
	}, [align, matchTriggerWidth, minMenuWidth, options.length])

	const openMenu = useCallback(
		(initialHighlight?: number) => {
			if (disabled || options.length === 0) return
			updateMenuPosition()
			const targetIndex =
				initialHighlight ??
				(selectedIndex >= 0 && !options[selectedIndex]?.disabled
					? selectedIndex
					: findEdgeEnabledIndex(false))
			setHighlightedIndex(targetIndex)
			setIsOpen(true)
		},
		[
			disabled,
			findEdgeEnabledIndex,
			options,
			selectedIndex,
			updateMenuPosition,
		],
	)

	const closeMenu = useCallback((restoreFocus = false) => {
		setIsOpen(false)
		setHighlightedIndex(-1)
		if (restoreFocus) {
			requestAnimationFrame(() => {
				triggerRef.current?.focus()
			})
		}
	}, [])

	const selectOption = useCallback(
		(option: SelectOption<T>) => {
			if (option.disabled) return
			onChange(option.value)
			closeMenu(true)
		},
		[closeMenu, onChange],
	)

	useLayoutEffect(() => {
		if (!isOpen) return
		updateMenuPosition()
	}, [isOpen, updateMenuPosition])

	useEffect(() => {
		if (!isOpen) return

		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null
			if (!target) return
			if (triggerRef.current?.contains(target)) return
			if (menuRef.current?.contains(target)) return
			closeMenu(false)
		}

		const handleKeyDownCapture = (event: globalThis.KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault()
				event.stopPropagation()
				closeMenu(true)
			}
		}

		const handleViewportChange = (event: Event) => {
			if (
				event.type === 'scroll' &&
				menuRef.current &&
				event.target instanceof Node &&
				menuRef.current.contains(event.target)
			) {
				return
			}
			updateMenuPosition()
		}

		document.addEventListener('pointerdown', handlePointerDown)
		window.addEventListener('keydown', handleKeyDownCapture, true)
		window.addEventListener('resize', handleViewportChange)
		window.addEventListener('scroll', handleViewportChange, true)

		return () => {
			document.removeEventListener('pointerdown', handlePointerDown)
			window.removeEventListener('keydown', handleKeyDownCapture, true)
			window.removeEventListener('resize', handleViewportChange)
			window.removeEventListener('scroll', handleViewportChange, true)
		}
	}, [closeMenu, isOpen, updateMenuPosition])

	useEffect(() => {
		if (!isOpen || highlightedIndex < 0) return
		optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' })
	}, [highlightedIndex, isOpen])

	const handleTriggerClick = (event: MouseEvent<HTMLButtonElement>) => {
		event.preventDefault()
		if (disabled) return
		if (isOpen) {
			closeMenu(false)
		} else {
			openMenu()
		}
	}

	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		if (disabled) return

		switch (event.key) {
			case 'ArrowDown': {
				event.preventDefault()
				if (!isOpen) {
					openMenu(
						selectedIndex >= 0
							? findNextEnabledIndex(selectedIndex, 1)
							: findEdgeEnabledIndex(false),
					)
				} else {
					setHighlightedIndex((prev) =>
						findNextEnabledIndex(prev < 0 ? selectedIndex : prev, 1),
					)
				}
				break
			}
			case 'ArrowUp': {
				event.preventDefault()
				if (!isOpen) {
					openMenu(
						selectedIndex >= 0
							? findNextEnabledIndex(selectedIndex, -1)
							: findEdgeEnabledIndex(true),
					)
				} else {
					setHighlightedIndex((prev) =>
						findNextEnabledIndex(prev < 0 ? selectedIndex : prev, -1),
					)
				}
				break
			}
			case 'Home': {
				if (!isOpen) return
				event.preventDefault()
				setHighlightedIndex(findEdgeEnabledIndex(false))
				break
			}
			case 'End': {
				if (!isOpen) return
				event.preventDefault()
				setHighlightedIndex(findEdgeEnabledIndex(true))
				break
			}
			case 'Enter':
			case ' ': {
				event.preventDefault()
				if (!isOpen) {
					openMenu()
				} else if (highlightedIndex >= 0 && options[highlightedIndex]) {
					selectOption(options[highlightedIndex])
				} else {
					closeMenu(false)
				}
				break
			}
			case 'Tab': {
				if (isOpen) {
					closeMenu(false)
				}
				break
			}
			default: {
				if (
					event.key.length === 1 &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					const query = event.key.toLowerCase()
					const start = highlightedIndex >= 0 ? highlightedIndex : selectedIndex
					for (let step = 1; step <= options.length; step++) {
						const idx = (start + step + options.length) % options.length
						const opt = options[idx]
						if (
							opt &&
							!opt.disabled &&
							opt.label.toLowerCase().startsWith(query)
						) {
							if (!isOpen) {
								onChange(opt.value)
							} else {
								setHighlightedIndex(idx)
							}
							break
						}
					}
				}
			}
		}
	}

	const triggerLeading =
		leading ??
		selectedOption?.leading ??
		(selectedOption?.color ? (
			<span
				className={styles.dot}
				style={{ backgroundColor: selectedOption.color }}
				aria-hidden='true'
			/>
		) : null)

	return (
		<div
			className={cn(
				styles.root,
				{ [styles.fullWidth]: fullWidth },
				className,
			)}
		>
			<button
				ref={triggerRef}
				id={id}
				type='button'
				role='combobox'
				aria-expanded={isOpen}
				aria-haspopup='listbox'
				aria-controls={isOpen ? listboxId : undefined}
				aria-activedescendant={
					isOpen && highlightedIndex >= 0
						? `${listboxId}-opt-${highlightedIndex}`
						: undefined
				}
				aria-label={ariaLabel}
				aria-labelledby={ariaLabelledBy}
				title={title}
				disabled={disabled}
				className={cn(
					styles.trigger,
					styles[size],
					styles[`variant_${variant}`],
					{
						[styles.open]: isOpen,
						[styles.disabled]: disabled,
						[styles.placeholder]: !selectedOption,
					},
					triggerClassName,
				)}
				onClick={handleTriggerClick}
				onKeyDown={handleKeyDown}
			>
				{renderValue ? (
					<span className={styles.valueSlot}>
						{renderValue(selectedOption)}
					</span>
				) : (
					<span className={styles.valueWrap}>
						{triggerLeading && (
							<span className={styles.leading}>{triggerLeading}</span>
						)}
						<span className={styles.valueText}>
							{selectedOption ? selectedOption.label : resolvedPlaceholder}
						</span>
					</span>
				)}
				<Icon
					name='chevronDown'
					size={14}
					className={cn(styles.chevron, {
						[styles.chevronOpen]: isOpen,
					})}
				/>
			</button>

			{isOpen &&
				menuPosition &&
				createPortal(
					<div
						ref={menuRef}
						id={listboxId}
						role='listbox'
						aria-label={ariaLabel}
						className={cn(
							styles.menu,
							menuPosition.placement === 'top'
								? styles.menuTop
								: styles.menuBottom,
							menuClassName,
						)}
						style={{
							top: menuPosition.top,
							bottom: menuPosition.bottom,
							left: menuPosition.left,
							minWidth: menuPosition.minWidth,
							maxWidth: menuPosition.maxWidth,
							maxHeight: menuPosition.maxHeight,
						}}
						onClick={(event) => event.stopPropagation()}
						onMouseDown={(event) => event.preventDefault()}
					>
						{options.map((option, index) => {
							const isSelected = option.value === value
							const isHighlighted = index === highlightedIndex
							const indent = option.indent ?? 0
							const optionLeading =
								option.leading ??
								(option.color ? (
									<span
										className={styles.dot}
										style={{ backgroundColor: option.color }}
										aria-hidden='true'
									/>
								) : null)

							return (
								<button
									key={option.value}
									ref={(el) => {
										optionRefs.current[index] = el
									}}
									id={`${listboxId}-opt-${index}`}
									type='button'
									role='option'
									aria-selected={isSelected}
									disabled={option.disabled}
									className={cn(styles.option, {
										[styles.optionSelected]: isSelected,
										[styles.optionHighlighted]: isHighlighted,
										[styles.optionDisabled]: option.disabled,
									})}
									style={
										indent > 0
											? { paddingLeft: `${10 + indent * 14}px` }
											: undefined
									}
									onMouseEnter={() => {
										if (!option.disabled) {
											setHighlightedIndex(index)
										}
									}}
									onClick={() => selectOption(option)}
								>
									{renderOption ? (
										renderOption(option, isSelected)
									) : (
										<span className={styles.optionContent}>
											{indent > 0 && (
												<span
													className={styles.indentBranch}
													aria-hidden='true'
												>
													↳
												</span>
											)}
											{optionLeading && (
												<span className={styles.leading}>{optionLeading}</span>
											)}
											<span className={styles.optionLabels}>
												<span className={styles.optionLabel}>
													{option.label}
												</span>
												{option.description && (
													<span className={styles.optionDescription}>
														{option.description}
													</span>
												)}
											</span>
										</span>
									)}
									{showCheck && (
										<span
											className={cn(styles.checkSlot, {
												[styles.checkVisible]: isSelected,
											})}
											aria-hidden='true'
										>
											<Icon name='check' size={13} />
										</span>
									)}
								</button>
							)
						})}
					</div>,
					document.body,
				)}
		</div>
	)
}
