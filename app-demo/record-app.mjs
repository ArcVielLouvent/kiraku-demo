// Records the REAL KirakuStore app (running locally against a seeded Supabase)
// in headless Chromium. Selectors come from the app's own components.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:3100';
const EMAIL = process.env.DEMO_EMAIL || 'demo@kiraku.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'Demo-pass-12345';
fs.mkdirSync('raw', { recursive: true });
fs.mkdirSync('output/shots', { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: 1600, height: 900 },
  recordVideo: { dir: 'raw', size: { width: 1600, height: 900 } },
});
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
const pause = (ms) => page.waitForTimeout(ms);
let shotN = 0;
const shot = async (label) => { try { await page.screenshot({ path: `output/shots/${String(++shotN).padStart(2, '0')}-${label}.png` }); } catch {} };
const step = async (label, fn) => { try { await fn(); console.log(`[ok] ${label}`); } catch (e) { console.error(`[skip] ${label}: ${e.message.split('\n')[0]}`); await shot(`FAILED-${label.replace(/\W+/g, '-')}`); } };
const row = (title) => page.locator('li.item', { hasText: title }).first();

await step('login', async () => {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await pause(1200);
  await page.getByRole('tab', { name: 'Password' }).click();
  await pause(500);
  await page.locator('#p-pw input[name="email"]').first().pressSequentially(EMAIL, { delay: 45 });
  await page.locator('#p-pw input[name="password"]').first().pressSequentially(PASSWORD, { delay: 45 });
  await pause(500);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 20000 });
});
await pause(2500); // stats + ranked vault
await shot('vault');

await step('filter by tag', async () => {
  await page.locator('nav[aria-label="Filter by tag"] a', { hasText: /^auth$/ }).click();
  await pause(2000);
  await page.locator('nav[aria-label="Filter by tag"] a', { hasText: /^All$/ }).click();
  await pause(1500);
});

await step('copy Docker prune x6 (climbs the ranking)', async () => {
  const btn = row('Docker prune safely').getByRole('button', { name: /^Cop(y|ied)$/ });
  for (let i = 0; i < 6; i++) { await btn.click(); await pause(650); }
  await pause(800);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await pause(2200);
});
await shot('after-copies');

await step('check a dead link', async () => {
  await row('Old migration notes').getByRole('button', { name: 'Check link' }).click();
  await pause(3500);
});
await shot('after-check-link');

await step('restore a low-health item', async () => {
  await row('CSS container query').getByRole('button', { name: 'Restore' }).click();
  await pause(2500);
});

await step('save a page copy', async () => {
  const r = row('Reference page');
  await r.getByRole('button', { name: 'Details' }).click();
  await pause(1500);
  await r.getByRole('button', { name: /Save page copy|Refresh copy/ }).click();
  await pause(3500);
});
await shot('page-copy');

await step('add a new item', async () => {
  const f = page.locator('#add-item');
  await f.scrollIntoViewIfNeeded();
  await f.locator('select[name="kind"]').evaluate((el) => { el.value = 'prompt'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await pause(500);
  await f.locator('input[name="tag"]').pressSequentially('writing', { delay: 40 });
  await f.locator('input[name="title"]').pressSequentially('Rewrite for clarity', { delay: 40 });
  await f.locator('textarea[name="body"]').pressSequentially('Rewrite the text below for a non-technical reader. Keep the meaning, cut the filler.', { delay: 18 });
  await pause(600);
  await f.getByRole('button', { name: 'Save to library' }).click();
  await pause(2500);
});
await shot('added');

await step('connect AI tools page', async () => {
  await page.goto(`${BASE}/connect`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await pause(2500); // let React finish hydrating before touching any text
  // The demo runs locally; show the production address like real users see it.
  await page.evaluate(({ from, to }) => {
    const swap = () => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) if (n.nodeValue.includes(from)) n.nodeValue = n.nodeValue.split(from).join(to);
    };
    swap();
    new MutationObserver(swap).observe(document.body, { subtree: true, childList: true, characterData: true });
  }, { from: BASE, to: 'https://kirakustore.com' });
  await pause(2500);
  await page.mouse.wheel(0, 420);
  await pause(2500);
});
await shot('connect');

await ctx.close();
await browser.close();
const f = fs.readdirSync('raw').find((n) => n.endsWith('.webm'));
if (!f) { console.error('no video produced'); process.exit(1); }
fs.renameSync(`raw/${f}`, 'raw/app-demo.webm');
console.log('recorded raw/app-demo.webm');
