'use client'

import { useEffect, useRef, useState } from 'react'
import { cx } from '@/components/ui'

const ROW = 40 // Height of one number, in pixels.
const ABOVE = 2 // Numbers shown above and below the picked one.

// A scroll wheel for one pair's score, like a phone's alarm-clock picker: flick it, and the
// number that stops in the middle band is picked, with no keyboard. Tapping a number or the
// arrow keys also pick one. The picked number is sent with the form as `name`.
export function ScoreWheel({
  name,
  labelId,
  value,
  max,
  onChange,
}: {
  name: string
  labelId: string
  value: number
  max: number
  onChange: (value: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  // The number the wheel is gliding to after a tap or key. The numbers it passes on the way
  // must not replace it, or a quick Save would send one of them.
  const gliding = useRef<number | null>(null)
  // Hidden until it shows the starting number: the page's HTML can't set a scroll position,
  // so before this the wheel would show 0 and ignore a flick.
  const [ready, setReady] = useState(false)
  const id = `${name}-${labelId}`

  // Start with the given number in the middle band, without animating.
  useEffect(() => {
    ref.current?.scrollTo({ top: value * ROW })
    setReady(true)
    // Only when the wheel first shows: later changes come from the wheel itself.
  }, [])

  function pick(n: number) {
    const next = Math.min(max, Math.max(0, n))
    gliding.current = next
    onChange(next)
    ref.current?.scrollTo({ top: next * ROW, behavior: 'smooth' })
  }

  // A finger or mouse wheel takes over from a glide.
  const takeOver = () => {
    gliding.current = null
  }

  const keys: Record<string, () => number> = {
    ArrowDown: () => value + 1,
    ArrowUp: () => value - 1,
    PageDown: () => value + 5,
    PageUp: () => value - 5,
    Home: () => 0,
    End: () => max,
  }

  return (
    <div className={cx('relative', !ready && 'invisible')}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 rounded-lg bg-emerald-50 ring-1 ring-emerald-600"
        style={{ top: ABOVE * ROW, height: ROW }}
      />
      <div
        ref={ref}
        role="listbox"
        tabIndex={0}
        aria-labelledby={labelId}
        aria-activedescendant={`${id}-${value}`}
        data-testid="score-wheel"
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop
          const n = Math.round(top / ROW)
          if (gliding.current !== null) {
            if (n === gliding.current && Math.abs(top - n * ROW) < 1) gliding.current = null
            return
          }
          if (n !== value && n >= 0 && n <= max) onChange(n)
        }}
        onPointerDown={takeOver}
        onTouchStart={takeOver}
        onWheel={takeOver}
        onKeyDown={(e) => {
          const key = keys[e.key]
          if (!key) return
          e.preventDefault()
          pick(key())
        }}
        className="relative snap-y snap-mandatory overflow-y-scroll overscroll-contain rounded-lg [scrollbar-width:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 [&::-webkit-scrollbar]:hidden"
        style={{ height: (ABOVE * 2 + 1) * ROW }}
      >
        <div aria-hidden style={{ height: ABOVE * ROW }} />
        {Array.from({ length: max + 1 }, (_, n) => (
          <div
            key={n}
            id={`${id}-${n}`}
            role="option"
            aria-selected={n === value}
            onClick={() => pick(n)}
            className={cx(
              'flex snap-center items-center justify-center tabular-nums select-none',
              n === value ? 'text-2xl font-semibold text-slate-900' : 'text-xl text-slate-400',
            )}
            style={{ height: ROW }}
          >
            {n}
          </div>
        ))}
        <div aria-hidden style={{ height: ABOVE * ROW }} />
      </div>
      <input type="hidden" name={name} value={value} />
    </div>
  )
}
