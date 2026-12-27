// 대시보드 화면 테스트 설정. 사이트 테스트(playwright.config.ts)와 따로 돈다.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './ui',
  testMatch: '*.spec.mjs',
  outputDir: '../../test-results-dashboard',
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4610' },
  webServer: {
    command: 'node scripts/dashboard-serve.mjs --port=4610',
    cwd: '../..',
    url: 'http://127.0.0.1:4610/dashboard/',
  },
});
