'use client'

import { useEffect, useRef, type ReactNode } from 'react'

// A list that opens from a button in the top bar. It closes when the user taps
// outside it, presses Escape, follows a link in it or submits a form in it.
// Opening another list counts as a tap outside, so only one list is open at a time.
export function Dropdown({
  label,
  summary,
  className,
  summaryClassName,
  children,
}: {
  label: string
  summary: ReactNode
  className?: string
  summaryClassName?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const details = ref.current
    if (!details) return
    function onPointerDown(event: PointerEvent) {
      if (details!.open && !details!.contains(event.target as Node)) details!.open = false
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !details!.open) return
      details!.open = false
      details!.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  function close() {
    if (ref.current) ref.current.open = false
  }

  return (
    <details
      ref={ref}
      className={className}
      onClick={(event) => {
        if ((event.target as Element).closest('a')) close()
      }}
      onSubmit={close}
    >
      <summary className={summaryClassName} aria-label={label}>
        {summary}
      </summary>
      {children}
    </details>
  )
}
