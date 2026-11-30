'use strict';
/* The first-run questions (src/ui/Onboarding.jsx) under happy-dom, on the
   made-up example household: the intro shows only when the welcome screen
   did not; one question per screen; Back; each Next saves; a household or
   age it cannot read is refused, marked and not stored; a benefit you
   confirm is stored even when it equals the suggestion, one you did not
   touch is not; "Why we suggest this" opens and closes; a refresh of the
   page (the controller rendering it again with new props) does not restart
   it; Skip and Done set settings.onboarded and call onDone(skipped); typed
   numbers skip what was asked and reword "your statements". */
const assert = require('node:assert');
const env = require('./_react-env.cjs');
const { load, tick, click, type, all } = env;
const S = load('tests/_screens-entry.jsx');
const { sampleSettings, sampleSource } = require('../src/sample');
const { loadBudget } = require('../src/load');
const { measure, trailingWindow } = require('../src/measure');
const { summariseMiles } = require('../src/miles');
const { buildStatement } = require('../src/model');
const { detectProducts, detectBanking, resolveProducts, resolveVitality } = require('../src/detect');
const { DEFAULT_SETTINGS } = require('../src/constants');
const { NOTICE_LINE } = require('../src/notice');

const NOW = new Date(2026, 10, 3);
const one = (r, sel) => r.querySelector(sel);
const step = r => one(r, '.dc-onb-card').getAttribute('data-step');
const error = r => { const e = one(r, '.dc-onb-error'); return e ? e.textContent.trim() : ''; };
const radio = async (r, v, within) => { const i = all(within || r, 'input[type=radio]').find(x => x.value === v); assert.ok(i, `a radio for ${v}`); click(i); await tick(); };
const next = async r => { click(one(r, '.is-primary')); await tick(); await tick(); };
const back = async r => { click(one(r, '.is-quiet')); await tick(); };

async function fixture() {
  const s0 = sampleSettings(NOW);
  const budget = await loadBudget(sampleSource(NOW), s0.budgetFolder);
  const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  settings.budgetFolder = s0.budgetFolder;
  const win = trailingWindow(NOW, settings.months, budget);
  const m = measure(budget.rows, budget.accounts, budget.categories, { ...win, notCardSpend: settings.notCardSpend });
  const ms = budget.miles ? summariseMiles(budget.miles.rows, m.from, m.to) : null;
  const detected = detectProducts(budget);
  const banking = detectBanking(budget);
  const statement = buildStatement(m, settings, ms, { products: resolveProducts(settings, detected), vitality: resolveVitality(settings, detected, banking) });
  return { settings, budget, detected, measured: m, statement };
}

