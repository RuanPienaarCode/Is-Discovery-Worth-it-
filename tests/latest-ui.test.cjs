'use strict';
/* The Latest tab as React (src/ui/Latest.jsx), on happy-dom through
   tests/_react-env.cjs: the counts strip, the three groups in view and the
   three folded; each card's when, title, line and who; "Details" shows the
   steps, each person's answer, the source and the actions, which call the
   page's openNote / setState with the note's path; the made-up household
   gets no actions; the Inbox and example notes; the empty tab says where
   notes go and opens the setup; open cards and groups outlive a redraw.
   Made-up household and offers only. */
const assert = require('node:assert');
const path = require('node:path');

const root = path.join(__dirname, '..');
const { sampleSettings } = require(path.join(root, 'src/sample.js'));
const { sampleOffers } = require(path.join(root, 'src/sample-offers.js'));
const { householdOf, buildLatest, parseOffer } = require(path.join(root, 'src/offers.js'));
const { ENDED_SHOWN } = require(path.join(root, 'src/ui-offers.js'));

const env = require('./_react-env.cjs');
const { mount, offersOpen } = env.load('tests/_parts-entry.jsx');
const { all, click, tick } = env;

const NOW = new Date(2026, 10, 18);
const TODAY = '2026-11-18';
const s = sampleSettings(NOW);
const house = householdOf({ eff: s, products: s.products, vitality: s.vitality });
/* the made-up offers as if read from notes: paths, one used, one hidden, one with a web page */
const offers = sampleOffers(NOW).map((o, i) => Object.assign({}, o, {
  path: 'Offers/' + i + '.md', state: i === 1 ? 'used' : i === 2 ? 'hidden' : o.state, url: i === 0 ? 'https://example.org/x' : o.url,
}));
const latest = buildLatest(offers, house, TODAY);

function page(extra) {
  const calls = { open: [], state: [], setup: 0 };
  const props = Object.assign({
    latest, folder: 'Offers', inbox: null, example: false, people: house.length - 1,
    openNote: p => calls.open.push(p), setState: (p, st) => calls.state.push([p, st]), onSetup: () => { calls.setup++; },
  }, extra || {});
  const v = mount('Latest', props);
  return { v, calls, props };
}

