'use strict';
/* The page, one tab at a time behind a switcher that is always in view:
   Overview, Compare, Benefits, Flows, a tab for each Discovery product the
   person has (Bank, Health, Gap cover, Insure, Life) and Inputs. Until the
   first-run questions are answered (settings.onboarded) the page shows them
   instead. Each product tab is one bordered section in its own colour —
   figures, then transactions, then the inputs that change it — and every
   input also lives on the Inputs tab. Every input saves to settings and
   re-renders from the cached measurement; the vault is read once per
   refresh. */

const { el, icon, button, clear, checkRow } = require('./dom');
const { money, pct, monthLabel, dayLabel, miles, parseTyped, showTyped } = require('./format');
const { measure, trailingWindow } = require('./measure');
const { summariseMiles } = require('./miles');
const { buildStatement } = require('./model');
const { buildProducts } = require('./products');
const { buildVerdicts, verdictLead, MATERIAL } = require('./verdict');
const { detectProducts, detectBanking, resolveProducts, resolveVitality, resolveSuite, PRODUCT_NAMES } = require('./detect');
const { marketAge, MARKET } = require('./market');
const { BENEFITS } = require('./benefits');
const { renderOnboarding } = require('./onboarding');
const { renderManualForm } = require('./manual-form');
const { manualQuestions, publishedFees, applyManual, manualWords, rewordTree, typedSource } = require('./manual');
const { buildSwitch, buildRivals, byKind } = require('./switch');
const { NEEDS, GRADES, compareHealth, compareGap, compareInsure, compareLife, compareHome, healthPremium, HEALTH_PLANS, HEALTH_OWN, GAP_PLANS, INSURERS, LIFE_OFFERS, HOME_INSURERS, HOME_RANGE } = require('./compare');
const { mountFlow } = require('./ui-flow');
const { RATES, SUITES, rate, sourceText, suiteOf, bankProductOf } = require('./rates');
const { renderWelcome, stopWelcome } = require('./welcome');
const { NOTICE_LINE, noticeMore } = require('./notice');
const { productLogo } = require('./logos');
const { drawMark } = require('./art');
const { PALETTES, paletteOf, applyPalette } = require('./palettes');
const { STATUSES } = require('./constants');
const rates = require('./rates');

const { renderBenefits, cancelRefocus } = require('./ui-benefits');
const { computeLevers } = require('./levers');
const { renderLevers } = require('./ui-levers');
const { buildTrend } = require('./trend');
const { renderTrend } = require('./ui-trend');
const { summaryMarkdown } = require('./summary-note');
const { wrongPriceUrl } = require('./wrong-price');
const { householdOf, buildLatest } = require('./offers');
const { renderLatest } = require('./ui-offers');

const SOURCE = { measured: 'From your statements', statement: 'From your Miles statement', estimated: 'Estimate', entered: 'You entered' };

const MILES_INPUTS = [
  ['card', 'Base Miles on card spend', 'Miles'],
  ['healthyFood', 'HealthyFood Miles (bank and Vitality Health together)', 'Miles'],
  ['healthyCare', 'HealthyCare Miles (bank and Vitality Health together)', 'Miles'],
  ['fuel', 'Vitality Money fuel Miles', 'Miles'],
];
const PRODUCT_IDS = ['bank', 'health', 'gap', 'insure', 'life'];
/* The tabs for what the person has: the same four pages for everyone, then
   one tab per chosen Discovery product, then Inputs. */
const tabsFor = chosen => [
  { id: 'overview', name: 'Overview', icon: 'layout-grid' },
  { id: 'latest', name: 'Latest', icon: 'megaphone' },
  { id: 'compare', name: 'Compare', icon: 'arrow-left-right' },
  { id: 'benefits', name: 'Benefits', icon: 'gift' },
  { id: 'flows', name: 'Flows', icon: 'waypoints' },
  ...PRODUCT_IDS.filter(id => chosen && chosen[id]).map(id => ({ id, product: true })),
  { id: 'inputs', name: 'Inputs', icon: 'sliders-horizontal' },
];
/* What the page counts with. A bank question that was skipped is answered by
   what the account notes show (the product and the tier), never by the plain
   default, so "Skip for now" does not change a verdict. This copy is for
   reading only: anything that writes goes to plugin.settings. */
function effectiveSettings(s, banking) {
  let out = s;
  if (!s.bankKind && banking.kind) out = { ...out, bankKind: banking.kind };
  let tier;
  if (typeof resolveSuite === 'function') tier = resolveSuite(s, banking);
  else tier = s.suiteAnswered === true || s.bankKind ? s.suite : (banking.tier || s.suite);
  if (tier && tier !== out.suite) out = { ...out, suite: tier };
  return out;
}
/* a verdict that says there is not enough to judge */
const isUnknown = v => !!v && v.tone === 'unknown';
const KIND_LABELS = { suite: 'The all-in-one package (account and credit card)', card: 'Credit card account only', transaction: 'Transaction account only', savings: 'Savings only' };
/* "Gold Suite", "Black Credit Card Account", "Transaction Account": the
   person's own Discovery Bank product, as the rates know it (a null kind is
   counted as a Suite, the same as the sums). */
function bankName(s) {
  const kind = s.bankKind || 'suite';
  if (kind === 'savings') return 'Savings account';
  const p = bankProductOf({ suite: s.suite, bankKind: kind, bankFees: s.bankFees });
  return String(p.label).replace(/\s*\(.*\)\s*$/, '');
}
const SUBTITLE = {
  bank: (s, v) => `${bankName(s)}${v.vitality.money ? ` · bank score ${s.status.money}` : ''}`,
  health: (s, v) => `Medical aid${v.vitality.health ? ` · health score ${s.status.health}` : ''}`,
  gap: () => 'Pays what the medical aid does not',
  insure: (s, v) => `Cars${v.vitality.drive ? ` · car score ${s.status.drive}` : ''}${s.home && Number(s.home.monthly) === 0 && s.home.monthly !== '' && s.home.monthly !== null ? ' · home contents not insured' : ''}`,
  life: () => 'Through your payslip or a debit order',
};
/* each page's title and its one line, under the kicker */
const TITLES = { overview: 'Is it worth it?', latest: 'Latest from Discovery', compare: 'Staying or moving', benefits: 'Your benefits', flows: 'Where the money goes', inputs: 'Inputs' };
const SUBS = {
  overview: 'What you pay Discovery, and what comes back.',
  latest: 'Offers on now, checked against what your household has.',
  compare: 'What you pay now, next to moving everything.',
  benefits: 'Pick the ones you use. Only those count.',
  flows: 'Tap a product to follow its money.',
  inputs: 'Everything you can set, in one place.',
};
/* settings.conditions, one line per answer */
const CHECKS = [{ value: 'both', label: 'Both' }, { value: 'one', label: 'Only one of them' }, { value: 'none', label: 'Neither' }];
const YES_NO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];
const INSURE_PLANS = [{ value: 'core', label: 'Core' }, { value: 'essential', label: 'Essential' }, { value: 'classic', label: 'Classic' }, { value: 'purple', label: 'Purple' }, { value: '', label: 'Not sure' }];
const HOME_COVER = [{ value: 'both', label: 'Building and contents' }, { value: 'one', label: 'Only the building, or only the contents' }, { value: 'none', label: 'No' }];
/* a product's name in the rail */
const NAV_NAME = { bank: 'Bank', health: 'Health', gap: 'Gap cover', insure: 'Insure', life: 'Life' };
const TX_SHOWN = 30;
/* the heading over the habits and answers that would make Discovery worth
   more (src/levers.js). The two package-switch levers are left out: those
   figures are calculations that live on the Bank tab, not suggestions. */
const LEVERS_HEADING = 'Ways to get more from what you have';
const NOT_ADVICE = new Set(['downgrade', 'upgrade']);
const TOP_LEVERS = 3;
/* how you spend your Miles (settings.milesUse): one line each */
const MILES_USE = [
  { value: 'dday', label: 'On Ð-Day (the 15th of each month)' },
  { value: 'partners', label: 'At Discovery Miles partners' },
  { value: 'utilities', label: 'Electricity, data or airtime' },
  { value: 'none', label: 'I don\'t spend them' },
];
/* The rival data in compare.js is written for a table; these map its jargon
   to everyday words so a card reads as a sentence. Anything not listed
   passes through unchanged. */
