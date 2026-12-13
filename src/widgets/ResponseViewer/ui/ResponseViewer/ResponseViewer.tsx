import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react'
import type { HttpResponseData } from '@/entities/Request'
import { saveFile } from '@/shared/api'
import { useHotkey, useTranslation } from '@/shared/config'
import { formatBytes, formatHotkeyParts, matchesHotkey, notify } from '@/shared/lib'
import {
	Button,
	Icon,
	JsonCodeEditor,
	Modal,
	Select,
	type SelectOption,
} from '@/shared/ui'
import {
	detectResponseFormat,
	formatResponseBody,
	getStatusTone,
	guessExtensionFromContentType,
	RESPONSE_FORMAT_OPTIONS,
	type ResponseBodyFormat,
	type ResponseViewMode,
} from '../../lib/responseFormat'

import cn from 'classnames'
import styles from './ResponseViewer.module.css'

type Props = {
	response: HttpResponseData | null
	error: string | null
	isLoading: boolean
	allowFullscreen?: boolean
	fullscreenTitle?: string
}

type ResponseTab = 'body' | 'headers'

const BASE_VIEW_MODE_OPTIONS: ReadonlyArray<SelectOption<ResponseViewMode>> = [
	{ value: 'pretty', label: 'Pretty' },
	{ value: 'raw', label: 'Raw' },
]

const HTML_VIEW_MODE_OPTIONS: ReadonlyArray<SelectOption<ResponseViewMode>> = [
	{ value: 'pretty', label: 'Pretty' },
	{ value: 'raw', label: 'Raw' },
	{ value: 'preview', label: 'Preview' },
]

