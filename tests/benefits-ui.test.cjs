'use strict';
/* The Benefits page as React (src/ui/Benefits.jsx), on happy-dom through
   tests/_react-env.cjs: the two figures and one card per available
   benefit; each answer a real radio with the suggestion marked; a pick is
   stored, saved and the page drawn again, the answers wait disabled while
   it saves and focus comes back to the chosen answer; "Use our suggestion"
   forgets the answer; a tap on the suggestion showing confirms it; the
   Miles question saves settings.milesUse; "How this works" and "Not
   available" stay open across a redraw and a tab switch. Made-up household
   only. */
const assert = require('node:assert');
const path = require('node:path');
const Module = require('node:module');

const root = path.join(__dirname, '..');
const origLoad = Module._load;
Module._load = function (request, ...rest) { return request === 'obsidian' ? { setIcon: () => {} } : origLoad.call(this, request, ...rest); };
const { buildStatement } = require(path.join(root, 'src/model.js'));
const { benefitTotals } = require(path.join(root, 'src/ui-benefits.js'));
const { money } = require(path.join(root, 'src/format.js'));
Module._load = origLoad;

const env = require('./_react-env.cjs');
const { mount, cancelRefocus, benefitsView, benefitsMoreOpen } = env.load('tests/_parts-entry.jsx');
const { all, click, tick, text } = env;

const fig = perMonth => ({ total: Object.values(perMonth).reduce((a, b) => a + b, 0), count: 1, perMonth });
const m = {
  from: '2026-08', to: '2026-09', months: ['2026-08', '2026-09'], rowsSeen: 40,
  figures: {
    'fee.account': fig({ '2026-08': 430, '2026-09': 430 }),
    'spend.card': fig({ '2026-08': 10000, '2026-09': 30000 }),
    'shop.checkers': fig({ '2026-08': 1000, '2026-09': 16000 }),
    'fuel.bp': fig({ '2026-08': 2000, '2026-09': 1000 }),
    'gym': fig({ '2026-08': 400, '2026-09': 400 }),
  },
};
/* a bank customer without Vitality Health: the gym and the watch are not available */
const PRODUCTS = { bank: true, health: false, insure: false, gap: false, life: false };
const VIT = { money: true, health: false, drive: false };
const settings = () => ({ status: { money: 'Diamond', health: 'Bronze', drive: 'Bronze' }, rates: {}, actualMiles: {}, benefits: {}, products: {}, vitality: {}, milesUse: '' });
const stOf = s => buildStatement(m, s, null, { products: PRODUCTS, vitality: VIT });

/* the page around the component: save counts, rerender draws it again with
   a fresh statement, as bottom-line.js does after a save */
function page(s, extra) {
  const log = { saves: 0, redraws: 0, during: null };
  let v = null;
  const props = () => Object.assign({ s, st: stOf(s), save, rerender, period: 'annual' }, extra || {});
  async function save() {
    log.saves++;
    /* while it saves, the benefit's answers wait, disabled */
    await tick();
    log.during = all(v.host, 'input[data-ben]').filter(i => i.disabled).map(i => i.getAttribute('data-ben'));
  }
  function rerender() { log.redraws++; v.rerender(props()); }
  v = mount('Benefits', props());
  return { v, log, s };
}
const radios = (host, id) => all(host, `input[data-ben="${id}"]`);
const checked = (host, id) => { const r = radios(host, id).find(i => i.checked); return r ? r.value : null; };
const card = (host, id) => host.querySelector(`[data-ben-card="${id}"]`);

