import { NextResponse, type NextRequest } from 'next/server'
import { PATH_HEADER } from '@/lib/pathHeader'

// Tells the pages which address was opened, so that logging in leads back to it and a club's
// layout can tell a sign-up's page from the club's other pages. Always set here: a value sent
// by the browser is replaced.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers)
  headers.set(PATH_HEADER, request.nextUrl.pathname)
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: ['/((?!_next/).*)'] }
