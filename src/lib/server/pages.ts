import { notFound } from 'next/navigation'
import { isAppError } from './errors'

// Turns "not found / not allowed" service errors into a 404 page, so non-members learn nothing.
export function orNotFound<T>(fn: () => T): T {
  try {
    return fn()
  } catch (error) {
    if (isAppError(error)) notFound()
    throw error
  }
}