const decimalComma = n => String(n).replace('.', ',');
function plainWords(text) {
  let s = String(text || '');
  if (!s) return s;
  s = s.replace(/^(?:Up to )?(\d{3})% on top of the plan/i, (m, n) => `Pays up to ${decimalComma(n / 100)} times the medical aid rate, on top of the plan`)
    .replace(/^(?:Up to )?(\d{3})%/i, (m, n) => `Pays up to ${decimalComma(n / 100)} times the medical aid rate`)
    .replace(/^(\d+)× tariff/, (m, n) => `Pays up to ${n} times the medical aid rate`)
    .replace(/one co-payment a year/g, 'covers one amount you pay yourself a year')
    .replace(/no co-payment cover/g, 'does not cover the amounts you pay yourself')
    .replace(/co-payments covered/g, 'covers the amounts you pay yourself')
    .replace(/co-payments and sub-limits/g, 'covers the amounts you pay yourself')
    .replace(/co-payments (?=up to|\()/g, 'covers the amounts you pay yourself ')
    .replace(/co-payments?/g, 'amounts you pay yourself')
    .replace(/Integrator discounts/g, 'Discounts for having more Discovery products')
    .replace(/^Quote only$/, 'Prices on request')
    .replace(/Needs-matched cover, no reward programme/, 'Cover built around your needs, with no rewards')
    .replace(/Medical savings account, then Above Threshold Benefit( \(unlimited\))?/, 'A savings account for everyday doctor visits, then more cover once you have spent a set amount')
    .replace(/Medical savings account/g, 'A savings account for everyday doctor visits')
    .replace(/Savings, threshold, network GP/, 'Savings for everyday visits, then more cover once you have spent a set amount, at network doctors')
    .replace(/Hospital plan(?:, screenings only| only| with HealthSaver optional|; HealthSaver optional)?/g, 'Covers hospital stays, not everyday visits')
    .replace(/Day-to-day limit, nominated network GPs/, 'A limit for everyday visits, at chosen network doctors')
    .replace(/Day-to-day limit/g, 'A limit for everyday doctor visits')
    .replace(/Network hospitals/g, 'Only hospitals in its network')
    .replace(/; income (R[\d ]+\+?) band; every child charged/, '; the price depends on your income (from $1), and every child is charged')
    .replace(/; household income (R[\d ]+\+?) band/, '; the price depends on your household income (from $1)')
    .replace(/ — not counted/g, ' (we do not count this)')
    .replace(/\(not counted\)/g, '(we do not count this)');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/* "OUTbonus: 10% of premiums back..." → "10% of premiums back...": the
   scheme's own name adds nothing */
const plainReward = text => plainWords(String(text || '').replace(/^[A-Z][A-Za-z+ ]{2,22}: /, ''));
/* why a Compare row had to keep today's price, in a sentence */
const ASSUMED_WHY = {
  age: 'No fair comparison yet: rival prices are for people under 45.',
  noQuote: 'No quote yet, so we used today\'s price.',
  unsplit: 'We cannot tell the medical aid from Vitality in your debit order yet, so we used today\'s price.',
  stale: 'The price list for your plan is out of date, so we used today\'s price.',
};
/* a note (a string, or an object with its words in text / note / why) */
const noteText = x => (typeof x === 'string' ? x : x && (x.text || x.note || x.why || x.message)) || '';

function mountBottomLine(root, ctx) {
  const plugin = ctx.plugin;
  const now = ctx.now || (() => new Date());
  let budget = null;
  /* the offer notes for the Latest tab ({ folder, offers, inbox, example }),
     read with the budget on each refresh */
  let offers = null;
  let flow = null;
  /* what is open (a More, a line, a list), kept across re-renders */
  const open = new Set();
  /* the phone's side menu: open or not, kept across re-renders */
  let menuOpen = false;
  const wrap = el(root, 'div', 'dc-page');
  /* the page scrolls inside .dc-main; the rail (or the phone's bar) stays */
  const scroller = () => wrap.querySelector('.dc-main') || wrap;
  let currentProducts = [];
  const parentProduct = id => currentProducts.find(p => p.id === id);
  /* the tabs for what this person has, and the page being drawn (the
     lines, notes and inputs read it) */
  let currentTabs = tabsFor(null);
  let cur = null;
  /* what the budget shows, worked out once per refresh */
  let detectedCache = null;
  const detection = () => {
    if (!detectedCache) detectedCache = { detected: detectProducts(budget), banking: detectBanking(budget) };
    return detectedCache;
  };

  /* What costs more than a render: the levers (the statement built again
     once per lever) and the trend (every quarter measured). Worked out only
     when a page or the summary note asks, and kept on the budget object
     until the budget is read again or an answer that changes them does. */
  const settingsKey = s => JSON.stringify(s, (k, v) => (k === 'tab' || k === 'period' || k === 'welcome' || k === 'palette' || k === 'realSettings' || k === 'people' || k === 'offersFolder' ? undefined : v)) + '|' + now().toDateString();
  const memo = (name, make) => {
    const key = settingsKey(plugin.settings);
    const box = budget.memo || (budget.memo = {});
    if (!box[name] || box[name].key !== key) box[name] = { key, value: make() };
    return box[name].value;
  };

  /* The layout follows the pane's own width (a sidebar or a phone), not the
     window's — container queries need iOS 16, the floor here is iOS 15.
     Under 760px the rail becomes a top bar and a side menu; .dc-menu-ready
     turns the menu's slide on a frame after that, so it never animates in
     from a resize. */
  const applyWidth = () => {
    const w = wrap.clientWidth;
    if (!w) return;
    const set = (c, on) => { if (wrap.classList.contains(c) !== on) wrap.classList.toggle(c, on); };
    set('is-medium', w < 1040);
    set('is-narrow', w < 760);
    set('is-phone', w < 520);
    /* a phone or tablet held sideways is wide but still a finger: keep
       its tap targets at 44px whatever the width */
    set('is-touch', document.body.classList.contains('is-mobile') || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches));
    if (w >= 760) {
      set('dc-menu-ready', false);
      if (menuOpen) setMenu(false, false);
    } else if (!wrap.classList.contains('dc-menu-ready')) {
      requestAnimationFrame(() => { if (wrap.clientWidth < 760) wrap.classList.add('dc-menu-ready'); });
    }
  };
  let ro = null;
  /* a frame later, so the class change is not made inside the observer's
     own callback ("ResizeObserver loop completed with undelivered
     notifications") */
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => requestAnimationFrame(applyWidth)); ro.observe(wrap); }

  /* A rebuild replaces every input, so one that lands while you are already
     in ANOTHER field would drop the keyboard (each field took two taps on a
     phone) and lose what you were typing. Hold it until you leave the
     fields. The field that just changed may re-render under itself. */
  const isField = e => !!e && /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && wrap.contains(e);
  let lastChanged = null, pending = false;
  wrap.addEventListener('change', e => { lastChanged = e.target; }, true);
  wrap.addEventListener('focusout', e => {
    if (!pending || isField(e.relatedTarget)) return;
    pending = false;
    render();
  });
  const requestRender = src => {
    const a = document.activeElement;
    if (isField(a) && a !== src) { pending = true; return; }
    render();
  };
  /* typed numbers: the months are made from the answers, so an answer that
     changed means reading them again (it is quick: nothing is read from disk
     but the Miles CSVs, which load.js keeps) */
  const typed = () => !!budget && !!budget.manual;
  const save = async () => {
    const src = lastChanged;
    lastChanged = null;
    await plugin.saveSettings();
    if (typed()) { budget = await plugin.readBudget(); detectedCache = null; }
    requestRender(src);
  };
  const period = () => (plugin.settings.period === 'monthly' ? 'monthly' : 'annual');
  const per = n => (period() === 'monthly' ? n / 12 : n);
  const perLabel = () => (period() === 'monthly' ? 'a month' : 'a year');
  /* a positive amount for prose: the words say which way it goes */
  const R = n => money(per(Math.abs(n)));
  /* a saved tab that is now hidden (a product you no longer have) falls back */
  const tab = () => (currentTabs.some(t => t.id === plugin.settings.tab) ? plugin.settings.tab : 'overview');
  /* An amount is always printed as a positive figure; the words around it
     say which way the money goes. Colour is for results only: `result`
     paints it green (better off) or red (worse off) by the sign of v;
     `neutral` (a cost, a reward) stays plain. */
  const amt = (parent, v, opts) => {
    const o = opts || {};
    const shown = o.raw ? v : per(v);
    const a = Math.abs(shown);
    const tone = o.neutral ? ' is-plain' : a < 0.5 ? ' is-zero' : shown > 0 ? ' is-pos' : ' is-neg';
    return el(parent, o.tag || 'span', 'dc-amt ' + (o.cls || '') + tone, money(a, { cents: o.cents }));
  };
  /* A result in words: "R 1 197" over "better off" / "worse off" (and what
     it is against, when `than` is given). */
  const verdictAmt = (parent, v, opts) => {
    const o = opts || {};
    const shown = o.raw ? v : per(v);
    if (Math.abs(shown) < 0.5) return el(parent, 'span', 'dc-amt is-zero', 'About the same');
    const s = amt(parent, v, { raw: o.raw, cls: o.cls });
    el(s, 'span', 'dc-amt-w', `${shown > 0 ? 'better' : 'worse'} off${o.than ? ' than ' + o.than : ''}`);
    return s;
  };

  async function refresh() {
    budget = await plugin.readBudget();
    offers = typeof plugin.readOffers === 'function' ? await plugin.readOffers() : null;
    detectedCache = null;
    requestRender(null);
  }

  /* ── the phone's side menu ──────────────────────────────────────────
     The rail's pages slide in from the left over a dimmed backdrop. Open:
     focus goes to the open page's button and Tab stays inside; Escape, the
     backdrop or the close button shut it and focus goes back to the menu
     button. */
  function setMenu(on, restore) {
    menuOpen = on;
    wrap.classList.toggle('dc-menu-open', on);
    const t = wrap.querySelector('.dc-nav-menu');
    if (t) {
      t.setAttribute('aria-expanded', String(on));
      t.setAttribute('aria-label', on ? 'Close menu' : 'Open menu');
    }
    if (on) {
      const c = wrap.querySelector('.dc-nav .dc-tab[aria-selected="true"]') || wrap.querySelector('.dc-nav .dc-tab');
      if (c) c.focus();
    } else if (restore !== false && t) t.focus();
  }
  root.addEventListener('keydown', e => {
    if (!menuOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setMenu(false);
      return;
    }
    if (e.key !== 'Tab') return;
    const drawer = wrap.querySelector('.dc-nav-drawer');
    if (!drawer) return;
    const items = Array.prototype.filter.call(drawer.querySelectorAll('button'), b => b.offsetWidth > 0);
    if (!items.length) return;
    const at = items.indexOf(document.activeElement);
    const last = items.length - 1;
    if (e.shiftKey ? at <= 0 : at === last || at < 0) {
      e.preventDefault();
      items[e.shiftKey ? last : 0].focus();
    }
  });

  let tabSaveTimer = null;
  function show(id) {
    const nav = wrap.querySelector('.dc-nav');
    const fromNav = !!nav && nav.contains(document.activeElement);
    plugin.settings.tab = id;
    if (menuOpen) { menuOpen = false; wrap.classList.remove('dc-menu-open'); }
    render();
    scroller().scrollTop = 0;
    if (fromNav) {
      const n = wrap.classList.contains('is-narrow') ? wrap.querySelector('.dc-nav-menu') : wrap.querySelector('#dc-tab-' + id);
      if (n) n.focus();
    }
    /* remembering the tab is not worth a data.json write per click */
    clearTimeout(tabSaveTimer);
    tabSaveTimer = setTimeout(() => plugin.saveSettings(), 1500);
  }

  /* The welcome screen comes first each time the page opens. The data keeps
     loading behind it; a refresh must not rebuild it (that would restart its
     animation), so it is built once and left alone until it is dismissed. */
  let welcomed = false;
  function renderWelcomeOnce() {
    if (wrap.querySelector('.dc-welcome')) return;
    clear(wrap);
    renderWelcome(wrap, {
      onEnter: () => { welcomed = true; render(); },
      onSkip: async () => { plugin.settings.welcome = false; welcomed = true; render(); await plugin.saveSettings(); },
      onReady: applyWidth,
    });
    applyWidth();
  }

  function render() {
    /* the colours first, so the welcome and the questions wear them too */
    applyPalette(wrap, plugin.settings.palette);
    const welcoming = !welcomed && plugin.settings.welcome !== false;
    /* the welcome fills the whole pane, so the pane itself takes its colour */
    root.classList.toggle('dc-welcoming', welcoming);
    wrap.classList.toggle('has-welcome', welcoming);
    if (welcoming) return renderWelcomeOnce();
    const s = plugin.settings;
    /* the first-run questions: built once and left alone (a refresh must not
       restart them), until they are finished or skipped */
    /* the example household is already answered: its page never asks */
    const onboarding = !!budget && budget.folder !== null && !s.onboarded && !s.sample;
    /* typed numbers not finished yet: their questions come first */
    const asking = s.dataSource === 'manual' && !s.sample && !(s.manual && s.manual.done);
    root.classList.toggle('dc-onboarding', onboarding || asking);
    if ((onboarding || asking) && wrap.querySelector('.dc-onb')) return;
    const scrollTop = scroller().scrollTop;
    applyWidth();
    if (flow) { flow.destroy(); flow = null; }
    clear(wrap);
    wrap.classList.toggle('dc-menu-open', menuOpen);
    if (asking) {
      cur = null;
      const main = el(wrap, 'main', 'dc-main dc-main-solo');
      renderManualForm(main, {
        settings: s,
        save: () => plugin.saveSettings(),
        onDone: async () => { clear(wrap); await refresh(); scroller().scrollTop = 0; },
        onLeave: () => plugin.setManual(false),
        now,
      });
      applyWidth();
      return;
    }
    if (!budget || budget.folder === null) { cur = null; return renderEmpty(); }
    const win = trailingWindow(now(), s.months, budget);
    const m = measure(budget.rows, budget.accounts, budget.categories, { ...win, notCardSpend: s.notCardSpend });
    const ms = budget.miles ? summariseMiles(budget.miles.rows, m.from, m.to) : null;
    /* what the person has: their answers, else what the budget shows */
    const { detected, banking } = detection();
    const products = resolveProducts(s, detected);
    const vitality = resolveVitality(s, detected, banking);
    /* an unanswered bank product is read from the account notes, not taken
       as a Suite */
    const eff = effectiveSettings(s, banking);
    const st = buildStatement(m, eff, ms, { products, vitality });
    if (onboarding) {
      cur = null;
      const main = el(wrap, 'main', 'dc-main dc-main-solo');
      renderOnboarding(main, {
        settings: s, budget, detected, measured: m, statement: st,
        save: () => plugin.saveSettings(),
        /* typed numbers: the bank fee follows the Vitality Money answer, so
           the months are made again */
        onDone: async () => { if (typed()) { clear(wrap); await refresh(); } else render(); scroller().scrollTop = 0; },
        /* typed numbers already asked the products and the bank package */
        skip: typed() ? ['hello', 'products', 'bankKind', 'tier'] : [],
        manual: typed(),
      });
      applyWidth();
      return;
    }
    const pr = buildProducts(st, m, ms, s, now(), products);
    /* P looks up any product, chosen or not: the comparisons read all five */
    const P = id => pr.all.find(p => p.id === id);
    const cmp = { health: compareHealth(P('health'), s, undefined, { now: now() }), gap: compareGap(P('gap'), s, undefined, { now: now() }), insure: compareInsure(P('insure'), s), life: compareLife(P('life'), s), home: compareHome(s) };
    const issues = typeof rates.statusIssues === 'function' ? [].concat(rates.statusIssues(s) || []).map(noteText).filter(Boolean) : [];
    const view = {
      levers: () => memo('levers', () => computeLevers({ m, ms, s: eff, st, products, vitality, buildStatement }).filter(l => !NOT_ADVICE.has(l.id))),
      trend: () => memo('trend', () => buildTrend({ budget, s, now: now(), products, buildStatementFor: (m2, ms2) => buildStatement(m2, eff, ms2, { products, vitality }) })),
      s, eff, m, ms, st, pr, P, cmp, products, vitality, banking, detected, issues, windowNote: m.windowNote || win.windowNote || '', folderNote: folderNote(budget), bankName: products.bank ? bankName(eff) : '', verdicts: buildVerdicts(st, cmp, products, { now: now() }), sw: buildSwitch(st, cmp, products, { now: now() }), rivals: buildRivals(st, cmp, products, { now: now() }),
    };
    cur = view;
    currentProducts = pr.products;
    currentTabs = tabsFor(products);

    const panel = renderShell(view);
    const t = tab();
    if (t === 'overview') renderOverview(panel, view);
    else if (t === 'latest') renderLatestTab(panel, view);
    else if (t === 'compare') renderSwitch(panel, view);
    else if (t === 'benefits') renderBenefitsTab(panel, view);
    else if (t === 'flows') renderFlows(panel, view);
    else if (t === 'inputs') renderInputs(panel, view);
    else renderProduct(panel, view, view.P(t));
    renderFoot(panel, view);
    /* typed numbers: every word about statements is said about the typed figures */
    if (typed()) rewordTree(wrap);
    applyWidth();
    scroller().scrollTop = scrollTop;
  }

  function renderEmpty() {
    const main = el(wrap, 'main', 'dc-main dc-main-solo');
    const c = el(main, 'div', 'dc-empty');
    el(c, 'h2', 'dc-empty-title', 'No budget found');
    el(c, 'p', 'dc-empty-text', 'This reads the Budget plugin\'s Transactions folder.');
    const mb = moreIn(c, 'empty.more', 'Where it looks for the budget');
    el(mb, 'p', null, 'The notes it reads look like Transactions/<account>/<YYYY-MM>.md. Set the budget folder in this plugin\'s settings if it lives somewhere unusual.');
    const ty = button(c, 'dc-btn dc-btn-primary dc-example-go dc-manual-go', 'Type in my numbers', () => plugin.setManual(true));
    ty.id = 'dc-manual-go';
    el(c, 'p', 'dc-empty-text', 'A rough average month, typed by you. The figures stay only in this plugin\'s settings.');
    const ex = button(c, 'dc-btn dc-example-go', 'Try it with example data', () => setExample(true));
    ex.id = 'dc-example-go';
    el(c, 'p', 'dc-empty-text', 'A made-up household, so you can see how it works. Nothing in your vault changes.');
  }

  /* Typed numbers: the figures are a typed average month, so the pages
     that give a verdict say so, with a way to change them. */
  function typedStrip(parent) {
    const h = hint(parent, 'Worked out from the rough monthly averages you typed, not from statements.', 'info');
    h.classList.add('dc-typed-strip');
    button(h, 'dc-link', 'Change my numbers', () => show('inputs'));
  }
  /* Typed numbers, and a Budget-plugin budget has appeared in the vault:
     ask which to use, once per budget folder. */
  function budgetFoundStrip(parent) {
    const s = plugin.settings;
    const found = budget && budget.budgetFound;
    if (found === null || found === undefined || (s.manual || {}).keepTyped === found) return;
    const h = hint(parent, `There is a Budget-plugin budget in ${found ? '"' + found + '"' : 'this vault'}. Which figures should the page use?`, 'info');
    h.classList.add('dc-budget-found');
    const row = el(h, 'span', 'dc-budget-found-btns');
    button(row, 'dc-btn dc-btn-primary', 'My budget', () => plugin.setManual(false));
    button(row, 'dc-btn', 'My typed numbers', async () => { s.manual = { ...s.manual, keepTyped: found }; await save(); });
  }

  /* The example household (src/example.js) goes on or off in the plugin,
     which saves the settings and refreshes the page. */
  const setExample = on => plugin.setExample(on, now());
  /* shown on every page while the example is on, so it is never mistaken
     for the person's own figures */
  function exampleStrip(parent) {
    const h = hint(parent, 'You are looking at a made-up example household.', 'info');
    h.classList.add('dc-example-strip');
    button(h, 'dc-btn dc-example-leave', 'Leave the example', () => setExample(false));
  }

  // ── the shell: rail (or the phone's bar and menu) and the page ───────
  let lastTab = null;
  function renderShell(view) {
    const { m, st, P } = view;
    const t = tab();
    const curTab = currentTabs.find(x => x.id === t);
    const curP = curTab.product ? P(curTab.id) : null;
    const shell = el(wrap, 'div', 'dc-shell');
    const nav = el(shell, 'nav', 'dc-nav');
    nav.setAttribute('aria-label', 'Is Discovery Worth It?');
    const brand = el(nav, 'div', 'dc-brand');
    drawMark(brand, 'app', 'dc-brand-mark', 30);
    const bt = el(brand, 'div', 'dc-brand-text');
    el(bt, 'span', 'dc-brand-name', 'IS DISCOVERY');
    el(bt, 'span', 'dc-brand-sub', 'worth it?');
    /* the phone's bar: the open page, then the menu button */
    const here = el(nav, 'div', 'dc-nav-current' + (curP ? ' dc-p-' + curP.id : ''));
    here.setAttribute('aria-hidden', 'true');
    const hi = el(here, 'span', 'dc-nav-current-icon');
    if (curP) productLogo(hi, curP.id); else icon(hi, curTab.icon);
    el(here, 'span', 'dc-nav-current-name', curP ? NAV_NAME[curP.id] : curTab.name);
    const menuBtn = button(nav, 'dc-nav-menu', null, () => setMenu(!menuOpen), 'menu');
    menuBtn.setAttribute('aria-expanded', String(menuOpen));
    menuBtn.setAttribute('aria-label', menuOpen ? 'Close menu' : 'Open menu');
    menuBtn.setAttribute('aria-controls', 'dc-nav-drawer');
    const drawer = el(nav, 'div', 'dc-nav-drawer');
    drawer.id = 'dc-nav-drawer';
    const dh = el(drawer, 'div', 'dc-nav-drawer-head');
    el(dh, 'span', 'dc-nav-drawer-title', 'Pages');
    const close = button(dh, 'dc-nav-close', null, () => setMenu(false), 'x');
    close.setAttribute('aria-label', 'Close menu');
    renderTabs(drawer, view);
    const foot = el(drawer, 'div', 'dc-nav-foot');
    el(foot, 'p', 'dc-nav-window', typed() ? 'Typed averages' : `${monthLabel(m.from)} – ${monthLabel(m.to)}`);
    el(foot, 'p', 'dc-nav-meta', typed() ? 'A normal month, made into a year' : `${st.window.months} months · ${m.rowsSeen.toLocaleString('en-US').replace(/,/g, ' ')} transactions`);
    const scrim = el(shell, 'div', 'dc-nav-scrim');
    scrim.addEventListener('click', () => setMenu(false));

    const stage = el(shell, 'div', 'dc-stage');
    const main = el(stage, 'main', 'dc-main');
    /* arriving on a page plays its entrance; a repaint of the same page does not */
    const entering = lastTab !== t;
    lastTab = t;
    const content = el(main, 'div', 'dc-content dc-content-' + (curTab.product ? 'product' : t) + (entering ? ' is-entering' : ''));
    content.id = 'dc-panel';
    content.setAttribute('role', 'tabpanel');
    content.setAttribute('aria-labelledby', 'dc-tab-' + t);
    if (view.s.sample) exampleStrip(content);
    if (typed()) budgetFoundStrip(content);
    pageHead(content, view, curTab, curP);
    /* the Overview says it with the confidence notes when there are any */
    const notes = st.confidence && st.confidence.thin && (st.confidence.notes || []).length;
    const pm = curP && st.confidence && st.confidence.productMonths ? st.confidence.productMonths[curP.id] : undefined;
    if (curP && Number.isFinite(pm) && pm > 0 && pm < st.window.months) {
      hint(content, `Only ${pm} of ${st.window.months} months have ${NAV_NAME[curP.id]} payments, so the rest is scaled up.`, 'info');
    } else if (st.window.dataMonths < st.window.months && ((t === 'overview' && !notes) || curP)) {
      hint(content, `Only ${st.window.dataMonths} of ${st.window.months} months have Discovery payments, so the rest is scaled up.`, 'info');
    }
    /* prices typed in by hand: where a page leans on them, say when they may be old */
    if (curP) staleStrip(content);
    return content;
  }

  function renderTabs(parent, { P }) {
    const TABS = currentTabs;
    const list = el(parent, 'div', 'dc-tabs-list');
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', 'Pages');
    list.setAttribute('aria-orientation', 'vertical');
    TABS.forEach((t, i) => {
      if (t.product && !TABS[i - 1].product) el(list, 'p', 'dc-nav-label', 'Your products').setAttribute('aria-hidden', 'true');
      if (t.id === 'inputs') el(list, 'div', 'dc-nav-gap').setAttribute('aria-hidden', 'true');
      const p = t.product ? P(t.id) : null;
      const on = tab() === t.id;
      const b = button(list, 'dc-tab' + (p ? ' dc-p-' + p.id : '') + (on ? ' is-active' : ''), null, () => show(t.id));
      b.id = 'dc-tab-' + t.id;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'dc-panel');
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      const ic = el(b, 'span', 'dc-tab-icon');
      if (p) productLogo(ic, p.id); else icon(ic, t.icon);
      el(b, 'span', 'dc-tab-name', p ? NAV_NAME[p.id] : t.name);
      b.addEventListener('keydown', e => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        const jump = { Home: 0, End: TABS.length - 1 }[e.key];
        if (!step && jump === undefined) return;
        e.preventDefault();
        const next = TABS[jump !== undefined ? jump : (i + step + TABS.length) % TABS.length].id;
        const wasOpen = menuOpen;
        show(next);
        if (wasOpen) setMenu(true);
        const n = wrap.querySelector('#dc-tab-' + next);
        if (n) n.focus();
      });
    });
  }

  /* The page's head: a small tracked kicker, the title, one line under it,
     and Monthly / Yearly on the right. */
  function pageHead(content, { m, eff, st }, curTab, p) {
    const head = el(content, 'header', 'dc-head');
    const titles = el(head, 'div', 'dc-head-titles');
    /* Latest has no amounts and no statement window: today's date instead,
       and no Monthly / Yearly */
    const latest = curTab.id === 'latest';
    el(titles, 'p', 'dc-kicker', latest ? `As of ${dayLabel(todayYmd())}` : typed() ? 'Your typed averages' : `${monthLabel(m.from)} – ${monthLabel(m.to)}`);
    const row = el(titles, 'div', 'dc-title-row');
    if (p) productLogo(el(row, 'span', 'dc-tile dc-tile-lg dc-p-' + p.id), p.id);
    el(row, 'h1', 'dc-title', p ? p.name : TITLES[curTab.id]);
    const sub = p ? SUBTITLE[p.id](eff, cur) : SUBS[curTab.id];
    if (sub) el(titles, 'p', 'dc-sub', sub);
    if (latest) return;
    const seg = el(head, 'div', 'dc-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Show amounts');
    for (const [k, label] of [['monthly', 'Monthly'], ['annual', 'Yearly']]) {
      const b = button(seg, 'dc-seg-btn', label, async () => { plugin.settings.period = k; await save(); });
      b.setAttribute('aria-pressed', String(period() === k));
    }
  }

  // ── building blocks: cards, More, hints, section heads ──────────────
  /* A "More" button and the region it shows and hides, with no redraw. Its
     open state is kept by key in `open`, so it survives a re-render. The
     button goes in btnParent; the region at the end of bodyParent (default:
     the same parent). */
  let moreSeq = 0;
  function moreIn(btnParent, key, label, bodyParent) {
    const id = 'dc-more-' + (++moreSeq);
    const btn = el(btnParent, 'button', 'dc-more');
    btn.type = 'button';
    btn.setAttribute('aria-controls', id);
    const body = el(bodyParent || btnParent, 'div', 'dc-more-body');
    body.id = id;
    const sync = () => {
      const on = open.has(key);
      btn.setAttribute('aria-expanded', String(on));
      clear(btn);
      el(btn, 'span', null, on ? 'Less' : (label || 'How this is worked out'));
      icon(btn, on ? 'chevron-up' : 'chevron-down', 'dc-more-chev');
      body.hidden = !on;
    };
    btn.addEventListener('click', e => {
      e.preventDefault();
      if (open.has(key)) open.delete(key); else open.add(key);
      sync();
    });
    sync();
    return body;
  }

  /* A card: a big heading, one short line and its key figure. Anything
     longer goes in card.more(), behind a More button. o: { title, line, p
     (product id: its mark and colour), icon, cls, key, tag } */
  function card(parent, o) {
    const c = el(parent, o.tag || 'section', 'dc-card' + (o.p ? ' dc-p-' + o.p : '') + (o.cls ? ' ' + o.cls : ''));
    const head = el(c, 'div', 'dc-card-head');
    if (o.p) productLogo(el(head, 'span', 'dc-tile'), o.p);
    else if (o.icon) icon(el(head, 'span', 'dc-tile is-plain'), o.icon);
    el(head, o.h || 'h2', 'dc-card-title', o.title);
    const fig = el(c, 'div', 'dc-card-fig');
    if (o.line) el(c, 'p', 'dc-card-line', o.line);
    let body = null;
    return { c, head, fig, noFig: () => fig.remove(), more: label => (body || (body = moreIn(c, o.key || 'card.' + o.title, label))) };
  }
  /* the big figure and what it is: "R 1 671" then "a year". Always a
     positive amount: `neutral` (or `words`) is plain, `result` is green or
     red by the sign of v and the label says better or worse off. */
  function figure(fig, v, opts) {
    const o = opts || {};
    if (v === null || v === undefined) el(fig, 'span', 'dc-amt is-zero dc-kpi-value', '—');
    else if (o.result) amt(fig, v, { cls: 'dc-kpi-value' });
    else amt(fig, v, { neutral: true, cls: 'dc-kpi-value' });
    el(fig, 'span', 'dc-per', o.label || perLabel());
  }
  /* a result with its direction in the label: "a year better off after rewards" */
  function resultFigure(fig, v, tail) {
    const better = per(v) >= 0;
    figure(fig, v, { result: true, label: Math.abs(per(v)) < 0.5 ? `${perLabel()} about the same` : `${perLabel()} ${better ? 'better' : 'worse'} off${tail ? ' ' + tail : ''}` });
  }
  function pill(parent, text, tone) {
    return el(parent, 'span', 'dc-pill' + (tone ? ' is-' + tone : ''), text);
  }
  /* one line in a dashed box: a note that matters, kept short */
  function hint(parent, text, tone) {
    const h = el(parent, 'div', 'dc-hint' + (tone ? ' is-' + tone : ''));
    icon(h, tone === 'warn' ? 'triangle-alert' : 'info');
    el(h, 'span', 'dc-hint-text', text);
    return h;
  }
  /* A section of the page: its title, and a More on the right for the
     longer words. Returns { sec, head, more() }. */
  function section(parent, title, key, ic) {
    const sec = el(parent, 'section', 'dc-section');
    const head = el(sec, 'div', 'dc-section-head');
    const h = el(head, 'h2', 'dc-section-title');
    if (ic) icon(h, ic);
    el(h, 'span', null, title);
    let body = null;
    return { sec, head, more: label => (body || (body = moreIn(head, key, label, sec))) };
  }
  /* A smaller heading inside a section, with its own More. */
  function subHead(parent, title, key) {
    const head = el(parent, 'div', 'dc-sub-head');
    el(head, 'h3', 'dc-h3', title);
    let body = null;
    return { head, more: label => (body || (body = moreIn(head, key, label, parent))) };
  }

  // ── Overview ─────────────────────────────────────────────────────────
  /* The not-affiliated notice: one line, and a More for the rest. */
  function noticeStrip(parent) {
    const h = hint(parent, NOTICE_LINE, 'info');
    h.classList.add('dc-notice');
    const mb = moreIn(h, 'notice.more', 'Disclaimer and sources', h);
    for (const t of noticeMore(marketAge(now()).asOf)) el(mb, 'p', null, t);
  }
  /* When there are only a few months of Discovery payments the figures are
     thin: say so, in the verdicts' own words. */
  function confidenceStrip(parent, st) {
    const c = st.confidence;
    const notes = c && c.thin ? (c.notes || []).filter(Boolean) : [];
    if (!notes.length) return;
    const h = hint(parent, notes[0], 'warn');
    h.classList.add('dc-confidence');
    if (notes.length > 1) {
      const mb = moreIn(h, 'confidence.more', 'Which figures are rough', h);
      for (const t of notes.slice(1)) el(mb, 'p', null, t);
    }
  }

  /* a short list of notes as one dashed line (the first), the rest behind a
     button that says what it opens */
  function noteStrip(parent, notes, cls, tone, key, label) {
    /* one note (a sentence) or several (a list) */
    const list = [].concat(notes || []).map(noteText).filter(Boolean);
    if (!list.length) return;
    const h = hint(parent, list[0], tone);
    h.classList.add(cls);
    if (list.length > 1) {
      const mb = moreIn(h, key, label, h);
      for (const t of list.slice(1)) el(mb, 'p', null, t);
    }
  }
  /* Miles CSVs that were not read (too big to be a Miles statement): say so
     in plain words, with the file named. */
  const csvNotesStrip = parent => noteStrip(parent, budget && budget.csvNotes, 'dc-csv-notes', 'warn', 'csvnotes.more', 'Which files were skipped');
  /* The notes that change how far to trust the numbers: which months the
     figures cover, and a status saved by an older version of the plugin. */
  function readingNotes(parent, view) {
    noteStrip(parent, view.windowNote, 'dc-window-note', 'info', 'windownote.more', 'More about these months');
    noteStrip(parent, view.issues, 'dc-status-issues', 'warn', 'statusissues.more', 'More about these statuses');
    noteStrip(parent, view.folderNote, 'dc-folder-note', 'info', 'foldernote.more', 'More about the budget folder');
  }
  /* when more than one folder looks like a budget, say which one is read */
  function folderNote(b) {
    if (!b || b.folder === null || !b.candidates || b.candidates.length < 2) return '';
    return `Reading the budget in ${b.folder ? '"' + b.folder + '"' : 'the vault root'}. Other folders look like budgets too; set the one to use in this plugin's settings.`;
  }
  /* The prices of other companies are typed in by hand and checked twice a
     year: once they may be old, every page that leans on them says so. */
  function staleStrip(parent) {
    const age = marketAge(now());
    if (!age.stale) return;
    const h = hint(parent, `Prices of other companies may be out of date: we last checked them on ${dayLabel(age.asOf)}. Each company can tell you its price today.`, 'warn');
    h.classList.add('dc-stale-strip');
  }
  /* A bill item (a claim paid back, say) with how many payments it rests on:
     from model.js, st.bill.items */
  const billItem = k => (cur && cur.st.bill && cur.st.bill.items ? cur.st.bill.items.find(i => i.key === k) : null) || null;
  /* the words for a figure that rests on one or two payments made into a year */
  function roughNote(x) {
    const word = x.eventWord || 'payment';
    const n = x.events === 1 ? `one ${word}` : `${x.events} ${word}s`;
    const bm = Number(x.basisMonths);
    return `Made into a year from ${n}${Number.isFinite(bm) && bm > 0 ? ` in ${bm === 1 ? 'one month' : bm + ' months'}` : ''}, so it is a rough guess.`;
  }

  function renderOverview(panel, view) {
    const { s, eff, st, pr, verdicts, products, vitality } = view;
    if (!pr.products.length) {
      hint(panel, 'Choose the Discovery products you have on the Inputs tab.', 'info');
      return;
    }
    noticeStrip(panel);
    if (typed()) typedStrip(panel);
    confidenceStrip(panel, st);
    readingNotes(panel, view);
    csvNotesStrip(panel);
    staleStrip(panel);
    const kpis = el(panel, 'div', 'dc-kpis');
    if (products.bank) {
      const alt = st.chosen;
      if (alt) {
        const vb = verdicts.bank;
        const unknown = isUnknown(vb);
        const stay = st.verdict === 'stay';
        /* moving would save less than is worth the trouble */
        const close = !unknown && !stay && !!vb && vb.tone === 'good';
        const k = card(kpis, {
          p: 'bank', cls: 'dc-kpi dc-kpi-hero' + (unknown ? ' is-unknown' : ''), key: 'ov.bank',
          title: unknown ? 'Not enough data on Discovery Bank' : stay ? 'Discovery Bank comes out ahead' : close ? `About the same as ${alt.name}` : `${alt.name} costs less by these figures`,
          line: unknown ? vb.why : stay ? `By these figures, you are better off than with ${alt.name}, after fees.` : close ? `By these figures, the difference is under ${money(MATERIAL)} a year.` : `By these figures, you would be better off with ${alt.name}.`,
        });
        /* no figure and no More when there is not enough data: a number would contradict it */
        if (unknown) k.noFig();
        else {
          figure(k.fig, Math.abs(alt.gainIfSwitch), { result: true, label: `${perLabel()} better off ${stay ? 'than with' : 'with'} ${alt.name}` });
        }
        const mb = unknown ? null : k.more('How this is worked out');
        if (mb) {
        const cautious = st.cautious.net - alt.net;
        const low = 'with each Mile at only 10c, no flight discounts and no gameboard (the weekly game in the Discovery Bank app)';
        el(mb, 'p', null, stay && cautious >= 0
          ? `Even ${low}, Discovery Bank still leaves you ${R(cautious)} ${perLabel()} better off.`
          : `With each Mile at only 10c, no flight discounts and no gameboard (the weekly game in the Discovery Bank app), ${cautious >= 0 ? 'Discovery Bank' : alt.name} leaves you ${R(cautious)} ${perLabel()} better off${stay ? ', so it is close' : ''}.`);
        const d = st.downgrade;
        if (d) {
          const off = n => `${R(n)} ${perLabel()} ${n >= 0 ? 'better' : 'worse'} off`;
          el(mb, 'p', null, `On Discovery's cheaper ${d.label}, without the full ${suiteOf(eff).label}, you would be ${off(d.gainIfDowngrade)}${d.gainAfterWatch !== null ? `, and ${off(d.gainAfterWatch)} once your Apple Watch contract ends${d.watchEnds ? ` on ${dayLabel(d.watchEnds)}` : ''}` : ''}. See the Bank tab.`);
        }
        const est = st.lines.filter(l => l.group === 'bank' && l.source === 'estimated' && l.annual > 0.5);
        if (est.length) el(mb, 'p', 'dc-small', `Estimates, not from your statements: ${est.map(l => l.label).join('; ')}.`);
        }
      } else {
        const k = card(kpis, { p: 'bank', cls: 'dc-kpi dc-kpi-hero', title: 'Discovery Bank', line: 'What comes back, after what you pay in fees.' });
        resultFigure(k.fig, st.net, 'after fees');
      }
    }
    const pay = card(kpis, { icon: 'receipt', cls: 'dc-kpi', key: 'ov.paid', title: 'You pay Discovery', line: `${R(pr.totals.cash)} came back in cash.` });
    figure(pay.fig, pr.totals.paid, { label: `${perLabel()} in all` });
    const pm = pay.more('Paid and cash back, by product');
    billTable(pm, pr);
    if (products.bank) el(pm, 'p', 'dc-small', 'Bank rewards (Miles, the watch, discounts) are not cash, so they are not here. They are in the Bank figure and on Flows.');
    const vit = st.vitality;
    if (products.health && vitality.health) {
      const hu = isUnknown(verdicts.health);
      const vc = card(kpis, { p: 'health', cls: 'dc-kpi', key: 'ov.vitality', title: 'Vitality Health', line: hu ? 'Not enough data yet to say whether it pays off.' : vit.premium !== null ? `Costs ${R(vit.premium)}, gives back ${R(vit.value)}.` : 'Type your medical aid premium on Inputs.' });
      if (hu) vc.noFig();
      else if (vit.premium !== null) resultFigure(vc.fig, vit.value - vit.premium, 'after its fee');
      else figure(vc.fig, null);
      if (!hu) {
        if (vit.premium !== null) el(vc.more('What comes back'), 'p', null, 'What comes back: gym discounts, HealthyFood, flights and other rewards.');
        else el(vc.more('Why a figure is missing'), 'p', null, 'With the premium typed, the Vitality part of the Discovery Health debit order can be worked out.');
      }
    }

    /* benefits turned down on the Benefits tab count for less everywhere */
    const trimmed = BENEFITS.filter(b => st.benefits[b.id] && st.benefits[b.id].available && st.benefits[b.id].level !== 'full' && st.benefits[b.id].full >= 0.5);
    if (trimmed.length) {
      const h = hint(panel, `${trimmed.length} benefit${trimmed.length === 1 ? ' counts' : 's count'} for less, as you asked.`, 'info');
      button(h, 'dc-link', 'Change on Benefits', () => show('benefits'));
    }

    const sec = section(panel, 'Is each one worth it?', 'ov.each.more', 'layout-grid');
    el(sec.more('How to read this'), 'p', null, `Each product against what other companies charge. The figure is what you pay for it ${perLabel()}${products.bank ? '. For the bank it is how much better or worse off you are after rewards' : ''}.`);
    const grid = el(sec.sec, 'div', 'dc-grid');
    for (const p of pr.products) {
      productCard(grid, p.id, p.name, verdicts[p.id], p, p.id);
      if (p.id === 'insure' && verdicts.home) productCard(grid, 'insure', 'Home contents', verdicts.home, null, 'insure', 'home');
    }
    if (products.bank) el(sec.sec, 'p', 'dc-small dc-def', 'After rewards means what you pay, less what comes back.');
    /* is it getting better or worse: one line, and Flows has the chart */
    const tr = typed() ? {} : view.trend();
    if (tr.note) {
      const th = hint(panel, tr.note, 'info');
      th.classList.add('dc-trend-strip');
      if (tr.enough) button(th, 'dc-link', 'See over time', () => show('flows'));
    }
    /* the three biggest habits and answers; the rest are on Benefits */
    renderLevers(panel, { ...pageCtx(), levers: view.levers(), limit: TOP_LEVERS, onAll: () => show('benefits'), heading: LEVERS_HEADING });
    renderDates(panel, pr.dates);
    /* the example's figures are made up: nothing to keep */
    if (!s.sample) {
      const rec = section(panel, 'Keep a record', 'ov.record', 'receipt');
      el(rec.sec, 'p', 'dc-small', 'Saves today\'s verdicts and figures as a note in your vault, to compare next year.');
      button(rec.sec, 'dc-btn dc-summary-save', 'Save a summary note', () => plugin.saveSummary(summaryText(), now()));
    }
  }

  /* What every renderer in src/ui-*.js is handed. */
  const pageCtx = () => ({ s: plugin.settings, period: period(), money, per, save, rerender: render, now: now() });

  /* The summary note's text (src/summary-note.js), from the page as drawn;
     null when there is nothing to write about. */
  function summaryText() {
    if (!cur || !cur.pr.products.length) return null;
    const text = summaryMarkdown({ st: cur.st, pr: cur.pr, verdicts: cur.verdicts, sw: cur.sw, s: cur.s, now: now(), market: marketAge(now()), levers: cur.levers(), version: plugin.manifest && plugin.manifest.version });
    return typed() && text ? manualWords(text) : text;
  }

  /* One product on the Overview: a button to its tab (heading, verdict,
     figure, one line) and a More with the reason. */
  /* what each product's "you pay" figure is made of */
  const PAYS = { health: 'medical aid and Vitality Health', insure: 'cars and Vitality Drive', gap: '', life: '' };
  function productCard(grid, id, name, v, p, target, key) {
    const c = el(grid, 'article', 'dc-card dc-pcard dc-p-' + id);
    const main = button(c, 'dc-pcard-main', null, () => show(target));
    const head = el(main, 'span', 'dc-card-head');
    productLogo(el(head, 'span', 'dc-tile'), id);
    el(head, 'span', 'dc-card-title', name);
    if (v) pill(head, v.word, v.tone);
    const unknown = isUnknown(v);
    /* never a figure under "Not enough data" */
    const f = unknown ? null : el(main, 'span', 'dc-card-fig');
    if (f) {
      if (!p) {
        if (v && v.tone === 'none' && v.amount !== null) { el(f, 'span', 'dc-amt is-plain dc-kpi-value', R(v.amount)); el(f, 'span', 'dc-per', `would cost ${perLabel()}`); }
        else el(f, 'span', 'dc-amt is-zero dc-kpi-value', '—');
      } else if (id === 'bank') resultFigure(f, p.figure, 'after rewards, on its own');
      else {
        const what = id === 'life' ? (p.via ? 'your share, off your salary' : '') : PAYS[id];
        figure(f, p.paid, { label: `you pay ${perLabel()}${what ? ` (${what})` : ''}` });
      }
    }
    const words = v ? verdictWords(v) : { lead: '', why: '' };
    el(main, 'span', 'dc-card-line', words.lead);
    icon(main, 'chevron-right', 'dc-pcard-chev');
    if (words.why && !unknown) el(moreIn(c, 'ov.p.' + (key || id), 'Why this verdict'), 'p', null, words.why);
  }

  /* Paid and back in cash, per product: the table in the Overview's More. */
  function billTable(parent, pr) {
    const wrapT = el(parent, 'div', 'dc-table-wrap');
    const t = el(wrapT, 'table', 'dc-table');
    const hr = el(el(t, 'thead'), 'tr');
    for (const [x, c] of [['Product', ''], ['You pay', 'dc-right'], ['Back in cash', 'dc-right']]) el(hr, 'th', c || null, x);
    const tb = el(t, 'tbody');
    for (const p of pr.products) {
      const r = el(tb, 'tr');
      tag(el(r, 'td'), p);
      amt(el(r, 'td', 'dc-right'), p.paid, { neutral: true });
      const c = el(r, 'td', 'dc-right');
      if (p.cashBack >= 0.5) amt(c, p.cashBack, { neutral: true }); else el(c, 'span', 'dc-amt is-zero', '–');
    }
    const tr = el(tb, 'tr', 'dc-row-total');
    el(tr, 'td', null, 'All products');
    amt(el(tr, 'td', 'dc-right'), pr.totals.paid, { neutral: true });
    amt(el(tr, 'td', 'dc-right'), pr.totals.cash, { neutral: true });
  }

  function renderDates(parent, dates, product) {
    const list = product ? dates.filter(d => d.product === product) : dates;
    if (!list.length) return;
    const sec = section(parent, 'Dates to watch', 'dates.' + (product || 'all'), 'calendar');
    const ul = el(sec.sec, 'ul', 'dc-rows dc-dates');
    for (const d of list) {
      const li = el(ul, 'li', 'dc-row dc-date');
      el(li, 'span', 'dc-date-d', dayLabel(d.date));
      const t = el(li, 'span', 'dc-date-t');
      if (!product) { const p = parentProduct(d.product); if (p) tag(t, p); }
      el(t, 'span', null, ' ' + dateText(d));
    }
  }
  /* products.js words each dated change in full */
  function dateText(d) {
    return d.text;
  }

  // ── Compare: stay with Discovery or switch everything ───────────────
  /* Written for someone who does not read statements: the answer as one
     card, the two sides (what it really costs), then one card per product.
     Every amount is a positive rand amount; the words say which way it goes.
     The reasons and the full table wait behind More. */
  function renderSwitch(panel, { sw, st, rivals, pr, products, verdicts }) {
    /* the prices are typed in by hand and checked twice a year: say when. Once
       they may be out of date the warning IS the visible line, with the
       reason and the way out in it; More only holds the dates. */
    if (typed()) typedStrip(panel);
    const age = marketAge(now());
    const mb = el(panel, 'div', 'dc-market-banner dc-hint' + (age.stale ? ' is-warn is-stale' : ''));
    mb.setAttribute('role', 'status');
    icon(mb, age.stale ? 'triangle-alert' : 'calendar');
    el(mb, 'span', 'dc-hint-text dc-market-line' + (age.stale ? ' dc-market-warn' : ''), age.stale ? `These prices may be out of date: we last checked them on ${dayLabel(age.asOf)}. Each company can tell you its price today.` : `Prices checked on ${dayLabel(age.asOf)}.`);
    reportLink(mb, '', '');
    const mm = moreIn(mb, 'market.more', 'When prices were checked', mb);
    el(mm, 'p', null, `Prices checked on ${dayLabel(age.asOf)}. Next update ${age.stale ? 'was due by' : 'due by'} ${monthLabel(age.reviewBy.slice(0, 7))}.`);
    el(mm, 'p', null, MARKET.note || 'Banks, medical aids and insurers change prices every year.');
    if (!pr.products.length) {
      hint(panel, 'Choose your Discovery products on the Inputs tab to compare them.', 'info');
      return;
    }
    const diff = Math.abs(sw.gain);
    const stayBetter = sw.gain <= 0;
    /* too few months, or every product's own figures too thin: no answer */
    const unknownAll = pr.products.length > 0 && pr.products.every(p => isUnknown(verdicts && verdicts[p.id]));
    const thin = !!(st.confidence && st.confidence.thin) || unknownAll;
    const thinNote = ((st.confidence && st.confidence.notes) || []).filter(Boolean)[0];

    const ans = card(panel, {
      icon: 'scale', cls: 'dc-kpi dc-kpi-hero dc-sw-answer' + (thin ? ' is-unknown' : diff < 0.5 ? '' : stayBetter ? ' is-stay' : ' is-move'), key: 'sw.answer',
      title: thin ? 'Not enough data to say' : diff < 0.5 ? 'Both cost about the same' : stayBetter ? 'Staying looks cheaper' : 'Moving looks cheaper',
      line: thin ? (thinNote || `Only ${st.window.dataMonths} months of Discovery payments.`) : diff < 0.5 ? 'Staying or moving costs the same.' : stayBetter ? 'By these figures, moving everything would cost more.' : 'By these figures, moving everything would cost less.',
    });
    /* no figure under "Not enough data" */
    if (thin) ans.noFig();
    else if (diff < 0.5) ans.noFig();
    else figure(ans.fig, stayBetter ? -diff : diff, { result: true, label: stayBetter ? `${perLabel()} worse off if you move` : `${perLabel()} better off if you move` });
    const am = ans.more('What moving means');
    el(am, 'p', null, 'Compare uses today\'s prices: your latest debit orders for a year, not the average of the months on Overview and Flows.');
    if (sw.assumed.length) {
      const names = sw.assumed.map(x => x.toLowerCase());
      const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
      el(am, 'p', null, `No quote yet for ${list}, so both sides use what you pay now. Type quotes on the Inputs tab.`);
    }
    el(am, 'p', null, `Moving everything means ${products.bank && st.chosen ? st.chosen.name + ' instead of Discovery Bank, ' : ''}the cheapest medical aid and gap cover that cover what you need, and your own quotes for car and life cover.`);
    el(am, 'p', 'dc-small', 'Insurance claims are left out, because any insurer pays claims. Cover is never exactly the same. Each product\'s tab shows what differs, and the provider or a licensed financial adviser can tell you more.');

    const sides = el(panel, 'div', 'dc-sw-sides');
    const movedTo = sw.rows.filter(r => r.kind === 'cost' && r.goName && !r.assumed).map(r => r.goName);
    const kept = sw.rows.filter(r => r.kind === 'cost' && r.assumed).map(r => r.label.toLowerCase());
    const names = xs => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '');
    const sideItems = k => sw.rows.filter(r => r.kind === 'benefit').flatMap(r => r[k] || []);
    const side = (title, x, win, who, key, items) => {
      const k = card(sides, { icon: key === 'stay' ? 'anchor' : 'shuffle', cls: 'dc-sw-side' + (win ? ' is-win' : ''), key: 'sw.side.' + key, title, line: `You pay ${R(x.cost)}. ${R(x.benefit)} comes back.` });
      if (win) pill(k.head, 'Cheaper', 'good');
      /* what is left after rewards: a cost, or more coming back than you pay */
      figure(k.fig, x.real, { label: x.real >= 0 ? `you pay ${perLabel()} after rewards` : `${perLabel()} more comes back than you pay` });
      const m = k.more('What comes back');
      if (who) el(m, 'p', 'dc-small', who);
      if (x.benefit >= 0.5) backBreakdown(m, items);
    };
    side('Staying with Discovery', sw.stay, diff >= 0.5 && stayBetter && !thin, `${names(pr.products.map(p => p.name))}, as you have them now.`, 'stay', sideItems('stayItems'));
    side('Moving everything', sw.go, diff >= 0.5 && !stayBetter && !thin, movedTo.length ? `To ${names(movedTo)}${kept.length ? `. ${names(kept).replace(/^./, x => x.toUpperCase())} stay${kept.length > 1 ? '' : 's'} at today's price until you get a quote` : ''}.` : '', 'go', sideItems('goItems'));
    el(panel, 'p', 'dc-small dc-def', 'After rewards means what you pay, less what comes back. Both sides use today\'s prices.');

    const why = section(panel, 'Where the difference comes from', 'sw.why', 'arrow-left-right');
    el(why.more('How to read this'), 'p', null, `Each card is one product: how much cheaper it is ${perLabel()} to stay with Discovery or to move, after rewards.`);
    const grid = el(why.sec, 'div', 'dc-grid');
    const LOGO = { bank: 'bank', medical: 'health', car: 'insure', gap: 'gap', life: 'life' };
    for (const g of sw.groups) {
      const even = Math.abs(g.saving) < 0.5;
      const uv = verdicts && verdicts[LOGO[g.id]];
      const k = card(grid, { p: LOGO[g.id], cls: 'dc-sw-item', h: 'h3', key: 'sw.g.' + g.id, title: g.label, line: switchReason(g, R, !even) || 'No difference yet.' });
      /* never a figure under "Not enough data" */
      if (!even && isUnknown(uv)) { pill(k.head, uv.word, 'unknown'); k.noFig(); }
      else if (!even) pill(k.head, g.saving > 0 ? 'Cheaper to move' : 'Cheaper to stay', g.saving > 0 ? 'check' : 'good');
      if (even) { if (g.assumed) k.noFig(); else el(k.fig, 'span', 'dc-amt is-zero dc-kpi-value', 'No difference'); }
      else if (!isUnknown(uv)) figure(k.fig, g.saving, { label: `${perLabel()} cheaper to ${g.saving > 0 ? 'move' : 'stay'}` });
    }

    renderRivals(panel, rivals);

    const all = section(panel, 'Every amount', 'sw.table.sec', 'table');
    switchTable(all.more('Every amount, in a table'), sw);
  }

  /* The top five competitors for each product, beside what Discovery costs
     you now: one row each (name, one line, how it compares); the costs and
     what comes back wait behind its More. */
  /* "Report a wrong price": opens a new issue on the plugin's GitHub page
     with only the product and the rival's name in it */
  function reportLink(parent, label, name) {
    button(parent, 'dc-link dc-report', 'Report a wrong price', () => window.open(wrongPriceUrl(label, name)), 'external-link');
  }
  function renderRivals(panel, rivals) {
    if (!rivals.length) return;
    const top = section(panel, 'Discovery next to its competitors', 'rv.more', 'layout-grid');
    el(top.more('How to read this'), 'p', null, `For each product: what Discovery costs you now after rewards, and how much better or worse off you would be with each of the five closest competitors. "After rewards" is what you pay, less what comes back. Amounts are ${perLabel()}.`);
    const LOGO = { bank: 'bank', medical: 'health', car: 'insure', gap: 'gap', life: 'life' };
    const NOTE = {
      medical: 'Discovery\'s cost after rewards counts the Vitality rewards you get back; the other medical aids have no Vitality.',
      car: 'Nobody publishes car insurance prices, so each insurer shows the most a quote could be and still cost less than Discovery (after its own rewards and the Drive fuel rewards you would lose).',
      gap: 'A plan pays up to a number of times the medical aid\'s own rate for hospital doctors: for example 3,5 times that rate. A higher number pays more.',
      life: 'Life cover is priced per person, so there is no price until you type a quote for the same cover.',
    };
    const NOTE_LABEL = { medical: 'How to compare plans', car: 'Why there are no prices', gap: 'What the % means', life: 'How to compare quotes' };
    for (const sec of rivals) {
      const c = el(top.sec, 'div', 'dc-card dc-rv-card dc-p-' + LOGO[sec.id]);
      const head = el(c, 'div', 'dc-card-head');
      productLogo(el(head, 'span', 'dc-tile'), LOGO[sec.id]);
      el(head, 'h3', 'dc-card-title', sec.label);
      if (NOTE[sec.id]) el(moreIn(head, 'rv.note.' + sec.id, NOTE_LABEL[sec.id], c), 'p', null, NOTE[sec.id]);
      /* a section that cannot be compared fairly says why, in H2's words when it has them */
      if (sec.comparable === false) hint(c, sec.note || ASSUMED_WHY[sec.assumedWhy] || 'No fair comparison yet.', 'info');
      const list = el(c, 'ul', 'dc-rows dc-rv');
      const d = sec.discovery;
      const row = (cls, name, line, figText, figCls, key, fill) => {
        const li = el(list, 'li', 'dc-row dc-rv-row' + cls);
        const l = el(li, 'div', 'dc-rv-l');
        el(l, 'span', 'dc-rv-name', name);
        if (line) el(l, 'span', 'dc-rv-what' + (line.miss ? ' is-miss' : ''), line.text);
        el(li, 'span', 'dc-rv-cmp ' + (figCls || ''), figText);
        fill(moreIn(li, key, 'Costs and rewards', li));
      };
      row(' is-you', d.name, { text: 'What you have now' }, d.real >= 0 ? `${R(d.real)} after rewards` : `${R(d.real)} more comes back than you pay`, 'is-plain', `rv.${sec.id}.d`, m => {
        el(m, 'p', null, `Costs ${R(d.pay)}. Gives back ${R(d.back)}.`);
        if (d.back >= 0.5) backBreakdown(m, d.items);
      });
      sec.rivals.forEach((r, ri) => {
        const missing = r.misses.length ? 'Does not cover ' + r.misses.map(id => (NEEDS.find(n => n.id === id) || { label: id }).label.toLowerCase()).join(', ') : '';
        /* a rival with no fees and no rewards: say so instead of "R 0" twice */
        const bare = r.pay !== null && r.pay < 0.5 && r.back < 0.5;
        const what = bare ? 'No fees and no rewards' : plainReward(r.what);
        const line = missing ? { text: missing, miss: true } : what ? { text: what } : null;
        /* r.gap is null when this rival cannot be compared fairly: show the reason, not a figure */
        const gap = 'gap' in r ? r.gap : (r.pay === null ? null : r.real - d.real);
        const noFig = gap === null || gap === undefined;
        const SHORT = { age: 'Not comparable yet', noQuote: 'No price yet', unsplit: 'Not comparable yet', stale: 'Price may be out of date' };
        /* "better off" is for you, if you moved to them: green; "worse off" red */
        const fig = noFig ? (r.pay === null && !r.assumedWhy ? 'No published price' : SHORT[r.assumedWhy] || 'No published price') : Math.abs(per(gap)) < 0.5 ? 'About the same' : `${R(gap)} ${perLabel()} ${gap < 0 ? 'better' : 'worse'} off than Discovery`;
        const cls = noFig || Math.abs(per(gap)) < 0.5 ? 'is-zero' : gap < 0 ? 'is-cheaper' : 'is-dearer';
        row('', r.name + (r.quoted ? ' (your quote)' : ''), line, fig, cls, `rv.${sec.id}.${ri}`, m => {
          /* a price you typed yourself is not ours to correct */
          const report = () => { if (!r.quoted) reportLink(m, sec.label, r.name); };
          if (missing && r.what) el(m, 'p', 'dc-small', plainReward(r.what));
          if (r.unconfirmed && r.unconfirmedNote) el(m, 'p', 'dc-small', r.unconfirmedNote);
          if (noFig && r.assumedWhy && ASSUMED_WHY[r.assumedWhy]) el(m, 'p', null, ASSUMED_WHY[r.assumedWhy]);
          if (r.pay === null) {
            if (r.quoteUnder) el(m, 'p', null, `By these figures, a quote under ${money(r.quoteUnder)} a month would cost less.`);
            report();
            return;
          }
          if (bare) { el(m, 'p', null, 'No fees and no rewards.'); report(); return; }
          el(m, 'p', null, `Costs ${R(r.pay)}. Gives back ${R(r.back)}. ${r.real >= 0 ? `After rewards you pay ${R(r.real)}.` : `After rewards, ${R(r.real)} more comes back than you pay.`}`);
          if (r.back >= 0.5) backBreakdown(m, r.items);
          report();
        });
      });
    }
  }

  /* What the money that comes back actually is: how much is cash, then each
     kind (Miles, discounts, the watch…) with what it means and its items. */
  function backBreakdown(parent, items) {
    const box = el(parent, 'div', 'dc-bk');
    const kinds = byKind(items);
    const total = items.reduce((t, i) => t + i.annual, 0);
    const cash = (kinds.find(k => k.kind === 'cash') || { annual: 0 }).annual;
    el(box, 'p', 'dc-bk-sum', Math.abs(per(total)) < 0.5 ? 'Nothing comes back.'
      : Math.abs(per(total - cash)) < 0.5 ? 'All of this is cash in your account.'
        : Math.abs(per(cash)) < 0.5 ? 'None of this is cash. It is only worth something when you use it.'
          : `Only ${R(cash)} ${perLabel()} of this is cash. The rest is only worth something when you use it.`);
    for (const k of kinds) {
      const g = el(box, 'div', 'dc-bk-grp is-' + k.kind);
      const head = el(g, 'div', 'dc-bk-head');
      el(head, 'span', null, k.label);
      el(head, 'span', 'dc-bk-v', R(k.annual));
      el(g, 'p', 'dc-bk-note', k.note);
      for (const i of k.items) {
        const it = el(g, 'div', 'dc-bk-item');
        const nm = el(it, 'span', null, i.label);
        if (i.estimated) el(nm, 'span', 'dc-bk-est', ' (estimate)');
        el(it, 'span', 'dc-bk-v', R(i.annual));
      }
    }
  }

  /* Why one product comes out the way it does, in a sentence. */
  function switchReason(g, R, decided) {
    const row = k => g.rows.find(r => r.key === k);
    const vit = row('vitality') || row('vitality.rewards');
    const drive = row('drive');
    /* a row that kept today's price says why (H2's assumedWhy when it has one) */
    const kept = (x, fallback) => (x && x.assumed ? ASSUMED_WHY[x.assumedWhy] || fallback : '');
    if (g.id === 'bank') return g.saving <= 0 ? 'Its rewards are worth more than its extra fees.' : `${row('bank').goName} costs less once you count the rewards.`;
    if (g.id === 'medical') {
      const m = row('medical');
      if (!m || m.assumed) return kept(m, 'No other plan is priced for your family yet, so we used today\'s price.') || 'No other plan is priced for your family yet.';
      const cheaper = m.stay - m.go;
      const first = cheaper >= 0.5 ? `${m.goName} is ${R(cheaper)} cheaper.` : `${m.goName} costs ${R(cheaper)} more.`;
      /* the card's figure counts Vitality too: say both */
      if (vit || row('vitality')) return `${first} Counting Vitality, ${g.saving > 0 ? 'moving' : 'staying'} is ${R(g.saving)} cheaper.`;
      return first;
    }
    if (g.id === 'car') {
      const c = row('car');
      if (!c || c.assumed) return kept(c, 'No quote yet, so we used today\'s price.') || 'No quote yet, so we used today\'s price.';
      const cheaper = c.stay - c.go;
      const lost = drive ? drive.stay - drive.go : 0;
      return `Your ${c.goName} quote is ${R(cheaper)} ${cheaper >= 0 ? 'cheaper' : 'more'}${lost >= 0.5 ? `, but you would lose ${R(lost)} of Drive fuel rewards` : ''}.`;
    }
    if (g.id === 'gap') {
      const x = row('gap');
      if (x.assumed) return kept(x, ASSUMED_WHY.age);
      return x.go < x.stay ? `${x.goName} is cheaper.` : 'Discovery\'s gap cover is cheaper.';
    }
    const l = row('life');
    if (!l || l.assumed) return decided ? '' : kept(l, ASSUMED_WHY.noQuote) || ASSUMED_WHY.noQuote;
    return `Your ${l.goName} quote ${l.go < l.stay ? 'is cheaper' : 'costs more'}.`;
  }

  /* Every amount behind the cards, for whoever wants to check them. */
  function switchTable(parent, sw) {
    const w = el(parent, 'div', 'dc-table-wrap');
    const t = el(w, 'table', 'dc-table dc-sw-table');
    const hr = el(el(t, 'thead'), 'tr');
    for (const [x, c] of [['', ''], ['Stay', 'dc-right'], ['Move', 'dc-right']]) el(hr, 'th', c || null, x);
    const tb = el(t, 'tbody');
    const line = r => {
      const row = el(tb, 'tr');
      const nm = el(row, 'td', 'dc-cell-name');
      el(nm, 'span', null, r.label);
      const sub = [r.goName, r.assumed && ASSUMED_WHY[r.assumedWhy] ? ASSUMED_WHY[r.assumedWhy] : r.goNote].filter(Boolean).join(' · ');
      if (sub) el(nm, 'span', 'dc-cell-sub', 'If you move: ' + plainWords(sub));
      for (const v of [r.stay, r.go]) el(el(row, 'td', 'dc-right'), 'span', 'dc-amt is-plain' + (r.assumed && v === r.go && r.go === r.stay ? ' is-assumed' : ''), money(per(v)));
    };
    const sum = (label, a, b, cls) => {
      const row = el(tb, 'tr', cls);
      el(row, 'td', null, label);
      for (const v of [a, b]) el(el(row, 'td', 'dc-right'), 'span', 'dc-amt is-plain', money(per(v)));
    };
    const part = (title, kind) => {
      el(el(tb, 'tr', 'dc-row-group'), 'td', null, title).setAttribute('colspan', '3');
      for (const r of sw.rows.filter(x => x.kind === kind)) line(r);
    };
    part('You pay', 'cost');
    sum('Total you pay', sw.stay.cost, sw.go.cost, 'dc-row-sub');
    part('You get back in rewards', 'benefit');
    sum('Total you get back', sw.stay.benefit, sw.go.benefit, 'dc-row-sub');
    sum('After rewards (what you pay, less what comes back)', sw.stay.real, sw.go.real, 'dc-row-total');
  }

  // ── Flows ────────────────────────────────────────────────────────────
  function renderFlows(panel, view) {
    const { pr } = view;
    const kpis = el(panel, 'div', 'dc-kpis');
    const a = card(kpis, { icon: 'arrow-up-right', cls: 'dc-kpi', title: 'You pay Discovery', line: 'Every product you have.' });
    figure(a.fig, pr.totals.paid, { label: `${perLabel()} in all` });
    const b = card(kpis, { icon: 'arrow-down-left', cls: 'dc-kpi', title: 'Comes back to you', line: 'Cash and rewards.' });
    figure(b.fig, pr.totals.value, { label: `${perLabel()} in all` });
    const net = pr.totals.flowNet;
    const c = card(kpis, { icon: 'scale', cls: 'dc-kpi', title: net >= 0.5 ? 'Better off after rewards' : 'What you lose after rewards', line: 'Tap a product below.' });
    figure(c.fig, net, { result: net >= 0.5, label: net >= 0.5 ? `${perLabel()} better off` : perLabel() });
    const sec = el(panel, 'section', 'dc-card dc-flow-card');
    flow = mountFlow(sec, { products: pr.products, totals: pr.totals, per, perLabel, onOpen: id => show(id), open });
    /* typed numbers are the same every month: there is no change over time */
    if (!typed()) renderTrend(panel, { ...pageCtx(), trend: view.trend() });
  }

  // ── a product tab ────────────────────────────────────────────────────
  function renderProduct(panel, view, p) {
    const kpis = el(panel, 'div', 'dc-kpis');
    const { st } = view;
    if (p.id === 'bank') {
      /* what the bank costs differs from what went through it: say by how much */
      const extra = p.paid - st.cost;
      const names = st.lines.filter(l => l.group === 'elsewhere' && l.key !== 'interest.earned' && Math.abs(l.annual) >= 0.5).map(l => l.label.toLowerCase());
      const k = card(kpis, { p: p.id, cls: 'dc-kpi', title: 'Rewards after fees',
        line: p.paid < 0.5 ? 'Nothing paid in this period.' : extra >= 0.5 && names.length ? `You pay ${R(p.paid)}: ${R(st.cost)} in fees, plus ${R(extra)} for ${names.join(' and ')}.` : `You pay ${R(p.paid)}.` });
      resultFigure(k.fig, p.figure);
    } else {
      const what = { health: 'Medical aid and Vitality Health.', insure: 'Cars and Vitality Drive.', gap: 'Gap cover premiums.', life: p.via ? 'Your share, off your salary.' : 'Life cover premiums.' }[p.id];
      const k = card(kpis, { p: p.id, cls: 'dc-kpi', title: 'You pay', line: p.ended && p.lastPaid ? `You stopped paying on ${dayLabel(p.lastPaid)}.` : p.paid >= 0.5 ? what : 'Nothing paid in this period.' });
      /* a product that has ended has no yearly figure */
      if (p.ended) k.noFig(); else figure(k.fig, p.paid);
    }
    const v = view.verdicts[p.id];
    if (v) {
      const words = verdictWords(v);
      const vk = card(kpis, { icon: 'scale', cls: 'dc-kpi dc-kpi-verdict is-' + v.tone, key: 'pv.' + p.id, title: v.word, line: words.lead });
      /* never a figure (or a dash) under "Not enough data" or when there is none to show */
      if (v.amount === null || isUnknown(v)) vk.noFig();
      else if (v.tone === 'quote') { el(vk.fig, 'span', 'dc-amt is-plain dc-kpi-value', money(v.amount)); el(vk.fig, 'span', 'dc-per', 'a month: the quote to beat'); }
      else if (v.tone === 'good') figure(vk.fig, v.amount, { result: true, label: `${perLabel()} better off` });
      else figure(vk.fig, v.amount, { label: v.tone === 'check' ? `${perLabel()} less elsewhere, by these figures` : v.tone === 'over' ? `${perLabel()} better off elsewhere` : perLabel() });
      if (words.why && !isUnknown(v)) el(vk.more('How this is worked out'), 'p', null, words.why);
    }
    if (p.backSum >= 0.5) {
      const bk = card(kpis, { icon: 'arrow-down-left', cls: 'dc-kpi', title: 'Comes back to you', line: 'Cash and rewards.' });
      figure(bk.fig, p.backSum);
    }
    const jump = el(panel, 'div', 'dc-chips dc-jump');
    const anchors = {};
    for (const [key, label, ic] of [['figures', 'The numbers', 'scale'], ['tx', 'Transactions', 'receipt'], ['inputs', 'Settings', 'sliders-horizontal']]) {
      button(jump, 'dc-chip dc-jump-btn', label, () => { if (anchors[key]) anchors[key].scrollIntoView({ block: 'start' }); }, ic);
    }
    const fig = section(panel, 'The numbers', 'pf.' + p.id, 'scale');
    anchors.figures = fig.sec;
    const fbody = el(fig.sec, 'div', 'dc-card dc-p-' + p.id + ' dc-figs');
    ({ bank: figuresBank, health: figuresHealth, gap: figuresGap, insure: figuresInsure, life: figuresLife })[p.id](fbody, view, p, fig);
    const tx = section(panel, 'Transactions', 'pt.' + p.id, 'receipt');
    anchors.tx = tx.sec;
    renderTransactions(tx.sec, p);
    const set = section(panel, 'Settings', 'ps.' + p.id, 'sliders-horizontal');
    anchors.inputs = set.sec;
    const host = el(set.sec, 'div', 'dc-card dc-notes-host dc-p-' + p.id);
    notesToggle(set.head, host, 'notes.' + p.id);
    INPUTS[p.id](host, view, {});
    renderDates(panel, view.pr.dates, p.id);
  }

  function figuresBank(c, { st }, p, sec) {
    const ms = st.milesStatement;
    if (ms) {
      el(sec.more('Where these figures come from'), 'p', null, `Read from your Miles statement: ${ms.rows.toLocaleString('en-US').replace(/,/g, ' ')} entries, ${monthLabel(ms.from)} – ${monthLabel(ms.to)}. Each Mile you spent was worth R ${ms.spentValue ? ms.spentValue.toFixed(3).replace('.', ',') : '0,10'}. You spent ${R(st.cardSpend)} ${perLabel()} on the card.`);
    }
    group(c, 'What you pay the bank', st.lines.filter(l => l.group === 'cost'));
    total(c, `Fees you pay, ${perLabel()}`, st.cost, 'pay', true);
    group(c, 'What you would lose if you left', st.lines.filter(l => l.group === 'bank'));
    total(c, `Rewards after fees, ${perLabel()}`, st.net, 'result');
    renderCompare(c, st);
    renderDowngrade(c, st);
    const k = subHead(c, 'You keep these at any bank', 'bank.keep');
    el(k.more('Why these are not counted'), 'p', null, 'These come with the medical aid and Discovery Insure (or any Discovery account), so they are not counted when comparing banks.');
    for (const l of st.lines.filter(x => x.group === 'stays' && !/^healthy|^travel\.health|^activeRewards/.test(x.key))) lineRow(c, l);
    subHead(c, 'Any bank would charge or pay these', 'bank.any');
    for (const l of st.lines.filter(x => x.group === 'elsewhere')) lineRow(c, l);
  }

  function figuresHealth(c, { st }, p) {
    /* the plan's price table is out of date for the latest debit: nothing is split */
    if (st.bill && st.bill.priceStale) {
      const it = billItem('product.medical');
      if (it && it.note) hint(c, it.note, 'warn');
    }
    el(c, 'p', 'dc-grp', 'What you pay');
    if (p.vitalityYear) {
      plainLine(c, 'Medical aid', p.medicalYear, 'entered', 'The Discovery Health debit order, less the gap cover and Vitality parts.', 'pay');
      plainLine(c, 'Vitality Health and other', p.vitalityYear, 'entered', `${money(p.vitalityYear / 12, { cents: true })} a month: what is left of the debit order after the medical aid and gap cover amounts you typed.`, 'pay');
    } else {
      plainLine(c, 'Discovery Health debit order', p.medicalYear, 'measured', 'Type your medical aid and gap cover amounts on the Inputs tab to see what this pays for.', 'pay');
    }
    total(c, `You pay Discovery Health, ${perLabel()}`, p.paid, 'pay', true);
    const notes = [p.splitNote, p.note].filter(Boolean);
    if (notes.length) { const m = moreIn(c, 'health.pay.notes', 'How the split is worked out'); for (const n of notes) el(m, 'p', null, n); }
    el(c, 'p', 'dc-grp', 'Comes back');
    plainLine(c, 'Claims paid to you', p.refunds, 'measured', 'Money back for doctor and pharmacy bills you paid yourself first (shown as DISC MEMB on your statements).', 'back', false, false, undefined, billItem('product.medicalBack'));
    const vh = subHead(c, 'Is Vitality Health worth it?', 'health.vit');
    el(vh.more('Does the bank matter?'), 'p', null, 'This has nothing to do with the bank: you keep these whichever bank you use.');
    const v = st.vitality;
    if (v.premium !== null) plainLine(c, 'Vitality Health fee', v.premium, 'entered', 'The Vitality part of the Discovery Health debit order.', 'pay');
    plainLine(c, 'Gym discount', v.gymSaving, 'measured', 'What Virgin Active or Planet Fitness would cost without the Vitality discount, less what you pay now.', 'back');
    weightNote(c, 'gym', v.gymSavingFull, v.gymSaving);
    for (const k of ['healthyFood.health', 'healthyCare.health', 'travel.health', 'activeRewards', 'activeRewards.basic']) {
      const l = st.lines.find(x => x.key === k);
      if (l && Math.abs(l.annual) >= 0.5) lineRow(c, l);
    }
    if (v.premium !== null) total(c, `Vitality rewards after its fee, ${perLabel()}`, v.value - v.premium, 'result');
    const cmp = compareHealth(p, plugin.settings, undefined, { now: now() });
    if (!cmp) return;
    const mem = cmp.members || {};
    const fam = `${Math.max(1, Number(mem.adults) || 1)} adult${(Number(mem.adults) || 1) > 1 ? 's' : ''}${Number(mem.children) > 0 ? ` and ${mem.children} child${mem.children > 1 ? 'ren' : ''}` : ''}`;
    renderNeeds(c, cmp);
    const needLabel = id => (NEEDS.find(n => n.id === id) || { label: id }).label.toLowerCase();
    renderMarket(c, {
      key: 'mk.health', title: 'Compared with other medical aids', line: `${now().getFullYear() >= 2027 ? '2027 prices (most still to be approved)' : '2026 prices'} for ${fam}.`,
      intro: `Change the family on the Inputs tab. If you leave Discovery Health you also lose Vitality Health, so what Vitality is worth to you after its fee (${R(cmp.vitalityNet)} ${perLabel()} ${cmp.vitalityNet >= 0 ? 'better off' : 'worse off'}) is added to the other medical aids' cost. Discovery's own cheaper plans keep Vitality.`,
      you: 'Discovery Health (now)', cmp, lostLabel: 'Vitality rewards you would lose',
      name: r => r.scheme + ' ' + r.plan,
      sub: r => [r.misses.length ? 'does not cover ' + r.misses.map(needLabel).join(', ') : '', r.unsure.length ? 'not sure about ' + r.unsure.map(needLabel).join(', ') : '', r.gapExtra >= 0.5 ? `gap cover costs ${money(per(r.gapExtra))} ${perLabel()} more on this plan (included)` : '', plainWords(r.dayToDay), plainWords(r.network)].filter(Boolean).join('. '),
      foot: 'A plan that does not cover something you need is left out of the verdict. Plans differ in the hospitals you may use, the cover for day-to-day visits and the list of chronic conditions; the scheme or a licensed financial adviser can tell you what each plan covers. A new scheme can make you wait before some cover starts, and charges more if you join after 35 having ever been without a medical aid. You can keep part of Vitality without Discovery Health: Discovery Bank account holders can join Vitality Active (R159 a month, one person, HealthyFood included) in the banking app. Discovery Gap Cover stops when you leave Discovery Health; the Gap tab shows others.',
    });
  }

  /* Cover for what the family needs: your plan, then each option, one
     mark per need. */
  const MARK = { yes: '✓', limited: '◐', no: '✗', unknown: '?' };
  /* a whole word for each need on a phone (the column wraps), never "Psy" or "Hosp" */
  const NEED_SHORT = { doctors: 'Doctors', psychology: 'Psychology', babies: 'Babies', checkups: 'Check-ups', hospital: 'Hospital' };
  const MARK_TEXT = { yes: 'covered', limited: 'covered, with limits', no: 'not covered', unknown: 'not confirmed' };
  function renderNeeds(c, cmp) {
    const h = subHead(c, 'Does it cover what you need?', 'needs.more');
    el(c, 'p', 'dc-card-line', '✓ covered · ◐ with limits · ✗ not covered · ? not sure');
    const mb = h.more('What the columns mean');
    el(mb, 'p', null, `${cmp.needs.map(n => n.label).join(', ')}. Choose which matter to you, and whether your hospital is in each plan's list, on the Inputs tab.`);
    const notes = cmp.own && cmp.own.coverNote ? cmp.own.coverNote : null;
    if (notes) el(mb, 'p', 'dc-small', 'Your plan: ' + NEEDS.filter(n => notes[n.id]).map(n => `${n.label}: ${notes[n.id]}`).join(' · '));
    const t = el(c, 'div', 'dc-needs');
    t.style.setProperty('--n', String(cmp.needs.length));
    const head = el(t, 'div', 'dc-needs-r dc-cmp-h');
    el(head, 'span', null, 'Plan');
    for (const n of cmp.needs) {
      const x = el(head, 'span');
      x.title = n.label + ': ' + n.hint;
      el(x, 'span', 'dc-n-long', n.label.replace(/^Your (\w)/, (_, ch) => ch.toUpperCase()));
      el(x, 'span', 'dc-n-short', NEED_SHORT[n.id] || n.label);
    }
    const line = (name, cover, cls) => {
      const r = el(t, 'div', 'dc-needs-r' + (cls ? ' ' + cls : ''));
      el(r, 'span', 'dc-cmp-name', name);
      for (const n of cmp.needs) {
        const g = cover[n.id] || 'unknown';
        const m = el(r, 'span', 'dc-mark is-' + g, MARK[g]);
        m.setAttribute('aria-label', `${n.label}: ${MARK_TEXT[g]}`);
        m.title = `${n.label}: ${MARK_TEXT[g]}`;
      }
    };
    if (cmp.own) line(cmp.own.scheme + ' ' + cmp.own.plan + ' (now)', cmp.own.cover, 'is-you');
    for (const r of cmp.rows) line(r.scheme + ' ' + r.plan, r.cover, r.likeForLike ? '' : 'is-miss');
  }

  function figuresGap(c, view, p) {
    plainLine(c, 'Gap cover', p.paid, p.inDebit ? 'entered' : 'measured', p.note || 'Your gap cover debit orders.', 'pay');
    plainLine(c, 'Claims paid to you', p.claims, 'measured', p.claims ? 'Gap-cover claim payments on your statements (shown as INSGAPCLA).' : 'None in this period.', 'back', false, false, undefined, billItem('product.gapClaim'));
    total(c, `Claims after what you pay, ${perLabel()}`, p.net, 'result');
    if (p.claims) el(moreIn(c, 'gap.claims', 'Why this year may look unusual'), 'p', null, 'One big claim can make a year look unusual. In most years gap cover costs money and pays nothing back; it is there for the year something big happens.');
    const cmp = compareGap(p, plugin.settings, undefined, { now: now() });
    /* the rival prices are for someone under 45 */
    const oldest = Number((plugin.settings.members || {}).oldestAge);
    const known = Number.isFinite(oldest) && oldest > 0;
    if (cmp) renderMarket(c, {
      key: 'mk.gap', title: 'Compared with other gap cover', line: known && oldest < 45 ? `${now().getFullYear() >= 2027 ? '2027' : '2026'} family prices, oldest member under 45.` : `Rival prices shown are for under 45s.${known ? ' Yours may be higher.' : ''}`,
      intro: 'Most charge more after 45, so type your own quote on the Inputs tab. Gap cover pays what the medical aid does not when you are in hospital. Discovery Gap Cover is only for Discovery Health members, so if you leave the medical aid it has to go too. The others work with any medical aid.',
      you: 'Discovery Gap Cover (now)', cmp,
      name: r => r.provider + ' ' + r.plan, sub: r => r.cover || '',
      foot: 'A cheaper option usually pays out less. Check how much more than the medical aid rate each one pays, the yearly limit per person, and whether it pays the amounts the medical aid makes you pay yourself. If you are without gap cover for 90 days or more, a new one makes you wait before it pays.',
    });
  }

  function figuresInsure(c, { st }, p) {
    if (p.latestMonthly) plainLine(c, 'Latest monthly debit order', p.latestMonthly, 'measured', 'The cars, Vitality Drive and SASRIA (riot and strike cover) together.', 'pay', true);
    plainLine(c, 'Discovery Insure debit orders', p.paid, 'measured', 'Discovery Insure debit orders on your statements (shown as DISCINSURE).', 'pay');
    const drive = st.lines.find(l => l.key === 'fuel.drive');
    if (drive) lineRow(c, drive);
    plainLine(c, 'Claims paid to you', p.claims, 'measured', p.claims ? 'Claim payments from Discovery Insure on your statements.' : 'None in this period.', 'back', false, false, undefined, billItem('product.insureClaim'));
    total(c, `After rewards and claims, ${perLabel()}`, p.net, 'result');
    const cmp = compareInsure(p, plugin.settings);
    if (cmp) renderMarket(c, {
      key: 'mk.insure', title: 'Compared with other car insurers', line: 'Nobody publishes a price for you, so only quotes you type are compared.',
      intro: `Car insurance depends on the car, the drivers and where you live. Full cover for one car costs about R980 a month in the Western Cape, R1 371 in Gauteng and R800–R1 400 across the country (Hippo via Pineapple, March 2026). Type a quote for the same cars and cover on the Inputs tab. Until then, each insurer shows the most it could charge a month and still cost less than Discovery, after its own rewards and the Vitality Drive rewards you would lose (${money(per(cmp.driveValue))} ${perLabel()}).`,
      you: 'Discovery Insure (now)', cmp, lostLabel: 'Their rewards', lost: r => r.rewards,
      name: r => r.name, sub: r => r.rewardNote || '',
      foot: 'A fair comparison has the same things: the same excess (what you pay yourself on a claim), car hire, and the same drivers.',
    });
    renderHome(c);
  }

  function renderHome(c) {
    const h = compareHome(plugin.settings);
    if (!h) {
      subHead(c, 'Home contents', 'home.none');
      el(c, 'p', 'dc-card-line', 'Type what you pay for contents cover on Inputs (0 if none).');
      return;
    }
    const none = !(h.current.monthly > 0);
    const value = h.contents !== null ? money(h.contents) : null;
    renderMarket(c, {
      key: 'mk.home', title: none ? 'Home contents: not insured' : 'Home contents',
      line: none ? 'What cover would cost.' : 'Against what you pay today.',
      intro: none
        ? `If a burglary, fire or burst geyser damages your things, you pay to replace them. ${value ? `Prices are for ${value} of contents` : 'Type what your things would cost to replace on the Inputs tab to see prices'}. If you rent, the building is the landlord's to insure.`
        : `Prices are for ${value || 'the contents value you typed'}, against what you pay today.`,
      extra: h.range ? `Most insurers charge about R${HOME_RANGE.low}–R${HOME_RANGE.high} a month for every R100 000 of contents (${money(h.range.low)}–${money(h.range.high)} a month for ${money(h.contents)}), depending on your suburb, security and excess. Source: ${h.range.source}.` : '',
      you: none ? 'No cover today' : 'Your cover (now)', cmp: h, lostLabel: 'Their rewards', lost: r => r.rewards,
      name: r => r.name, sub: r => [r.per100k ? `about ${money(r.per100k)} a month per R100 000` : '', r.rewardNote].filter(Boolean).join(' · '),
      vsLabel: none ? `It would cost ${perLabel()}` : null, vs: none ? r => (r.annual === null ? null : r.annual) : null,
      foot: 'Contents cover is usually for what it would cost to buy everything again new. With less cover, the insurer pays only part of a claim. Discovery Insure can add contents cover to your car policy.',
    });
  }

  function figuresLife(c, view, p) {
    if (p.monthly) {
      plainLine(c, 'Your share of the cost', p.monthly * 12, 'entered', `${money(p.monthly, { cents: true })} a month off your salary, so it is not on your bank statements.`, 'pay');
    } else if (p.paid) {
      plainLine(c, 'Life cover cost', p.paid, 'measured', 'Discovery Life debit orders on your statements.', 'pay');
    } else {
      el(c, 'p', 'dc-card-line', 'No Discovery Life payment in your bank. If it is off your salary, type it on Inputs.');
    }
    if (p.cover) plainLine(c, 'Amount you are covered for', p.cover, 'entered', '', 'plain', true);
    const cmp = compareLife(p, plugin.settings);
    if (!cmp) return;
    if (cmp.employer.monthly >= 0.5) {
      plainLine(c, 'Your employer pays', cmp.employer.annual, 'entered', `The cover costs ${money(cmp.total.monthly, { cents: true })} a month in all; you pay ${money(cmp.total.monthly - cmp.employer.monthly, { cents: true })} of it.`, 'back');
    }
    if (cmp.payback) plainLine(c, 'Group Risk PayBack', cmp.payback, 'entered', 'Money paid back to you, so your share costs less.', 'back');
    else el(moreIn(c, 'life.payback', 'About Group Risk PayBack'), 'p', null, 'From 1 January 2026, if your employer\'s scheme offers Group Risk PayBack, Diamond members get up to 15% of the yearly cost back after a Vitality Health Check. If you get it, type it on the Inputs tab.');
    if (cmp.lifeOnly) {
      plainLine(c, 'Life cover alone, own policy', null, 'estimated', `For your cover amount and age, if you are healthy and do not smoke (smokers pay 50–100% more). Cover for severe illness and lost income would cost extra. Source: ${cmp.lifeOnly.source}.`, 'plain', false, false, `${money(cmp.lifeOnly.low)}–${money(cmp.lifeOnly.high)} a month`);
    }
    renderMarket(c, {
      key: 'mk.life', title: 'Compared with a policy of your own', line: `To cost less, it would have to come under your share: ${money(cmp.current.monthly)} a month.`,
      intro: 'Cover through your employer needs no medical tests up to a set amount, and stops when you leave the job (you can then usually keep similar cover without new tests). A policy of your own is all yours to pay, so for the same cover (life, severe illness and lost income together) it has to cost less than your share. Type a quote for the same cover on the Inputs tab.',
      you: 'Through your employer, your share (now)', cmp, lostLabel: 'Their rewards', lost: r => r.rewards,
      name: r => r.name, sub: r => [r.example, r.rewardNote].filter(Boolean).join(' · '),
      foot: 'A fair comparison has the same things: the same cover amounts, how long the income cover waits before it pays and how long it pays, and the same list of severe illnesses.',
    });
  }

  // ── lines, totals and blocks ─────────────────────────────────────────
  function group(c, title, lines) {
    el(c, 'p', 'dc-grp', title);
    for (const l of lines) lineRow(c, l);
  }

  /* a total: mode 'pay' is a plain "you pay" figure, 'result' is better or
     worse off in words */
  function total(c, label, v, mode, sub) {
    const t = el(c, 'div', 'dc-tot' + (sub ? ' is-sub' : ''));
    el(t, 'span', null, label);
    if (mode === 'result') verdictAmt(t, v);
    else amt(t, v, { neutral: true });
  }

  /* A verdict in words: the lead (what the amount means) for the card's one
     line, and the reason for its More. */
  function verdictWords(v) {
    const a = v.amount === null ? null : `${money(per(Math.abs(v.amount)))} ${perLabel()}`;
    /* not enough to judge: just the reason */
    if (isUnknown(v)) return { lead: v.why, why: '' };
    const lead = verdictLead(v, a, v.amount === null ? null : money(v.amount));
    if (!lead) return { lead: v.why, why: '' };
    return v.tone === 'none' ? { lead: v.why, why: lead } : { lead, why: v.why };
  }

  function tag(parent, p) {
    const t = el(parent, 'span', 'dc-ptag dc-p-' + p.id);
    productLogo(t, p.id);
    el(t, 'span', null, p.short);
    return t;
  }

  /* A line with an amount; tap it for where the figure comes from (its
     note and its source). Built whole; the note shows and hides without a
     redraw. raw: v is already for the period shown (a monthly debit, a
     cover amount). text: words in place of the amount. */
  let lineSeq = 0;
  function expandLine(parent, o) {
    const isOpen = open.has(o.key);
    const row = el(parent, 'div', 'dc-line' + (isOpen ? ' is-open' : ''));
    const hasBody = !!(o.note || o.source || o.fill || o.rough);
    /* nothing to show under it: a plain row, not a button */
    const head = hasBody ? button(row, 'dc-line-head', null, null) : el(row, 'div', 'dc-line-head is-static');
    const lab = el(head, 'span', 'dc-line-label');
    el(lab, 'span', null, o.label);
    if (o.wrongWay) el(lab, 'span', 'dc-rough', o.wrongWay);
    if (o.rough) el(lab, 'span', 'dc-rough', 'rough guess');
    if (o.text) el(head, 'span', 'dc-amt is-plain', o.text);
    else if (o.v !== null && o.v !== undefined) {
      /* costs and rewards are plain figures; only a result is better or worse off */
      const v = o.raw ? o.v : per(o.v);
      if (o.kind === 'delta') verdictAmt(head, o.v, { raw: o.raw });
      else el(head, 'span', 'dc-amt ' + (Math.abs(v) < 0.5 ? 'is-zero' : 'is-plain'), money(Math.abs(v)));
    }
    if (!hasBody) return row;
    const ch = icon(head, 'chevron-down', 'dc-chev');
    const body = el(row, 'div', 'dc-line-body');
    body.id = 'dc-line-' + (++lineSeq);
    head.setAttribute('aria-controls', body.id);
    /* typed numbers: what would have been read from statements was typed in */
    const src = o.source && typed() ? typedSource(o.source) : o.source;
    if (src) el(body, 'span', 'dc-badge is-' + src, SOURCE[src]);
    if (o.rough) el(body, 'p', 'dc-line-note', roughNote(o.rough));
    if (o.note) el(body, 'p', 'dc-line-note', o.note);
    if (o.fill) o.fill(body);
    const sync = () => {
      const on = open.has(o.key);
      head.setAttribute('aria-expanded', String(on));
      row.classList.toggle('is-open', on);
      body.hidden = !on;
      ch.classList.toggle('is-up', on);
    };
    head.addEventListener('click', e => { e.preventDefault(); if (open.has(o.key)) open.delete(o.key); else open.add(o.key); sync(); });
    sync();
    return row;
  }

  /* A figure that is not a statement line: label, amount; its source and
     note in the tap-open body. */
  /* kind: 'pay' (money out), 'back' (money in), 'delta' (better or worse
     off, in words) or 'plain' (a figure that is neither) */
  function plainLine(parent, label, v, source, note, kind, raw, plainAmt, text, rough) {
    return expandLine(parent, { key: 'pl.' + label, label, v, source, note, kind: kind === true ? 'back' : kind, raw, text, rough: rough && rough.extrapolated ? rough : null });
  }

  function lineRow(parent, l) {
    const sign = l.sign || 1;
    const row = expandLine(parent, {
      key: l.key, label: l.label, v: sign * l.annual, kind: sign < 0 ? 'pay' : 'back', wrongWay: (sign * l.annual) * sign < -0.5 ? (sign < 0 ? 'comes back' : 'costs you') : '', source: l.source, note: l.detail, rough: l.extrapolated && Math.abs(l.annual) >= 0.5 ? l : null,
      fill: l.rateKeys.length ? b => { const g = el(b, 'div', 'dc-fgrid'); for (const k of l.rateKeys) { if (k === 'driveFunderAccount' && /^(insure|inputs)$/.test(tab())) continue; rateInput(g, k); } } : null,
    });
    if (l.benefit && (l.weight < 1 || l.available === false)) weightNote(row, l.benefit, l.full, l.annual, l.available);
  }

  /* A figure that counts for less than it is worth because of what you said
     on the Benefits tab, or that your setup cannot earn at all: what counts,
     out of what it would be, and a way to change it. full and counted are
     annual rands. */
  function weightNote(parent, id, full, counted, available) {
    const b = cur && cur.st.benefits[id];
    if (!b) return;
    const isOn = available === undefined ? b.available : available;
    if (isOn && (b.level === 'full' || !(Math.abs(full) >= 0.5))) return;
    const n = el(parent, 'div', 'dc-line-weight' + (isOn ? '' : ' is-blocked'));
    el(n, 'span', 'dc-weight-text', isOn ? `Counts ${R(counted)} of ${R(full)}: you said ${b.level === 'half' ? 'Sometimes' : 'Not for me'} on the Benefits tab.` : 'Not available with your setup.');
    button(n, 'dc-link dc-weight-link', 'Change on Benefits', () => show('benefits'));
  }

  // ── transactions ─────────────────────────────────────────────────────
  function renderTransactions(parent, p) {
    const txs = p.transactions;
    if (!txs.length) {
      hint(parent, p.id === 'life' && p.monthly ? 'None: it comes off your salary.' : 'None in this period.', 'info');
      return;
    }
    const box = el(parent, 'div', 'dc-card dc-txs-card');
    const all = open.has('tx.' + p.id);
    const shown = all ? txs : txs.slice(0, TX_SHOWN);
    let month = null, ul = null;
    for (const t of shown) {
      const ym = t.date.slice(0, 7);
      if (ym !== month) {
        month = ym;
        el(box, 'p', 'dc-subhead dc-tx-month', monthLabel(ym));
        ul = el(box, 'ul', 'dc-txs');
      }
      const li = el(ul, 'li', 'dc-tx');
      const main = el(li, 'span', 'dc-tx-main');
      el(main, 'span', 'dc-tx-desc', t.description);
      const meta = el(main, 'span', 'dc-tx-meta');
      el(meta, 'span', null, t.month ? 'Miles statement' : dayLabel(t.date));
      if (t.account) el(meta, 'span', null, t.account);
      if (t.note) el(meta, 'span', null, t.note);
      /* always a positive figure; the words say which way it went */
      if (t.miles !== undefined) {
        el(meta, 'span', null, t.miles >= 0 ? 'Miles earned' : 'Miles spent');
        el(li, 'span', 'dc-amt is-plain', `${Math.round(Math.abs(t.miles)).toLocaleString('en-US').replace(/,/g, ' ')} Miles`);
      } else {
        el(meta, 'span', null, t.amount < 0 ? 'you paid' : 'paid to you');
        amt(li, t.amount, { raw: true, cents: true, neutral: true });
      }
    }
    if (txs.length > TX_SHOWN) {
      button(box, 'dc-link', all ? 'Show the latest only' : `Show all ${txs.length}`, () => { all ? open.delete('tx.' + p.id) : open.add('tx.' + p.id); render(); }, all ? 'chevron-up' : 'chevron-down');
    }
  }

  // ── comparison and downgrade (Bank tab) ──────────────────────────────
  function renderCompare(c, st) {
    if (!st.alternatives.length) return;
    const h = subHead(c, 'Compared with other banks', 'bank.cmp');
    el(c, 'p', 'dc-card-line', `On your card spend of ${R(st.cardSpend)} ${perLabel()}. Tap one to compare with it.`);
    const mb = h.more('How to read this');
    if (st.cardSpendSource === 'statement') el(mb, 'p', null, 'Card spend as counted on your Miles statement; payments and debit orders from the card account earn nothing.');
    const chosen = st.alternatives.find(a => st.chosen && a.id === st.chosen.id);
    if (chosen && chosen.note) el(mb, 'p', null, chosen.note);
    for (const a of st.alternatives) {
      if (a.breakEven === null || !a.partners.some(p => !p.known)) continue;
      const names = a.partners.filter(p => !p.known).map(p => p.label).join(' and ');
      el(mb, 'p', null, `${a.name} would only match Discovery if it paid ${pct(a.breakEven, 0)} back on ${names} (${pct(a.breakEvenCautious, 0)} if each Mile is worth only 10c, with no flight discounts and no gameboard, the weekly game in the Discovery Bank app). Look it up in the ${a.app} app and type it on Inputs.`);
    }
    if (!mb.firstChild) el(mb, 'p', null, 'Fees and rewards for the same card spend at each bank.');
    const t = el(c, 'div', 'dc-cmp');
    const head = el(t, 'div', 'dc-cmp-r dc-cmp-h');
    for (const [x, cls] of [['Bank', ''], ['Fees you pay', 'c-fees'], ['Rewards', 'c-rew'], ['Rewards after fees', ''], ['If you moved', '']]) el(head, 'span', cls || null, x);
    const d = el(t, 'div', 'dc-cmp-r is-you');
    el(d, 'span', null, 'Discovery Bank (now)');
    amt(d, st.cost, { neutral: true, cls: 'c-fees' });
    amt(d, st.value, { neutral: true, cls: 'c-rew' });
    verdictAmt(d, st.net);
    el(d, 'span', 'dc-amt is-zero', 'now');
    for (const a of st.alternatives) {
      const r = button(t, 'dc-cmp-r', null, async () => { plugin.settings.compareWith = a.id; await save(); });
      r.setAttribute('aria-pressed', String(!!(st.chosen && st.chosen.id === a.id)));
      el(r, 'span', null, a.name);
      amt(r, a.fees, { neutral: true, cls: 'c-fees' });
      amt(r, a.rewards, { neutral: true, cls: 'c-rew' });
      verdictAmt(r, a.net);
      verdictAmt(r, a.gainIfSwitch);
    }
  }

  /* Another provider's price for the same thing, beside Discovery's. A row
     with no price shows the quote that would match (car insurance). */
  function renderMarket(c, o) {
    const { cmp } = o;
    const h = subHead(c, o.title, o.key);
    if (o.line) el(c, 'p', 'dc-card-line', o.line);
    const mb = h.more('How to read this');
    if (o.intro) el(mb, 'p', null, o.intro);
    if (o.extra) el(mb, 'p', null, o.extra);
    if (!o.vs) el(mb, 'p', 'dc-small', `"${o.vsLabel || 'If you moved'}" says how much better or worse off you would be ${perLabel()}.`);
    if (o.foot) el(mb, 'p', 'dc-small', o.foot);
    /* a column that is empty on every row is left out */
    const vsOf = r => (o.vs ? o.vs(r) : r.gainIfSwitch);
    const hasVs = cmp.rows.some(r => (vsOf(r) !== null && vsOf(r) !== undefined) || (!o.vs && r.breakEven));
    const cols = 1 + (o.lostLabel ? 1 : 0) + (hasVs ? 1 : 0);
    const t = el(c, 'div', 'dc-cmp is-market');
    t.style.setProperty('--c', String(cols));
    t.style.setProperty('--pc', String(1 + (hasVs ? 1 : 0)));
    const head = el(t, 'div', 'dc-cmp-r dc-cmp-h');
    for (const [x, cls] of [['Option', ''], ['You pay a month', ''], ...(o.lostLabel ? [[o.lostLabel, 'c-lost']] : []), ...(hasVs ? [[o.vsLabel || 'If you moved', '']] : [])]) el(head, 'span', cls || null, x);
    const d = el(t, 'div', 'dc-cmp-r is-you');
    el(d, 'span', null, o.you);
    amt(d, cmp.current.monthly, { raw: true, neutral: true });
    if (o.lostLabel) el(d, 'span', 'dc-amt is-zero c-lost', '—');
    if (hasVs) el(d, 'span', 'dc-amt is-zero', 'now');
    for (const r of cmp.rows) {
      const row = el(t, 'div', 'dc-cmp-r');
      const nm = el(row, 'span', 'dc-cmp-name');
      el(nm, 'span', null, o.name(r));
      const sub = plainReward(o.sub(r));
      if (sub || r.quoted || r.unconfirmed) el(nm, 'span', 'dc-cmp-sub', [r.quoted ? 'your quote' : r.unconfirmed ? 'price not confirmed' : '', sub].filter(Boolean).join(' · '));
      if (r.monthly === null) el(row, 'span', 'dc-amt is-zero is-words', r.breakEven ? 'no quote yet' : 'not published');
      else amt(row, r.monthly, { raw: true, neutral: true });
      if (o.lostLabel) {
        const lost = o.lost ? o.lost(r) : r.vitalityLost ? r.vitalityLost : 0;
        if (lost !== null && Math.abs(lost) >= 0.5) amt(row, lost, { neutral: true, cls: 'c-lost' });
        else el(row, 'span', 'dc-amt is-zero c-lost', '—');
      }
      if (!hasVs) continue;
      const vs = vsOf(r);
      /* the home table's own column is what the cover would cost: a plain figure */
      if (o.vs) { if (vs === null) el(row, 'span', 'dc-amt is-zero', '—'); else amt(row, vs, { neutral: true }); }
      else if (vs !== null) verdictAmt(row, vs);
      else if (r.breakEven) el(row, 'span', 'dc-amt is-zero is-words', `By these figures, a quote under ${money(r.breakEven)} a month would cost less`);
      else el(row, 'span', 'dc-amt is-zero', '—');
    }
  }

  function renderDowngrade(c, st) {
    const d = st.downgrade;
    if (!d) return;
    const suite = suiteOf(cur ? cur.eff : plugin.settings).label;
    const h = subHead(c, 'Discovery\'s cheaper account', 'bank.down');
    el(c, 'p', 'dc-card-line', `The ${d.label} instead of the full ${suite}.`);
    const mb = h.more('How this is worked out');
    el(mb, 'p', null, `The ${d.label} in place of the full ${suite}, with Vitality Money kept. The changes to your rewards are listed below.`);
    if (d.gainAfterWatch !== null) {
      el(mb, 'p', null, `Once your Apple Watch contract ends${d.watchEnds ? ` on ${dayLabel(d.watchEnds)}` : ''}, the Suite no longer gives you the watch, so the cheaper account would leave you ${d.gainAfterWatch >= 0 ? `${R(d.gainAfterWatch)} ${perLabel()} better off` : `${R(d.gainAfterWatch)} ${perLabel()} worse off`}, unless you take a new watch.`);
    }
    const row = (label, v, note, kind) => plainLine(c, label, v, null, note, kind || 'delta');
    row(`${suite} fees you would stop paying`, st.cost, '', 'pay');
    row(`${d.label} fee you would pay`, d.fees, '', 'pay');
    row('Fees for each payment you make', d.payt, `About ${Math.round(d.payments)} debit orders and payments a year; the Suite includes them.`, 'pay');
    for (const ch of d.changes) row(ch.label, ch.delta);
    total(c, `Compared with the ${suite}, ${perLabel()}`, d.gainIfDowngrade, 'result');
  }

  /* The notes under a set of fields (where a figure comes from, what to
     type) wait behind one Notes button per card. */
  function notesToggle(btnParent, host, key) {
    if (!host.id) host.id = 'dc-notes-' + (++moreSeq);
    const btn = el(btnParent, 'button', 'dc-more dc-notes-btn');
    btn.type = 'button';
    btn.setAttribute('aria-controls', host.id);
    const sync = () => {
      const on = open.has(key);
      btn.setAttribute('aria-expanded', String(on));
      host.classList.toggle('is-notes', on);
      clear(btn);
      el(btn, 'span', null, on ? 'Less' : 'About these settings');
      icon(btn, on ? 'chevron-up' : 'chevron-down', 'dc-more-chev');
    };
    btn.addEventListener('click', e => { e.preventDefault(); if (open.has(key)) open.delete(key); else open.add(key); sync(); });
    sync();
    return btn;
  }
  /* a longer explanation among the fields: shown with the notes */
  const fnote = (parent, text) => el(parent, 'p', 'dc-fnote', text);

  // ── inputs: one builder per product, used on its tab and on Inputs ───
  function field(parent, label, unit, hint) {
    const f = el(parent, 'label', 'dc-fld');
    const l = el(f, 'span', 'dc-fld-l', label);
    if (unit) el(l, 'span', 'dc-fld-u', ` (${unit})`);
    return { f, hint: h => el(f, 'span', 'dc-fld-h', h || hint) };
  }

  /* A field for a number. A text field with the decimal keypad, not
     type=number: on an iPhone set to South Africa that keypad offers ","
     and a number field quietly drops "2,5" before the page ever sees it.
     parseTyped reads "2,5", "2.5", "1 500" and "R 1 500" alike. */
  function numberInput(f) {
    const inp = el(f, 'input', 'dc-inp');
    inp.type = 'text'; inp.inputMode = 'decimal';
    inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.setAttribute('enterkeyhint', 'done');
    return inp;
  }

  /* A number field's change: blank clears the setting; a value it cannot
     read ("abc", "1,2,3") or a negative one is refused and the old value put
     back, never stored and never silently cleared. What is stored is shown
     back with a decimal comma. */
  function bindNumber(inp, store, key, onSet) {
    inp.addEventListener('change', async () => {
      const prev = store[key];
      const n = parseTyped(inp.value);
      if (n === null) delete store[key];
      else if (!Number.isFinite(n) || n < 0) { inp.value = showTyped(prev); return; }
      else { store[key] = n; inp.value = showTyped(n); }
      if (onSet) onSet();
      await save();
    });
  }

  /* The published figure for this person's own tier, bank product and fee
     option, ignoring anything they typed. */
  function defaultRate(key) {
    const s = cur ? cur.eff : plugin.settings;
    /* as published today: the bank's fees and bands change on 1 Jan 2027 */
    return rate({ rates: {}, suite: s.suite, bankKind: s.bankKind, bankFees: s.bankFees }, key, s.status, { when: now() });
  }

  function rateInput(parent, key) {
    const def = RATES[key];
    if (!def) return;
    const s = plugin.settings;
    if (def.unit === 'yes/no') return yesNoInput(parent, key, def);
    const { f, hint } = field(parent, def.label, def.unit);
    const inp = numberInput(f);
    const over = s.rates[key];
    const fallback = defaultRate(key);
    inp.placeholder = showTyped(fallback);
    inp.value = showTyped(over);
    bindNumber(inp, s.rates, key);
    const src = def.source ? sourceText(def.source) : 'Discovery does not publish this, so type your own figure.';
    hint((over !== undefined ? 'You changed this. Clear it to go back to ' + showTyped(fallback) + '. ' : '') + src);
    if (def.guess) f.classList.add('is-guess');
  }

  /* what a yes/no rate asks, as a question */
  const YES_NO_QUESTION = { driveFunderAccount: 'Do your Drive rewards go into the Insure Funder Account (a savings pot)?' };
  /* A yes/no rate (stored as 1 / 0) as a select, not a number to type. */
  function yesNoInput(parent, key, def) {
    const s = plugin.settings;
    const { f, hint } = field(parent, YES_NO_QUESTION[key] || def.label.replace(/ \(1 = yes, 0 = cash\)/, ''));
    const sel = el(f, 'select', 'dc-inp dropdown');
    const fallback = defaultRate(key) >= 1 ? 'Yes' : 'No';
    for (const [v, label] of [['', 'Not sure'], ['1', 'Yes'], ['0', 'No']]) { const o = el(sel, 'option', null, label); o.value = v; }
    sel.value = s.rates[key] === undefined ? '' : String(Number(s.rates[key]) >= 1 ? 1 : 0);
    sel.addEventListener('change', async () => {
      if (sel.value === '') delete s.rates[key]; else s.rates[key] = Number(sel.value);
      await save();
    });
    hint((def.source ? sourceText(def.source) + ' ' : '') + `If you are not sure, we count ${fallback}.`);
  }

  function numField(parent, label, unit, store, key, onSet, hintText) {
    const { f, hint } = field(parent, label, unit);
    const inp = numberInput(f);
    inp.value = showTyped(store[key]);
    bindNumber(inp, store, key, onSet);
    if (hintText) hint(hintText);
  }

  /* An age in whole years: a text field with the digits keypad. Blank clears
     it; anything else is refused and the old value put back. */
  function ageField(parent, store, key, label, hintText) {
    const { f, hint } = field(parent, label, 'years');
    const inp = el(f, 'input', 'dc-inp');
    inp.type = 'text'; inp.inputMode = 'numeric';
    inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.setAttribute('pattern', '[0-9]*');
    inp.setAttribute('enterkeyhint', 'done');
    inp.value = showTyped(store[key]);
    inp.addEventListener('change', async () => {
      const n = parseTyped(inp.value);
      if (n === null) store[key] = null;
      else if (!Number.isFinite(n) || Math.floor(n) !== n || n < 16 || n > 110) { inp.value = showTyped(store[key]); return; }
      else store[key] = n;
      await save();
    });
    if (hintText) hint(hintText);
  }

  function statusSelect(parent, k, label, hintText) {
    const s = plugin.settings;
    const { f, hint } = field(parent, label);
    const sel = el(f, 'select', 'dc-inp dropdown');
    for (const x of STATUSES) { const o = el(sel, 'option', null, x); o.value = x; }
    /* a status saved by an older version that is not a Vitality status: show it, say how it counts */
    const saved = s.status[k];
    if (saved && !STATUSES.includes(saved)) {
      const o = el(sel, 'option', null, `${saved} (not a Vitality status, counted as ${STATUSES[0]})`);
      o.value = saved;
    }
    sel.value = saved;
    sel.addEventListener('change', async () => { s.status[k] = sel.value; await save(); });
    if (hintText) hint(hintText);
  }

  function altInput(parent, a, fieldName, label) {
    const key = `alt.${a.id}.${fieldName}`;
    const s = plugin.settings;
    const { f } = field(parent, label);
    const inp = numberInput(f);
    const def = defaultRate(key);
    const unpublished = /^partner/.test(fieldName) && !(a.partners[Number(fieldName.slice(7))] || {}).pct;
    inp.placeholder = unpublished ? 'not published' : showTyped(def);
    inp.value = showTyped(s.rates[key]);
    bindNumber(inp, s.rates, key);
  }

  /* One monthly-price field per provider; blank keeps the published
     figure (shown as the placeholder). */
  function quoteInputs(c, product, list, name, published) {
    const s = plugin.settings;
    s.quotes = s.quotes || {};
    const members = s.members || {};
    const g = el(c, 'div', 'dc-fgrid');
    for (const p of list) {
      const key = `${product}.${p.id}`;
      const { f, hint } = field(g, name(p), 'R/month');
      const inp = numberInput(f);
      const pub = product === 'health' ? healthPremium(p, members, now()) : published(p);
      inp.placeholder = pub !== null && pub !== undefined ? showTyped(Math.round(pub * 100) / 100) : 'your quote';
      inp.value = showTyped(s.quotes[key]);
      bindNumber(inp, s.quotes, key);
      hint(p.source + (p.unconfirmed ? ' (unconfirmed)' : ''));
    }
  }

  /* Typed totals (Miles, receipts) belong to the window they were typed in.
     Typing one into a new window starts that window afresh: totals left
     from an earlier window are cleared, not carried into months they were
     never about. Clearing the last one drops the stamp. */
  const stampWindow = (store, key, st) => () => {
    const id = `${st.window.from}..${st.window.to}`;
    if (store.period && store.period !== id) for (const k of Object.keys(store)) if (k !== key && k !== 'period') delete store[k];
    if (Object.keys(store).some(k => k !== 'period')) store.period = id;
    else delete store.period;
  };
  const staleNote = (parent, period, what) => {
    el(parent, 'p', 'dc-warn', `${what} typed for ${period.split('..').map(monthLabel).join(' – ')}, not this period. Typing a new one here clears them.`);
  };

  /* who is on the medical aid, and which Discovery Health plan: the plan
     with the family prices the medical aid, so the rest of the debit order
     can be named as Vitality and gap cover */
  const discoveryPlans = () => HEALTH_PLANS.concat(HEALTH_OWN).filter(p => p.discovery);
  function membersFields(g) {
    const s = plugin.settings;
    s.members = s.members || {};
    numField(g, 'Adults on the medical aid', 'people', s.members, 'adults', null, 'You and your spouse or partner. Used to price the plans and other medical aids for your family.');
    numField(g, 'Children on the medical aid', 'children', s.members, 'children', null, 'Most schemes charge for the first three only.');
  }
  function planSelect(parent) {
    const s = plugin.settings;
    s.health = s.health || {};
    const { f, hint } = field(parent, 'Your Discovery Health plan');
    const sel = el(f, 'select', 'dc-inp dropdown');
    for (const [v, label] of [['', 'Not listed']].concat(discoveryPlans().map(x => [x.id, x.plan]))) { const o = el(sel, 'option', null, label); o.value = v; }
    sel.value = s.health.plan || '';
    sel.addEventListener('change', async () => { s.health.plan = sel.value || undefined; await save(); });
    hint('Its cover is shown next to the others. Its price also shows how much of your debit order is the medical aid, and how much is Vitality and gap cover.');
  }

  const INPUTS = {
    bank(c, { st }, o) {
      const s = plugin.settings;
      let g = el(c, 'div', 'dc-fgrid');
      const ms = st.milesStatement;
      if (!o.onInputsPage) statusSelect(g, 'money', 'Your bank score (Vitality Money status)', ms ? 'Your Miles statement already gives the real bank figures; this status only changes the estimates.' : null);
      el(c, 'p', 'dc-grp', 'Miles');
      if (ms) {
        const files = budget.miles.files.map(p => p.slice(p.lastIndexOf('/') + 1));
        fnote(c, `We read ${files.join(', ')} (${ms.rows.toLocaleString('en-US').replace(/,/g, ' ')} entries). Anything you type below is used instead.`);
      } else {
        fnote(c, 'Bank statements do not show Miles. In Discovery Bank online, go to Discovery Miles → Download transactions and save the file anywhere in this vault; it is read automatically. Or type the totals for this period below.');
      }
      g = el(c, 'div', 'dc-fgrid');
      for (const [k, label, unit] of MILES_INPUTS) numField(g, label, unit, s.actualMiles, k, stampWindow(s.actualMiles, k, st));
      if (st.actualStale) staleNote(c, st.actualStale, 'These Miles were');
      fnote(c, 'If you type a HealthyFood or HealthyCare total, it is split between the bank\'s part and Vitality Health\'s part using the published percentages.');
      rateInput(g, 'mileValue');
      el(c, 'p', 'dc-grp', 'Vitality Travel receipts');
      fnote(c, 'Each flight receipt (eReceipt) shows "Total base rate" and "Total Discovery discount". Add them up for all the flights booked in this period.');
      s.travel = s.travel || {};
      g = el(c, 'div', 'dc-fgrid');
      numField(g, 'Total Discovery discount', 'R', s.travel, 'discount', stampWindow(s.travel, 'discount', st));
      numField(g, 'Total base rate (full fares)', 'R', s.travel, 'baseFare', stampWindow(s.travel, 'baseFare', st));
      if (s.travel.period && s.travel.period !== `${st.window.from}..${st.window.to}`) {
        staleNote(c, s.travel.period, 'These totals were');
        fnote(c, 'Until you do, their discount percentages are used on this period\'s Vitality Travel payments.');
      }
      el(c, 'p', 'dc-grp', 'Other banks');
      for (const a of st.alternatives) {
        const box = el(c, 'div', 'dc-alt');
        el(box, 'p', 'dc-alt-name', a.name);
        const ag = el(box, 'div', 'dc-fgrid');
        altInput(ag, a, 'fee', 'Monthly fee (R)');
        altInput(ag, a, 'backPct', 'Rewards on card spend (%)');
        altInput(ag, a, 'capMonthly', 'Most rewards a month (R, 0 = no limit)');
        a.partners.forEach((p, i) => altInput(ag, a, 'partner' + i, `${p.label}: cash back (%), up to ${money(p.capMonthly)} a month`));
        if (a.source) fnote(box, a.source.replace(/\btier rates\b/g, 'rates for each level'));
      }
      el(c, 'p', 'dc-grp', 'The cheaper Discovery account');
      g = el(c, 'div', 'dc-fgrid');
      rateInput(g, 'ccFee');
      rateInput(g, 'paytFee');
    },
    health(c, view, o) {
      const s = plugin.settings;
      s.bill = s.bill || {};
      const g = el(c, 'div', 'dc-fgrid');
      if (!o.onInputsPage) statusSelect(g, 'health', 'Your health score (Vitality Health status)', 'For reference: HealthyFood and flight discounts depend on the yearly Vitality Age assessment (an online health quiz) and Health Check, not on this status.');
      numField(g, 'Medical aid premium', 'R/month', s.bill, 'medical', null, 'From your Discovery Health contribution table. The rest of the debit order is shown as Vitality and other.');
      rateInput(g, 'gymDiscountPct');
      rateInput(g, 'activeRewardsWithoutBank');
      el(c, 'p', 'dc-grp', 'Other medical aids');
      s.members = s.members || {};
      if (!o.onInputsPage) {
        const mg = el(c, 'div', 'dc-fgrid');
        membersFields(mg);
      }
      quoteInputs(c, 'health', HEALTH_PLANS, p => p.scheme + ' ' + p.plan, () => null);
      s.health = s.health || {};
      el(c, 'p', 'dc-grp', 'What the medical aid must cover');
      if (!o.onInputsPage) planSelect(c);
      const ng = el(c, 'div', 'dc-fgrid');
      const ticked = Array.isArray(s.health.needs) ? s.health.needs : NEEDS.map(n => n.id);
      /* toggle buttons, not checkboxes: a whole row to tap on a phone */
      for (const n of NEEDS) {
        const on = ticked.includes(n.id);
        const b = button(ng, 'dc-need-tog', null, async () => {
          const now = Array.isArray(s.health.needs) ? s.health.needs.slice() : NEEDS.map(x => x.id);
          s.health.needs = on ? now.filter(x => x !== n.id) : Array.from(new Set(now.concat(n.id)));
          await save();
        });
        b.setAttribute('aria-pressed', String(on));
        el(b, 'span', 'dc-need-mark', on ? '✓' : '');
        const t = el(b, 'span', 'dc-need-t');
        el(t, 'span', 'dc-fld-l', n.label);
        el(t, 'span', 'dc-fld-h', n.hint);
      }
      el(c, 'p', 'dc-grp', 'Is your hospital on each plan\'s list?');
      fnote(c, 'Check each plan\'s list of hospitals for planned operations. At a hospital not on the list, most plans pay less or make you pay part yourself.');
      s.health.cover = s.health.cover || {};
      const hg = el(c, 'div', 'dc-fgrid');
      for (const p of HEALTH_PLANS) {
        const { f, hint } = field(hg, p.scheme + ' ' + p.plan);
        const sel = el(f, 'select', 'dc-inp dropdown');
        for (const [v, label] of [['unknown', 'Not sure'], ['yes', 'On the list'], ['limited', 'Covered, but you pay part'], ['no', 'Not on the list']]) { const o = el(sel, 'option', null, label); o.value = v; }
        const cur = (s.health.cover[p.id] || {}).hospital;
        sel.value = GRADES.includes(cur) ? cur : 'unknown';
        sel.addEventListener('change', async () => {
          s.health.cover[p.id] = { ...(s.health.cover[p.id] || {}), hospital: sel.value };
          await save();
        });
        if (p.coverNote && p.coverNote.hospital) hint(p.coverNote.hospital);
      }
    },
    gap(c, view, o) {
      const s = plugin.settings;
      s.bill = s.bill || {};
      const g = el(c, 'div', 'dc-fgrid');
      numField(g, 'Gap cover, if it is in the Discovery Health debit order', 'R/month', s.bill, 'gap', null, 'Leave blank if gap cover has its own debit order.');
      if (!o || !o.onInputsPage) {
        s.members = s.members || {};
        ageField(g, s.members, 'oldestAge', 'Oldest person on your gap cover', 'Other providers charge more from 45. Their prices shown are for under 45s.');
      }
      el(c, 'p', 'dc-grp', 'Other gap cover');
      quoteInputs(c, 'gap', GAP_PLANS, p => p.provider + ' ' + p.plan, p => p.monthly);
    },
    insure(c, { st }, o) {
      const g = el(c, 'div', 'dc-fgrid');
      if (!o.onInputsPage) statusSelect(g, 'drive', 'Your car score (Vitality Drive status)');
      rateInput(g, 'driveFunderAccount');
      rateInput(g, 'fuelDrivePct');
      rateInput(g, 'fuelCap');
      numField(g, 'Vitality Drive rewards this period, if you know them', 'R', plugin.settings.actualMiles, 'fuelDriveCash', stampWindow(plugin.settings.actualMiles, 'fuelDriveCash', st), 'From the Insure app: cash paid or Insure Funder Account deposits. Replaces the estimate.');
      if (st.actualStale && plugin.settings.actualMiles.fuelDriveCash !== undefined) staleNote(c, st.actualStale, 'The Drive rewards were');
      el(c, 'p', 'dc-grp', 'Quotes from other insurers');
      fnote(c, 'For the same cars, drivers and cover. Most give a quote online in a few minutes.');
      quoteInputs(c, 'insure', INSURERS, a => a.name, () => null);
      const s = plugin.settings;
      s.home = s.home || {};
      el(c, 'p', 'dc-grp', 'Home contents');
      const hg = el(c, 'div', 'dc-fgrid');
      numField(hg, 'What you pay for contents insurance', 'R/month', s.home, 'monthly', null, 'Type 0 if you have no contents cover.');
      numField(hg, 'Value of your contents', 'R', s.home, 'contents', null, 'What it would cost to replace everything new: furniture, clothes, appliances, electronics.');
      const contents = Number(s.home.contents) > 0 ? Number(s.home.contents) : null;
      quoteInputs(c, 'home', HOME_INSURERS, a => a.name, a => (a.per100k && contents ? (a.per100k * contents) / 100000 : null));
    },
    life(c) {
      const s = plugin.settings;
      s.life = s.life || {};
      const g = el(c, 'div', 'dc-fgrid');
      numField(g, 'Your share of the life cover cost', 'R/month', s.life, 'monthly', null, 'If it comes off your salary, it is not on your bank statements.');
      numField(g, 'Cover', 'R', s.life, 'cover');
      numField(g, 'Full cost, employer and you together', 'R/month', s.life, 'total', null, 'From the cost summary on your benefit statement. Leave blank if you pay all of it.');
      numField(g, 'Your age', 'years', s.life, 'age', null, 'Used to price life cover alone on a policy of your own.');
      numField(g, 'Group Risk PayBack received', 'R/year', s.life, 'payback', null, 'If your employer\'s scheme pays it: find it in the Discovery app under Group Risk.');
      el(c, 'p', 'dc-grp', 'Quotes for a policy of your own');
      fnote(c, 'For the same life, severe illness and income cover, all together.');
      quoteInputs(c, 'life', LIFE_OFFERS, o => o.name, o => o.monthly);
    },
  };

  /* An Inputs card: a product's (or the page's) mark, heading and figure,
     with a Notes toggle for the hints under the fields. */
  function inputCard(panel, title, p, figureV, key) {
    const sec = el(panel, 'section', 'dc-card dc-ch dc-notes-host' + (p ? ' dc-p-' + p : ''));
    const head = el(sec, 'div', 'dc-card-head');
    if (p) productLogo(el(head, 'span', 'dc-tile'), p);
    else icon(el(head, 'span', 'dc-tile is-plain'), 'sliders-horizontal');
    el(head, 'h2', 'dc-card-title', title);
    if (figureV !== null && figureV !== undefined) {
      const hf = el(head, 'span', 'dc-head-fig-wrap');
      amt(hf, figureV, { neutral: true, cls: 'dc-head-fig' });
      el(hf, 'span', 'dc-per', ` you pay ${perLabel()}`);
    }
    notesToggle(head, sec, key);
    return el(sec, 'div', 'dc-ch-body');
  }

  // ── Latest ───────────────────────────────────────────────────────────
  /* today as 'YYYY-MM-DD' on this device's calendar */
  const todayYmd = () => { const d = now(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function renderLatestTab(panel, view) {
    const s = plugin.settings;
    const house = householdOf({ eff: { ...view.eff, people: s.people }, products: view.products, vitality: view.vitality });
    const o = offers || { folder: s.offersFolder || '', offers: [], inbox: null, example: !!s.sample };
    renderLatest(panel, {
      latest: buildLatest(o.offers || [], house, todayYmd()),
      folder: o.folder, inbox: o.inbox, example: !!o.example,
      people: house.length - 1,
      openNote: path => plugin.openNote && plugin.openNote(path),
      /* the note is written, and the card moves at once: the metadata cache
         has the new frontmatter only a moment later (its 'changed' event
         then refreshes from the note itself) */
      setState: async (path, state) => {
        if (plugin.setOfferState) await plugin.setOfferState(path, state);
        if (offers && offers.offers) offers = { ...offers, offers: offers.offers.map(x => (x.path === path ? { ...x, state } : x)) };
        render();
      },
      onSetup: () => { open.add('notes.latest'); show('inputs'); },
    });
  }

  /* The offers folder and the others at home (settings.people), for the
     Latest tab. */
  function renderOffersInputs(panel) {
    const s = plugin.settings;
    const body = inputCard(panel, 'Latest offers', null, null, 'notes.latest');
    const g = el(body, 'div', 'dc-fgrid');
    const { f: ff, hint: fh } = field(g, 'Offers folder');
    const fin = el(ff, 'input', 'dc-inp');
    fin.type = 'text'; fin.autocomplete = 'off'; fin.spellcheck = false;
    fin.value = s.offersFolder || '';
    fin.placeholder = 'Discovery offers';
    fh('One note per offer. Emails and PDFs to be read go in its Inbox folder.');
    fin.addEventListener('change', async () => { s.offersFolder = fin.value.trim().replace(/^\/+|\/+$/g, ''); await save(); await refresh(); });
    el(body, 'h3', 'dc-h3', 'Others at home');
    fnote(body, 'Each offer says who can use it. You are checked from your answers above; each person here by their own bank account and whether they are on the medical aid. Cars, home and life cover count as the household\'s.');
    const people = Array.isArray(s.people) ? s.people : (s.people = []);
    const BANKS = [['transaction', 'Transaction account'], ['suite', 'Suite (account and credit card)'], ['card', 'Credit card account'], ['savings', 'Savings only'], ['none', 'No Discovery Bank account'], ['', 'Not sure']];
    people.forEach((p, i) => {
      const row = el(body, 'div', 'dc-fgrid dc-of-person');
      const { f: nf } = field(row, 'Name');
      const nin = el(nf, 'input', 'dc-inp');
      nin.type = 'text'; nin.autocomplete = 'off'; nin.value = p.name || '';
      nin.addEventListener('change', async () => { p.name = nin.value.trim(); await save(); });
      const { f: bf } = field(row, 'Discovery Bank');
      const bsel = el(bf, 'select', 'dc-inp dropdown');
      for (const [v, l] of BANKS) { const op = el(bsel, 'option', null, l); op.value = v; }
      bsel.value = p.bank || '';
      bsel.addEventListener('change', async () => { p.bank = bsel.value; await save(); });
      const { f: af } = field(row, 'On the medical aid');
      const asel = el(af, 'select', 'dc-inp dropdown');
      for (const [v, l] of [['yes', 'Yes'], ['no', 'No'], ['', 'Not sure']]) { const op = el(asel, 'option', null, l); op.value = v; }
      asel.value = p.aid === true ? 'yes' : p.aid === false ? 'no' : '';
      asel.addEventListener('change', async () => { p.aid = asel.value === 'yes' ? true : asel.value === 'no' ? false : null; await save(); });
      button(row, 'dc-link dc-of-remove', 'Remove ' + (p.name || 'this person'), async () => { people.splice(i, 1); await save(); }, 'trash-2');
    });
    button(body, 'dc-btn dc-of-addp', 'Add someone', async () => { people.push({ name: '', bank: '', aid: null }); await save(); }, 'user-plus');
  }

  function renderInputs(panel, view) {
    noteStrip(panel, view.issues, 'dc-status-issues', 'warn', 'statusissues.more', 'More about these statuses');
    noteStrip(panel, view.folderNote, 'dc-folder-note', 'info', 'foldernote.more', 'More about the budget folder');
    csvNotesStrip(panel);
    if (typed()) renderTyped(panel, view);
    renderSetup(panel, view);
    renderOffersInputs(panel);
    const gb = inputCard(panel, 'For the whole page', null, null, 'notes.page');
    const g = el(gb, 'div', 'dc-fgrid');
    const s = plugin.settings;
    /* typed numbers are one average month: there are no months to choose */
    if (!typed()) {
      const { f: mf, hint } = field(g, 'Months to look back');
      const msel = el(mf, 'select', 'dc-inp dropdown');
      /* three months is always "Not enough data": not offered (one already saved stays visible) */
      const lengths = [6, 12, 24];
      if (!lengths.includes(s.months)) lengths.unshift(s.months);
      for (const n of lengths) { const o = el(msel, 'option', null, `${n} months`); o.value = String(n); }
      msel.value = String(s.months);
      msel.addEventListener('change', async () => { s.months = Number(msel.value); await save(); });
      hint(`${monthLabel(view.m.from)} – ${monthLabel(view.m.to)}`);
    }
    const { f: cf } = field(g, 'Compare with');
    const csel = el(cf, 'select', 'dc-inp dropdown');
    for (const a of view.st.alternatives) { const o = el(csel, 'option', null, a.name); o.value = a.id; }
    csel.value = view.st.chosen ? view.st.chosen.id : '';
    csel.addEventListener('change', async () => { s.compareWith = csel.value; await save(); });
    /* the colours: a palette shows at once, before the save */
    const { f: pf, hint: phint } = field(g, 'Colours');
    const psel = el(pf, 'select', 'dc-inp dropdown');
    for (const p of PALETTES) { const o = el(psel, 'option', null, p.name); o.value = p.id; }
    psel.value = paletteOf(s.palette);
    const palHint = phint((PALETTES.find(p => p.id === psel.value) || PALETTES[0]).blurb);
    psel.addEventListener('change', async () => {
      s.palette = paletteOf(psel.value);
      applyPalette(wrap, s.palette);
      palHint.textContent = (PALETTES.find(p => p.id === s.palette) || PALETTES[0]).blurb;
      await save();
    });
    for (const p of view.pr.products) {
      const body = inputCard(panel, p.name, p.id, p.paid, 'notes.in.' + p.id);
      INPUTS[p.id](body, view, { onInputsPage: true });
    }
  }

  /* Your typed numbers (src/manual.js): every answer the ticked products
     need, to change in place, and the ways to go through the questions
     again or read a Budget-plugin budget instead. */
  function renderTyped(panel) {
    const s = plugin.settings;
    s.manual = { ...s.manual };
    const store = s.manual;
    const body = inputCard(panel, 'Your typed numbers', null, null, 'notes.typed');
    body.parentNode.classList.add('dc-typed');
    fnote(body, 'A normal month, as you typed it. A blank is not counted. The figures stay in this plugin\'s settings.');
    const onSet = () => applyManual(s);
    for (const q of manualQuestions(s)) {
      const g = el(body, 'div', 'dc-fgrid');
      if (q.id === 'fees') {
        const pub = publishedFees(s, now());
        const { f, hint: fh } = field(g, 'Discovery Bank fees');
        const sel = el(f, 'select', 'dc-inp dropdown');
        for (const [v, text] of [['published', 'The published fee for my package'], ['typed', 'What I typed']]) { const o = el(sel, 'option', null, text); o.value = v; }
        sel.value = store.feesHow === 'typed' ? 'typed' : 'published';
        sel.addEventListener('change', async () => { store.feesHow = sel.value; await save(); });
        fh(`${money(pub.total)} a month for the ${pub.label}${pub.vitalityMoney ? ', Vitality Money included' : ''}.`);
        if (store.feesHow === 'typed') numField(g, 'Fees you pay', 'R/month', store, 'fees', onSet);
        continue;
      }
      for (const f of q.fields) numField(g, f.label, q.per === 'year' ? 'R/year' : 'R/month', store, f.key, onSet, q.fields.length === 1 ? q.where : '');
      if (q.fields.length > 1) fnote(body, q.where);
      if (q.id === 'gap') {
        const { f, hint: gh } = field(g, 'Part of the Discovery Health debit order?');
        const sel = el(f, 'select', 'dc-inp dropdown');
        for (const [v, text] of [['no', 'No, it has its own'], ['yes', 'Yes']]) { const o = el(sel, 'option', null, text); o.value = v; }
        sel.value = store.gapInHealth ? 'yes' : 'no';
        sel.addEventListener('change', async () => { store.gapInHealth = sel.value === 'yes'; applyManual(s); await save(); });
        gh('Then it is counted inside the Health debit order, not twice.');
      }
    }
    const again = el(body, 'div', 'dc-setup-again');
    button(again, 'dc-btn', 'Go through the questions again', async () => { s.manual = { ...s.manual, done: false }; await plugin.saveSettings(); render(); });
    el(again, 'span', 'dc-fld-h', 'One question at a time, with your answers filled in.');
    if (budget && budget.budgetFound !== null && budget.budgetFound !== undefined) {
      const use = el(body, 'div', 'dc-setup-again');
      button(use, 'dc-btn', 'Read my budget instead', () => plugin.setManual(false));
      el(use, 'span', 'dc-fld-h', `Your Budget-plugin budget in ${budget.budgetFound ? '"' + budget.budgetFound + '"' : 'this vault'}. Your typed numbers are kept.`);
    }
  }

  /* A question with a few answers, as real radios in a fieldset (the
     legend is the question). onPick(value) runs when one is chosen. */
  let radioSeq = 0;
  function radios(parent, legend, options, value, onPick, cls) {
    const box = el(parent, 'fieldset', 'dc-radios' + (cls ? ' ' + cls : ''));
    el(box, 'legend', 'dc-fld-l', legend);
    const list = el(box, 'div', 'dc-radios-opts');
    const name = 'dc-radio-' + (++radioSeq);
    for (const o of options) {
      const lab = el(list, 'label', 'dc-radio' + (o.value === value ? ' is-on' : ''));
      const inp = el(lab, 'input', 'dc-radio-in');
      inp.type = 'radio';
      inp.name = name;
      inp.value = o.value;
      inp.checked = o.value === value;
      el(lab, 'span', 'dc-radio-l', o.label);
      inp.addEventListener('change', () => { if (inp.checked) onPick(o.value); });
    }
    return box;
  }

  /* Your Discovery setup: the answers to the first-run questions, one place
     to change any of them. */
  function renderSetup(panel, view) {
    const s = plugin.settings;
    const { detected, banking, products, vitality, st, eff } = view;
    const body = inputCard(panel, 'Your Discovery setup', null, null, 'notes.setup');
    /* what Discovery sets some rewards by; unanswered counts the lower figure */
    const cond = s.conditions || {};
    const setCond = async (k, v) => { s.conditions = { ...s.conditions, [k]: v }; await save(); };
    body.parentNode.classList.add('dc-setup');
    fnote(body, typed() ? 'What you have decides which tabs show and which benefits count.' : 'What you have decides which tabs show and which benefits count. The note under each product says what your statements show.');

    const list = el(body, 'div', 'dc-setup-prods');
    for (const id of PRODUCT_IDS) {
      const { row } = checkRow(list, 'dc-setup-prod dc-p-' + id, products[id], async on => { s.products = { ...s.products, [id]: on }; await save(); });
      const t = el(row, 'span', 'dc-setup-prod-t');
      el(t, 'span', 'dc-fld-l', PRODUCT_NAMES[id]);
      if (!typed() && (detected[id] || {}).why) el(t, 'span', 'dc-fld-h', detected[id].why);
    }

    const yesNo = (g, key, label, hint) => {
      const { f, hint: h } = field(g, label);
      const sel = el(f, 'select', 'dc-inp dropdown');
      for (const [v, text] of [['yes', 'Yes'], ['no', 'No']]) { const o = el(sel, 'option', null, text); o.value = v; }
      sel.value = vitality[key] ? 'yes' : 'no';
      sel.addEventListener('change', async () => { s.vitality = { ...s.vitality, [key]: sel.value === 'yes' }; await save(); });
      if (hint) h(hint);
    };

    if (products.bank) {
      el(body, 'p', 'dc-grp', 'Discovery Bank');
      const g = el(body, 'div', 'dc-fgrid');
      const kind = eff.bankKind || 'suite';
      const { f: kf, hint: kh } = field(g, 'Which Discovery Bank package?');
      const ksel = el(kf, 'select', 'dc-inp dropdown');
      for (const k of Object.keys(KIND_LABELS)) { const o = el(ksel, 'option', null, KIND_LABELS[k]); o.value = k; }
      ksel.value = kind;
      ksel.addEventListener('change', async () => { s.bankKind = ksel.value; await save(); });
      if (!typed()) kh((banking.why || '') + (s.bankKind ? '' : banking.kind ? ' Read from your account notes. Choose one to confirm it.' : ' You have not said which one yet, so it is counted as the all-in-one package.'));
      if (kind !== 'savings') {
        const tiers = kind === 'card' ? SUITES.filter(t => t.creditCard) : SUITES;
        const { f: tf } = field(g, kind === 'card' ? 'Which package is your credit card?' : 'Which Suite?');
        const tsel = el(tf, 'select', 'dc-inp dropdown');
        for (const t of tiers) { const o = el(tsel, 'option', null, kind === 'card' ? t.creditCard.label : t.label); o.value = t.id; }
        tsel.value = tiers.some(t => t.id === eff.suite) ? eff.suite : tiers[0].id;
        tsel.addEventListener('change', async () => { s.suite = tsel.value; s.suiteAnswered = true; await save(); });
      }
      if (kind === 'transaction') {
        const { f: ff, hint: fh } = field(g, 'Fee option');
        const fsel = el(ff, 'select', 'dc-inp dropdown');
        for (const [v, text] of [['bundled', 'Bundled fees'], ['payt', 'Pay as you transact']]) { const o = el(fsel, 'option', null, text); o.value = v; }
        fsel.value = s.bankFees === 'payt' ? 'payt' : 'bundled';
        fsel.addEventListener('change', async () => { s.bankFees = fsel.value; await save(); });
        fh('Bundled fees give you a set number of payments for a monthly fee. Pay as you transact charges for each payment.');
      }
      yesNo(g, 'money', 'Vitality Money', typed() ? '' : banking.vitalityMoney ? 'Vitality Money premiums show in your statements.' : 'No Vitality Money premium shows in your statements.');
      if (vitality.money) statusSelect(g, 'money', 'Your bank score (Vitality Money status)');
      if (st.mileSource === 'statement') {
        const { f, hint: mh } = field(body, 'How you spend your Miles');
        el(f, 'span', 'dc-card-line', 'Read from your Miles statement.');
        mh('Your Miles statement shows what your Miles bought, so there is nothing to choose.');
      } else {
        radios(body, 'How do you spend your Miles?', MILES_USE, s.milesUse || '', async v => { s.milesUse = v; await save(); }, 'dc-miles-use');
      }
    }
    if (products.health) {
      el(body, 'p', 'dc-grp', 'Discovery Health');
      const g = el(body, 'div', 'dc-fgrid');
      yesNo(g, 'health', 'Vitality Health');
      if (vitality.health) statusSelect(g, 'health', 'Your health score (Vitality Health status)');
      planSelect(g);
      membersFields(g);
      if (vitality.health) {
        radios(body, 'Have you done your Vitality Age and a Vitality Health Check in the last 12 months?', CHECKS, cond.checks || '', v => setCond('checks', v));
        radios(body, 'At Virgin Active or Planet Fitness 36 times a year or more?', YES_NO, cond.gym36 === true ? 'yes' : cond.gym36 === false ? 'no' : '', v => setCond('gym36', v === 'yes'));
      }
    }
    if (products.gap) {
      el(body, 'p', 'dc-grp', 'Gap cover');
      s.members = s.members || {};
      const g = el(body, 'div', 'dc-fgrid');
      ageField(g, s.members, 'oldestAge', 'Oldest person on your gap cover', 'Other providers charge more from 45. Their prices shown are for under 45s. Leave blank if you are not sure.');
    }
    if (products.insure) {
      el(body, 'p', 'dc-grp', 'Discovery Insure');
      const g = el(body, 'div', 'dc-fgrid');
      yesNo(g, 'drive', 'Vitality Drive');
      if (vitality.drive) statusSelect(g, 'drive', 'Your car score (Vitality Drive status)');
      radios(body, 'Which Discovery Insure plan are you on?', INSURE_PLANS, cond.insurePlan || '', v => setCond('insurePlan', v));
      radios(body, 'Does Discovery Insure also cover your home?', HOME_COVER, cond.homeCover || '', v => setCond('homeCover', v));
    }
    /* the example is already answered */
    if (!s.sample) {
      const again = el(body, 'div', 'dc-setup-again');
      button(again, 'dc-btn', 'Ask me the questions again', async () => { s.onboarded = false; await plugin.saveSettings(); render(); });
      el(again, 'span', 'dc-fld-h', 'Goes through the first-run questions again, with your answers filled in.');
    }
  }

  function renderBenefitsTab(panel, view) {
    /* every way to get more, first; below it, which benefits count */
    renderLevers(panel, { ...pageCtx(), levers: view.levers(), heading: LEVERS_HEADING });
    renderBenefits(panel, { s: view.s, st: view.st, save, rerender: render, period: period(), milesUse: MILES_USE });
  }

  function renderFoot(panel, { m, st }) {
    const f = el(panel, 'footer', 'dc-foot');
    const line = el(f, 'div', 'dc-foot-line');
    el(line, 'span', null, NOTICE_LINE);
    const mb = moreIn(line, 'foot.more', 'About these figures', f);
    for (const t of noticeMore(marketAge(now()).asOf)) el(mb, 'p', null, t);
    el(mb, 'p', null, 'Some figures are estimates; each product tab shows the rate behind them. Discovery changes its rates every year.');
    const excl = Object.entries(m.excludedFromSpend).filter(([, v]) => Math.abs(v) >= 1);
    if (excl.length && tab() === 'bank') {
      const scale = 12 / st.window.months;
      el(mb, 'p', null, `Left out of card spend, ${perLabel()}: ` +
        excl.map(([k, v]) => `${k} ${money(per(Math.abs(v * scale)))}`).join(' · ') + '.');
    }
  }

  return {
    refresh, render,
    /* the summary note's text for the page as drawn, or null (main.js command) */
    summary: summaryText,
    destroy() { if (typeof stopWelcome === 'function') stopWelcome(); if (typeof cancelRefocus === 'function') cancelRefocus(); if (flow) flow.destroy(); if (ro) ro.disconnect(); if (tabSaveTimer) { clearTimeout(tabSaveTimer); plugin.saveSettings(); } clear(root); },
  };
}

module.exports = { mountBottomLine };
