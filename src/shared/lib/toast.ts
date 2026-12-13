import { toast } from 'sonner'

type NotifyOptions = {
	id?: string
	description?: string
	duration?: number
}

export function getErrorMessage(err: unknown, fallback = 'Unknown error'): string {
	if (err instanceof Error) return err.message || fallback
	if (typeof err === 'string') return err || fallback

	return String(err) || fallback
}

export const notify = {
	success(message: string, options?: NotifyOptions) {
		return toast.success(message, options)
	},
	error(error: unknown, options?: NotifyOptions) {
		const message = getErrorMessage(error)

		return toast.error(message, {
			duration: 4200,
			...options,
		})
	},
	warning(message: string, options?: NotifyOptions) {
		return toast.warning(message, {
			duration: 3800,
			...options,
		})
	},
	info(message: string, options?: NotifyOptions) {
		return toast.info(message, options)
	},
}
