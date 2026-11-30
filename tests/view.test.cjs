'use strict';
/* The page on React 18 + Chakra UI v3 (src/bottom-line.js and src/ui/),
   against a fake plugin over the made-up household (src/sample.js), in
   happy-dom (tests/_react-env.cjs):
   - the welcome comes first; entering draws the Overview in its shell;
   - emotion's rules are scoped under .dc-view and nothing global is written;
   - every tab the rail shows draws its page; arrow keys move along the tabs;
   - a More opens and closes without losing its state on a redraw;
   - Monthly / Yearly saves and the figures follow;
   - a number field commits on change: "2,5" is stored as 2.5 and shown back
     with a comma; "abc" is refused and the old value put back;
   - a select saves at once; a palette goes on the page's classes;
   - light and dark follow Obsidian's body class through css-change;
   - the phone width: the menu opens, Escape closes it;
   - typed numbers say nothing about statements;
   - no budget: the empty screen, and "Try it with example data";
   - destroy unmounts and removes the styles. */
const assert = require('node:assert');
const { win, load, tick, sleep, text, all, type, click, key } = require('./_react-env.cjs');

const ws = { handlers: {}, on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); return { ev, fn }; }, offref(ref) { this.handlers[ref.ev] = (this.handlers[ref.ev] || []).filter(f => f !== ref.fn); }, trigger(ev) { for (const f of this.handlers[ev] || []) f(); } };
const { mountBottomLine } = load('src/bottom-line.js');
const { loadBudget } = require('../src/load');
const { DEFAULT_SETTINGS } = require('../src/constants');
const { sampleSettings, sampleSource, SAMPLE_FOLDER } = require('../src/sample');
const { MANUAL_DEFAULTS, applyManual, manualSource, MANUAL_FOLDER } = require('../src/manual');

const NOW = new Date(2026, 10, 3);
const clone = x => JSON.parse(JSON.stringify(x));

function fakePlugin(settings, opts) {
  const o = opts || {};
  const p = {
    settings, saves: 0, calls: [],
    app: { workspace: ws },
    manifest: { version: 'test' },
    async saveSettings() { p.saves++; },
    async readBudget() {
      if (o.empty) return { folder: null, rows: [], accounts: {}, categories: {} };
      if (p.settings.dataSource === 'manual') { const b = await loadBudget(manualSource(p.settings, NOW, { paths: () => [], read: async () => '', stat: () => ({ mtime: 1, size: 0 }) }), MANUAL_FOLDER); b.manual = true; b.budgetFound = null; return b; }
      return loadBudget(sampleSource(NOW), SAMPLE_FOLDER);
    },
    async readOffers() { return { folder: '', offers: [], inbox: null, example: false }; },
    async setExample(on) { p.calls.push(['example', on]); },
    async setManual(on) { p.calls.push(['manual', on]); },
    async saveSummary(t) { p.calls.push(['summary', !!t]); },
    openNote() {},
  };
  return p;
}

function mount(settings, opts) {
  const root = document.body.appendChild(document.createElement('div'));
  root.className = 'view-content';
  const plugin = fakePlugin(settings, opts);
  const ui = mountBottomLine(root, { plugin, now: () => NOW });
  const q = sel => root.querySelector(sel);
  const qa = sel => all(root, sel);
  return { root, plugin, ui, q, qa };
}

