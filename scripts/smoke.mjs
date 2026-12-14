// Headless smoke test: node scripts/smoke.mjs <url>   (needs Chrome/Chromium; set CHROME_PATH if not /usr/bin/google-chrome)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:4173/my-tendie-list/';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const step = (m) => console.log('✓ ' + m);
const assert = (c, m) => { if (!c) throw new Error('FAILED: ' + m); };

await page.goto(url, { waitUntil: 'networkidle' });
await page.getByRole('tab', { name: /Plan to Try \(49\)/ }).waitFor();
step('loaded with 49 seeded spots in Plan to Try');
await page.getByRole('tab', { name: /Plan to Try/ }).click();
assert((await page.getByTestId('spot-row').count()) === 49, '49 rows');
const logos = await page.locator('[data-testid=spot-row] img').evaluateAll((imgs) => imgs.filter((i) => i.complete && i.naturalWidth > 0).length);
step('rows rendered, ' + logos + ' logos loaded');
await page.screenshot({ path: '/tmp/tendie-compat/list.png' });

await page.getByTestId('spot-row').first().click();
await page.locator('h1.title').waitFor(); const name = await page.getByRole('textbox', { name: 'Name' }).inputValue();
await page.getByRole('button', { name: 'Flavor 4 stars' }).click();
await page.getByRole('button', { name: 'Texture 5 stars' }).click();
assert((await page.getByTestId('overall').innerText()) === '4.50 / 5', 'overall 4.50');
step('rated "' + name + '" -> 4.50 / 5');

// photo from library (PNG in -> JPEG out)
await page.locator('input[type=file][multiple]').setInputFiles({ name: 'tendie.png', mimeType: 'image/png', buffer: readFileSync(new URL('../public/icons/icon-512.png', import.meta.url)) });
await page.locator('.thumb img').first().waitFor({ timeout: 10000 });
step('photo added to the strip');
await page.screenshot({ path: '/tmp/tendie-compat/detail.png', fullPage: true });

await page.reload({ waitUntil: 'networkidle' });
await page.getByTestId('overall').waitFor();
assert((await page.getByTestId('overall').innerText()) === '4.50 / 5', 'rating persisted');
await page.locator('.thumb img').first().waitFor({ timeout: 10000 });
step('rating and photo persisted after reload');

await page.getByRole('button', { name: 'Back', exact: true }).click();
await page.getByRole('tab', { name: /Tried \(1\)/ }).click();
assert((await page.locator('.rank').first().innerText()) === '#1', 'ranked #1');
step('spot shows in Tried as #1');

await page.getByRole('button', { name: 'Settings' }).click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup (.zip)' }).click()]);
const path = '/tmp/tendie-compat/' + dl.suggestedFilename();
await dl.saveAs(path);
step('exported backup ' + dl.suggestedFilename());
await page.locator('input[type=file]').setInputFiles(path);
await page.getByRole('button', { name: 'Import', exact: true }).click();
await page.getByText('Restored 49 spots').waitFor();
step('re-imported backup (Restored 49 spots)');

const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
assert(sw, 'service worker active');
await ctx.setOffline(true);
await page.goto(url, { waitUntil: 'load' });
await page.getByRole('tab', { name: /Tried \(1\)/ }).waitFor({ timeout: 10000 });
step('service worker active; app loads offline');
await ctx.setOffline(false);
assert(errors.length === 0, 'no page errors: ' + errors.join('; '));
await browser.close();
console.log('SMOKE OK');
