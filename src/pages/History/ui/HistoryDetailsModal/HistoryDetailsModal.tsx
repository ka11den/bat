import type { HistoryEntry } from '@/entities/History'
import { MethodBadge } from '@/entities/Request'
import { useTranslation } from '@/shared/config'
import { Button, Icon, Modal } from '@/shared/ui'
import { ResponseViewer } from '@/widgets/ResponseViewer'

import styles from '../HistoryPage/HistoryPage.module.css'

type Props = {
	entry: HistoryEntry | null
	onClose: () => void
	onOpenInEditor: (entry: HistoryEntry) => void
}

export function HistoryDetailsModal({ entry, onClose, onOpenInEditor }: Props) {
	const { t } = useTranslation()

	return (
		<Modal
			isOpen={Boolean(entry)}
			size='lg'
			title={entry ? entry.requestName : t.history.responseFallbackTitle}
			onClose={onClose}
		>
			{entry && (
				<div className={styles.modalBody}>
					<div className={styles.detailBar}>
						<div className={styles.detailTitleWrap}>
							<MethodBadge method={entry.method} />
							<span className={styles.detailUrl}>{entry.resolvedUrl}</span>
						</div>

						<Button
							variant='primary'
							size='sm'
							leftIcon={<Icon name='send' size={13} />}
							onClick={() => onOpenInEditor(entry)}
						>
							{t.history.openInEditor}
						</Button>
					</div>

					<ResponseViewer
						response={entry.response}
						error={entry.error}
						isLoading={false}
						allowFullscreen={false}
					/>
				</div>
			)}
		</Modal>
	)
}
