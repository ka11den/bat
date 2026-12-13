import { useState } from 'react'
import {
	DEFAULT_HTTP_SETTINGS,
	useHttpSettings,
	useTranslation,
	useUpdateHttpSettings,
} from '@/shared/config'
import { Button, Checkbox, Icon } from '@/shared/ui'

import styles from '../SettingsModal/SettingsModal.module.css'

export function SettingsHttpSection() {
	const { t } = useTranslation()
	const httpSettings = useHttpSettings()
	const updateHttpSettings = useUpdateHttpSettings()
	const [timeoutDraft, setTimeoutDraft] = useState(() => String(httpSettings.timeoutMs))
	const [maxRedirectsDraft, setMaxRedirectsDraft] = useState(() =>
		String(httpSettings.maxRedirects),
	)

	const isModified =
		httpSettings.timeoutMs !== DEFAULT_HTTP_SETTINGS.timeoutMs ||
		httpSettings.maxRedirects !== DEFAULT_HTTP_SETTINGS.maxRedirects ||
		httpSettings.followRedirects !== DEFAULT_HTTP_SETTINGS.followRedirects ||
		httpSettings.allowInsecureTls !== DEFAULT_HTTP_SETTINGS.allowInsecureTls ||
		httpSettings.proxyUrl !== DEFAULT_HTTP_SETTINGS.proxyUrl

	const handleReset = () => {
		updateHttpSettings(DEFAULT_HTTP_SETTINGS)
		setTimeoutDraft(String(DEFAULT_HTTP_SETTINGS.timeoutMs))
		setMaxRedirectsDraft(String(DEFAULT_HTTP_SETTINGS.maxRedirects))
	}

	const handleTimeoutChange = (raw: string) => {
		setTimeoutDraft(raw)

		const trimmed = raw.trim()

		if (!trimmed) return

		const parsed = Number(trimmed)

		if (Number.isFinite(parsed) && parsed >= 500)
			updateHttpSettings({ timeoutMs: Math.round(parsed) })
	}

	const handleTimeoutBlur = () => {
		const trimmed = timeoutDraft.trim()
		const parsed = Number(trimmed)
		const normalized =
			trimmed !== '' && Number.isFinite(parsed)
				? Math.max(500, Math.round(parsed))
				: DEFAULT_HTTP_SETTINGS.timeoutMs
		updateHttpSettings({ timeoutMs: normalized })
		setTimeoutDraft(String(normalized))
	}

	const handleMaxRedirectsChange = (raw: string) => {
		setMaxRedirectsDraft(raw)

		const trimmed = raw.trim()

		if (!trimmed) return

		const parsed = Number(trimmed)

		if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 30)
			updateHttpSettings({ maxRedirects: Math.round(parsed) })
	}

	const handleMaxRedirectsBlur = () => {
		const trimmed = maxRedirectsDraft.trim()
		const parsed = Number(trimmed)
		const normalized =
			trimmed !== '' && Number.isFinite(parsed)
				? Math.min(30, Math.max(1, Math.round(parsed)))
				: DEFAULT_HTTP_SETTINGS.maxRedirects

		updateHttpSettings({ maxRedirects: normalized })
		setMaxRedirectsDraft(String(normalized))
	}

	return (
		<div className={styles.tabStack}>
			<section className={styles.card}>
				<div className={styles.cardHeader}>
					<span className={styles.cardTitle}>{t.settings.httpTitle}</span>
					{isModified && (
						<Button
							variant='ghost'
							size='sm'
							leftIcon={<Icon name='refresh' size={12} />}
							onClick={handleReset}
						>
							{t.settings.resetDefaults}
						</Button>
					)}
				</div>

				<div className={styles.httpGrid}>
					<label className={styles.fieldLabel}>
						<span className={styles.fieldLabelText}>
							{t.requestEditor.settingTimeoutMs}
						</span>
						<input
							type='number'
							min={500}
							step={500}
							className={styles.fieldInput}
							value={timeoutDraft}
							onChange={(e) => handleTimeoutChange(e.target.value)}
							onBlur={handleTimeoutBlur}
						/>
					</label>

					<label className={styles.fieldLabel}>
						<span className={styles.fieldLabelText}>
							{t.requestEditor.settingMaxRedirects}
						</span>
						<input
							type='number'
							min={1}
							max={30}
							className={styles.fieldInput}
							value={maxRedirectsDraft}
							onChange={(e) => handleMaxRedirectsChange(e.target.value)}
							onBlur={handleMaxRedirectsBlur}
						/>
					</label>
				</div>

				<label className={styles.fieldLabel}>
					<span className={styles.fieldLabelText}>{t.requestEditor.settingProxyUrl}</span>
					<input
						type='text'
						className={styles.fieldInput}
						value={httpSettings.proxyUrl}
						onChange={(e) => updateHttpSettings({ proxyUrl: e.target.value })}
						placeholder='http://127.0.0.1:8888'
					/>
				</label>
			</section>

			<section className={styles.card}>
				<div className={styles.checkboxList}>
					<Checkbox
						size='sm'
						checked={httpSettings.followRedirects}
						onCheckedChange={(followRedirects) => updateHttpSettings({ followRedirects })}
						label={t.requestEditor.settingFollowRedirects}
					/>
					<Checkbox
						size='sm'
						checked={httpSettings.allowInsecureTls}
						onCheckedChange={(allowInsecureTls) =>
							updateHttpSettings({ allowInsecureTls })
						}
						label={t.requestEditor.settingAllowInsecureTls}
					/>
				</div>
			</section>
		</div>
	)
}