export const ResponseViewer = memo(function ResponseViewer({
	response,
	error,
	isLoading,
	allowFullscreen = true,
	fullscreenTitle,
}: Props) {
	const { t, language } = useTranslation()
	const searchHotkey = useHotkey('searchResponse')
	const sendHotkey = useHotkey('sendRequest')
	const sendHotkeyParts = useMemo(() => formatHotkeyParts(sendHotkey), [sendHotkey])
	const [activeTab, setActiveTab] = useState<ResponseTab>('body')
	const [viewMode, setViewMode] = useState<ResponseViewMode>('pretty')
	const [manualFormat, setManualFormat] = useState<{
		target: HttpResponseData | null
		format: ResponseBodyFormat
	} | null>(null)
	const [copied, setCopied] = useState(false)
	const [isFullscreenOpen, setIsFullscreenOpen] = useState(false)
	const [showSearch, setShowSearch] = useState(false)
	const [searchTerm, setSearchTerm] = useState('')
	const [activeSearchIndex, setActiveSearchIndex] = useState(0)
	const cardRef = useRef<HTMLElement | null>(null)
	const fullscreenBodyRef = useRef<HTMLDivElement | null>(null)
	const searchInputRef = useRef<HTMLInputElement | null>(null)

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!response) return

			if (matchesHotkey(event, searchHotkey)) {
				const dialogs = document.querySelectorAll('[role="dialog"]')

				if (dialogs.length > 0) {
					const topDialog = dialogs[dialogs.length - 1]
					const activeContainer = isFullscreenOpen
						? fullscreenBodyRef.current
						: cardRef.current

					if (!activeContainer || !topDialog.contains(activeContainer)) return
				}

				event.preventDefault()
				event.stopPropagation()

				setActiveTab('body')
				setShowSearch(true)
				window.requestAnimationFrame(() => {
					searchInputRef.current?.focus()
					searchInputRef.current?.select()
				})
			}
		}

		window.addEventListener('keydown', onKeyDown, true)

		return () => window.removeEventListener('keydown', onKeyDown, true)
	}, [isFullscreenOpen, response, searchHotkey])

	const detectedFormat = useMemo(
		() => (response ? detectResponseFormat(response.contentType, response.body) : 'text'),
		[response],
	)

	const activeFormat: ResponseBodyFormat =
		manualFormat && manualFormat.target === response
			? manualFormat.format
			: detectedFormat

	const canPreview = activeFormat === 'html'
	const effectiveViewMode: ResponseViewMode =
		viewMode === 'preview' && !canPreview ? 'pretty' : viewMode

	const viewModeOptions = canPreview ? HTML_VIEW_MODE_OPTIONS : BASE_VIEW_MODE_OPTIONS

	const formattedResult = useMemo(
		() => formatResponseBody(response?.body ?? '', activeFormat, effectiveViewMode),
		[response?.body, activeFormat, effectiveViewMode],
	)

	const displayedBody = formattedResult.text

	const searchMatchCount = useMemo(() => {
		const q = searchTerm.trim().toLowerCase()

		if (!q || !displayedBody) return 0

		const haystack = displayedBody.toLowerCase()
		let count = 0
		let pos = 0

		while (pos <= haystack.length) {
			const idx = haystack.indexOf(q, pos)

			if (idx < 0) break

			count += 1
			pos = idx + q.length
		}

		return count
	}, [displayedBody, searchTerm])

	const headerRows = useMemo(() => {
		const seen = new Map<string, number>()

		return (
			response?.headers.map((header) => {
				const occurrence = seen.get(header.key) ?? 0
				seen.set(header.key, occurrence + 1)
				return { header, id: `${header.key}:${occurrence}` }
			}) ?? []
		)
	}, [response?.headers])

	const handleCopy = async () => {
		if (!response?.body) return

		try {
			await navigator.clipboard.writeText(displayedBody)

			setCopied(true)
			notify.success(t.toast.copied)
			window.setTimeout(() => setCopied(false), 1600)
		} catch (err) {
			notify.error(err)
		}
	}

	const handleDownloadResponse = async () => {
		if (!response) return

		const ext = guessExtensionFromContentType(response.contentType)
		const defaultName = `response.${ext}`

		try {
			const saved = await saveFile(
				defaultName,
				response.body,
				response.contentType,
				response.isBinary ? (response.bodyBase64 ?? undefined) : undefined,
			)

			if (saved) notify.success(t.toast.savedToFile)
		} catch (err) {
			notify.error(err)
		}
	}

	if (isLoading) {
		return (
			<section className={styles.card}>
				<div className={styles.stateBox}>
					<div className={styles.spinner} aria-hidden='true' />
					<div className={styles.loadingTitle}>{t.responseViewer.executing}</div>
				</div>
			</section>
		)
	}

	if (error) {
		return (
			<section className={styles.card}>
				<div className={styles.headerBarError}>
					<span className={`${styles.statusBadge} ${styles.serverError}`}>
						{t.responseViewer.errorBadge}
					</span>
				</div>
				<div className={styles.errorBody}>
					<Icon name='alertCircle' size={16} className={styles.errorIcon} />
					<span>{error}</span>
				</div>
			</section>
		)
	}

	if (!response) {
		return (
			<section className={styles.card}>
				<div className={styles.stateBox}>
					<Icon name='zap' size={60} className={styles.emptyIcon} />

					<h1 className={styles.stateTitle}>{t.responseViewer.emptyTitle}</h1>

					<p className={styles.stateHint}>
						{t.responseViewer.emptyHintPrefix}{' '}
						{sendHotkeyParts.length > 0 && (
							<>
								{sendHotkeyParts.map((part, idx) => (
									<Fragment key={part}>
										{idx > 0 && ' + '}
										<kbd className={styles.kbd}>{part}</kbd>
									</Fragment>
								))}{' '}
							</>
						)}
						{t.responseViewer.emptyHintOr}
					</p>
				</div>
			</section>
		)
	}

	const statusTone = getStatusTone(response.status, response.statusText)
	const ctLower = response.contentType.toLowerCase()
	const isImageBinary =
		response.isBinary && ctLower.startsWith('image/') && response.bodyBase64
	const isPdfBinary =
		response.isBinary && ctLower.includes('application/pdf') && response.bodyBase64

	const renderBodyContent = (fullscreenMode: boolean) => (
		<div
			ref={fullscreenMode ? fullscreenBodyRef : undefined}
			className={fullscreenMode ? styles.fullscreenCodeWrap : styles.responseBodyBox}
		>
			{(response.body || fullscreenMode) && (
				<div className={styles.floatingActions}>
					{!response.isBinary && (
						<button
							type='button'
							className={styles.actionIconBtn}
							onClick={() => {
								setShowSearch((prev) => {
									const next = !prev
									if (next) {
										window.requestAnimationFrame(() => {
											searchInputRef.current?.focus()
										})
									}
									return next
								})
							}}
							title={t.responseViewer.searchInResponse}
							aria-label={t.responseViewer.searchInResponse}
						>
							<Icon name='search' size={14} />
						</button>
					)}

					<button
						type='button'
						className={styles.actionIconBtn}
						onClick={handleDownloadResponse}
						title={t.responseViewer.downloadResponse}
						aria-label={t.responseViewer.downloadResponse}
					>
						<Icon name='download' size={14} />
					</button>

					{!response.isBinary && response.body && (
						<button
							type='button'
							className={cn(styles.actionIconBtn, {
								[styles.actionIconBtnSuccess]: copied,
							})}
							onClick={handleCopy}
							title={copied ? t.common.copied : t.common.copy}
							aria-label={copied ? t.common.copied : t.responseViewer.copyResponse}
						>
							<Icon name={copied ? 'check' : 'copy'} size={14} />
						</button>
					)}

					{allowFullscreen && !fullscreenMode && (
						<button
							type='button'
							className={styles.actionIconBtn}
							onClick={() => setIsFullscreenOpen(true)}
							title={t.responseViewer.openFullscreen}
							aria-label={t.responseViewer.openFullscreen}
						>
							<Icon name='maximize' size={14} />
						</button>
					)}

					{fullscreenMode && (
						<button
							type='button'
							className={styles.actionIconBtn}
							onClick={() => setIsFullscreenOpen(false)}
							title={t.responseViewer.closeFullscreen}
							aria-label={t.responseViewer.closeFullscreen}
						>
							<Icon name='x' size={15} />
						</button>
					)}
				</div>
			)}

			{response.isBinary ? (
				isImageBinary ? (
					<div className={styles.binaryImageWrap}>
						<img
							src={`data:${response.contentType};base64,${response.bodyBase64}`}
							alt='Response preview'
							className={styles.binaryImage}
						/>
					</div>
				) : isPdfBinary ? (
					<iframe
						title='PDF Preview'
						className={styles.previewFrame}
						src={`data:application/pdf;base64,${response.bodyBase64}`}
					/>
				) : (
					<div className={styles.stateBox}>
						<Icon name='paperclip' size={36} className={styles.emptyIcon} />
						<div className={styles.binaryFileName}>{response.body}</div>
						<Button
							variant='outline'
							size='sm'
							leftIcon={<Icon name='download' size={14} />}
							onClick={handleDownloadResponse}
						>
							{t.responseViewer.downloadResponse}
						</Button>
					</div>
				)
			) : !response.body ? (
				<div className={styles.emptyBody}>{t.responseViewer.emptyBody}</div>
			) : effectiveViewMode === 'preview' && canPreview ? (
				<iframe
					className={styles.previewFrame}
					title={t.responseViewer.htmlPreviewTitle}
					sandbox=''
					srcDoc={response.body}
				/>
			) : effectiveViewMode === 'pretty' ? (
				<div className={styles.prettyEditorWrap}>
					<JsonCodeEditor
						mode={
							activeFormat === 'json' ||
							activeFormat === 'xml' ||
							activeFormat === 'html' ||
							activeFormat === 'javascript'
								? activeFormat
								: 'text'
						}
						value={displayedBody}
						readOnly
						searchTerm={searchTerm}
						activeSearchIndex={
							searchMatchCount > 0 ? activeSearchIndex % searchMatchCount : 0
						}
						ariaLabel={t.responseViewer.tabBody}
					/>
				</div>
			) : (
				<pre
					className={cn(styles.pre, {
						[styles.preWithTwoActions]:
							(fullscreenMode && Boolean(response.body)) ||
							(!fullscreenMode && allowFullscreen && Boolean(response.body)),
						[styles.preWithSingleAction]:
							!fullscreenMode && !allowFullscreen && Boolean(response.body),
						[styles.preFullscreen]: fullscreenMode,
					})}
				>
					<code>{displayedBody}</code>
				</pre>
			)}

			{!response.isBinary && showSearch && (
				<div className={styles.searchBar}>
					<label className={styles.searchInputWrap}>
						<Icon name='search' size={13} className={styles.searchInputIcon} />
						<input
							ref={searchInputRef}
							type='text'
							className={styles.searchInput}
							value={searchTerm}
							onChange={(e) => {
								setSearchTerm(e.target.value)
								setActiveSearchIndex(0)
							}}
							onKeyDown={(e) => {
								if (e.key === 'Escape') {
									e.preventDefault()
									e.stopPropagation()
									e.nativeEvent.stopImmediatePropagation()
									setShowSearch(false)
									setSearchTerm('')
								} else if (e.key === 'Enter' && searchMatchCount > 0) {
									e.preventDefault()
									setActiveSearchIndex((idx) =>
										e.shiftKey
											? (idx - 1 + searchMatchCount) % searchMatchCount
											: (idx + 1) % searchMatchCount,
									)
								}
							}}
							placeholder={t.responseViewer.searchInResponse}
							aria-label={t.responseViewer.searchInResponse}
						/>
					</label>
					<span className={styles.searchCount}>
						{searchMatchCount > 0
							? `${(activeSearchIndex % searchMatchCount) + 1}/${searchMatchCount}`
							: '0/0'}
					</span>
					<button
						type='button'
						className={styles.searchNavBtn}
						disabled={searchMatchCount === 0}
						title={t.responseViewer.prevSearchMatch}
						aria-label={t.responseViewer.prevSearchMatch}
						onClick={() =>
							setActiveSearchIndex(
								(idx) => (idx - 1 + searchMatchCount) % Math.max(1, searchMatchCount),
							)
						}
					>
						<Icon name='chevronUp' size={14} />
					</button>
					<button
						type='button'
						className={styles.searchNavBtn}
						disabled={searchMatchCount === 0}
						title={t.responseViewer.nextSearchMatch}
						aria-label={t.responseViewer.nextSearchMatch}
						onClick={() =>
							setActiveSearchIndex((idx) => (idx + 1) % Math.max(1, searchMatchCount))
						}
					>
						<Icon name='chevronDown' size={14} />
					</button>
					<button
						type='button'
						className={styles.searchCloseBtn}
						title={t.responseViewer.closeSearch}
						aria-label={t.responseViewer.closeSearch}
						onClick={() => {
							setShowSearch(false)
							setSearchTerm('')
						}}
					>
						<Icon name='x' size={14} />
					</button>
				</div>
			)}
		</div>
	)

	return (
		<>
			<article ref={cardRef} className={styles.card}>
				<div className={styles.headerBar}>
					<div className={styles.headerLeft}>
						<div className={styles.tabs}>
							<button
								type='button'
								className={cn(styles.tabBtn, {
									[styles.tabActive]: activeTab === 'body',
								})}
								onClick={() => setActiveTab('body')}
							>
								{t.responseViewer.tabBody}
							</button>
							<button
								type='button'
								className={cn(styles.tabBtn, {
									[styles.tabActive]: activeTab === 'headers',
								})}
								onClick={() => setActiveTab('headers')}
							>
								{t.responseViewer.tabHeaders}
								<span className={styles.tabCount}>{response.headers.length}</span>
							</button>
						</div>

						{!response.isBinary && (
							<div className={styles.formatControls}>
								<Select
									value={activeFormat}
									options={RESPONSE_FORMAT_OPTIONS}
									onChange={(nextFormat) => {
										setManualFormat({ target: response, format: nextFormat })
										if (nextFormat !== 'html' && viewMode === 'preview') {
											setViewMode('pretty')
										}
										if (activeTab !== 'body') {
											setActiveTab('body')
										}
									}}
									size='sm'
									variant='surface'
									minMenuWidth={128}
									className={styles.formatSelect}
									aria-label={t.responseViewer.formatAria}
								/>

								<Select
									value={effectiveViewMode}
									options={viewModeOptions}
									onChange={(nextMode) => {
										setViewMode(nextMode)
										if (activeTab !== 'body') {
											setActiveTab('body')
										}
									}}
									size='sm'
									variant='surface'
									minMenuWidth={110}
									className={styles.modeSelect}
									aria-label={t.responseViewer.viewModeAria}
								/>

								{activeTab === 'body' &&
									activeFormat === 'json' &&
									effectiveViewMode === 'pretty' &&
									formattedResult.jsonValid === false &&
									Boolean(response.body.trim()) && (
										<span className={styles.formatWarning}>{t.common.jsonError}</span>
									)}
							</div>
						)}
					</div>

					<div className={styles.meta}>
						<span className={styles.metaItem}>
							{response.durationMs} {t.responseViewer.msUnit}
						</span>
						<span className={styles.metaItem}>
							{formatBytes(response.sizeBytes, language)}
						</span>
						<span className={`${styles.statusBadge} ${styles[statusTone]}`}>
							{response.status}
							{response.statusText ? ` ${response.statusText}` : ''}
						</span>
					</div>
				</div>

				{activeTab === 'body' && renderBodyContent(false)}

				{activeTab === 'headers' && (
					<div className={styles.headersWrap}>
						{response.headers.length > 0 ? (
							<table className={styles.headersTable}>
								<thead>
									<tr>
										<th>{t.responseViewer.headerKey}</th>
										<th>{t.responseViewer.headerValue}</th>
									</tr>
								</thead>
								<tbody>
									{headerRows.map(({ header, id }) => (
										<tr key={id}>
											<td className={styles.headerKey}>{header.key}</td>
											<td className={styles.headerVal}>{header.value}</td>
										</tr>
									))}
								</tbody>
							</table>
						) : (
							<div className={styles.emptyBody}>{t.responseViewer.noHeadersSent}</div>
						)}
					</div>
				)}
			</article>

			{allowFullscreen && isFullscreenOpen && (
				<Modal
					isOpen
					size='full'
					hideHeader
					title={
						fullscreenTitle
							? `${t.responseViewer.fullscreenTitleWithName} ${fullscreenTitle}`
							: t.responseViewer.fullscreenTitle
					}
					onClose={() => setIsFullscreenOpen(false)}
				>
					{renderBodyContent(true)}
				</Modal>
			)}
		</>
	)
})
