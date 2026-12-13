import { useMemo, useState } from 'react'
import type { CollectionRequest } from '@/entities/Collection'
import type { KeyValueItem } from '@/entities/Request'
import {
	generateCodeSnippet,
	SNIPPET_LANGUAGE_OPTIONS,
	type SnippetLanguage,
} from '@/features/ImportExport'
import { useTranslation } from '@/shared/config'
import { notify } from '@/shared/lib'
import { Button, Icon, Modal, Select } from '@/shared/ui'

import styles from './CodeSnippetsModal.module.css'

type Props = {
	isOpen: boolean
	request: CollectionRequest
	baseUrl: string
	variables: KeyValueItem[]
	cookieHeader?: string
	onClose: () => void
}

export function CodeSnippetsModal({
	isOpen,
	request,
	baseUrl,
	variables,
	cookieHeader,
	onClose,
}: Props) {
	const { t } = useTranslation()
	const [language, setLanguage] = useState<SnippetLanguage>('fetch')
	const [copied, setCopied] = useState(false)

	const code = useMemo(() => {
		if (!isOpen) return ''

		return generateCodeSnippet({
			language,
			request,
			baseUrl,
			variables,
			cookieHeader,
		})
	}, [baseUrl, cookieHeader, isOpen, language, request, variables])

	if (!isOpen) return null

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(code)

			setCopied(true)

			notify.success(t.toast.copied)

			window.setTimeout(() => setCopied(false), 1500)
		} catch (err) {
			notify.error(err)
		}
	}

	return (
		<Modal isOpen size='lg' title={t.workbench.codeSnippetsTitle} onClose={onClose}>
			<div className={styles.content}>
				<div className={styles.toolbar}>
					<Select
						value={language}
						options={SNIPPET_LANGUAGE_OPTIONS}
						onChange={setLanguage}
						size='sm'
						minMenuWidth={200}
					/>
					<Button
						variant='outline'
						size='sm'
						leftIcon={<Icon name={copied ? 'check' : 'copy'} size={14} />}
						onClick={handleCopy}
					>
						{copied ? t.common.copied : t.common.copy}
					</Button>
				</div>

				<pre className={styles.snippet}>
					<code>{code}</code>
				</pre>
			</div>
		</Modal>
	)
}
