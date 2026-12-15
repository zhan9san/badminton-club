import { networkInterfaces } from 'node:os'
import type { NextConfig } from 'next'

// This computer's own IPv4 addresses, so a phone on the same Wi-Fi can use `npm run dev`.
// Next.js only serves the page's scripts to localhost in development unless the host is allowed.
const localAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net && net.family === 'IPv4' && !net.internal)
  .map((net) => net!.address)

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets the behavior tests build into their own folder while `npm run dev` keeps running.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // deploy/push.sh builds a self-contained server with only the files it needs,
  // so the server doesn't need npm or the whole node_modules folder.
  output: process.env.NEXT_STANDALONE === '1' ? 'standalone' : undefined,
  // The image resizer is unused, and its native files are built for the Mac, not the server.
  outputFileTracingExcludes: { '*': ['node_modules/sharp/**', 'node_modules/@img/**'] },
  allowedDevOrigins: localAddresses,
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default nextConfig
