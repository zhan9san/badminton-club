export const MAX_NAME_LENGTH = 20
export const MAX_TITLE_LENGTH = 40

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
