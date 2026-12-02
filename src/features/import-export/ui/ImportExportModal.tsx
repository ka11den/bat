import { useId, useMemo, useState } from 'react'
import {
	useCollections,
	type CollectionFolder,
	type CollectionRequest,
} from '@/entities/collection'
import { useEnvironment } from '@/entities/environment'
import { useTranslation } from '@/shared/config'
import { Button, Icon, Modal, Select, type SelectOption } from '@/shared/ui'
import {
	generateExportContent,
	parseImportContent,
	pickTextFileForImport,
	saveExportedTextFile,
	type ExportFormat,
} from '../model/importExport'

import cn from 'classnames'
import styles from './ImportExportModal.module.css'

export interface ImportExportModalProps {
	isOpen: boolean
	initialMode?: 'import' | 'export'
	initialFolderId?: string
	initialRequest?: CollectionRequest | null
	onOpenRequestDirect?: (req: CollectionRequest) => void
	onClose: () => void
}

const FORMAT_LABELS = {
	curl: 'cURL',
	postman: 'Postman Collection',
	openapi: 'OpenAPI / Swagger',
	bat: 'bat Backup',
}

function findFolderRecursive(
	folders: CollectionFolder[],
	id: string,
): CollectionFolder | null {
	for (const f of folders) {
		if (f.id === id) return f
		if (f.folders?.length) {
			const nested = findFolderRecursive(f.folders, id)
			if (nested) return nested
		}
	}
	return null
}

