import { useCookieStore } from './cookie.store'

export const useCookies = () => useCookieStore((state) => state.cookies)

export const useCookieJarEnabled = () => useCookieStore((state) => state.enabled)

export const useSetCookieJarEnabled = () => useCookieStore((state) => state.setEnabled)

export const useUpsertCookie = () => useCookieStore((state) => state.upsertCookie)

export const useToggleCookie = () => useCookieStore((state) => state.toggleCookie)

export const useDeleteCookie = () => useCookieStore((state) => state.deleteCookie)

export const useClearCookies = () => useCookieStore((state) => state.clearCookies)

export const useCaptureCookiesFromResponse = () =>
	useCookieStore((state) => state.captureFromResponse)

export const useGetCookieHeaderForUrl = () =>
	useCookieStore((state) => state.getCookieHeaderForUrl)
