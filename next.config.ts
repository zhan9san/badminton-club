import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets the behavior tests build into their own folder while `npm run dev` keeps running.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default nextConfig
