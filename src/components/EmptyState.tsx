import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

// What a list shows when it has nothing in it: a large icon, a title and one line of help.
export function EmptyState({ icon: Icon, title, help, children }: { icon: LucideIcon; title: string; help?: string; children?: ReactNode }) {
  return (
    <div className="mt-12 flex flex-col items-center px-6 text-center" data-testid="empty-state">
      <span className="inline-flex size-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
        <Icon aria-hidden className="size-9" />
      </span>
      <p className="mt-4 text-lg font-semibold">{title}</p>
      {help && <p className="mt-1 max-w-64 text-sm text-slate-500">{help}</p>}
      {children}
    </div>
  )
}
