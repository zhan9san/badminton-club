import { unstable_rethrow } from 'next/navigation'
import { useT } from './I18nProvider'

// Calls a server action from a draft screen. A failed request (no connection, the app
// restarting for an update) shows a message instead of an error page, so the draft stays on
// screen for another try.
export function useReach(setError: (message: string) => void) {
  const { t } = useT()
  return async function reach<T>(call: () => Promise<T>): Promise<T | undefined> {
    try {
      return await call()
    } catch (failure) {
      unstable_rethrow(failure)
      console.error(failure)
      setError(t('common.failed'))
    }
  }
}
