import { setLanguageAction } from '@/app/actions/auth'
import { LANGS, t, type Lang } from '@/lib/i18n/messages'
import { cx } from './ui'

// A two-part switch between the languages, each written in its own language.
export function LanguageSwitch({ lang }: { lang: Lang }) {
  return (
    <div className="flex rounded-lg bg-slate-100 p-0.5 text-sm" aria-label="Language">
      {LANGS.map((option) => (
        <form key={option} action={setLanguageAction}>
          <input type="hidden" name="lang" value={option} />
          <button
            type="submit"
            aria-pressed={option === lang}
            className={cx(
              'rounded-md px-2.5 py-1',
              option === lang ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500',
            )}
          >
            {t(option, `lang.${option}`)}
          </button>
        </form>
      ))}
    </div>
  )
}