(async () => {
  /* ── the whole walk ─────────────────────────────────────────────── */
  {
    const f = await fixture();
    const log = [];
    const props = Object.assign({}, f, { save: async () => { log.push('save'); }, onDone: sk => log.push('done:' + sk) });
    const { host, rerender, unmount } = S.mount('Onboarding', props);
    const s = f.settings;
    assert.ok(one(host, 'section.dc-onb'), 'a section.dc-onb');
    assert.strictEqual(one(host, 'section').getAttribute('aria-labelledby'), one(host, '.dc-onb-h').id, 'labelled by its heading');
    assert.strictEqual(step(host), 'hello', 'no welcome shown: the intro first');
    assert.strictEqual(one(host, '.is-primary').textContent.trim(), 'Start');
    assert.ok(one(host, '.dc-onb-nav-gap') && !one(host, '.is-quiet'), 'no Back on the first screen');
    await next(host);
    assert.deepStrictEqual(log, [], 'the intro saves nothing');
    assert.strictEqual(step(host), 'products');
    assert.strictEqual(one(host, '.dc-onb-stepno').textContent, 'Question 2');
    assert.strictEqual(document.activeElement, one(host, '.dc-onb-h'), 'the reader is moved to the new heading');

    /* a refresh of the page draws it again with new props: same screen */
    rerender(Object.assign({}, props, { statement: Object.assign({}, f.statement) }));
    await tick();
    assert.strictEqual(step(host), 'products', 'a redraw does not restart the questions');

    for (const b of all(host, 'input[type=checkbox]')) if (!b.checked) click(b);
    await tick();
    assert.strictEqual(all(host, '.dc-onb-prod.is-on').length, 5);
    await next(host);
    assert.deepStrictEqual(s.products, { bank: true, health: true, gap: true, insure: true, life: true }, 'the products are stored');
    assert.deepStrictEqual(log, ['save'], 'Next saves');

    assert.strictEqual(step(host), 'bankKind');
    await radio(host, 'card');
    await next(host);
    assert.strictEqual(s.bankKind, 'card');
    assert.strictEqual(step(host), 'tier');
    assert.match(one(host, '.dc-onb-h').textContent, /credit card/, 'a card on its own: its own packages');
    await radio(host, 'Gold');
    await next(host);
    assert.strictEqual(s.suite, 'Gold');
    assert.strictEqual(s.suiteAnswered, true);
    /* Back keeps the answer */
    await back(host);
    assert.strictEqual(step(host), 'tier');
    assert.ok(all(host, 'input[type=radio]').find(x => x.value === 'Gold').checked, 'Back shows the answer again');
    await next(host);

    assert.strictEqual(step(host), 'vmQ');
    await radio(host, 'yes');
    await next(host);
    assert.strictEqual(s.vitality.money, true);
    assert.strictEqual(step(host), 'vmStatus', 'Vitality Money: its score is asked');
    await radio(host, 'Gold');
    await next(host);
    assert.strictEqual(s.status.money, 'Gold');
    while (step(host) !== 'household') await next(host);

    /* who is on the aid: a count it cannot read is refused and marked */
    const nums = () => all(host, 'input.dc-onb-num');
    type(nums()[0], 'x'); await tick();
    await next(host);
    assert.strictEqual(step(host), 'household', 'stays');
    assert.match(error(host), /adults/);
    assert.strictEqual(nums()[0].getAttribute('aria-invalid'), 'true', 'the adults field is marked');
    assert.strictEqual(nums()[1].getAttribute('aria-invalid'), null, 'the children field is not');
    type(nums()[0], '2'); await tick();
    assert.strictEqual(nums()[0].getAttribute('aria-invalid'), null, 'typing clears the mark');
    type(nums()[1], '1'); await tick();
    await next(host);
    assert.strictEqual(s.members.adults, 2);
    assert.strictEqual(s.members.children, 1);

    assert.strictEqual(step(host), 'plan');
    const why = one(host, '.dc-onb-more');
    if (why) {
      const body = host.querySelector('#' + why.getAttribute('aria-controls'));
      assert.strictEqual(body.hidden, true, 'the reason waits behind its button');
      click(why); await tick();
      assert.strictEqual(body.hidden, false);
      assert.strictEqual(why.getAttribute('aria-expanded'), 'true');
      assert.match(why.textContent, /^Hide: /);
    }
    const firstPlan = one(host, 'input[type=radio]').value;
    await radio(host, firstPlan);
    await next(host);
    assert.strictEqual(s.health.plan || '', firstPlan, 'the plan picked is stored');

    while (step(host) !== 'gapAge') await next(host);
    type(one(host, 'input.dc-onb-num'), '7'); await tick();
    await next(host);
    assert.strictEqual(step(host), 'gapAge');
    assert.match(error(host), /whole years/);
    assert.strictEqual(one(host, 'input.dc-onb-num').getAttribute('aria-invalid'), 'true');
    type(one(host, 'input.dc-onb-num'), '50'); await tick();
    await next(host);
    assert.strictEqual(s.members.oldestAge, 50);

    while (step(host) !== 'benefits' && step(host) !== 'done') await next(host);
    assert.strictEqual(step(host), 'benefits', 'the example household has benefits to ask about');
    const groups = all(host, 'fieldset.dc-onb-benefit');
    assert.ok(groups.length >= 2, 'one group per benefit');
    const idOf = g => g.getAttribute('data-benefit');
    /* re-confirm the first one's suggestion; set the second to "Not for me" */
    const g0 = groups[0], g1 = groups[1];
    const shown0 = all(g0, 'input').find(x => x.checked).value;
    click(all(g0, 'input').find(x => x.checked)); await tick();
    await radio(host, 'none', g1);
    assert.ok(all(g1, 'label').find(l => l.querySelector('input').value === 'none').classList.contains('is-on'));
    await next(host);
    assert.strictEqual(s.benefits[idOf(g0)], shown0, 'a confirmed suggestion is stored');
    assert.strictEqual(s.benefits[idOf(g1)], 'none', 'a changed level is stored');
    for (const g of groups.slice(2)) assert.ok(!(idOf(g) in s.benefits) || s.benefits[idOf(g)] === DEFAULT_SETTINGS.benefits[idOf(g)], `${idOf(g)}: untouched, not stored`);

    assert.strictEqual(step(host), 'done');
    assert.strictEqual(one(host, '.dc-onb-stepno').textContent, 'All done');
    assert.strictEqual(one(host, '.dc-onb-skip').hidden, true, 'no Skip on the last screen');
    assert.ok(env.text(host).includes(NOTICE_LINE), 'the end screen carries the notice');
    assert.strictEqual(one(host, '.is-primary').textContent.trim(), 'Show me the numbers');
    assert.notStrictEqual(s.onboarded, true, 'not onboarded until Done');
    await next(host);
    assert.strictEqual(s.onboarded, true, 'Done sets onboarded');
    assert.strictEqual(log[log.length - 1], 'done:false', 'and calls onDone(false)');
    unmount();
  }

  /* ── Skip, with the welcome already shown: no intro ──────────────── */
  {
    const w = S.mount('Welcome', { onEnter() {}, onSkip() {}, onReady() {} });
    w.unmount();
    const f = await fixture();
    const log = [];
    let release = null;
    const { host } = S.mount('Onboarding', Object.assign({}, f, { save: () => { log.push('save'); return new Promise(r => { release = r; }); }, onDone: sk => log.push('done:' + sk) }));
    assert.strictEqual(step(host), 'products', 'the welcome said it already: no intro');
    click(one(host, '.dc-onb-skip')); await tick();
    assert.strictEqual(one(host, '.dc-onb-skip').disabled, true, 'nothing clicks while it saves');
    assert.strictEqual(one(host, '.is-primary').disabled, true);
    click(one(host, '.dc-onb-skip')); await tick();
    assert.deepStrictEqual(log, ['save'], 'one save');
    release(); await tick(); await tick();
    assert.strictEqual(f.settings.onboarded, true, 'Skip sets onboarded');
    assert.deepStrictEqual(log, ['save', 'done:true'], 'and calls onDone(true)');
  }

  /* ── typed numbers: what was asked is skipped, the words follow ─── */
  {
    const f = await fixture();
    const { host } = S.mount('Onboarding', Object.assign({}, f, { save: async () => {}, onDone: () => {}, skip: ['hello', 'products', 'bankKind', 'tier'], manual: true }));
    assert.strictEqual(step(host), 'vmQ', 'products and the package were asked already');
    assert.match(env.text(host), /Where to find it: the Discovery app, under Vitality Money/, 'typed numbers: where to look, not "your statements"');
    const seen = [];
    while (step(host) !== 'done' && seen.length < 30) {
      seen.push(step(host));
      for (const b of all(host, '.dc-onb-more')) { click(b); await tick(); }
      assert.ok(!/your statements|on your statements/.test(env.text(one(host, '.dc-onb-card'))), `${step(host)}: no "your statements" with typed numbers`);
      await next(host);
    }
    assert.ok(!seen.includes('products') && !seen.includes('tier'));
  }

  console.log('onboarding-ui: questions OK');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
