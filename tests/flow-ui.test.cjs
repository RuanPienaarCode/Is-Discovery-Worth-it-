'use strict';
/* The Flows diagram (src/ui/Flow.jsx) under happy-dom, on the made-up
   example household: it draws (legend, one box per product with money in
   or out, the "From you" node, the totals under it) in the wide and the
   narrow layout; a tap or Enter/Space follows a product (its parts marked
   is-on, the figures under the diagram switch to it) and a second tap lets
   go; hover follows for a moment and leaving goes back to the selection;
   "Open <product>" calls onOpen(id); "How this is worked out" opens through
   the page's `open` Set; a re-render with equal data keeps the same drawing
   and what is followed; a hidden tab draws when it gets a width; a long
   "back" label wraps; the empty states; and an unmount disconnects the
   ResizeObserver and cancels a pending frame. */
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const Module = require('node:module');
const esbuild = require('esbuild');
const env = require('./_react-env.cjs');
const { win, click, key, all, fakeObsidian } = env;
/* React applies a state set from a native listener a moment later: wait it out */
const tick = async () => { for (let i = 0; i < 3; i++) await env.tick(); };

/* the pane's width, as the diagram reads it */
let WIDTH = 900;
Object.defineProperty(win.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return WIDTH; } });
/* a steady text width: 6.4px a character */
{ let pr = Object.getPrototypeOf(win.document.createElementNS('http://www.w3.org/2000/svg', 'text')); while (pr && !Object.prototype.hasOwnProperty.call(pr, 'getComputedTextLength')) pr = Object.getPrototypeOf(pr); pr.getComputedTextLength = function () { return this.textContent.length * 6.4; }; }

/* frames and resize observers the diagram starts, so the test can see they stop */
const frames = new Map();
let frameSeq = 0;
globalThis.requestAnimationFrame = fn => { const id = ++frameSeq; frames.set(id, fn); return id; };
globalThis.cancelAnimationFrame = id => { frames.delete(id); };
const runFrames = () => { const fns = Array.from(frames.values()); frames.clear(); fns.forEach(f => f(Date.now())); };
const observers = [];
globalThis.ResizeObserver = class {
  constructor(cb) { this.cb = cb; this.targets = []; this.live = true; observers.push(this); }
  observe(t) { this.targets.push(t); }
  disconnect() { this.live = false; this.targets = []; }
  fire() { if (this.live) this.cb([]); }
};

/* Flow inside Chakra's provider, as the page draws it, in the page's section */
const ROOT = path.join(__dirname, '..');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dc-flow-')), 'bundle.cjs');
esbuild.buildSync({
  stdin: {
    contents: `
      import React from 'react';
      import { createRoot } from 'react-dom/client';
      import { flushSync } from 'react-dom';
      import { ChakraProvider } from '@chakra-ui/react';
      import { system } from './src/ui/theme';
      import { Flow } from './src/ui/Flow.jsx';
      export function mount(props) {
        const host = document.createElement('section');
        host.className = 'dc-card dc-flow-card';
        document.body.appendChild(host);
        const root = createRoot(host);
        const draw = p => flushSync(() => root.render(<ChakraProvider value={system}><Flow {...p} /></ChakraProvider>));
        draw(props);
        return { host, rerender: draw, unmount: () => { root.unmount(); host.remove(); } };
      }`,
    resolveDir: ROOT, loader: 'jsx', sourcefile: 'flow-entry.jsx',
  },
  outfile: out, bundle: true, format: 'cjs', platform: 'browser', target: 'es2020',
  external: ['obsidian'], jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
});
const origLoad = Module._load;
Module._load = function (r, ...rest) { return r === 'obsidian' ? fakeObsidian : origLoad.call(this, r, ...rest); };
const F = require(out);
Module._load = origLoad;

const { wrapLabel, labelWidth, LINE } = require('../src/ui-flow');
const { sampleSettings, sampleSource } = require('../src/sample');
const { loadBudget } = require('../src/load');
const { measure, trailingWindow } = require('../src/measure');
const { summariseMiles } = require('../src/miles');
const { buildStatement } = require('../src/model');
const { buildProducts } = require('../src/products');
const { detectProducts, detectBanking, resolveProducts, resolveVitality, resolveSuite } = require('../src/detect');

