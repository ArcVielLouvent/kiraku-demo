// Records a real tour of the public KirakuStore landing page in headless Chromium.
// Runs on GitHub's servers, so the local laptop is not involved.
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

async function smoothScroll(px, ms) {
  const steps = Math.max(1, Math.round(ms / 20));
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, px / steps); await pause(20); }
}

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await pause(3500); // hero + animated logo

  const total = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const chunk = 620;
  const chunks = Math.min(7, Math.ceil(total / chunk));
  for (let i = 0; i < chunks; i++) {
    await smoothScroll(chunk, 900);
    await pause(1300);
  }

  // open the first FAQ item if it exists
  const faq = page.locator('#faq details summary').first();
  if (await faq.count()) {
    await faq.scrollIntoViewIfNeeded();
    await pause(800);
    await faq.click();
    await pause(1800);
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await pause(2500);
} catch (e) {
  console.error('record error:', e.message);
}

await ctx.close(); // flushes the video file
await browser.close();
const f = fs.readdirSync('raw').find((n) => n.endsWith('.webm'));
if (!f) { console.error('no video produced'); process.exit(1); }
fs.renameSync(`raw/${f}`, 'raw/demo.webm');
console.log('recorded raw/demo.webm');
