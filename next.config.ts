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
  allowedDevOrigins: localAddresses,
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default nextConfig
