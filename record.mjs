// Records a real tour of the public KirakuStore landing page, including the
// interactive vault simulator, in headless Chromium on GitHub's servers.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'https://kirakustore.com';
fs.mkdirSync('raw', { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: 'raw', size: { width: 1280, height: 720 } },
});
const page = await ctx.newPage();
const pause = (ms) => page.waitForTimeout(ms);
const step = async (label, fn) => { try { await fn(); } catch (e) { console.error(`[skip] ${label}: ${e.message.split('\n')[0]}`); } };
const click = (name, nth = 0) => page.getByRole('button', { name, exact: true }).nth(nth).click({ timeout: 3000 });

await step('load', async () => { await page.goto(BASE, { waitUntil: 'domcontentloaded' }); });
await pause(3200); // hero + animated logo

await step('scroll to vault', async () => {
  const vault = page.locator('text=kirakustore.com / vault').first();
  await vault.scrollIntoViewIfNeeded({ timeout: 5000 });
  await page.mouse.wheel(0, 120);
});
await pause(1800);

// Use the lower-ranked items so they climb
await step('use #3', async () => { await click('Use', 2); await pause(700); await click('Use', 2); await pause(700); await click('Use', 2); });
await pause(1500);
await step('use #4', async () => { await click('Use', 3); await pause(700); await click('Use', 3); });
await pause(1800);

// Time passes: unused items fade
await step('skip 30 days', async () => { await click('Skip 30 days'); });
await pause(2300);
await step('simulate 404', async () => { await click('Simulate a 404'); });
await pause(2300);
await step('verify', async () => { await click('Verify', 0); });
await pause(1500);
await step('reset', async () => { await click('Reset'); });
await pause(1200);

// Quick pass through the rest of the page, then the FAQ
for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 650); await pause(750); }
await step('faq', async () => {
  const faq = page.locator('#faq details summary').first();
  await faq.scrollIntoViewIfNeeded({ timeout: 4000 });
  await pause(500);
  await faq.click({ timeout: 3000 });
});
await pause(1800);

await ctx.close(); // flushes the video
await browser.close();
const f = fs.readdirSync('raw').find((n) => n.endsWith('.webm'));
if (!f) { console.error('no video produced'); process.exit(1); }
fs.renameSync(`raw/${f}`, 'raw/demo.webm');
console.log('recorded raw/demo.webm');
