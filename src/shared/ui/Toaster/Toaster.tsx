import { Toaster as SonnerToaster } from 'sonner'
import { Icon } from '../Icon/Icon'

import styles from './Toaster.module.css'

export function Toaster() {
	return (
		<SonnerToaster
			position='top-center'
			gap={8}
			offset={14}
			visibleToasts={4}
			duration={3000}
			className={styles.toaster}
			icons={{
				success: <Icon name='check' size={15} className={styles.iconSuccess} />,
				error: <Icon name='alertCircle' size={15} className={styles.iconError} />,
				warning: <Icon name='alertTriangle' size={15} className={styles.iconWarning} />,
				info: <Icon name='info' size={15} className={styles.iconInfo} />,
			}}
			toastOptions={{
				unstyled: true,
				classNames: {
					toast: styles.toast,
					title: styles.title,
					description: styles.description,
					icon: styles.iconWrap,
					content: styles.content,
					success: styles.toastSuccess,
					error: styles.toastError,
					warning: styles.toastWarning,
					info: styles.toastInfo,
				},
			}}
		/>
	)
}
