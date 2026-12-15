// Headless smoke test: node scripts/smoke.mjs <url>   (needs Chrome/Chromium; set CHROME_PATH if not /usr/bin/google-chrome)
// Uses fresh browser profiles: one that picks "Start with an empty list", one that picks "Load 49 starter spots".
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:4173/my-tendie-list/';
const shots = process.env.SHOTS_DIR ?? '/tmp/tendie-compat';
mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const step = (m) => console.log('✓ ' + m);
const assert = (c, m) => { if (!c) throw new Error('FAILED: ' + m); };
const errors = [];

async function freshPage() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const logoRequests = [];
  page.on('request', (r) => { if (new URL(r.url()).pathname.includes('/logos/')) logoRequests.push(r.url()); });
  return { ctx, page, logoRequests };
}

// Fails if any rendered text, accessible name, attribute text or manifest mentions the old source name.
const mentions = [];
async function checkNoMention(page, label) {
  const re = /tendie\s*dex/i;
  const found = await page.evaluate(() => {
    const parts = [document.title, document.body.innerText];
    for (const el of document.querySelectorAll('*')) for (const a of el.attributes) parts.push(a.value);
    for (const m of document.querySelectorAll('meta')) parts.push(m.content);
    return parts.join('\n');
  });
  if (re.test(found)) mentions.push(label + ' (page)');
  const man = await page.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); return l ? (await fetch(l.href)).text() : ''; });
  if (re.test(man)) mentions.push(label + ' (manifest)');
  step('no mention of the old source name on: ' + label);
}

const welcome = (page) => page.getByTestId('welcome');

// ---------- Profile A: decline the preload ----------
{
  const { ctx, page, logoRequests } = await freshPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await welcome(page).waitFor();
  await page.screenshot({ path: shots + '/welcome.png' });
  step('fresh profile: welcome prompt shown');
  await checkNoMention(page, 'welcome screen');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(1500); // let the service worker finish installing
  await page.reload({ waitUntil: 'networkidle' });
  await welcome(page).waitFor();
  step('prompt still shown after reload before choosing');

  await page.getByTestId('welcome-empty').click();
  await page.getByTestId('empty-list').waitFor();
  await page.getByRole('tab', { name: /All \(0\)/ }).waitFor();
  await page.screenshot({ path: shots + '/empty.png' });
  step('"Start with an empty list" -> friendly empty state');
  await checkNoMention(page, 'empty list');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('empty-list').waitFor();
  assert((await welcome(page).count()) === 0, 'prompt not shown again after choosing empty');
  step('choice remembered: no prompt after reload');

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Load starter spots' }).click();
  await page.getByText('Added 49 starter spots').waitFor();
  await page.getByRole('button', { name: 'Load starter spots' }).click();
  await page.getByText('All 49 starter spots are already on your list').waitFor();
  step('Settings "Load starter spots": added 49, second tap added none');
  await checkNoMention(page, 'settings after loading starter spots');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('tab', { name: /Plan to Try \(49\)/ }).waitFor();

  // go back to empty to check logo downloads: delete is heavy, so use a third profile below
  assert(logoRequests.length > 0, 'logos fetched once spots were loaded');
  await ctx.close();
}

