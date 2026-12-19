import { colorIndex, initialOf } from '@/lib/domain/format'
import { cx } from './ui'

// Soft colours that keep the letter readable; a name always gets the same one.
const COLORS = [
  'bg-sky-100 text-sky-700',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-700',
  'bg-violet-100 text-violet-700',
  'bg-teal-100 text-teal-700',
  'bg-orange-100 text-orange-700',
  'bg-indigo-100 text-indigo-700',
  'bg-lime-100 text-lime-800',
]

const SIZES = {
  sm: 'size-7 text-xs',
  md: 'size-8 text-sm',
  lg: 'size-14 text-xl',
}

// A player's circle: the first letter of their name. The name itself is always written next to
// it or summed up beside it, so the circle is hidden from screen readers.
export function Avatar({ name, size = 'md', className }: { name: string; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        SIZES[size],
        COLORS[colorIndex(name, COLORS.length)],
        className,
      )}
    >
      {initialOf(name)}
    </span>
  )
}

// Overlapping circles for a group of players, such as those signed up.
export function AvatarStack({ names, max = 8 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max)
  const more = names.length - shown.length
  return (
    <span aria-hidden className="flex -space-x-2">
      {shown.map((name, index) => (
        <Avatar key={index} name={name} size="sm" className="ring-2 ring-white" />
      ))}
      {more > 0 && (
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 ring-2 ring-white">
          +{more}
        </span>
      )}
    </span>
  )
}
