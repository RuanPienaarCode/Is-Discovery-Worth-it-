'use strict';
/* "Type in my numbers" (src/ui/ManualForm.jsx, steps in src/manual-form.js)
   under happy-dom: one question per screen; only the questions the ticked
   products need; nothing ticked and no bank product are refused with a
   plain line; a typed amount it cannot read is refused and that field
   marked and focused, never stored; blank is stored as null (not counted);
   every Next saves; Back keeps what was typed; Enter in a field is Next;
   Done sets manual.done and calls onDone; "Not now" calls onLeave; while a
   save runs nothing can be clicked twice. Made-up figures. */
const assert = require('node:assert');
const env = require('./_react-env.cjs');
const { load, tick, click, type, key, all } = env;
const S = load('tests/_screens-entry.jsx');
const { DEFAULT_SETTINGS } = require('../src/constants');

const one = (root, sel) => root.querySelector(sel);
const tickBox = n => click(n);
const radio = async (root, v) => { const i = all(root, 'input[type=radio]').find(x => x.value === v); assert.ok(i, `a radio for ${v}`); click(i); await tick(); };
const field = (root, k) => root.querySelector(`input[data-key="${k}"]`);
const typeIn = async (root, k, v) => { const i = field(root, k); assert.ok(i, `a field for ${k}`); type(i, v); await tick(); };
const step = root => one(root, '.dc-onb-card').getAttribute('data-step');
const error = root => { const e = one(root, '.dc-onb-error'); return e ? e.textContent.trim() : ''; };
const text = root => env.text(root);
async function next(root) { click(one(root, '.is-primary')); await tick(); await tick(); }
async function back(root) { click(one(root, '.is-quiet')); await tick(); }

