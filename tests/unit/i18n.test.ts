import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { en } from '@/lib/i18n/en'
import { zh } from '@/lib/i18n/zh'
import { hasMessage } from '@/lib/i18n/messages'

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.tsx?$/.test(name) ? [path] : []
  })
}

describe('text', () => {
  test('every message exists in English and Chinese and is not empty', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(en[key].trim(), key).not.toBe('')
      expect(zh[key]?.trim(), key).toBeTruthy()
    }
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort())
  })

  test('both languages use the same placeholders', () => {
    const vars = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(vars(zh[key]), key).toEqual(vars(en[key]))
  })

  test('every message key and error code used in the code exists', () => {
    const missing: string[] = []
    for (const file of sourceFiles('src')) {
      const text = readFileSync(file, 'utf8')
      const used = [
        ...text.matchAll(/\bt\(\s*'([a-zA-Z]+\.[a-zA-Z.]+)'/g),
        ...text.matchAll(/new AppError\(\s*'([a-zA-Z]+\.[a-zA-Z.]+)'/g),
        ...text.matchAll(/error: '([a-zA-Z]+\.[a-zA-Z]+)'/g),
      ].map((m) => m[1])
      for (const key of used) if (!hasMessage(key)) missing.push(`${file}: ${key}`)
    }
    expect(missing).toEqual([])
  })
})
