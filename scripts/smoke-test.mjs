// Headless smoke test: builds are served with `vite preview`, loaded in Chromium (software WebGL),
// and we verify that the landing slider renders, a match starts and no runtime errors occur.
// Usage: npm run build && npm run test:smoke
import fs from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const outDir = 'test-results';
fs.mkdirSync(outDir, { recursive: true });

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures += 1;
};

const server = await preview({ preview: { port: PORT, strictPort: true, host: 'localhost' } });
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
});

async function runScenario(name, contextOptions, query = '') {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()}`));

  await page.goto(URL + query, { waitUntil: 'load' });
  await page.waitForSelector('#loading-screen.done', { state: 'attached', timeout: 60000 });
  check(true, `[${name}] loading screen finished`);

  const cardCount = await page.locator('.landing-card').count();
  const rosterSize = await page.evaluate(() => window.__sumoApp.landing.cards.length);
  check(cardCount > 0 && cardCount === rosterSize, `[${name}] slider rendered ${cardCount} cards`);

  const activeBefore = await page.locator('#slider-position').textContent();
  await page.click('#slider-next');
  await page.waitForFunction((prev) => document.getElementById('slider-position').textContent !== prev, activeBefore);
  check(true, `[${name}] next arrow moves the slider (${activeBefore} -> ${await page.locator('#slider-position').textContent()})`);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, `[${name}] no horizontal page overflow`);

  await page.screenshot({ path: `${outDir}/${name}-landing.png` });

  await page.click('#btn-start-brawl');
  await page.waitForFunction(() => window.__sumoApp.matchActive === true, null, { timeout: 15000 });
  await page.waitForTimeout(5000);
  const sumoCount = await page.evaluate(() => window.__sumoApp.sumos.length);
  check(sumoCount >= 2, `[${name}] match running with ${sumoCount} sumos`);
  await page.screenshot({ path: `${outDir}/${name}-match.png` });

  check(errors.length === 0, `[${name}] no runtime errors${errors.length ? '\n    ' + errors.join('\n    ') : ''}`);
  await context.close();
}

try {
  await runScenario('desktop', { viewport: { width: 1280, height: 800 } });
  await runScenario('mobile', {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  }, '?quality=low');
} catch (err) {
  console.error(err);
  failures += 1;
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

if (failures > 0) {
  console.error(`\nSmoke test failed (${failures} problem${failures === 1 ? '' : 's'}).`);
  process.exit(1);
}
console.log('\nSmoke test passed.');
