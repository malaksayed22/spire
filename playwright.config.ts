import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { defineConfig } from '@playwright/test';

const PORT = 8799;

/** Uses the Chromium that Playwright already downloaded when its build differs from this package's pin. */
const findInstalledChromium = (): string | undefined => {
  if (process.env.PW_CHROMIUM_PATH) return process.env.PW_CHROMIUM_PATH;
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(process.env.LOCALAPPDATA ?? '', 'ms-playwright'), join(homedir(), '.cache', 'ms-playwright')];
  for (const root of roots) {
    if (!root || !existsSync(root)) continue;
    const builds = readdirSync(root).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse();
    for (const build of builds) {
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const candidate = join(root, build, rel);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
};

export default defineConfig({
  testDir: 'e2e/spire-conformance',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'docs/conformance/last-run.json' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: findInstalledChromium() },
    trace: 'off',
  },
  webServer: {
    command: 'npx tsx server/index.ts',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      SPIRE_DB: ':memory:',
      SPIRE_STATIC_DIR: 'dist',
      SPIRE_STEP_DELAY_SCALE: '0.2',
      SPIRE_ENABLE_DEBUG_ROUTES: '1',
      NODE_OPTIONS: '--disable-warning=ExperimentalWarning',
    },
  },
});
