// The tab named in a page's link (?tab=...), if it is one of the page's tabs.
export function chosenTab<K extends string>(value: unknown, keys: readonly K[]): K | null {
  return keys.includes(value as K) ? (value as K) : null
}
