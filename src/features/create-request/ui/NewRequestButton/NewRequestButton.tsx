import { useNavigate } from 'react-router'
import { useCollections } from '@/entities/collection'
import { ROUTES, useTranslation } from '@/shared/config'
import { Button, Icon } from '@/shared/ui'

type Props = {
	compact?: boolean
	onCreate?: () => void
}

export function NewRequestButton({ compact = false, onCreate }: Props) {
	const { t } = useTranslation()
	const navigate = useNavigate()
	const { startDraftRequest } = useCollections()

	const handleClick = () => {
		startDraftRequest()
		onCreate?.()
		navigate(ROUTES.COLLECTIONS)
	}

	return (
		<Button
			variant='primary'
			size='sm'
			fullWidth={!compact}
			leftIcon={<Icon name='plus' size={15} />}
			onClick={handleClick}
			title={t.workbench.newRequest}
			aria-label={t.workbench.newRequest}
		>
			{!compact && t.workbench.newRequest}
		</Button>
	)
}
