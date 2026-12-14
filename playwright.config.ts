import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', fullyParallel: false, workers: 1, timeout: 45000,
  use: { baseURL: 'http://localhost:3100', headless: true, trace: 'retain-on-failure', channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: 'npm run build && npx concurrently -k "next start -p 3100" "tsx server/index.ts"',
    url: 'http://localhost:3100', reuseExistingServer: false, timeout: 120000,
    // Never let a developer's production .env.local route tests to live rooms.
    env: { NEXT_PUBLIC_SOCKET_URL: 'http://localhost:3101', PORT: '3101', ALLOWED_ORIGINS: 'http://localhost:3100', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', FRIENDS_FILE: 'test-results/friends.json' },
  }, reporter: 'list',
});