(async () => {
  // ── first paint
  const s = settings();
  const st = stOf(s);
  const t = benefitTotals(st);
  assert.ok(t.available.length >= 5 && t.unavailable.length >= 1, 'the made-up setup has both kinds');
  const P = page(s);
  const host = P.v.host;
  assert.strictEqual(host.children.length, 1, 'one section, no wrapper of its own');
  assert.strictEqual(host.firstChild.tagName, 'SECTION');
  assert.strictEqual(host.firstChild.className, 'dc-ben');
  const figs = all(host, '.dc-ben-fig');
  assert.strictEqual(figs.length, 2, 'two figures');
  assert.strictEqual(text(figs[0].querySelector('.dc-ben-fig-n')), text({ textContent: money(t.full) }), 'Available to you = the sum on offer');
  assert.strictEqual(text(figs[1].querySelector('.dc-ben-fig-n')), text({ textContent: money(t.counted) }), 'You actually get = the sum counted');
  assert.strictEqual(figs[1].querySelector('.dc-ben-fig-per').textContent, ' a year');
  assert.strictEqual(all(host, '.dc-ben-card').length, t.available.length, 'one card per available benefit');
  assert.deepStrictEqual(all(host, '.dc-ben-card').map(c => c.getAttribute('data-ben-card')), t.available.map(r => r.b.id), 'in GROUPS order');
  for (const h of all(host, '.dc-ben-group-h')) assert.strictEqual(h.tagName, 'H3');
  /* each card: a mark, a titled radiogroup, three real radios, the suggestion marked */
  for (const { b, x } of t.available) {
    const c = card(host, b.id);
    const title = c.querySelector('.dc-ben-card-h');
    assert.strictEqual(title.tagName, 'H4');
    assert.strictEqual(title.textContent, b.label);
    if (b.id === 'milesPlus') continue;
    const seg = c.querySelector('.dc-ben-seg');
    assert.strictEqual(seg.getAttribute('role'), 'radiogroup');
    assert.strictEqual(seg.getAttribute('aria-labelledby'), title.id, `${b.id}: the group is named by its title`);
    const rs = radios(host, b.id);
    assert.deepStrictEqual(rs.map(r => r.value), ['full', 'half', 'none']);
    assert.ok(rs.every(r => r.type === 'radio' && r.name === rs[0].name && !r.disabled), `${b.id}: real radios, one name`);
    assert.strictEqual(checked(host, b.id), x.level, `${b.id}: the level showing`);
    assert.ok(rs.find(r => r.checked).closest('label').classList.contains('is-on'));
    const sug = all(c, '.dc-ben-sug');
    assert.strictEqual(sug.length, 1, `${b.id}: one suggestion`);
    assert.strictEqual(sug[0].closest('label').querySelector('input').value, x.suggested || 'full');
    assert.strictEqual(c.querySelector('.dc-ben-reset'), null, `${b.id}: nothing stored, no reset`);
  }
  assert.strictEqual(new Set(all(host, '.dc-ben-seg input').map(i => i.name)).size, all(host, '.dc-ben-seg').length, 'a name per benefit');
  /* a card that counts R0 says why */
  const zero = t.available.find(r => r.x.counted < 0.5 && r.b.id !== 'milesPlus');
  if (zero) assert.ok(card(host, zero.b.id).querySelector('.dc-ben-zero'), `${zero.b.id}: R0 says why`);

  // ── a pick: stored, saved, drawn again, focus back on it
  const id = t.available.find(r => r.b.id !== 'milesPlus' && r.x.level !== 'none').b.id;
  click(radios(host, id).find(r => r.value === 'none'));
  await tick(); await tick(); await tick();
  assert.strictEqual(s.benefits[id], 'none', 'the pick is stored');
  assert.strictEqual(P.log.saves, 1, 'saved once (click and change do not both save)');
  assert.deepStrictEqual(P.log.during, [id, id, id], 'only that benefit\'s answers wait while it saves');
  assert.strictEqual(P.log.redraws, 1, 'the page is drawn again');
  assert.strictEqual(checked(host, id), 'none', 'the redrawn page shows it');
  assert.ok(radios(host, id).every(r => !r.disabled), 'enabled again');
  assert.strictEqual(document.activeElement, radios(host, id).find(r => r.checked), 'focus is back on the chosen answer');
  const reset = card(host, id).querySelector('button.dc-ben-reset');
  assert.ok(reset, 'an answer of yours: a way back to the suggestion');
  assert.strictEqual(reset.type, 'button');
  assert.strictEqual(reset.getAttribute('data-ben-reset'), id);
  assert.ok(/^Use our suggestion for .+: (I use it|Sometimes|Not for me)$/.test(reset.getAttribute('aria-label')));

  // ── "Use our suggestion": the answer forgotten
  click(reset);
  await tick(); await tick(); await tick();
  assert.ok(!(id in s.benefits), 'the stored answer is gone');
  assert.strictEqual(P.log.saves, 2);
  assert.strictEqual(card(host, id).querySelector('.dc-ben-reset'), null, 'no reset once it follows the suggestion');
  assert.strictEqual(document.activeElement, radios(host, id).find(r => r.checked), 'focus on the suggestion now showing');

  // ── a tap on the suggestion already showing confirms it
  const showing = checked(host, id);
  click(radios(host, id).find(r => r.value === showing));
  await tick(); await tick(); await tick();
  assert.strictEqual(s.benefits[id], showing, 'confirmed: kept even though it equals the suggestion');
  assert.strictEqual(P.log.saves, 3);
  click(radios(host, id).find(r => r.value === showing));
  await tick(); await tick();
  assert.strictEqual(P.log.saves, 3, 'a second tap on a stored answer does nothing');

  // ── How do you spend your Miles?
  const how = card(host, 'milesPlus').querySelector('fieldset.dc-ben-how');
  assert.ok(how, 'the Miles question');
  assert.strictEqual(how.querySelector('legend').textContent, 'How do you spend your Miles?');
  assert.deepStrictEqual(radios(host, 'milesPlus').map(r => r.value), ['dday', 'partners', 'utilities', 'none']);
  assert.strictEqual(card(host, 'milesPlus').querySelector('.dc-ben-seg'), null, 'no level answers on that card');
  click(radios(host, 'milesPlus').find(r => r.value === 'partners'));
  await tick(); await tick(); await tick();
  assert.strictEqual(s.milesUse, 'partners', 'saved to settings.milesUse');
  assert.strictEqual(P.log.saves, 4);
  assert.strictEqual(checked(host, 'milesPlus'), 'partners');
  assert.ok(radios(host, 'milesPlus').find(r => r.checked).closest('label').classList.contains('is-on'));
  assert.strictEqual(document.activeElement, radios(host, 'milesPlus').find(r => r.checked), 'focus back on the Miles answer');
  /* other answers when the page passes them */
  const custom = mount('Benefits', { s, st: stOf(s), period: 'annual', milesUse: [{ value: 'partners', label: 'Only this' }] });
  assert.deepStrictEqual(all(custom.host, '.dc-ben-how-t').map(n => n.textContent), ['Only this']);
  custom.unmount();
  /* read from a Miles statement: nothing to ask */
  const stStmt = stOf(s); stStmt.mileSource = 'statement';
  const fromStmt = mount('Benefits', { s, st: stStmt, period: 'annual' });
  assert.strictEqual(card(fromStmt.host, 'milesPlus').querySelector('fieldset'), null);
  assert.strictEqual(card(fromStmt.host, 'milesPlus').querySelector('.dc-ben-one').textContent, 'Read from your Miles statement');
  fromStmt.unmount();

  // ── How this works: shown and hidden, kept across a redraw and a tab switch
  const more = card(host, id).querySelector('button.dc-ben-more');
  const body = card(host, id).querySelector('.dc-ben-more-body');
  assert.strictEqual(more.type, 'button');
  assert.strictEqual(more.textContent, 'How this works');
  assert.strictEqual(more.getAttribute('aria-controls'), body.id);
  assert.strictEqual(more.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(body.hidden, true);
  click(more); await tick();
  assert.strictEqual(more.getAttribute('aria-expanded'), 'true');
  assert.strictEqual(more.textContent, 'Hide: How this works');
  assert.strictEqual(body.hidden, false);
  assert.ok(benefitsMoreOpen.has('card:' + id));
  P.v.rerender({ s, st: stOf(s), period: 'annual' });
  await tick();
  assert.strictEqual(card(host, id).querySelector('.dc-ben-more-body').hidden, false, 'still open after a redraw');
  const again = mount('Benefits', { s, st: stOf(s), period: 'annual' });
  assert.strictEqual(card(again.host, id).querySelector('.dc-ben-more-body').hidden, false, 'still open after a tab switch');
  again.unmount();
  click(card(host, id).querySelector('button.dc-ben-more')); await tick();
  assert.strictEqual(card(host, id).querySelector('.dc-ben-more-body').hidden, true, 'and closes');

  // ── not available with your setup
  const off = host.querySelector('details.dc-ben-off');
  assert.ok(off, 'the unavailable ones, folded');
  assert.strictEqual(off.open, false);
  assert.strictEqual(off.querySelector('summary').textContent, `Not available with your setup (${t.unavailable.length})`);
  assert.deepStrictEqual(all(off, '.dc-ben-off-h').map(n => n.textContent), t.unavailable.map(r => r.b.label));
  assert.ok(all(off, '.dc-ben-one').every(n => !/\. /.test(n.textContent)), 'the short reason, its first idea only');
  off.open = true; off.dispatchEvent(new env.win.Event('toggle')); await tick();
  assert.strictEqual(benefitsView.offOpen, true, 'opening it is remembered');
  const again2 = mount('Benefits', { s, st: stOf(s), period: 'annual' });
  assert.strictEqual(again2.host.querySelector('details.dc-ben-off').open, true, 'still open after a tab switch');
  again2.unmount();
  off.open = false; off.dispatchEvent(new env.win.Event('toggle')); await tick();
  assert.strictEqual(benefitsView.offOpen, false);
  P.v.unmount();

  // ── a month at a time
  const mo = mount('Benefits', { s, st: stOf(s), period: 'monthly' });
  assert.strictEqual(mo.host.querySelector('.dc-ben-fig-per').textContent, ' a month');
  assert.strictEqual(text(mo.host.querySelector('.dc-ben-fig-n')), text({ textContent: money(benefitTotals(stOf(s)).full / 12) }));
  mo.unmount();

  // ── nothing available, or no statement: the plain line
  for (const stEmpty of [null, { benefits: {} }]) {
    const e = mount('Benefits', { s, st: stEmpty, period: 'annual' });
    assert.ok(/^Your setup has none of these benefits/.test(e.host.querySelector('.dc-ben-empty').textContent));
    assert.strictEqual(all(e.host, '.dc-ben-card').length, 0);
    e.unmount();
  }

  // ── a redraw that mounts the page anew (a remount): focus still comes back
  {
    const s2 = settings();
    let v2 = null;
    const props = () => ({ s: s2, st: stOf(s2), period: 'annual', save: async () => {}, rerender: () => { v2.unmount(); v2 = mount('Benefits', props()); } });
    v2 = mount('Benefits', props());
    const rid = benefitTotals(stOf(s2)).available.find(r => r.b.id !== 'milesPlus' && r.x.level !== 'half').b.id;
    click(radios(v2.host, rid).find(r => r.value === 'half'));
    await tick(); await tick(); await tick();
    assert.strictEqual(s2.benefits[rid], 'half');
    assert.strictEqual(document.activeElement, radios(v2.host, rid).find(r => r.checked), 'focus found in the new page');
    v2.unmount();
  }

  // ── cancelRefocus: still exported (view.js calls it on close) and safe to call any time
  assert.strictEqual(typeof cancelRefocus, 'function');
  cancelRefocus(); cancelRefocus();

  console.log(`benefits-ui: ${t.available.length} cards, ${t.unavailable.length} not available — all checks pass`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
