import { en } from './en'
import { zh } from './zh'

export type Lang = 'zh' | 'en'
export const LANGS: Lang[] = ['zh', 'en']
export const DEFAULT_LANG: Lang = 'zh'
export type MessageKey = keyof typeof en
export type Vars = Record<string, string | number>

const catalogs: Record<Lang, Record<string, string>> = { en, zh }

export function isLang(value: unknown): value is Lang {
  return value === 'zh' || value === 'en'
}

export function hasMessage(key: string): boolean {
  return key in en
}

export function t(lang: Lang, key: MessageKey | (string & {}), vars: Vars = {}): string {
  const text = catalogs[lang][key] ?? en[key as MessageKey] ?? key
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole))
}

export type Translate = (key: MessageKey | (string & {}), vars?: Vars) => string

export function translator(lang: Lang): Translate {
  return (key, vars) => t(lang, key, vars)
}
