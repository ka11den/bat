import type { ReactNode } from 'react'
import { CollectionProvider } from '@/entities/collection'
import { CookieProvider } from '@/entities/cookie'
import { EnvironmentProvider } from '@/entities/environment'
import { HistoryProvider } from '@/entities/history'
import { SettingsProvider } from '@/shared/config'

export function AppProviders({ children }: { children: ReactNode }) {
	return (
		<SettingsProvider>
			<EnvironmentProvider>
				<CookieProvider>
					<CollectionProvider>
						<HistoryProvider>{children}</HistoryProvider>
					</CollectionProvider>
				</CookieProvider>
			</EnvironmentProvider>
		</SettingsProvider>
	)
}
