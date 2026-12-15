import { defineConfig, devices } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const PORT = 3100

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
  webServer: {
    command: `node -e "for (const s of ['', '-wal', '-shm']) require('fs').rmSync('data/test.db' + s, { force: true })" && next build && next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: { ...testEnv, NEXT_DIST_DIR: '.next-test', NEXT_TELEMETRY_DISABLED: '1' },
  },
})