const NOW = new Date(2026, 10, 3);
async function household() {
  const s = sampleSettings(NOW);
  const budget = await loadBudget(sampleSource(NOW), s.budgetFolder);
  const w = trailingWindow(NOW, s.months, budget);
  const m = measure(budget.rows, budget.accounts, budget.categories, { ...w, notCardSpend: s.notCardSpend });
  const ms = budget.miles ? summariseMiles(budget.miles.rows, m.from, m.to) : null;
  const detected = detectProducts(budget), banking = detectBanking(budget);
  const products = resolveProducts(s, detected), vitality = resolveVitality(s, detected, banking);
  let eff = s;
  if (!s.bankKind && banking.kind) eff = { ...eff, bankKind: banking.kind };
  const tier = resolveSuite(s, banking);
  if (tier && tier !== eff.suite) eff = { ...eff, suite: tier };
  const st = buildStatement(m, eff, ms, { products, vitality });
  return buildProducts(st, m, ms, s, NOW, products);
}

const one = (r, sel) => r.querySelector(sel);
const title = r => one(r, '.dc-fl-d-t').textContent.trim();
const onKeys = r => Array.from(new Set(all(r, '.dc-fl-host .is-on').map(e => e.getAttribute('data-k')))).sort();

(async () => {
  const pr = await household();
  const flowing = pr.products.filter(p => p.paid >= 0.5 || p.backSum >= 0.5);
  assert.ok(flowing.length >= 2, 'the example household has products with money in or out');
  const opened = [];
  const props = () => ({ products: pr.products, totals: pr.totals, per: n => n, perLabel: () => 'a year', onOpen: id => opened.push(id), open: new Set() });

  /* ── draws, wide and narrow ──────────────────────────────────────── */
  for (const W of [900, 360]) {
    WIDTH = W;
    const p0 = props();
    const { host, unmount } = F.mount(p0);
    const flow = host.firstElementChild;
    assert.ok(flow && flow.className === 'dc-flow' && host.children.length === 1, `W=${W}: div.dc-flow straight inside the section`);
    assert.deepStrictEqual(Array.from(flow.children).map(c => c.className), ['dc-fl-legend', 'dc-fl-host', 'dc-fl-detail'], 'legend, drawing, figures');
    assert.strictEqual(one(host, '.dc-fl-legend').textContent, 'You payComes backA thicker stripe means more money');
    const svg = one(host, '.dc-fl-host svg');
    assert.ok(svg, 'an <svg> drawn');
    assert.strictEqual(svg.getAttribute('width'), String(W), 'as wide as the pane');
    assert.strictEqual(svg.getAttribute('viewBox'), `0 0 ${W} ${svg.getAttribute('height')}`);
    assert.ok(Number(svg.getAttribute('height')) > 100, 'a height worked out');
    assert.strictEqual(svg.getAttribute('aria-label'), 'Money flow between you and each Discovery product');
    const nodes = all(host, '.dc-fl-node').map(n => n.getAttribute('data-k'));
    assert.deepStrictEqual(nodes.filter(k => k !== 'you'), flowing.map(p => p.id), 'one box per product with money in or out, in order');
    assert.ok(nodes.includes('you'), 'the "From you" node');
    for (const n of all(host, '.dc-fl-node')) {
      assert.strictEqual(n.getAttribute('tabindex'), '0', 'reachable by keyboard');
      assert.strictEqual(n.getAttribute('role'), 'button');
      assert.ok(n.getAttribute('aria-label').length > 10, 'says what it is');
    }
    assert.ok(all(host, '.dc-fl-link .dc-fl-rib.out, .dc-fl-link .dc-fl-rib.via').length > 0 && all(host, '.dc-fl-link .dc-fl-rib.back').length > 0, 'bands out and back');
    assert.strictEqual(all(host, '.dc-fl-dash').length, all(host, '.dc-fl-link').length, 'a dash line along every band');
    const heads = all(host, 'text.h').map(t => t.textContent);
    assert.deepStrictEqual(heads, W >= 600 ? ['From you', 'Discovery', 'Back to you'] : ['From you', 'Back to you'], 'the column heads of the layout');
    if (W < 600) assert.ok(one(host, '.dc-fl-spine'), 'the narrow layout has the spine');
    assert.strictEqual(title(host), 'Tap a product to follow it', 'nothing followed yet');
    assert.ok(!one(host, '.dc-fl-host').classList.contains('has-focus'));
    assert.strictEqual(all(host, '.dc-fl-rows dt').length, 3, 'the totals: you pay, comes back, after rewards');

    /* ── following a product ───────────────────────────────────────── */
    const k = flowing[1].id, name = flowing[1].name;
    click(one(host, `.dc-fl-node[data-k="${k}"] rect`));
    await tick();
    assert.ok(one(host, '.dc-fl-host').classList.contains('has-focus'), 'the drawing dims the rest');
    assert.deepStrictEqual(onKeys(host), [k, 'you'].sort(), 'its parts and "you" are marked');
    assert.ok(all(host, `.dc-fl-link[data-k="${k}"]`).every(e => e.classList.contains('is-on')), 'its bands are marked');
    assert.ok(all(host, '.dc-fl-link').filter(e => e.getAttribute('data-k') !== k).every(e => !e.classList.contains('is-on')), 'other bands are not');
    assert.strictEqual(title(host), `${name}, a year`, 'the figures follow it');
    assert.ok(one(host, `.dc-fl-detail.dc-p-${k}`), 'the figures take its colour');
    assert.ok(one(host, '.dc-fl-d-t .dc-tile-logo'), 'with its logo');

    /* onOpen */
    const open = one(host, '.dc-fl-detail button.dc-link');
    assert.ok(open && open.textContent.includes(`Open ${name}`), 'an "Open <product>" button');
    click(open);
    await tick();
    assert.deepStrictEqual(opened.splice(0), [k], 'onOpen(id) called with the product');

    /* hover follows for a moment */
    const other = flowing[0];
    one(host, `.dc-fl-node[data-k="${other.id}"] rect`).dispatchEvent(new win.MouseEvent('mouseover', { bubbles: true }));
    await tick();
    assert.strictEqual(title(host), `${other.name}, a year`, 'hover shows the product under the pointer');
    one(host, '.dc-fl-host').dispatchEvent(new win.MouseEvent('mouseleave'));
    await tick();
    assert.strictEqual(title(host), `${name}, a year`, 'leaving goes back to the one followed');

    /* the same product again lets go */
    click(one(host, `.dc-fl-node[data-k="${k}"] rect`));
    await tick();
    assert.strictEqual(title(host), 'Tap a product to follow it', 'a second tap lets go');
    assert.deepStrictEqual(onKeys(host), [], 'nothing marked');

    /* Enter / Space on "you" */
    key(one(host, '.dc-fl-node[data-k="you"]'), 'Enter');
    await tick();
    assert.strictEqual(title(host), 'Your money, a year', 'Enter follows "you"');
    const bandKeys = Array.from(new Set(all(host, '.dc-fl-link').map(e => e.getAttribute('data-k')))).sort();
    assert.deepStrictEqual(onKeys(host).filter(x => x !== 'you'), bandKeys, '"you" marks every band');
    assert.strictEqual(all(host, '.dc-fl-rows dt').length, flowing.length + 1, 'one row per product and the total');
    key(one(host, '.dc-fl-node[data-k="you"]'), ' ');
    await tick();
    assert.strictEqual(title(host), 'Tap a product to follow it', 'Space again lets go');

    /* a tap on the background lets go */
    click(one(host, `.dc-fl-node[data-k="${k}"]`));
    await tick();
    assert.strictEqual(title(host), `${name}, a year`);
    click(one(host, '.dc-fl-host svg'));
    await tick();
    assert.strictEqual(title(host), 'Tap a product to follow it', 'a tap off the boxes lets go');

    /* "How this is worked out" opens through the page's Set */
    const more = one(host, '.dc-fl-detail .dc-more');
    assert.strictEqual(more.getAttribute('aria-expanded'), 'false');
    assert.ok(one(host, '.dc-more-body').hidden, 'closed at first');
    assert.strictEqual(more.getAttribute('aria-controls'), one(host, '.dc-more-body').id, 'the button controls its body');
    click(more);
    await tick();
    assert.ok(p0.open.has('flow.all'), 'the key goes into the page\'s open Set');
    assert.strictEqual(one(host, '.dc-fl-detail .dc-more').getAttribute('aria-expanded'), 'true');
    assert.ok(!one(host, '.dc-more-body').hidden, 'open');
    assert.strictEqual(one(host, '.dc-more span').textContent, 'Less');
    unmount();
    /* drawn again with the same Set: still open */
    const again = F.mount(p0);
    assert.strictEqual(one(again.host, '.dc-fl-detail .dc-more').getAttribute('aria-expanded'), 'true', 'what is open survives a redraw');
    again.unmount();
  }

  /* ── a re-render with equal data keeps the drawing and what is followed ── */
  {
    WIDTH = 900;
    const p0 = props();
    const { host, rerender, unmount } = F.mount(p0);
    const p = flowing[0];
    click(one(host, `.dc-fl-node[data-k="${p.id}"]`));
    await tick();
    const svg = one(host, 'svg');
    rerender({ ...p0, products: pr.products.map(x => ({ ...x })) });
    await tick();
    assert.strictEqual(one(host, 'svg'), svg, 'the same <svg>: the dashes do not start over');
    assert.strictEqual(title(host), `${p.name}, a year`, 'still followed after the page draws again');
    rerender({ ...p0, per: n => n / 12, perLabel: () => 'a month' });
    await tick();
    assert.strictEqual(title(host), `${p.name}, a month`, 'a new period: the figures follow it');
    unmount();
  }

  /* ── resize; a hidden tab draws when shown; unmount stops it all ── */
  {
    WIDTH = 0;
    const before = observers.length;
    const { host, unmount } = F.mount(props());
    assert.ok(!one(host, 'svg'), 'no width yet: nothing drawn');
    assert.strictEqual(one(host, '.dc-fl-detail').childNodes.length, 0, 'and no figures');
    const ro = observers[before];
    assert.ok(ro && ro.targets[0] === one(host, '.dc-fl-host'), 'the drawing watches its pane');
    WIDTH = 700;
    ro.fire();
    assert.ok(!one(host, 'svg'), 'waits for a frame');
    runFrames();
    await tick();
    assert.strictEqual(one(host, 'svg').getAttribute('width'), '700', 'drawn when the tab is shown');
    WIDTH = 400;
    ro.fire(); ro.fire();
    assert.strictEqual(frames.size, 1, 'one frame for a burst of resizes');
    runFrames();
    await tick();
    assert.strictEqual(one(host, 'svg').getAttribute('width'), '400', 'drawn again, narrow');
    assert.ok(one(host, '.dc-fl-spine'), 'in the narrow layout');

    WIDTH = 500;
    ro.fire();
    assert.strictEqual(frames.size, 1, 'a frame pending');
    unmount();
    assert.strictEqual(frames.size, 0, 'unmount cancels the pending frame');
    assert.ok(!ro.live, 'and disconnects the observer');
    assert.ok(!host.isConnected && host.childNodes.length === 0, 'and leaves nothing behind');
    ro.fire();
    assert.strictEqual(frames.size, 0, 'a late resize starts nothing');
  }

  /* ── a long "back" label wraps (at most three lines, the last cut) ── */
  {
    const m = s => s.length * 6.4;
    assert.deepStrictEqual(wrapLabel('Short', 100, m), ['Short'], 'a label that fits stays one line');
    assert.deepStrictEqual(wrapLabel('Any length', 10, null), ['Any length'], 'no way to measure: one line');
    assert.deepStrictEqual(wrapLabel('one two three', 50, m), ['one two', 'three']);
    const three = wrapLabel('aaaa bbbb cccc dddd eeee ffff', 30, m);
    assert.strictEqual(three.length, 3, 'three lines at most');
    assert.ok(three[2].endsWith('…') && m(three[2]) <= 30, 'the last one cut with "…" to fit');
    assert.strictEqual(labelWidth(900), 188 - 16, 'wide: the labels get the last column');
    WIDTH = 320;
    const LONG = 'A very long reward label that will not fit on one line here';
    const long = pr.products.map(p => (p.back.length ? { ...p, back: p.back.map((b, i) => (i ? b : { ...b, label: LONG })) } : p));
    const { host, unmount } = F.mount({ ...props(), products: long });
    assert.ok(!all(host, 'text').some(t => t.textContent === LONG), 'not drawn on one line');
    const lines = all(one(host, '.dc-fl-bar').parentNode, 'text').slice(0, -1);
    assert.ok(lines.length >= 2, 'wrapped onto more lines');
    assert.strictEqual(Number(lines[1].getAttribute('y')) - Number(lines[0].getAttribute('y')), LINE, 'a line apart');
    unmount();
  }

  /* ── the empty states ────────────────────────────────────────────── */
  {
    WIDTH = 900;
    let m = F.mount({ ...props(), products: [] });
    assert.strictEqual(m.host.innerHTML, '<div class="dc-flow"><p class="dc-muted dc-fl-empty">You have not chosen any Discovery products yet. Choose them under Your Discovery setup on the Inputs tab.</p></div>', 'no products chosen');
    m.unmount();
    m = F.mount({ ...props(), products: pr.products.map(p => ({ ...p, paid: 0, backSum: 0 })) });
    assert.ok(one(m.host, '.dc-fl-empty').textContent.startsWith('No money went to or came back'), 'no money this period');
    assert.ok(!one(m.host, 'svg'));
    m.unmount();
  }

  console.log('flow-ui: ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