(async () => {
  // ── the tab with offers
  const P = page();
  const host = P.v.host;
  assert.strictEqual(host.children.length, 1, 'one wrapper, as the old tab drew');
  assert.strictEqual(host.firstChild.className, 'dc-of');
  assert.strictEqual(all(host, '.dc-of-note').length, 0, 'no notes for a real household with nothing in the Inbox');
  const stats = all(host, '.dc-of-stat');
  assert.ok(/on now$/.test(stats[0].textContent) && stats[0].querySelector('strong').textContent === String(latest.counts.on));
  assert.ok(stats.some(n => /coming up$/.test(n.textContent)) && stats.some(n => /always on$/.test(n.textContent)));
  assert.strictEqual(all(host, '.dc-of-stat.is-urgent').length, latest.counts.endingThisWeek ? 1 : 0, 'ending this week only when there are');
  assert.strictEqual(all(host, '.dc-of-hint').length, 0, 'others typed: no hint');
  /* the groups in view, in order, with their counts */
  const groups = all(host, 'section.dc-of-group');
  const want = ['on', 'soon', 'always'].filter(g => latest[g].length);
  assert.deepStrictEqual(groups.map(g => g.className.replace('dc-of-group is-', '')), want);
  for (const g of groups) {
    const id = g.className.replace('dc-of-group is-', '');
    assert.strictEqual(g.querySelector('h2 .dc-of-count').textContent, String(latest[id].length));
    assert.ok(g.querySelector('h2 [data-icon]'), 'the group has its icon');
    assert.strictEqual(all(g, 'article.dc-of-card').length, latest[id].length, 'a card per offer');
  }
  /* a card: area, when, title, line, who */
  const item = latest[want[0]][0];
  const c = groups[0].querySelector('article.dc-of-card');
  assert.ok(c.classList.contains('is-' + item.offer.area) && c.classList.contains('fit-' + item.fit) && !c.classList.contains('is-compact'));
  assert.strictEqual(c.querySelector('.dc-of-title').tagName, 'H3');
  assert.strictEqual(c.querySelector('.dc-of-title').textContent, item.offer.title);
  assert.strictEqual(c.querySelector('.dc-of-when').textContent, item.when);
  if (item.offer.benefit) assert.strictEqual(c.querySelector('.dc-of-line').textContent, item.offer.benefit);
  assert.ok(c.querySelector('.dc-of-who').textContent.length > 0, 'who can use it');
  /* Details: hidden, then shown */
  const more = c.querySelector('button.dc-of-more');
  const body = c.querySelector('.dc-of-body');
  assert.strictEqual(more.type, 'button');
  assert.strictEqual(more.querySelector('.dc-of-more-t').textContent, 'Details');
  assert.ok(body.id && more.getAttribute('aria-controls') === body.id);
  assert.strictEqual(new Set(all(host, '.dc-of-body').map(b => b.id)).size, all(host, '.dc-of-body').length, 'each body its own id');
  assert.strictEqual(more.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(body.hidden, true);
  click(more); await tick();
  assert.strictEqual(more.getAttribute('aria-expanded'), 'true');
  assert.strictEqual(body.hidden, false);
  assert.strictEqual(more.querySelector('[data-icon]').getAttribute('data-icon'), 'chevron-up');
  assert.ok(offersOpen.has('card:' + item.offer.path), 'kept by the note\'s path');
  assert.strictEqual(all(body, '.dc-of-who-list > li').length, house.length, 'an answer per person');
  assert.ok(/^(From: |No source in the note)/.test(body.querySelector('.dc-of-source').textContent));
  /* the actions call the page with the note's path */
  const act = label => all(body, 'button.dc-of-act').find(b => b.textContent === label);
  if (!item.offer.state) {
    click(act('Used it')); await tick();
    click(act('Hide')); await tick();
    assert.deepStrictEqual(P.calls.state, [[item.offer.path, 'used'], [item.offer.path, 'hidden']]);
  }
  click(act('Open note')); await tick();
  assert.deepStrictEqual(P.calls.open, [item.offer.path]);
  /* a web page opens outside, safely */
  const withUrl = all(host, 'a.dc-of-link');
  assert.strictEqual(withUrl.length, 1, 'only the offer with a web address has a link');
  assert.strictEqual(withUrl[0].getAttribute('href'), 'https://example.org/x');
  assert.strictEqual(withUrl[0].getAttribute('target'), '_blank');
  assert.strictEqual(withUrl[0].getAttribute('rel'), 'noopener noreferrer');
  /* open outlives a redraw and a tab switch */
  P.v.rerender(P.props); await tick();
  assert.strictEqual(all(host, 'section.dc-of-group')[0].querySelector('.dc-of-body').hidden, false, 'still open after a redraw');
  const again = page();
  assert.strictEqual(all(again.v.host, 'section.dc-of-group')[0].querySelector('.dc-of-body').hidden, false, 'still open after a tab switch');
  again.v.unmount();
  click(all(host, 'section.dc-of-group')[0].querySelector('button.dc-of-more')); await tick();
  assert.strictEqual(all(host, 'section.dc-of-group')[0].querySelector('.dc-of-body').hidden, true, 'and closes');

  // ── the folded groups
  const folds = all(host, 'section.dc-of-fold');
  const wantFold = ['notForUs', 'put', 'ended'].filter(g => latest[g].length);
  assert.deepStrictEqual(folds.map(f => f.className.replace('dc-of-fold is-', '')), wantFold);
  for (const f of folds) {
    const id = f.className.replace('dc-of-fold is-', '');
    const btn = f.querySelector('button.dc-of-fold-btn');
    assert.ok(new RegExp(`\\(${latest[id].length}\\)$`).test(btn.textContent), 'the folded group says how many');
    const fb = btn.nextSibling;
    assert.strictEqual(fb.hidden, true, 'folded');
    click(btn); await tick();
    assert.strictEqual(fb.hidden, false, 'opens');
    assert.ok(all(fb, 'article.dc-of-card').every(a => a.classList.contains('is-compact')), 'folded cards are compact');
    assert.strictEqual(all(fb, '.dc-of-who').length, 0, 'compact cards leave the who line to Details');
  }
  /* a used or hidden offer says so, and offers "Show again" */
  const put = latest.put[0];
  if (put) {
    const pc = all(host, 'section.dc-of-fold.is-put article')[0];
    assert.strictEqual(pc.querySelector('.dc-of-when').textContent, put.offer.state === 'used' ? 'Used' : 'Hidden');
    click(pc.querySelector('button.dc-of-more')); await tick();
    const again2 = all(pc, 'button.dc-of-act').find(b => b.textContent === 'Show again');
    assert.ok(again2);
    assert.ok(!all(pc, 'button.dc-of-act').some(b => b.textContent === 'Used it'), 'no Used it on a used one');
    click(again2); await tick();
    assert.deepStrictEqual(P.calls.state[P.calls.state.length - 1], [put.offer.path, '']);
  }
  P.v.unmount();
  for (const k of Array.from(offersOpen)) offersOpen.delete(k);

  // ── only your own accounts: a hint that opens the setup
  {
    const Q = page({ people: 0, inbox: 3 });
    const hint = Q.v.host.querySelector('.dc-of-hint');
    assert.ok(hint && /^Only your own accounts are checked\./.test(hint.textContent));
    const b = hint.querySelector('button.dc-of-inline');
    assert.strictEqual(b.type, 'button');
    click(b); await tick();
    assert.strictEqual(Q.calls.setup, 1);
    const inbox = Q.v.host.querySelector('.dc-of-note.is-inbox');
    assert.strictEqual(inbox.textContent, '3 files are in the Inbox, not read into notes yet.');
    Q.v.unmount();
    const one = page({ inbox: 1 });
    assert.strictEqual(one.v.host.querySelector('.dc-of-note.is-inbox').textContent, '1 file is in the Inbox, not read into notes yet.');
    one.v.unmount();
  }

  // ── the made-up household: said so, no hint, no actions on notes it does not have
  {
    const E = page({ example: true, people: 0, latest: buildLatest(sampleOffers(NOW), house, TODAY) });
    const h = E.v.host;
    assert.strictEqual(h.querySelector('.dc-of-note').textContent, 'Made-up offers for the example household.');
    assert.strictEqual(h.querySelector('.dc-of-hint'), null, 'no hint for the example');
    for (const b of all(h, 'button.dc-of-more')) click(b);
    await tick();
    assert.strictEqual(all(h, 'button.dc-of-act').length, 0, 'no Open note, Used it or Hide for made-up offers');
    E.v.unmount();
    for (const k of Array.from(offersOpen)) offersOpen.delete(k);
  }

  // ── ended: only the most recent shown
  {
    const many = [];
    for (let i = 0; i < ENDED_SHOWN + 3; i++) {
      many.push(parseOffer({ discovery: 'offer', title: 'Old offer ' + i, area: 'bank', starts: '2025-01-01', ends: `2025-0${1 + (i % 9)}-1${i % 10}` }, 'Offers/old' + i + '.md'));
    }
    const L = buildLatest(many.filter(Boolean), house, TODAY);
    assert.strictEqual(L.ended.length, ENDED_SHOWN + 3);
    const X = page({ latest: L });
    click(X.v.host.querySelector('section.dc-of-fold.is-ended button.dc-of-fold-btn')); await tick();
    const fold = X.v.host.querySelector('section.dc-of-fold.is-ended');
    assert.strictEqual(all(fold, 'article').length, ENDED_SHOWN, `the ${ENDED_SHOWN} most recent`);
    assert.strictEqual(fold.querySelector('.dc-of-hint').textContent, `The ${ENDED_SHOWN} most recent are shown; 3 older ones are still in the folder.`);
    X.v.unmount();
    for (const k of Array.from(offersOpen)) offersOpen.delete(k);
  }

  // ── no offers: where the notes go, how they are made, and the setup
  for (const [folder, L] of [['Money/Offers', null], ['', buildLatest([], house, TODAY)]]) {
    const Z = page({ latest: L, folder });
    const h = Z.v.host;
    const empty = h.querySelector('.dc-of-empty');
    assert.ok(empty, 'the empty tab');
    assert.strictEqual(empty.querySelector('h2').textContent, 'No offers yet');
    const words = empty.querySelector('.dc-of-empty-text').textContent;
    if (folder) assert.ok(words.includes(`"${folder}"`) && words.includes(`"${folder}/Inbox"`), 'says the folder and its Inbox');
    else assert.ok(/^Set a folder for offer notes under Inputs/.test(words));
    assert.strictEqual(all(h, '.dc-of-strip').length, 0);
    const how = empty.querySelector('button.dc-of-more');
    assert.strictEqual(how.querySelector('.dc-of-more-t').textContent, 'How the notes are made');
    assert.strictEqual(how.nextSibling.hidden, true);
    click(how); await tick();
    assert.strictEqual(how.nextSibling.hidden, false);
    click(how); await tick();
    const setup = all(empty, 'button.dc-of-act')[0];
    assert.strictEqual(setup.textContent, 'Offers folder and household');
    click(setup); await tick();
    assert.strictEqual(Z.calls.setup, 1);
    Z.v.unmount();
  }

  console.log(`latest-ui: ${offers.length} made-up offers across ${want.length} groups and ${wantFold.length} folded — all checks pass`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