(async () => {
  /* ── every product, a Suite ─────────────────────────────────────── */
  const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  settings.dataSource = 'manual';
  let saves = 0, done = 0, left = 0;
  /* a fixed clock: the fee shown is the one in force that day (the bank's
     fees change on 1 Jan 2027), so the screen never depends on today */
  let clock = new Date(2026, 10, 29);
  const props = { settings, save: async () => { saves++; }, onDone: () => { done++; }, onLeave: () => { left++; }, now: () => clock };
  const { host: root } = S.mount('ManualForm', props);
  assert.ok(one(root, 'section.dc-onb.dc-man'), 'the form is a section.dc-onb.dc-man');
  assert.strictEqual(step(root), 'products', 'starts with the products');
  assert.strictEqual(all(root, '.dc-onb-h').length, 1, 'one question on the screen');
  await next(root);
  assert.strictEqual(step(root), 'products', 'nothing ticked: stays');
  assert.match(error(root), /Tick at least one/);
  assert.strictEqual(one(root, '.dc-onb-error').getAttribute('role'), 'alert', 'the refusal is announced');
  assert.strictEqual(saves, 0, 'nothing saved for a refused screen');
  for (const box of all(root, 'input[type=checkbox]')) tickBox(box);
  await tick();
  assert.strictEqual(all(root, '.dc-onb-prod.is-on').length, 5, 'each ticked row shows it');
  await next(root);
  assert.deepStrictEqual(settings.products, { bank: true, health: true, gap: true, insure: true, life: true }, 'the products are kept');
  assert.strictEqual(saves, 1, 'Next saves');
  assert.strictEqual(step(root), 'bankKind');
  assert.strictEqual(document.activeElement, one(root, '.dc-onb-h'), 'a new screen moves the reader to its heading');
  await next(root);
  assert.match(error(root), /Choose what you have/, 'the bank product must be chosen');
  await radio(root, 'suite');
  await next(root);
  assert.strictEqual(settings.bankKind, 'suite');
  assert.strictEqual(step(root), 'tier');
  await radio(root, 'Gold');
  assert.ok(all(root, 'input[type=radio]').find(x => x.value === 'Gold').closest('label').classList.contains('is-on'), 'the picked row shows it');
  await next(root);
  assert.strictEqual(settings.suite, 'Gold');
  assert.strictEqual(settings.suiteAnswered, true);

  /* fees: the published fee is the default and says how much */
  assert.strictEqual(step(root), 'fees');
  assert.ok(/R\s250 a month for the Gold Suite/.test(text(root)), 'the published Gold Suite fee is shown');
  /* from 1 Jan 2027 the same screen shows the 2027 fee */
  clock = new Date(2027, 0, 5);
  await back(root); await next(root);
  assert.strictEqual(step(root), 'fees');
  assert.ok(/R\s269 a month for the Gold Suite/.test(text(root)), 'January 2027: the 2027 Gold Suite fee is shown');
  clock = new Date(2026, 10, 29);
  assert.ok(!field(root, 'fees'), 'no amount field until "I will type what I pay"');
  assert.strictEqual(one(root, '.dc-man-fee-field').hidden, true, 'and its box is hidden');
  await radio(root, 'typed');
  assert.strictEqual(one(root, '.dc-man-fee-field').hidden, false);
  await typeIn(root, 'fees', 'lots');
  await next(root);
  assert.strictEqual(step(root), 'fees', 'an amount it cannot read: stays');
  assert.match(error(root), /Fees a month: type an amount in rands/);
  assert.strictEqual(field(root, 'fees').getAttribute('aria-invalid'), 'true', 'the field is marked');
  assert.strictEqual(document.activeElement, field(root, 'fees'), 'and focused');
  await typeIn(root, 'fees', '1 234,50');
  assert.strictEqual(field(root, 'fees').getAttribute('aria-invalid'), null, 'typing clears the mark');
  await next(root);
  assert.strictEqual(settings.manual.feesHow, 'typed');
  assert.strictEqual(settings.manual.fees, 1234.5, 'South African typing: "1 234,50"');

  /* the money screens, in order; blank is null */
  const answers = {
    cardSpend: { cardSpend: 'R 9 000' }, groceries: { checkers: '2000', woolworths: '', pnp: '500' }, pharmacy: { clicks: '300', dischem: '' },
    fuel: { fuel: '1500' }, interest: { interest: '' }, health: { health: '5800' }, claims: { claims: '1200' }, gym: { gym: '-5' },
  };
  for (const id of ['cardSpend', 'groceries', 'pharmacy', 'fuel', 'interest', 'health', 'claims', 'gym']) {
    assert.strictEqual(step(root), id, `then ${id}`);
    assert.ok(/Where to find it: /.test(text(root)), `${id}: where to find it`);
    assert.ok(/A blank answer is not counted/.test(text(root)), `${id}: a blank is not counted`);
    for (const [k, v] of Object.entries(answers[id])) await typeIn(root, k, v);
    await next(root);
  }
  assert.strictEqual(step(root), 'gym', 'a negative amount is refused');
  assert.match(error(root), /Gym a month: type an amount/);
  await typeIn(root, 'gym', '');
  await next(root);
  assert.strictEqual(settings.manual.gym, null, 'blank gym: not counted');
  assert.strictEqual(settings.manual.cardSpend, 9000);
  assert.strictEqual(settings.manual.woolworths, null);
  assert.strictEqual(settings.manual.interest, null);
  assert.strictEqual(settings.manual.health, 5800);

  /* Back keeps what was typed */
  assert.strictEqual(step(root), 'flights');
  await back(root);
  assert.strictEqual(step(root), 'gym');
  await back(root);
  assert.strictEqual(field(root, 'claims').value, '1200', 'Back shows the answer again');
  await next(root); await next(root);
  await typeIn(root, 'flights', '3000');
  await next(root);

  const savesBefore = saves;
  /* gap cover, with its tick */
  assert.strictEqual(step(root), 'gap');
  await typeIn(root, 'gap', '200');
  tickBox(one(root, '.dc-man-tick input'));
  await tick();
  assert.ok(one(root, '.dc-man-tick').classList.contains('is-on'), 'the tick shows');
  await next(root);
  assert.strictEqual(settings.manual.gapInHealth, true);
  assert.strictEqual(settings.bill.gap, 200, 'gap inside the Health debit: bill.gap follows');
  assert.ok(saves > savesBefore);
  /* Enter in a field is Next */
  await typeIn(root, 'insure', '1100');
  key(field(root, 'insure'), 'Enter'); await tick(); await tick();
  assert.strictEqual(step(root), 'life', 'Enter moves on');
  assert.strictEqual(settings.manual.insure, 1100);
  await typeIn(root, 'life', '500'); await next(root);
  assert.strictEqual(step(root), 'done');
  assert.ok(/You typed 12 of 16 amounts/.test(text(root)), `the done screen counts the answers (${text(root).match(/You typed[^.]*/)})`);
  assert.strictEqual(settings.manual.done, false, 'not done until Done');
  const before = saves;
  await next(root);
  assert.strictEqual(settings.manual.done, true, 'Done sets manual.done');
  assert.strictEqual(done, 1, 'and calls onDone');
  assert.ok(saves > before, 'and saves');

  /* ── while a save runs: no second click, no Back, no Not now ────── */
  {
    const s3 = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    let release = null, saves3 = 0, left3 = 0;
    const { host } = S.mount('ManualForm', { settings: s3, save: () => { saves3++; return new Promise(r => { release = r; }); }, onDone: () => {}, onLeave: () => { left3++; } });
    tickBox(all(host, 'input[type=checkbox]')[1]); await tick();
    click(one(host, '.is-primary')); await tick();
    assert.strictEqual(one(host, '.is-primary').disabled, true, 'Next is off while saving');
    assert.strictEqual(one(host, '.dc-onb-skip').disabled, true, 'Not now is off while saving');
    click(one(host, '.is-primary')); click(one(host, '.dc-onb-skip')); await tick();
    assert.strictEqual(saves3, 1, 'a second click does not save twice');
    assert.strictEqual(left3, 0, 'Not now does nothing while saving');
    release(); await tick(); await tick();
    assert.strictEqual(one(host, '.is-primary').disabled, false, 'and on again after');
    assert.strictEqual(step(host), 'groceries');
  }

  /* ── Health only: none of the bank's questions ──────────────────── */
  const s2 = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  const { host: r2 } = S.mount('ManualForm', { settings: s2, save: async () => {}, onDone: () => {}, onLeave: () => { left++; } });
  const boxes = all(r2, 'input[type=checkbox]');
  tickBox(boxes[1]); await tick();
  await next(r2);
  const seen = [];
  while (step(r2) !== 'done' && seen.length < 20) { seen.push(step(r2)); await next(r2); }
  assert.deepStrictEqual(seen, ['groceries', 'pharmacy', 'health', 'claims', 'gym', 'flights'], 'Health asks only its own');
  for (const k of ['checkers', 'health', 'gym', 'flights']) assert.strictEqual(s2.manual[k], null, `${k} left blank: null`);

  /* ── "Not now" ──────────────────────────────────────────────────── */
  click(one(r2, '.dc-onb-skip')); await tick();
  assert.strictEqual(left, 1, '"Not now" calls onLeave');

  console.log('manual-form: flow OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
