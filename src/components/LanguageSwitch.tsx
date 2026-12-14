import { setLanguageAction } from '@/app/actions/auth'
import { LANGS, t, type Lang } from '@/lib/i18n/messages'
import { cx } from './ui'

export function LanguageSwitch({ lang }: { lang: Lang }) {
  return (
    <div className="flex items-center gap-1 text-sm" aria-label="Language">
      {LANGS.map((option, index) => (
        <form key={option} action={setLanguageAction} className="flex items-center gap-1">
          {index > 0 && <span className="text-slate-300">|</span>}
          <input type="hidden" name="lang" value={option} />
          <button
            type="submit"
            aria-pressed={option === lang}
            className={cx('px-1 py-1', option === lang ? 'font-semibold text-slate-900' : 'text-emerald-700')}
          >
            {t(option, `lang.${option}`)}
          </button>
        </form>
      ))}
    </div>
  )
}
