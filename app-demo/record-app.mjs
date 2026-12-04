// v2: a short story, captions, visible cursor, and a real MCP response.
// The REAL KirakuStore app runs locally against a seeded Supabase; this script films it.
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://localhost:3100';
const EMAIL = process.env.DEMO_EMAIL || 'demo@kiraku.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'Demo-pass-12345';
const SITE = 'https://kirakustore.com';
fs.mkdirSync('raw', { recursive: true });
fs.mkdirSync('output/shots', { recursive: true });
const VIEW = { width: 1600, height: 900 };

const browser = await chromium.launch();

// 1) Log in off-camera and keep the session.
{
  const lc = await browser.newContext({ ignoreHTTPSErrors: true, viewport: VIEW });
  const lp = await lc.newPage();
  await lp.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await lp.getByRole('tab', { name: 'Password' }).click();
  await lp.locator('#p-pw input[name="email"]').first().fill(EMAIL);
  await lp.locator('#p-pw input[name="password"]').first().fill(PASSWORD);
  await lp.getByRole('button', { name: 'Sign in', exact: true }).click();
  await lp.waitForURL(/\/dashboard/, { timeout: 20000 });
  await lc.storageState({ path: 'state.json' });
  await lc.close();
}

// 2) The recorded session.
const ctx = await browser.newContext({
  ignoreHTTPSErrors: true,
  storageState: 'state.json',
  viewport: VIEW,
  recordVideo: { dir: 'raw', size: VIEW },
});
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
const pause = (ms) => page.waitForTimeout(ms);
let shotN = 0;
const shot = async (label) => { try { await page.screenshot({ path: `output/shots/${String(++shotN).padStart(2, '0')}-${label}.png` }); } catch {} };
const step = async (label, fn) => { try { await fn(); console.log(`[ok] ${label}`); } catch (e) { console.error(`[skip] ${label}: ${e.message.split('\n')[0]}`); await shot(`FAILED-${label.replace(/\W+/g, '-')}`); } };

