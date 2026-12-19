import { cx } from './ui'

// The app's logo: a shuttlecock, cork at the bottom, on the app's green.
export function Logo({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white', className)}>
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 18a3 3 0 0 0 6 0z" />
        <path d="M9.5 18 6 4h12l-3.5 14" />
        <path d="M10.2 4l1.1 14" />
        <path d="M13.8 4l-1.1 14" />
        <path d="M7.25 9h9.5" />
      </svg>
    </span>
  )
}
