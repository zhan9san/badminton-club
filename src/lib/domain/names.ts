export const MAX_NAME_LENGTH = 20
export const MAX_TITLE_LENGTH = 40

// The title New Session suggests: the date and the session's number that day, such as
// "2026-12-16 02" for the second. Counting the day's sessions keeps the number right when an
// earlier one was renamed; a title already in use is skipped, so two never clash.
export function suggestTitle(date: string, titlesThatDay: string[]): string {
  const taken = new Set(titlesThatDay)
  let n = titlesThatDay.length + 1
  const title = () => `${date} ${String(n).padStart(2, '0')}`
  while (taken.has(title())) n++
  return title()
}

export function cleanName(input: unknown): string {
  return String(input ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
}

export function nameKey(input: unknown): string {
  return cleanName(input).toLowerCase()
}

export type NameCheck =
  | { ok: true; name: string; key: string }
  | { ok: false; error: 'name.required' | 'name.tooLong' }

export function validateName(input: unknown, max = MAX_NAME_LENGTH): NameCheck {
  const name = cleanName(input)
  if (!name) return { ok: false, error: 'name.required' }
  if ([...name].length > max) return { ok: false, error: 'name.tooLong' }
  return { ok: true, name, key: name.toLowerCase() }
}
