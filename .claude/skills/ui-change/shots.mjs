// Pictures for UI changes, kept in draft/ (ignored by git).
//
//   node .claude/skills/ui-change/shots.mjs app <dir> [--lang en|zh] [--only a,b] [--port 3200]
//       Seeds a demo database in <dir>, runs the app on it and saves phone-size screenshots of the
//       main screens as <dir>/<screen>.png.
//   node .claude/skills/ui-change/shots.mjs init <dir>
//       Starts a mockup page in <dir> from the template: index.html and style.src.css.
//   node .claude/skills/ui-change/shots.mjs css <dir>
//       Builds <dir>/style.css from <dir>/style.src.css with the app's Tailwind.
//   node .claude/skills/ui-change/shots.mjs page <dir>/index.html
//       Saves each element with data-shot="name" in the page as <dir>/name.png.
//   node .claude/skills/ui-change/shots.mjs icon <name> [<name> ...]
//       Prints the app's icons (lucide-react, e.g. house, calendar-days) as SVG for a mockup.

import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../..')
const require = createRequire(join(root, 'package.json'))
const PASSWORD = 'password123'
const PHONE = { width: 390, height: 844 }

const [command, target, ...rest] = process.argv.slice(2)
const option = (name, fallback) => {
  const i = rest.indexOf(`--${name}`)
  return i >= 0 ? rest[i + 1] : fallback
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

async function waitFor(url, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 1000))
  }
  fail(`${url} did not answer within ${ms / 1000}s`)
}

// The screens to capture: who looks, the file name, the path and whether to take the whole page.
function screens(ids) {
  const wed = `/c/${ids.wed}`
  return [
    [null, 'login', '/login'],
    ['owner', 'no-club-welcome', '/'],
    ['owner', 'no-club-me', '/me'],
    ['amy', 'member-home', wed],
    ['amy', 'member-matches', `${wed}/matches`],
    ['amy', 'member-history', `${wed}/history`],
    ['amy', 'member-sessions', `${wed}/sessions`],
    ['amy', 'member-session', `${wed}/sessions/${ids.session}`],
    ['amy', 'member-signups', `${wed}/signups`],
    ['amy', 'member-signup', `${wed}/signups/${ids.signup}`],
    ['amy', 'member-me', `${wed}/me`],
    ['amy', 'empty-sessions', `/c/${ids.sun}/sessions`],
    ['jack', 'admin-home', wed],
    ['jack', 'admin-session', `${wed}/sessions/${ids.session}`],
    ['jack', 'admin-new-session', `${wed}/sessions/new`],
    ['jack', 'admin-signup', `${wed}/signups/${ids.signup}`],
    ['jack', 'admin-members', `${wed}/members`],
    ['jack', 'admin-settings', `${wed}/settings`],
    ['jack', 'admin-me', `${wed}/me`],
  ]
}

const EMAILS = { owner: 'owner@example.com', jack: 'admin@example.com', amy: 'amy@example.com' }

// Takes the whole page with fixed bars where they sit on the phone: the window is made as tall as
// the page, so the tab bar ends up at the bottom instead of over the middle.
async function capture(page, base, path, file) {
  await page.setViewportSize(PHONE)
  await page.goto(base + path)
  await page.waitForLoadState('networkidle')
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' })
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.setViewportSize({ width: PHONE.width, height: Math.max(PHONE.height, height) })
  await page.screenshot({ path: file })
}