(async () => {
  /* ── the welcome, then the Overview ─────────────────────────────── */
  const s = { ...sampleSettings(NOW, { openQuestions: true }), tab: 'overview', welcome: true, palette: 'midnight', people: [] };
  const { root, plugin, ui, q, qa } = mount(s);
  assert.ok(root.classList.contains('dc-view'), 'the root carries the scoping class');
  await ui.refresh();
  await tick();
  assert.ok(q('.dc-page.dc-app'), 'the page box');
  assert.ok(q('.dc-page').classList.contains('has-welcome'), 'the welcome first');
  assert.ok(root.classList.contains('dc-welcoming'));
  assert.ok(q('.dc-welcome'), 'the welcome screen is drawn');
  ui.ctrl.enterFromWelcome();
  await tick();
  assert.ok(!root.classList.contains('dc-welcoming'));
  assert.ok(q('.dc-shell .dc-nav'), 'the shell');
  assert.ok(q('#dc-panel.dc-content-overview'), 'the Overview');
  assert.ok(q('.dc-notice'), 'the not-affiliated strip');
  assert.ok(qa('.dc-kpis .dc-kpi').length >= 2, 'the hero figures');
  assert.ok(qa('.dc-pcard').length >= 5, 'a card per product');
  assert.ok(text(q('.dc-foot')).includes('Not affiliated'), 'the footer notice');
  assert.ok(q('.dc-page').classList.contains('dc-pal-midnight') && q('.dc-page').classList.contains('dc-pal'), 'the palette classes');
  assert.ok(q('.dc-page').classList.contains('light'), 'light from Obsidian');

  /* emotion's rules sit under .dc-view; nothing global */
  const css = all(document, 'style[data-emotion]').map(st => st.textContent + Array.from((st.sheet && st.sheet.cssRules) || []).map(r => r.cssText).join('')).join('\n');
  assert.ok(!/(^|})\s*(body|html|:root)\s*\{/.test(css), 'no global page rule');
  if (/\.dcx-/.test(css)) assert.ok(/\.dc-view \.dcx-/.test(css), 'emotion rules scoped under .dc-view');

  /* ── every tab ──────────────────────────────────────────────────── */
  const tabs = qa('.dc-tabs-list .dc-tab').map(b => b.id.replace(/^dc-tab-/, ''));
  assert.deepStrictEqual(tabs, ['overview', 'latest', 'compare', 'benefits', 'flows', 'bank', 'health', 'gap', 'insure', 'life', 'inputs'], 'the tabs for every product');
  for (const t of tabs) {
    click(q('#dc-tab-' + t));
    await tick();
    const product = ['bank', 'health', 'gap', 'insure', 'life'].includes(t);
    assert.ok(q('#dc-panel.dc-content-' + (product ? 'product' : t)), `${t}: its page`);
    assert.strictEqual(q('#dc-tab-' + t).getAttribute('aria-selected'), 'true', `${t}: selected`);
    assert.strictEqual(plugin.settings.tab, t);
    assert.ok(q('.dc-foot'), `${t}: the footer`);
    if (product) assert.ok(q('.dc-figs') && q('.dc-txs-card, .dc-hint') && q('.dc-notes-host'), `${t}: numbers, transactions, settings`);
  }
  assert.ok(q('.dc-ch.dc-setup') && qa('.dc-ch').length >= 4, 'Inputs: the setup and a card per product');
  /* the arrow keys move along the tabs */
  key(q('#dc-tab-inputs'), 'Home');
  await tick();
  assert.strictEqual(plugin.settings.tab, 'overview', 'Home goes to the first tab');
  key(q('#dc-tab-overview'), 'ArrowDown');
  await tick();
  assert.strictEqual(plugin.settings.tab, 'latest', 'ArrowDown to the next');

  /* ── a More keeps its state across a redraw ─────────────────────── */
  click(q('#dc-tab-overview'));
  await tick();
  const more = q('.dc-notice .dc-more');
  const body = root.querySelector('#' + more.getAttribute('aria-controls'));
  assert.strictEqual(more.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(body.hidden, true);
  click(more);
  await tick();
  assert.strictEqual(q('.dc-notice .dc-more').getAttribute('aria-expanded'), 'true');
  assert.strictEqual(root.querySelector('#' + more.getAttribute('aria-controls')).hidden, false, 'it opens');
  assert.ok(text(q('.dc-notice .dc-more')).includes('Less'));
  ui.render();
  await tick();
  assert.strictEqual(q('.dc-notice .dc-more').getAttribute('aria-expanded'), 'true', 'still open after a redraw');

  /* ── Monthly / Yearly ───────────────────────────────────────────── */
  const yearly = text(q('.dc-kpi .dc-kpi-value'));
  const saves0 = plugin.saves;
  click(qa('.dc-seg-btn')[0]);
  await tick();
  assert.strictEqual(plugin.settings.period, 'monthly');
  assert.ok(plugin.saves > saves0, 'saved');
  assert.strictEqual(qa('.dc-seg-btn')[0].getAttribute('aria-pressed'), 'true');
  assert.notStrictEqual(text(q('.dc-kpi .dc-kpi-value')), yearly, 'the figures follow');
  assert.ok(text(q('.dc-kpi .dc-per')).includes('a month'));
  click(qa('.dc-seg-btn')[1]);
  await tick();

  /* ── a number field and a select ────────────────────────────────── */
  click(q('#dc-tab-life'));
  await tick();
  const lifeField = qa('.dc-notes-host .dc-fld').find(f => text(f).includes('Your share of the life cover cost'));
  const inp = lifeField.querySelector('input');
  assert.strictEqual(inp.getAttribute('inputmode'), 'decimal', 'the decimal keypad');
  assert.strictEqual(inp.type, 'text', 'not type=number');
  type(inp, '612,5', true);
  await tick();
  assert.strictEqual(plugin.settings.life.monthly, 612.5, '"612,5" is stored as 612.5');
  const shown = qa('.dc-notes-host .dc-fld').find(f => text(f).includes('Your share of the life cover cost')).querySelector('input');
  assert.strictEqual(shown.value, '612,5', 'shown back with a comma');
  type(shown, 'abc', true);
  await tick();
  assert.strictEqual(plugin.settings.life.monthly, 612.5, '"abc" is refused');
  assert.strictEqual(qa('.dc-notes-host .dc-fld').find(f => text(f).includes('Your share of the life cover cost')).querySelector('input').value, '612,5', 'and the old value put back');
  /* typing keeps the field: no redraw before the change is committed */
  const typing = qa('.dc-notes-host .dc-fld').find(f => text(f).includes('Cover')).querySelector('input');
  type(typing, '123');
  ui.render();
  await tick();
  assert.ok(typing.isConnected && typing.value === '123', 'a redraw keeps what is being typed');

  click(q('#dc-tab-inputs'));
  await tick();
  const colours = qa('.dc-fld').find(f => text(f).startsWith('Colours')).querySelector('select');
  type(colours, 'sunrise');
  await tick();
  assert.strictEqual(plugin.settings.palette, 'sunrise');
  assert.ok(q('.dc-page').classList.contains('dc-pal-sunrise') && !q('.dc-page').classList.contains('dc-pal-midnight'), 'the palette shows at once');
  type(qa('.dc-fld').find(f => text(f).startsWith('Colours')).querySelector('select'), 'app');
  await tick();
  assert.ok(root.querySelector('svg.dc-ap-inks linearGradient#dc-ap-ink'), 'the Discovery app look carries its ink gradients');

  /* ── light and dark follow Obsidian ─────────────────────────────── */
  document.body.classList.remove('theme-light');
  document.body.classList.add('theme-dark');
  ws.trigger('css-change');
  await tick();
  assert.ok(q('.dc-page').classList.contains('dark') && !q('.dc-page').classList.contains('light'), 'dark');
  document.body.classList.remove('theme-dark');
  document.body.classList.add('theme-light');
  ws.trigger('css-change');
  await tick();
  assert.ok(q('.dc-page').classList.contains('light'), 'and back');

  /* ── the phone width: the menu ──────────────────────────────────── */
  Object.defineProperty(q('.dc-page'), 'clientWidth', { configurable: true, get: () => 400 });
  ui.ctrl.applyWidth();
  await sleep(40);
  const page = q('.dc-page');
  assert.ok(page.classList.contains('is-narrow') && page.classList.contains('is-phone') && page.classList.contains('is-medium'), 'narrow classes from the pane width');
  click(q('.dc-nav-menu'));
  await tick();
  assert.ok(q('.dc-page').classList.contains('dc-menu-open'), 'the menu opens');
  assert.strictEqual(q('.dc-nav-menu').getAttribute('aria-expanded'), 'true');
  assert.strictEqual(document.activeElement, q('.dc-nav .dc-tab[aria-selected="true"]'), 'focus on the open page');
  key(root, 'Escape');
  await tick();
  assert.ok(!q('.dc-page').classList.contains('dc-menu-open'), 'Escape closes it');
  assert.strictEqual(document.activeElement, q('.dc-nav-menu'), 'focus back on the menu button');

  /* ── summary and destroy ────────────────────────────────────────── */
  assert.ok(/Discovery/.test(ui.summary() || ''), 'the summary note text');
  ui.destroy();
  assert.strictEqual(root.childNodes.length, 0, 'unmounted');
  assert.strictEqual(all(document, 'style[data-emotion]').filter(st => (st.textContent || '').trim()).length, 0, 'the styles go with the last view');
  root.remove();

  /* ── typed numbers ──────────────────────────────────────────────── */
  const ts = { ...clone(DEFAULT_SETTINGS), welcome: false, tab: 'overview', onboarded: true, dataSource: 'manual', products: { bank: true, health: true, gap: false, insure: false, life: false }, bankKind: 'suite', suite: 'Gold', suiteAnswered: true, vitality: { money: true, health: true, drive: false }, status: { money: 'Gold', health: 'Silver', drive: 'Blue' }, members: { adults: 2, children: 0 },
    manual: { ...MANUAL_DEFAULTS, done: true, cardSpend: 9000, checkers: 1500, health: 5000, claims: 600, gym: 300 } };
  applyManual(ts);
  const t = mount(ts);
  await t.ui.refresh();
  await tick();
  assert.ok(t.q('.dc-typed-strip'), 'the typed strip');
  click(t.q('#dc-tab-bank'));
  await tick();
  assert.ok(!/From your statements|on your statements/.test(text(t.q('.dc-page'))), 'nothing said about statements');
  t.ui.destroy();
  t.root.remove();

  /* ── no budget ──────────────────────────────────────────────────── */
  const e = mount({ ...clone(DEFAULT_SETTINGS), welcome: false }, { empty: true });
  await e.ui.refresh();
  await tick();
  assert.ok(text(e.q('.dc-empty-title')) === 'No budget found', 'the empty screen');
  click(e.q('#dc-example-go'));
  click(e.q('#dc-manual-go'));
  await tick();
  assert.deepStrictEqual(e.plugin.calls, [['example', true], ['manual', true]]);
  e.ui.destroy();

  console.log('view OK');
  process.exit(0);
})().catch(err => { console.error(err); process.exit(1); });
