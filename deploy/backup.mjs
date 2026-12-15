// Copies the database to BACKUP_DIR/app-YYYY-MM-DD.db and keeps the newest
// BACKUP_KEEP copies (14 if unset). Run by badminton-backup.service. The copy
// is a consistent snapshot even while the app is writing.
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const source = process.env.DATABASE_PATH
const dir = process.env.BACKUP_DIR
const keep = Number(process.env.BACKUP_KEEP) > 0 ? Math.floor(Number(process.env.BACKUP_KEEP)) : 14
if (!source || !dir) throw new Error('Set DATABASE_PATH and BACKUP_DIR.')

if (!existsSync(source)) {
  console.log(`No database at ${source} yet: nothing to back up.`)
  process.exit(0)
}

mkdirSync(dir, { recursive: true, mode: 0o750 })
const target = join(dir, `app-${new Date().toISOString().slice(0, 10)}.db`)
rmSync(target, { force: true }) // a second run on the same day replaces that day's copy
const db = new DatabaseSync(source)
try {
  db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`)
} finally {
  db.close()
}
console.log(`Backed up to ${target}`)

const copies = readdirSync(dir)
  .filter((name) => /^app-\d{4}-\d{2}-\d{2}\.db$/.test(name))
  .sort()
for (const name of copies.slice(0, -keep)) {
  rmSync(join(dir, name))
  console.log(`Removed old backup ${name}`)
}
