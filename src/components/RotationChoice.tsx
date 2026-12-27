'use client'

import { ROTATIONS, type Rotation } from '@/lib/domain/schedule'
import { useT } from './I18nProvider'
import { cx, ui } from './ui'

// How the players take turns resting. Only shown for a number of players that has a choice.
export function RotationChoice({ value, onChange }: { value: Rotation; onChange: (rotation: Rotation) => void }) {
  const { t } = useT()
  return (
    <fieldset data-testid="rotation">
      <legend className={ui.label}>{t('rotation.title')}</legend>
      <div className="grid gap-2">
        {ROTATIONS.map((rotation) => (
          <label
            key={rotation}
            className={cx(
              'flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5',
              rotation === value ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300 bg-white',
            )}
          >
            <input
              type="radio"
              name="rotation"
              className="mt-1.5 shrink-0 accent-emerald-600"
              checked={rotation === value}
              aria-labelledby={`rotation-${rotation}`}
              aria-describedby={`rotation-${rotation}-help`}
              onChange={() => onChange(rotation)}
            />
            <span>
              <span id={`rotation-${rotation}`} className="block font-medium">
                {t(`rotation.${rotation}`)}
              </span>
              <span id={`rotation-${rotation}-help`} className={cx(ui.muted, 'block')}>
                {t(`rotation.${rotation}Help`)}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