// ---------- Profile B: accept the preload ----------
{
  const { ctx, page, logoRequests } = await freshPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await welcome(page).waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(1500);
  const before = logoRequests.length;
  await page.getByTestId('welcome-seed').click();
  await page.getByRole('tab', { name: /Plan to Try \(49\)/ }).waitFor();
  step('"Load 49 starter spots" -> 49 spots in Plan to Try (logo requests before choosing: ' + before + ', after: ' + logoRequests.length + ')');
  assert(before === 0, 'no seed logos downloaded before choosing to load them');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /Plan to Try \(49\)/ }).waitFor();
  assert((await welcome(page).count()) === 0, 'prompt not shown again');
  step('choice remembered: no prompt after reload');
  await page.getByRole('tab', { name: /Plan to Try/ }).click();

  assert((await page.getByTestId('spot-row').count()) === 49, '49 rows');
  await page.waitForTimeout(1000);
  const logos = await page.locator('[data-testid=spot-row] img').evaluateAll((imgs) => imgs.filter((i) => i.complete && i.naturalWidth > 0).length);
  step('rows rendered, ' + logos + ' logos loaded');
  await page.screenshot({ path: shots + '/list.png' });

  await page.getByTestId('spot-row').first().click();
  await page.locator('h1.title').waitFor();
  const name = await page.getByRole('textbox', { name: 'Name' }).inputValue();
  await page.getByRole('button', { name: 'Flavor 4 stars' }).click();
  await page.getByRole('button', { name: 'Texture 5 stars' }).click();
  assert((await page.getByTestId('overall').innerText()) === '4.50 / 5', 'overall 4.50');
  step('rated "' + name + '" -> 4.50 / 5');

  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'tendie.png', mimeType: 'image/png', buffer: readFileSync(new URL('../public/icons/icon-512.png', import.meta.url)) });
  await page.locator('.thumb img').first().waitFor({ timeout: 10000 });
  step('photo added to the strip');
  await checkNoMention(page, 'spot page');
  await page.screenshot({ path: shots + '/detail.png', fullPage: true });

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('overall').waitFor();
  assert((await page.getByTestId('overall').innerText()) === '4.50 / 5', 'rating persisted');
  await page.locator('.thumb img').first().waitFor({ timeout: 10000 });
  step('rating and photo persisted after reload');

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('tab', { name: /Tried \(1\)/ }).click();
  assert((await page.locator('.rank').first().innerText()) === '#1', 'ranked #1');
  step('spot shows in Tried as #1');
  await checkNoMention(page, 'list with a rated spot');

  // Settings load must not disturb the rating
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Load starter spots' }).click();
  await page.getByText('All 49 starter spots are already on your list').waitFor();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup (.zip)' }).click()]);
  const path = shots + '/' + dl.suggestedFilename();
  await dl.saveAs(path);
  step('exported backup ' + dl.suggestedFilename());
  await page.locator('input[type=file]').setInputFiles(path);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByText('Restored 49 spots').waitFor();
  step('re-imported backup (Restored 49 spots)');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('tab', { name: /Tried \(1\)/ }).waitFor();
  assert((await welcome(page).count()) === 0, 'no prompt after restore');

  // delete one seed spot, then load missing ones from Settings
  await page.getByRole('tab', { name: /Plan to Try/ }).click();
  await page.getByTestId('spot-row').first().click();
  await page.getByRole('button', { name: 'Delete spot' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('tab', { name: /Plan to Try \(47\)/ }).waitFor();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Load starter spots' }).click();
  await page.getByText('Added 1 starter spot', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('tab', { name: /Tried \(1\)/ }).waitFor();
  step('deleted a seed spot, Settings re-added exactly 1, rating kept');

  // let seed logos be copied into IndexedDB
  await page.waitForTimeout(2000);
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  assert(sw, 'service worker active');
  const precached = await page.evaluate(async () => {
    let n = 0;
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (new URL(r.url).pathname.includes('/logos/')) n++;
    return n;
  });
  await ctx.setOffline(true);
  await page.goto(url, { waitUntil: 'load' });
  await page.getByRole('tab', { name: /Plan to Try \(48\)/ }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1000);
  const offlineLogos = await page.locator('[data-testid=spot-row] img').evaluateAll((imgs) => imgs.filter((i) => i.complete && i.naturalWidth > 0).length);
  const rows = await page.getByTestId('spot-row').count();
  assert(offlineLogos > 0 && offlineLogos === (await page.locator('[data-testid=spot-row] img').count()), 'logos show offline (' + offlineLogos + '/' + rows + ')');
  await page.screenshot({ path: shots + '/offline.png' });
  step('service worker active; app and ' + offlineLogos + ' visible seed logos load offline (' + precached + ' logos in Cache Storage)');
  await ctx.setOffline(false);
  await ctx.close();
}

// ---------- Profile C: decline, and confirm no seed logos are downloaded ----------
{
  const { ctx, page, logoRequests } = await freshPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await welcome(page).waitFor();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(2000);
  await page.getByTestId('welcome-empty').click();
  await page.getByTestId('empty-list').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const cached = await page.evaluate(async () => {
    let n = 0;
    for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (new URL(r.url).pathname.includes('/logos/')) n++;
    return n;
  });
  assert(logoRequests.length === 0 && cached === 0, 'declining downloads no seed logos (requests ' + logoRequests.length + ', cached ' + cached + ')');
  step('declining the preload downloaded 0 seed logos');
  await ctx.close();
}

// ---------- Profile D: fresh device reached through the Settings link; restore initializes the list ----------
{
  const { ctx, page } = await freshPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await welcome(page).waitFor();
  await page.getByTestId('welcome-empty').click();
  await page.getByTestId('empty-list').waitFor();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[type=file]').setInputFiles(shots + '/my-tendie-list-backup-' + new Date().toLocaleDateString('en-CA') + '.zip').catch(async () => {
    const files = (await import('node:fs')).readdirSync(shots).filter((f) => f.endsWith('.zip'));
    await page.locator('input[type=file]').setInputFiles(shots + '/' + files[0]);
  });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByText('Restored 49 spots').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /All \(49\)/ }).waitFor();
  assert((await welcome(page).count()) === 0, 'no prompt after restoring a backup');
  step('backup restored on a device that started empty: 49 spots, no prompt');
  await ctx.close();
}

assert(errors.length === 0, 'no page errors: ' + errors.join('; '));
assert(mentions.length === 0, 'old source name found on: ' + mentions.join(', '));
await browser.close();
console.log('SMOKE OK');
