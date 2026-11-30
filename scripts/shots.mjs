/* Screenshots of every screen in the browser harness (_preview/), under a copy
   of Obsidian's own app.css, in headless Chromium: light and dark, wide and
   narrow (520px). A made-up household only; nothing touches a vault.

     node scripts/shots.mjs <outDir> [filter]
     node scripts/shots.mjs --diff <beforeDir> <afterDir>

   The first builds the harness (npm run preview) and writes one PNG per
   screen. The second compares two runs pixel by pixel and prints the share
   of pixels that differ for each screen.

   Borrows playwright-core the way Storage Compare's preview does: PW_FROM (a
   package.json whose node_modules has playwright-core), PW_EXE (a Chromium). */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, extname } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pwFrom = process.env.PW_FROM || '/Users/Ruan/Herd/React_Laravel_Template/package.json';
const { chromium } = createRequire(pwFrom)('playwright-core');
const PW_CACHE = join(homedir(), 'Library/Caches/ms-playwright');
const shells = existsSync(PW_CACHE) ? readdirSync(PW_CACHE).filter(d => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1], 10) - parseInt(a.split('-')[1], 10)) : [];
const exe = process.env.PW_EXE || (shells.length ? join(PW_CACHE, shells[0], 'chrome-headless-shell-mac-arm64/chrome-headless-shell') : '');

/* name, query string, and what to do once it has drawn */
const SCREENS = [
  ['welcome', 'onboard=1'],
  ['onboarding', 'onboard=1&welcome=0'],
  ['empty', 'empty=1&welcome=0'],
  ['typed-ask', 'typed=1&welcome=0&ask=1'],
  ['overview', 'tab=overview'],
  ['latest', 'tab=latest'],
  ['compare', 'tab=compare'],
  ['benefits', 'tab=benefits'],
  ['flows', 'tab=flows'],
  ['bank', 'tab=bank'],
  ['health', 'tab=health'],
  ['gap', 'tab=gap'],
  ['insure', 'tab=insure'],
  ['life', 'tab=life'],
  ['inputs', 'tab=inputs'],
  ['sample', 'sample=1&tab=overview'],
  ['typed', 'typed=1&tab=overview'],
  ['thin', 'setup=thin&tab=overview'],
  ['menu', 'tab=compare', 'menu'],
];

async function shoot(out, filter) {
  execFileSync(process.execPath, [join(root, '_preview/build.mjs')], { stdio: 'ignore' });
  mkdirSync(out, { recursive: true });
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((req, res) => {
    const p = join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!p.startsWith(root) || !existsSync(p)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : {});
  const made = [];
  for (const theme of ['light', 'dark']) {
    for (const [width, size] of [[1280, 'wide'], [520, 'narrow']]) {
      for (const [name, query, act] of SCREENS) {
        if (act === 'menu' && size === 'wide') continue;
        const id = `${name}-${size}-${theme}`;
        if (filter && !id.includes(filter)) continue;
        if (process.env.RESUME && existsSync(join(out, id + '.png'))) continue;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
          const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
          const errors = [];
          page.on('pageerror', e => errors.push(String(e)));
          page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
          await page.goto(`http://127.0.0.1:${port}/_preview/preview.html?${query}&theme=${theme}`);
          await page.waitForTimeout(1200);
          if (act === 'menu') { await page.click('.dc-nav-menu'); await page.waitForTimeout(600); }
          /* the whole page, not the pane's viewport: make the window as tall
             as the page's own scroller */
          await page.addStyleTag({ content: '#devbar{display:none!important} .pane{height:100vh!important} *{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}' });
          const tall = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.dc-main, .view-content, .dc-welcome, .dc-onb')].map(e => e.scrollHeight), 900));
          await page.setViewportSize({ width, height: Math.min(tall + 40, 7000) });
          await page.waitForTimeout(500);
          const file = join(out, id + '.png');
          await page.screenshot({ path: file });
          made.push(file);
          if (errors.length) console.log(`${id}: ${errors.join(' | ')}`);
          await page.close();
            break;
          } catch (e) { console.log(`${id}: attempt ${attempt + 1} failed: ${e.message.split('\n')[0]}`); }
        }
      }
    }
  }
  await browser.close();
  server.close();
  console.log(`${made.length} screenshots in ${out}`);
}

/* The share of pixels that differ by more than a small tolerance, per screen. */
async function diff(a, b) {
  const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : {});
  const page = await browser.newPage();
  const rows = [];
  for (const f of readdirSync(a).filter(n => n.endsWith('.png')).sort()) {
    if (!existsSync(join(b, f))) { rows.push(`${f}  missing after`); continue; }
    const r = await page.evaluate(async ([x, y]) => {
      const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
      const [i, j] = await Promise.all([load(x), load(y)]);
      const w = Math.max(i.width, j.width), h = Math.max(i.height, j.height);
      const px = img => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0); return g.getImageData(0, 0, w, h).data; };
      const p = px(i), q = px(j);
      let n = 0;
      for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 24) n++;
      return { n, total: w * h, size: `${i.width}x${i.height} → ${j.width}x${j.height}` };
    }, ['data:image/png;base64,' + readFileSync(join(a, f)).toString('base64'), 'data:image/png;base64,' + readFileSync(join(b, f)).toString('base64')]);
    rows.push(`${(100 * r.n / r.total).toFixed(2).padStart(6)}%  ${f}  ${r.size}`);
  }
  await browser.close();
  console.log(rows.join('\n'));
  writeFileSync(join(b, 'diff.txt'), rows.join('\n') + '\n');
}

if (process.argv[2] === '--diff') await diff(resolve(process.argv[3]), resolve(process.argv[4]));
else await shoot(resolve(process.argv[2] || join(root, '_preview/shots')), process.argv[3]);
