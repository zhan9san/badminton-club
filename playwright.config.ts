import { defineConfig, devices } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const PORT = 3100
// A second server with the bot check on, for the scenarios tagged @human-check.
const HUMAN_CHECK_PORT = 3101

// Cloudflare's published Turnstile test keys: the box always passes and the server
// accepts that pass. They are not secrets. They need internet access to Cloudflare.
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
const turnstileTestKeys = {
  TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
}

// The test server and the test steps share these settings and the same database file.
export const testEnv = {
  DATABASE_PATH: 'data/test.db',
  AUTH_SECRET: 'test-only-secret',
  MAIL_MODE: 'dev',
  TEST_CLOCK: '1',
  PLATFORM_OWNER_EMAIL: 'owner@example.test',
  EMAIL_DAILY_LIMIT: '1000000',
  CODES_PER_IP_PER_DAY: '1000000',
  APP_URL: `http://localhost:${PORT}`,
  QUIET_DEV_MAIL: '1',
}
Object.assign(process.env, testEnv)

const testDir = defineBddConfig({
  features: 'features/*.feature',
  steps: 'features/steps/*.ts',
  outputDir: '.features-gen',
})

export default defineConfig({
  testDir,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Pixel 5'],
    viewport: { width: 360, height: 780 },
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'app', grepInvert: /@human-check/ },
    { name: 'human-check', grep: /@human-check/, use: { baseURL: `http://localhost:${HUMAN_CHECK_PORT}` } },
  ],
  // Started one after the other: the second server uses the first one's build and database.
  webServer: [
    {
      command: `node -e "for (const s of ['', '-wal', '-shm']) require('fs').rmSync('data/test.db' + s, { force: true })" && next build && next start -p ${PORT}`,
      url: `http://localhost:${PORT}/login`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: { ...testEnv, NEXT_DIST_DIR: '.next-test', NEXT_TELEMETRY_DISABLED: '1' },
    },
    {
      command: `next start -p ${HUMAN_CHECK_PORT}`,
      url: `http://localhost:${HUMAN_CHECK_PORT}/login`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...testEnv,
        ...turnstileTestKeys,
        APP_URL: `http://localhost:${HUMAN_CHECK_PORT}`,
        NEXT_DIST_DIR: '.next-test',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
  ],
})
