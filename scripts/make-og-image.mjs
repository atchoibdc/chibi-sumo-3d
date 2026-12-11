// Regenerates public/og-image.png (1200x630) from a live match screenshot.
// Usage: npm run build && node scripts/make-og-image.mjs
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4174, strictPort: true, host: 'localhost' } });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('http://localhost:4174/?quality=high');
await page.waitForSelector('#loading-screen.done', { state: 'attached', timeout: 60000 });
await page.click('#btn-start-brawl');
await page.waitForFunction(() => window.__sumoApp.matchActive === true);
await page.waitForTimeout(2500);
// Hide the HUD chrome for a clean marketing shot
await page.addStyleTag({ content: '#ui-overlay { display: none !important; }' });
await page.screenshot({ path: 'public/og-image.png' });
await browser.close();
await new Promise((resolve) => server.httpServer.close(resolve));
console.log('Wrote public/og-image.png');