async function app() {
  if (!target) fail('Usage: shots.mjs app <dir> [--lang en|zh] [--only a,b] [--port 3200]')
  const out = resolve(target)
  const lang = option('lang', 'en')
  const port = option('port', '3200')
  const only = option('only', '')
    .split(',')
    .filter(Boolean)
  mkdirSync(out, { recursive: true })
  const db = join(out, 'demo.db')
  for (const suffix of ['', '-wal', '-shm']) rmSync(db + suffix, { force: true })

  const seed = spawnSync('npx', ['tsx', '--env-file=.env.development', 'scripts/seed.ts'], {
    cwd: root,
    env: { ...process.env, DATABASE_PATH: db },
    encoding: 'utf8',
  })
  if (seed.status !== 0) fail(`Seeding failed:\n${seed.stdout}\n${seed.stderr}`)

  const sql = new DatabaseSync(db)
  sql.prepare('UPDATE accounts SET language = ?').run(lang)
  const one = (query, ...args) => sql.prepare(query).get(...args)?.id
  const adminClub = (email) =>
    one(
      `SELECT c.id FROM clubs c JOIN players p ON p.club_id = c.id JOIN accounts a ON a.id = p.account_id
       WHERE a.email = ? AND p.role = 'admin'`,
      email,
    )
  const ids = { wed: adminClub(EMAILS.jack), sun: adminClub(EMAILS.amy) }
  ids.session = one(`SELECT id FROM sessions WHERE club_id = ? AND status = 'active'`, ids.wed)
  ids.signup = one('SELECT id FROM signups WHERE club_id = ?', ids.wed)
  sql.close()

  // .next-test is already listed in tsconfig.json, so the dev server leaves the file alone.
  const log = openSync(join(out, 'dev.log'), 'w')
  const server = spawn('npx', ['next', 'dev', '-p', port], {
    cwd: root,
    env: { ...process.env, DATABASE_PATH: db, NEXT_DIST_DIR: '.next-test', QUIET_DEV_MAIL: '1', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', log, log],
    detached: true,
  })
  const stop = () => {
    try {
      process.kill(-server.pid, 'SIGTERM')
    } catch {}
  }
  process.on('exit', stop)
  const base = `http://localhost:${port}`
  await waitFor(`${base}/login`, 180_000)

  const { chromium } = require('@playwright/test')
  const browser = await chromium.launch()
  const pages = {}
  async function as(who) {
    if (pages[who]) return pages[who]
    const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 })
    // Log in in English so the labels are known, then switch to the language wanted.
    await context.addCookies([{ name: 'bc_lang', value: 'en', url: base }])
    const page = await context.newPage()
    if (who) {
      await page.goto(`${base}/login`)
      await page.getByText('Use password instead').click()
      await page.getByLabel('Email').fill(EMAILS[who])
      await page.getByLabel('Password').fill(PASSWORD)
      await page.getByRole('button', { name: 'Log in' }).click()
      await page.waitForURL((url) => !url.pathname.startsWith('/login'))
    }
    await context.addCookies([{ name: 'bc_lang', value: lang, url: base }])
    pages[who] = page
    return page
  }

  for (const [who, name, path] of screens(ids)) {
    if (only.length && !only.includes(name)) continue
    await capture(await as(who), base, path, join(out, `${name}.png`))
    console.log(`saved ${join(out, `${name}.png`)}`)
  }
  await browser.close()
  stop()
}

function init() {
  if (!target) fail('Usage: shots.mjs init <dir>')
  const out = resolve(target)
  mkdirSync(out, { recursive: true })
  for (const file of ['index.html', 'style.src.css']) {
    const to = join(out, file)
    if (existsSync(to)) console.log(`kept ${to}`)
    else {
      copyFileSync(join(here, 'template', file), to)
      console.log(`wrote ${to}`)
    }
  }
}

async function css() {
  if (!target) fail('Usage: shots.mjs css <dir>')
  const out = resolve(target)
  const from = join(out, 'style.src.css')
  if (!existsSync(from)) fail(`${from} not found; run "shots.mjs init ${target}" first`)
  const postcss = require('postcss')
  const tailwind = require('@tailwindcss/postcss')
  // Tailwind finds its files from the stylesheet's own folder, which is inside the project.
  const result = await postcss([tailwind({ base: out })]).process(readFileSync(from, 'utf8'), { from })
  writeFileSync(join(out, 'style.css'), result.css)
  console.log(`wrote ${join(out, 'style.css')}`)
}

async function page() {
  if (!target) fail('Usage: shots.mjs page <dir>/index.html')
  const file = resolve(target)
  const { chromium } = require('@playwright/test')
  const browser = await chromium.launch()
  const view = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 })
  await view.goto(pathToFileURL(file).href)
  await view.waitForLoadState('load')
  const shots = await view.locator('[data-shot]').all()
  if (shots.length === 0) fail('No element with data-shot="name" in the page.')
  for (const shot of shots) {
    const name = await shot.getAttribute('data-shot')
    const to = join(dirname(file), `${name}.png`)
    await shot.screenshot({ path: to })
    console.log(`saved ${to}`)
  }
  await browser.close()
}

async function icon() {
  const names = [target, ...rest].filter(Boolean)
  if (names.length === 0) fail('Usage: shots.mjs icon <name> [<name> ...]')
  for (const name of names) {
    const file = join(root, 'node_modules/lucide-react/dist/esm/icons', `${name}.mjs`)
    if (!existsSync(file)) fail(`No icon "${name}"; see https://lucide.dev/icons for names`)
    const { __iconData } = await import(pathToFileURL(file).href)
    const parts = __iconData.node.map(([tag, attrs]) => {
      const list = Object.entries(attrs)
        .filter(([key]) => key !== 'key')
        .map(([key, value]) => `${key}="${value}"`)
      return `<${tag} ${list.join(' ')}/>`
    })
    console.log(
      `<svg aria-hidden="true" class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</svg>`,
    )
  }
}

const commands = { app, init, css, page, icon }
if (!commands[command]) fail('Commands: app, init, css, page, icon. See the top of this file.')
await commands[command]()
