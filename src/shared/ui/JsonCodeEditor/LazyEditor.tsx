import { type ComponentProps, lazy, Suspense } from 'react'

import styles from './JsonCodeEditor.module.css'

const Editor = lazy(async () => ({
	default: (await import('./JsonCodeEditor')).JsonCodeEditor,
}))

type Props = ComponentProps<typeof Editor>

export function JsonCodeEditor(props: Props) {
	return (
		<Suspense fallback={<div className={styles.wrapper} aria-busy='true' />}>
			<Editor {...props} />
		</Suspense>
	)
}