function ImportExportModalContent({
	initialMode = 'import',
	initialFolderId,
	initialRequest,
	onOpenRequestDirect,
	onClose,
}: Omit<ImportExportModalProps, 'isOpen'>) {
	const { t } = useTranslation()
	const {
		collections,
		rootRequests,
		activeRequest,
		folderOptions,
		importCollectionItems,
	} = useCollections()
	const { environments, activeEnvironment } = useEnvironment()

	const [mode, setMode] = useState<'import' | 'export'>(initialMode)
	const [importText, setImportText] = useState('')
	const [targetMode, setTargetMode] = useState<string>('root')
	const [importSuccess, setImportSuccess] = useState<string | null>(null)

	const [exportFormat, setExportFormat] = useState<ExportFormat>(() =>
		initialRequest && initialMode === 'export' ? 'curl' : 'postman',
	)
	const [exportScope, setExportScope] = useState<string>(() => {
		if (initialRequest) return `req:${initialRequest.id}`
		if (initialFolderId) return `folder:${initialFolderId}`
		return 'all'
	})
	const [copied, setCopied] = useState(false)
	const [savedMsg, setSavedMsg] = useState(false)

	const targetSelectId = useId()
	const exportScopeSelectId = useId()
	const exportFormatSelectId = useId()

	const importAnalysis = useMemo(() => {
		if (!importText.trim()) return { ok: false as const, error: '' }
		try {
			const result = parseImportContent(importText)
			return { ok: true as const, result }
		} catch (err) {
			return {
				ok: false as const,
				error: err instanceof Error ? err.message : String(err),
			}
		}
	}, [importText])

	const exportFormatOptions = useMemo<SelectOption<ExportFormat>[]>(
		() => [
			{ value: 'postman', label: t.modals.exportFormatPostman },
			{ value: 'openapi-yaml', label: t.modals.exportFormatOpenApiYaml },
			{ value: 'openapi-json', label: t.modals.exportFormatOpenApiJson },
			{ value: 'curl', label: t.modals.exportFormatCurl },
			{ value: 'bat-json', label: t.modals.exportFormatBatJson },
			{ value: 'bat-yaml', label: t.modals.exportFormatBatYaml },
		],
		[t.modals],
	)

	const targetOptions = useMemo<SelectOption<string>[]>(() => {
		const opts: SelectOption<string>[] = [
			{ value: 'root', label: t.modals.targetRoot },
			...folderOptions.map((f) => ({
				value: `folder:${f.id}`,
				label: `${t.modals.targetFolderPrefix} ${f.pathLabel}`,
			})),
			{ value: 'replace', label: t.modals.targetReplace },
		]
		return opts
	}, [folderOptions, t.modals])

	const exportScopeOptions = useMemo<SelectOption<string>[]>(() => {
		const opts: SelectOption<string>[] = [
			{ value: 'all', label: t.modals.exportScopeAll },
			...folderOptions.map((f) => ({
				value: `folder:${f.id}`,
				label: `${t.modals.exportScopeFolderPrefix} ${f.pathLabel}`,
			})),
		]
		const targetReq = initialRequest ?? activeRequest
		if (targetReq) {
			opts.push({
				value: `req:${targetReq.id}`,
				label: `${t.modals.exportScopeRequestPrefix} ${targetReq.method} ${targetReq.name}`,
			})
		}
		return opts
	}, [folderOptions, initialRequest, activeRequest, t.modals])

	const exportOutput = useMemo(() => {
		const targetReq = initialRequest ?? activeRequest
		if (exportScope.startsWith('req:') && targetReq) {
			return generateExportContent({
				format: exportFormat,
				title: targetReq.name || 'request',
				folders: [],
				rootRequests: [targetReq],
				singleRequest: targetReq,
				baseUrl: activeEnvironment.baseUrl,
				activeVariables: activeEnvironment.variables,
			})
		}
		if (exportScope.startsWith('folder:')) {
			const folderId = exportScope.slice('folder:'.length)
			const folder = findFolderRecursive(collections, folderId)
			if (folder) {
				return generateExportContent({
					format: exportFormat,
					title: folder.name,
					folders: [folder],
					rootRequests: [],
					singleRequest: targetReq,
					baseUrl: activeEnvironment.baseUrl,
					activeVariables: activeEnvironment.variables,
				})
			}
		}
		return generateExportContent({
			format: exportFormat,
			title: 'bat API Collection',
			folders: collections,
			rootRequests,
			singleRequest: targetReq,
			environments,
			baseUrl: activeEnvironment.baseUrl,
			activeVariables: activeEnvironment.variables,
		})
	}, [
		exportScope,
		exportFormat,
		collections,
		rootRequests,
		environments,
		activeEnvironment,
		activeRequest,
		initialRequest,
	])

	const handleLoadFile = async () => {
		const file = await pickTextFileForImport()
		if (!file) return
		setImportText(file.content)
		setImportSuccess(null)
	}

	const handleImport = () => {
		if (!importAnalysis.ok) return
		const { result } = importAnalysis
		importCollectionItems({
			folders: result.folders,
			rootRequests: result.rootRequests,
			environments: result.environments,
			targetFolderId: targetMode.startsWith('folder:')
				? targetMode.slice('folder:'.length)
				: undefined,
			replaceExisting: targetMode === 'replace',
		})
		setImportSuccess(`${t.modals.importSuccessPrefix} ${result.summary}`)
		window.setTimeout(() => {
			onClose()
		}, 450)
	}

	const handleOpenCurlDirect = () => {
		if (!importAnalysis.ok) return
		const req = importAnalysis.result.rootRequests[0]
		if (req && onOpenRequestDirect) {
			onOpenRequestDirect(req)
			onClose()
		}
	}

	const handleCopyExport = async () => {
		try {
			await navigator.clipboard.writeText(exportOutput.content)
			setCopied(true)
			window.setTimeout(() => setCopied(false), 1600)
		} catch (err) {
			console.warn('[clipboard] Failed to copy export:', err)
		}
	}

	const handleSaveExport = async () => {
		const saved = await saveExportedTextFile(
			exportOutput.defaultFileName,
			exportOutput.content,
		)
		if (saved) {
			setSavedMsg(true)
			window.setTimeout(() => setSavedMsg(false), 1600)
		}
	}

	return (
		<Modal isOpen size='lg' title={t.modals.importExportTitle} onClose={onClose}>
			<div className={styles.wrap}>
				<div className={styles.modeTabs} role='tablist'>
					<button
						type='button'
						role='tab'
						aria-selected={mode === 'import'}
						className={cn(styles.modeTab, {
							[styles.modeTabActive]: mode === 'import',
						})}
						onClick={() => setMode('import')}
					>
						<Icon name='upload' size={14} />
						<span>{t.modals.tabImport}</span>
					</button>
					<button
						type='button'
						role='tab'
						aria-selected={mode === 'export'}
						className={cn(styles.modeTab, {
							[styles.modeTabActive]: mode === 'export',
						})}
						onClick={() => setMode('export')}
					>
						<Icon name='download' size={14} />
						<span>{t.modals.tabExport}</span>
					</button>
				</div>

				{mode === 'import' ? (
					<div className={styles.section}>
						<div className={styles.importTop}>
							<span className={styles.hint}>
								{t.modals.importInputPlaceholder}
							</span>
							<Button
								variant='outline'
								size='sm'
								leftIcon={<Icon name='upload' size={13} />}
								onClick={() => void handleLoadFile()}
							>
								{t.modals.loadFromFile}
							</Button>
						</div>

						<textarea
							className={styles.codeArea}
							value={importText}
							onChange={(e) => {
								setImportText(e.target.value)
								setImportSuccess(null)
							}}
							spellCheck={false}
							aria-label={t.modals.importInputAria}
							placeholder={`curl -X POST https://api.example.com/users \\\n  -H 'Content-Type: application/json' \\\n  -d '{"name":"Alex"}'`}
						/>

						{importText.trim() && (
							<div
								className={cn(
									styles.statusBanner,
									importAnalysis.ok ? styles.statusOk : styles.statusErr,
								)}
							>
								<Icon
									name={importAnalysis.ok ? 'check' : 'alertCircle'}
									size={14}
								/>
								<span>
									{importAnalysis.ok
										? `${FORMAT_LABELS[importAnalysis.result.format]} — ${importAnalysis.result.summary}`
										: importAnalysis.error}
								</span>
							</div>
						)}

						{importSuccess && (
							<div className={cn(styles.statusBanner, styles.statusOk)}>
								<Icon name='check' size={14} />
								<span>{importSuccess}</span>
							</div>
						)}

						<div className={styles.controlsRow}>
							<div className={styles.selectField}>
								<label htmlFor={targetSelectId} className={styles.label}>
									{t.modals.importTargetLabel}
								</label>
								<Select
									id={targetSelectId}
									fullWidth
									size='md'
									value={targetMode}
									options={targetOptions}
									onChange={setTargetMode}
								/>
							</div>

							<div className={styles.actionButtons}>
								{importAnalysis.ok &&
									importAnalysis.result.format === 'curl' &&
									onOpenRequestDirect && (
										<Button
											variant='outline'
											size='md'
											onClick={handleOpenCurlDirect}
										>
											{t.modals.openCurlInEditor}
										</Button>
									)}
								<Button
									variant='primary'
									size='md'
									disabled={!importAnalysis.ok}
									onClick={handleImport}
								>
									{t.modals.importBtn}
								</Button>
							</div>
						</div>
					</div>
				) : (
					<div className={styles.section}>
						<div className={styles.exportGrid}>
							<div className={styles.selectField}>
								<label htmlFor={exportScopeSelectId} className={styles.label}>
									{t.modals.exportScopeLabel}
								</label>
								<Select
									id={exportScopeSelectId}
									fullWidth
									size='md'
									value={exportScope}
									options={exportScopeOptions}
									onChange={setExportScope}
								/>
							</div>

							<div className={styles.selectField}>
								<label htmlFor={exportFormatSelectId} className={styles.label}>
									{t.modals.exportFormatLabel}
								</label>
								<Select
									id={exportFormatSelectId}
									fullWidth
									size='md'
									value={exportFormat}
									options={exportFormatOptions}
									onChange={setExportFormat}
								/>
							</div>
						</div>

						<pre className={styles.previewArea}>
							<code>{exportOutput.content}</code>
						</pre>

						<div className={styles.exportFooter}>
							<span className={styles.fileLabel}>
								<code>{exportOutput.defaultFileName}</code> (
								{exportOutput.content.length} {t.modals.exportSizeChars})
							</span>
							<div className={styles.actionButtons}>
								<Button
									variant='outline'
									size='md'
									leftIcon={<Icon name={copied ? 'check' : 'copy'} size={14} />}
									onClick={() => void handleCopyExport()}
								>
									{copied ? t.common.copied : t.common.copy}
								</Button>
								<Button
									variant='primary'
									size='md'
									leftIcon={
										<Icon name={savedMsg ? 'check' : 'download'} size={14} />
									}
									onClick={() => void handleSaveExport()}
								>
									{savedMsg ? t.common.saved : t.modals.saveToFile}
								</Button>
							</div>
						</div>
					</div>
				)}
			</div>
		</Modal>
	)
}

export function ImportExportModal({
	isOpen,
	...rest
}: ImportExportModalProps) {
	if (!isOpen) return null

	return <ImportExportModalContent {...rest} />
}
