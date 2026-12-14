import type { Config } from './config'
import type { Db } from './db'

// Everything a service needs: the database, the current time and settings.
export interface Ctx {
  db: Db
  now: number
  config: Config
}

export const MINUTE = 60_000
export const DAY = 24 * 60 * MINUTE