// ---------- overlay: captions, cursor, click ripple, terminal panel ----------
const OVERLAY = () => {
  if (document.getElementById('kk-ov')) return;
  const host = document.createElement('div');
  host.id = 'kk-ov';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:Inter,system-ui,sans-serif';
  host.innerHTML = `<style>
    #kk-cap{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);background:rgba(10,10,10,.93);color:#fff;padding:15px 30px;border-radius:999px;font-size:27px;font-weight:600;letter-spacing:-.01em;opacity:0;transition:opacity .25s;white-space:nowrap;box-shadow:0 10px 34px rgba(0,0,0,.28)}
    #kk-cap.on{opacity:1}
    #kk-cur{position:absolute;left:0;top:0;width:28px;height:28px;transform:translate(-60px,-60px)}
    #kk-rip{position:absolute;width:40px;height:40px;border:3px solid #111;border-radius:50%;opacity:0}
    #kk-rip.go{animation:kkr .55s ease-out}
    @keyframes kkr{from{opacity:.95;transform:translate(-50%,-50%) scale(.4)}to{opacity:0;transform:translate(-50%,-50%) scale(1.7)}}
    #kk-term{position:absolute;right:52px;top:92px;width:780px;background:#0e0e10;color:#e9e9ea;border-radius:16px;padding:22px 26px;font:500 21px/1.7 ui-monospace,Menlo,Consolas,monospace;box-shadow:0 24px 70px rgba(0,0,0,.4);opacity:0;transition:opacity .3s;white-space:pre}
    #kk-term.on{opacity:1}
  </style>
  <div id="kk-term"></div><div id="kk-cap"></div>
  <svg id="kk-cur" viewBox="0 0 24 24"><path d="M3 2l7 19 2.8-7.2L20 11z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg><div id="kk-rip"></div>`;
  document.documentElement.appendChild(host);
  addEventListener('mousemove', (e) => { document.getElementById('kk-cur').style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)`; }, true);
  addEventListener('mousedown', (e) => { const r = document.getElementById('kk-rip'); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); }, true);
};
const cap = async (text) => {
  await page.evaluate(OVERLAY);
  await page.evaluate((t) => { const c = document.getElementById('kk-cap'); if (!t) { c.classList.remove('on'); return; } c.textContent = t; c.classList.add('on'); }, text);
};
const term = async (lines) => {
  await page.evaluate(OVERLAY);
  await page.evaluate((l) => { const t = document.getElementById('kk-term'); t.textContent = l.join('\n'); t.classList.add('on'); }, lines);
};
const center = (loc) => loc.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
const go = async (loc) => {
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 24 });
  await pause(220);
  await loc.click();
};
const glow = (loc, on) => loc.evaluate((el, on) => { el.style.transition = 'box-shadow .3s'; el.style.boxShadow = on ? '0 0 0 4px #111, 0 14px 44px rgba(0,0,0,.2)' : ''; }, on);
const row = (title) => page.locator('li.item', { hasText: title }).first();

const CARD = (h, p) => `<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;background:#fafaf8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;color:#0a0a0a;font-family:Inter,system-ui,sans-serif">
<h1 id="h" style="font:400 84px/1.06 Georgia,'Times New Roman',serif;margin:0;letter-spacing:-.02em;max-width:1200px">${h}</h1><p id="p" style="font-size:30px;margin:0;color:#4a4a4a">${p}</p>`;

// ---------- scene 0: the hook ----------
await page.setContent(CARD('Your best prompt is always buried.', 'In old chats. In a notes app. In a gist you forgot.'));
await pause(2600);
await page.evaluate(() => { document.getElementById('h').innerHTML = 'KirakuStore keeps it <i>first</i>.'; document.getElementById('p').textContent = 'Prompts, snippets and links, ranked by what you actually use.'; });
await pause(2600);

// ---------- scene 1: the vault ----------
await step('open vault', async () => {
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await pause(900);
  await cap('Everything you reuse, ranked by how much you use it');
  await pause(3000);
});
await shot('vault');

// ---------- scene 2: use it, it climbs ----------
await step('copy climbs the ranking', async () => {
  await cap('Copy an item and it climbs the ranking');
  const r = row('Docker prune safely');
  await center(r); await pause(800);
  await glow(r, true);
  const btn = r.getByRole('button', { name: /^Cop(y|ied)$/ });
  await go(btn);
  for (let i = 0; i < 5; i++) { await pause(420); await btn.click(); }
  await pause(900);
  await page.reload({ waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await pause(800);
  await cap('6 uses later, it is now #2');
  const r2 = row('Docker prune safely');
  await glow(r2, true);
  await pause(3000);
  await glow(r2, false);
});
await shot('after-copies');

// ---------- scene 3: dead link ----------
await step('dead link', async () => {
  await cap('Dead links get caught');
  const r = row('Old migration notes');
  await center(r); await pause(900);
  await go(r.getByRole('button', { name: 'Check link' }));
  await pause(3200);
});
await shot('dead-link');

// ---------- scene 4: restore ----------
await step('restore', async () => {
  await cap('Stale items fade. One click brings them back');
  const r = row('CSS container query');
  await center(r); await pause(900);
  await go(r.getByRole('button', { name: 'Restore' }));
  await pause(2400);
});

// ---------- scene 5: page copy ----------
await step('page copy', async () => {
  await cap('Keep a copy of the page, in case the link dies');
  const r = row('Reference page');
  await center(r); await pause(800);
  await go(r.getByRole('button', { name: 'Details' }));
  await pause(900);
  await go(r.getByRole('button', { name: /Save page copy|Refresh copy/ }));
  await pause(3200);
});
await shot('page-copy');

// ---------- scene 6: AI tools + a REAL MCP answer ----------
let mcpLines = null;
await step('ai tools', async () => {
  await ctx.route('**/connect', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).split(BASE).join(SITE);
    await route.fulfill({ response: res, body });
  });
  await page.goto(`${BASE}/connect`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await pause(1200);
  await cap('Now let your AI tools use it');
  await pause(2200);
  await cap('One token per tool. You choose what it may do');
  await go(page.locator('input[name="name"]').first());
  await page.locator('input[name="name"]').first().pressSequentially('Claude Code', { delay: 55 });
  await pause(500);
  await go(page.getByRole('button', { name: 'Create token', exact: true }));
  await page.locator('.reveal pre.copy').first().waitFor({ timeout: 8000 });
  const token = (await page.locator('.reveal pre.copy').first().innerText()).trim();
  await center(page.locator('.reveal').first());
  await pause(2200);

  // Ask the real MCP server for the top items, exactly like an AI tool would.
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_top_items', arguments: { limit: 3 } } }),
  });
  const j = await res.json();
  const rows = JSON.parse(j.result.content[0].text);
  mcpLines = [
    'MCP  ' + SITE.replace('https://', '') + '/mcp',
    '> tools/call  get_top_items { limit: 3 }',
    '',
    ...rows.map((r, i) => `#${i + 1}  ${String(r.title).slice(0, 30).padEnd(31)}${r.kind ?? ''} · ${r.tag ?? ''}`),
  ];
  console.log(mcpLines.join(' | '));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await pause(700);
  await cap('Your AI reads the same ranking, over MCP');
  await term(mcpLines);
  await pause(5200);
});
await shot('mcp');

// ---------- scene 7: end card ----------
await page.setContent(CARD('Your best prompt, always <i>first</i>.', 'kirakustore.com'));
await pause(3000);

await ctx.close();
await browser.close();
const f = fs.readdirSync('raw').find((n) => n.endsWith('.webm'));
if (!f) { console.error('no video produced'); process.exit(1); }
fs.renameSync(`raw/${f}`, 'raw/app-demo.webm');
console.log('recorded raw/app-demo.webm');
