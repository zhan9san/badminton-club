const field =
  'block rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'

export const ui = {
  page: 'mx-auto w-full max-w-md px-4 pb-16 pt-4',
  h1: 'mb-4 text-xl font-semibold',
  h2: 'mb-2 mt-6 text-base font-semibold text-slate-700',
  card: 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm',
  list: 'divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white',
  row: 'flex items-center justify-between gap-3 px-4 py-3',
  label: 'mb-1 block text-sm font-medium text-slate-700',
  input: `${field} w-full`,
  // An input with its own width, e.g. a score field next to its label.
  inputFixed: field,
  button:
    'inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2.5 text-base font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
  link: 'text-emerald-700 underline underline-offset-2',
  muted: 'text-sm text-slate-500',
  error: 'mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700',
  ok: 'mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800',
  badge: 'rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600',
}

export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}
