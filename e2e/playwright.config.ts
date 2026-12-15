import { defineConfig, devices } from '@playwright/test'
import { FAKE_SUPABASE_URL } from './fakeBackend'

const PORT = 4173

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  // keep results at the repo root (gitignored, uploaded by CI on failure)
  outputDir: '../test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  // builds the real app against the fake Supabase URL, then serves the bundle
  webServer: {
    cwd: '..',
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: FAKE_SUPABASE_URL,
      VITE_SUPABASE_ANON_KEY: 'e2e-anon-key',
    },
  },
})
