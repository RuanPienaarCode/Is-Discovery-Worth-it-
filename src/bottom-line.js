'use strict';
/* The page, one tab at a time behind a switcher that is always in view:
   Overview, Latest, Compare, Benefits, Flows, a tab for each Discovery
   product the person has (Bank, Health, Gap cover, Insure, Life) and
   Inputs. Until the first-run questions are answered (settings.onboarded)
   the page shows them instead. Each product tab is one bordered section in
   its own colour — figures, then transactions, then the inputs that change
   it — and every input also lives on the Inputs tab.

   This module is the page's controller: what it reads, what it works out
   and what each action does. React and Chakra UI v3 draw it (src/ui/App.jsx
   and the screens beside it); the controller tells the screen to draw again
   with emit(), and the screen subscribes with useSyncExternalStore
   (src/ui/mount.jsx). Every input saves to settings and redraws from the
   cached measurement; the vault is read once per refresh. Light or dark
   follows Obsidian's theme; the layout follows the pane's width, not the
   window's. */

const { measure, trailingWindow } = require('./measure');
const { summariseMiles } = require('./miles');
const { buildStatement } = require('./model');
const { buildProducts } = require('./products');
const { buildVerdicts } = require('./verdict');
const { detectProducts, detectBanking, resolveProducts, resolveVitality } = require('./detect');
const { marketAge } = require('./market');
const { manualWords } = require('./manual');
const { buildSwitch, buildRivals } = require('./switch');
const { compareHealth, compareGap, compareInsure, compareLife, compareHome } = require('./compare');
const { rate } = require('./rates');
const rates = require('./rates');
const { computeLevers } = require('./levers');
const { buildTrend } = require('./trend');
const { summaryMarkdown } = require('./summary-note');
const { money } = require('./format');
const W = require('./page-words');
const { mountApp } = require('./ui/mount');

/* the layout's widths (the pane's own, not the window's) */
const MEDIUM = 1040, NARROW = 760, PHONE = 520;

/* when more than one folder looks like a budget, say which one is read */
function folderNote(b) {
  if (!b || b.folder === null || !b.candidates || b.candidates.length < 2) return '';
  return `Reading the budget in ${b.folder ? '"' + b.folder + '"' : 'the vault root'}. Other folders look like budgets too; set the one to use in this plugin's settings.`;
}

function mountBottomLine(root, ctx) {
  const plugin = ctx.plugin;
  const now = ctx.now || (() => new Date());
  const listeners = new Set();
  let version = 0;
  let after = [];

  const c = {
    plugin, now, root,
    budget: null,
    /* the offer notes for the Latest tab ({ folder, offers, inbox, example }),
       read with the budget on each refresh */
    offers: null,
    /* what is open (a More, a line, a list), kept across redraws */
    open: new Set(),
    /* the phone's side menu */
    menuOpen: false,
    welcomed: false,
    /* the tab drawn last: arriving on a page plays its entrance */
    lastTab: null,
    entering: false,
    /* what the screen draws: 'blank' (nothing read yet), 'welcome',
       'manual', 'onboarding', 'empty' or 'page' */
    mode: 'blank',
    /* the page being drawn (the lines, notes and inputs read it) */
    cur: null,
    currentTabs: W.tabsFor(null),
    currentProducts: [],
    /* the first-run questions' and typed-number questions' inputs: fixed
       while they show, so a refresh does not restart them */
    onb: null,
    manual: null,
    width: { medium: false, narrow: false, phone: false, touch: false, menuReady: false },
    dark: readDark(),
    /* the page's wrapper (.dc-page), from the screen */
    wrap: null,
  };

  function readDark() { return typeof document !== 'undefined' && !!document.body && document.body.classList.contains('theme-dark'); }

  /* ---- the screen subscribes here --------------------------------------- */
  c.subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
  c.snapshot = () => version;
  function emit() { version++; for (const fn of Array.from(listeners)) fn(); }
  /* run once the screen has drawn the current state (focus, scroll) */
  c.after = fn => { after.push(fn); };
  c.drained = () => { const list = after; after = []; for (const fn of list) { try { fn(); } catch (e) { /* a node that went away */ } } };

  /* what is worked out once per refresh */
  let detectedCache = null;
  const detection = () => {
    if (!detectedCache) detectedCache = { detected: detectProducts(c.budget), banking: detectBanking(c.budget) };
    return detectedCache;
  };

  /* What costs more than a render: the levers (the statement built again
     once per lever) and the trend (every quarter measured). Worked out only
     when a page or the summary note asks, and kept on the budget object
     until the budget is read again or an answer that changes them does. */
  const settingsKey = s => JSON.stringify(s, (k, v) => (k === 'tab' || k === 'period' || k === 'welcome' || k === 'palette' || k === 'realSettings' || k === 'people' || k === 'offersFolder' ? undefined : v)) + '|' + now().toDateString();
  const memo = (name, make) => {
    const key = settingsKey(plugin.settings);
    const box = c.budget.memo || (c.budget.memo = {});
    if (!box[name] || box[name].key !== key) box[name] = { key, value: make() };
    return box[name].value;
  };

  /* ---- helpers the screens read ---------------------------------------- */
  c.typed = () => !!c.budget && !!c.budget.manual;
  c.period = () => (plugin.settings.period === 'monthly' ? 'monthly' : 'annual');
  c.per = n => (c.period() === 'monthly' ? n / 12 : n);
  c.perLabel = () => (c.period() === 'monthly' ? 'a month' : 'a year');
  /* a positive amount for prose: the words say which way it goes */
  c.R = n => money(c.per(Math.abs(n)));
  c.money = money;
  /* a saved tab that is now hidden (a product you no longer have) falls back */
  c.tab = () => (c.currentTabs.some(t => t.id === plugin.settings.tab) ? plugin.settings.tab : 'overview');
  c.isOpen = k => c.open.has(k);
  c.toggle = k => { if (c.open.has(k)) c.open.delete(k); else c.open.add(k); emit(); };
  c.parentProduct = id => c.currentProducts.find(p => p.id === id);
  /* The published figure for this person's own tier, bank product and fee
     option, ignoring anything they typed. */
  c.defaultRate = key => {
    const s = c.cur ? c.cur.eff : plugin.settings;
    /* as published today: the bank's fees and bands change on 1 Jan 2027 */
    return rate({ rates: {}, suite: s.suite, bankKind: s.bankKind, bankFees: s.bankFees }, key, s.status, { when: now() });
  };
  /* What every leaf screen (src/ui/Levers.jsx, Trend.jsx, Benefits.jsx) is handed. */
  c.pageCtx = () => ({ s: plugin.settings, period: c.period(), money, per: c.per, save: c.save, rerender: c.render, now: now() });
  /* the page scrolls inside .dc-main; the rail (or the phone's bar) stays */
  c.scroller = () => (c.wrap && c.wrap.querySelector('.dc-main')) || c.wrap;

  /* ---- reading and saving ---------------------------------------------- */
  async function refresh() {
    c.budget = await plugin.readBudget();
    c.offers = typeof plugin.readOffers === 'function' ? await plugin.readOffers() : null;
    detectedCache = null;
    render();
  }
  c.refresh = refresh;
  /* typed numbers: the months are made from the answers, so an answer that
     changed means reading them again (quick: nothing is read from disk but
     the Miles CSVs, which load.js keeps) */
  c.save = async () => {
    await plugin.saveSettings();
    if (c.typed()) { c.budget = await plugin.readBudget(); detectedCache = null; }
    render();
  };
  c.setOffers = o => { c.offers = o; };
  c.setExample = on => plugin.setExample(on, now());

  /* ---- the phone's side menu -------------------------------------------
     The rail's pages slide in from the left over a dimmed backdrop. Open:
     focus goes to the open page's button and Tab stays inside; Escape, the
     backdrop or the close button shut it and focus goes back to the menu
     button. */
  c.setMenu = (on, restore) => {
    c.menuOpen = on;
    emit();
    c.after(() => {
      const w = c.wrap;
      if (!w) return;
      const t = w.querySelector('.dc-nav-menu');
      if (on) {
        const b = w.querySelector('.dc-nav .dc-tab[aria-selected="true"]') || w.querySelector('.dc-nav .dc-tab');
        if (b) b.focus();
      } else if (restore !== false && t) t.focus();
    });
  };
  const onKey = e => {
    if (!c.menuOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      c.setMenu(false);
      return;
    }
    if (e.key !== 'Tab') return;
    const drawer = c.wrap && c.wrap.querySelector('.dc-nav-drawer');
    if (!drawer) return;
    const items = Array.prototype.filter.call(drawer.querySelectorAll('button'), b => b.offsetWidth > 0);
    if (!items.length) return;
    const at = items.indexOf(document.activeElement);
    const last = items.length - 1;
    if (e.shiftKey ? at <= 0 : at === last || at < 0) {
      e.preventDefault();
      items[e.shiftKey ? last : 0].focus();
    }
  };
  root.addEventListener('keydown', onKey);

  let tabSaveTimer = null;
  c.show = id => {
    const nav = c.wrap && c.wrap.querySelector('.dc-nav');
    const fromNav = !!nav && nav.contains(document.activeElement);
    plugin.settings.tab = id;
    c.menuOpen = false;
    render();
    c.after(() => {
      const sc = c.scroller();
      if (sc) sc.scrollTop = 0;
      if (fromNav && c.wrap) {
        const n = c.width.narrow ? c.wrap.querySelector('.dc-nav-menu') : c.wrap.querySelector('#dc-tab-' + id);
        if (n) n.focus();
      }
    });
    /* remembering the tab is not worth a data.json write per click */
    clearTimeout(tabSaveTimer);
    tabSaveTimer = setTimeout(() => { tabSaveTimer = null; plugin.saveSettings(); }, 1500);
  };
  /* arrow keys in the tab list: the next page, keeping the menu open */
  c.stepTab = (i, key) => {
    const TABS = c.currentTabs;
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[key];
    const jump = { Home: 0, End: TABS.length - 1 }[key];
    if (!step && jump === undefined) return false;
    const next = TABS[jump !== undefined ? jump : (i + step + TABS.length) % TABS.length].id;
    const wasOpen = c.menuOpen;
    c.show(next);
    if (wasOpen) c.setMenu(true);
    c.after(() => { const n = c.wrap && c.wrap.querySelector('#dc-tab-' + next); if (n) n.focus(); });
    return true;
  };

  /* ---- the welcome ------------------------------------------------------ */
  c.enterFromWelcome = () => { c.welcomed = true; render(); };
  c.skipWelcome = async () => { plugin.settings.welcome = false; c.welcomed = true; render(); await plugin.saveSettings(); };

  /* ---- the width --------------------------------------------------------
     The layout follows the pane's own width (a sidebar or a phone), not the
     window's — container queries need iOS 16, the floor here is iOS 15.
     Under 760px the rail becomes a top bar and a side menu; menuReady turns
     the menu's slide on a frame after that, so it never animates in from a
     resize. */
  let readyFrame = 0;
  c.applyWidth = () => {
    const el = c.wrap || root;
    const w = el.clientWidth;
    if (!w) return;
    const next = {
      medium: w < MEDIUM, narrow: w < NARROW, phone: w < PHONE,
      /* a phone or tablet held sideways is wide but still a finger: keep
         its tap targets at 44px whatever the width */
      touch: document.body.classList.contains('is-mobile') || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches),
      menuReady: c.width.menuReady,
    };
    if (w >= NARROW) {
      next.menuReady = false;
      if (c.menuOpen) c.setMenu(false, false);
    } else if (!c.width.menuReady && !readyFrame) {
      readyFrame = requestAnimationFrame(() => {
        readyFrame = 0;
        const el2 = c.wrap || root;
        if (el2.clientWidth && el2.clientWidth < NARROW && !c.width.menuReady) { c.width = { ...c.width, menuReady: true }; emit(); }
      });
    }
    const was = c.width;
    if (Object.keys(next).some(k => next[k] !== was[k])) { c.width = next; emit(); }
  };
  let ro = null;
  /* a frame later, so the change is not made inside the observer's own
     callback ("ResizeObserver loop completed with undelivered notifications") */
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => requestAnimationFrame(c.applyWidth)); ro.observe(root); }
  c.setWrap = el => {
    if (c.wrap === el) return;
    c.wrap = el;
    if (el) c.applyWidth();
  };

  /* ---- light and dark follow Obsidian ---------------------------------- */
  const syncTheme = () => { const d = readDark(); if (d !== c.dark) { c.dark = d; emit(); } };
  const ws = plugin.app && plugin.app.workspace;
  const cssRef = ws && typeof ws.on === 'function' ? ws.on('css-change', syncTheme) : null;
  let mo = null;
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body) {
    mo = new MutationObserver(syncTheme);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  c.syncTheme = syncTheme;

  /* ---- what to draw ----------------------------------------------------- */
  function render() {
    const s = plugin.settings;
    const welcoming = !c.welcomed && s.welcome !== false;
    /* the welcome fills the whole pane, so the pane itself takes its colour */
    root.classList.toggle('dc-welcoming', welcoming);
    if (welcoming) { c.mode = 'welcome'; c.cur = null; emit(); return; }
    /* the example household is already answered: its page never asks */
    const onboarding = !!c.budget && c.budget.folder !== null && !s.onboarded && !s.sample;
    /* typed numbers not finished yet: their questions come first */
    const asking = s.dataSource === 'manual' && !s.sample && !(s.manual && s.manual.done);
    root.classList.toggle('dc-onboarding', onboarding || asking);
    if (!asking) c.manual = null;
    if (!onboarding || asking) c.onb = null;
    if (asking) {
      c.cur = null;
      c.mode = 'manual';
      if (!c.manual) {
        c.manual = {
          settings: s,
          save: () => plugin.saveSettings(),
          onDone: async () => { c.manual = null; c.mode = 'blank'; emit(); await refresh(); c.after(() => { const sc = c.scroller(); if (sc) sc.scrollTop = 0; }); },
          onLeave: () => plugin.setManual(false),
          now,
        };
      }
      emit();
      return;
    }
    if (!c.budget) { c.cur = null; c.mode = 'blank'; emit(); return; }
    if (c.budget.folder === null) { c.cur = null; c.mode = 'empty'; emit(); return; }
    if (onboarding && c.onb) { c.mode = 'onboarding'; emit(); return; }
    const win = trailingWindow(now(), s.months, c.budget);
    const m = measure(c.budget.rows, c.budget.accounts, c.budget.categories, { ...win, notCardSpend: s.notCardSpend });
    const ms = c.budget.miles ? summariseMiles(c.budget.miles.rows, m.from, m.to) : null;
    /* what the person has: their answers, else what the budget shows */
    const { detected, banking } = detection();
    const products = resolveProducts(s, detected);
    const vitality = resolveVitality(s, detected, banking);
    /* an unanswered bank product is read from the account notes, not taken
       as a Suite */
    const eff = W.effectiveSettings(s, banking);
    const st = buildStatement(m, eff, ms, { products, vitality });
    if (onboarding) {
      c.cur = null;
      c.mode = 'onboarding';
      c.onb = {
        settings: s, budget: c.budget, detected, measured: m, statement: st,
        save: () => plugin.saveSettings(),
        /* typed numbers: the bank fee follows the Vitality Money answer, so
           the months are made again */
        onDone: async () => {
          c.onb = null;
          if (c.typed()) { c.mode = 'blank'; emit(); await refresh(); } else render();
          c.after(() => { const sc = c.scroller(); if (sc) sc.scrollTop = 0; });
        },
        /* typed numbers already asked the products and the bank package */
        skip: c.typed() ? ['hello', 'products', 'bankKind', 'tier'] : [],
        manual: c.typed(),
      };
      emit();
      return;
    }
    const pr = buildProducts(st, m, ms, s, now(), products);
    /* P looks up any product, chosen or not: the comparisons read all five */
    const P = id => pr.all.find(p => p.id === id);
    const cmp = { health: compareHealth(P('health'), s, undefined, { now: now() }), gap: compareGap(P('gap'), s, undefined, { now: now() }), insure: compareInsure(P('insure'), s), life: compareLife(P('life'), s), home: compareHome(s) };
    const issues = typeof rates.statusIssues === 'function' ? [].concat(rates.statusIssues(s) || []).map(W.noteText).filter(Boolean) : [];
    const view = {
      levers: () => memo('levers', () => computeLevers({ m, ms, s: eff, st, products, vitality, buildStatement }).filter(l => !W.NOT_ADVICE.has(l.id))),
      trend: () => memo('trend', () => buildTrend({ budget: c.budget, s, now: now(), products, buildStatementFor: (m2, ms2) => buildStatement(m2, eff, ms2, { products, vitality }) })),
      s, eff, m, ms, st, pr, P, cmp, products, vitality, banking, detected, issues, windowNote: m.windowNote || win.windowNote || '', folderNote: folderNote(c.budget), bankName: products.bank ? W.bankName(eff) : '', verdicts: buildVerdicts(st, cmp, products, { now: now() }), sw: buildSwitch(st, cmp, products, { now: now() }), rivals: buildRivals(st, cmp, products, { now: now() }),
    };
    c.cur = view;
    c.currentProducts = pr.products;
    c.currentTabs = W.tabsFor(products);
    const t = c.tab();
    /* arriving on a page plays its entrance; a repaint of the same page does not */
    c.entering = c.lastTab !== t;
    c.lastTab = t;
    c.mode = 'page';
    emit();
  }
  c.render = render;

  /* The summary note's text (src/summary-note.js), from the page as drawn;
     null when there is nothing to write about. */
  function summaryText() {
    const cur = c.cur;
    if (!cur || !cur.pr.products.length) return null;
    const text = summaryMarkdown({ st: cur.st, pr: cur.pr, verdicts: cur.verdicts, sw: cur.sw, s: cur.s, now: now(), market: marketAge(now()), levers: cur.levers(), version: plugin.manifest && plugin.manifest.version });
    return c.typed() && text ? manualWords(text) : text;
  }
  c.summaryText = summaryText;

  root.classList.add('dc-view');
  const unmount = mountApp(root, c);

  return {
    refresh, render,
    /* the summary note's text for the page as drawn, or null (main.js command) */
    summary: summaryText,
    /* the controller itself, for tests and the preview */
    ctrl: c,
    destroy() {
      root.removeEventListener('keydown', onKey);
      if (ro) ro.disconnect();
      if (mo) mo.disconnect();
      if (cssRef && ws && typeof ws.offref === 'function') ws.offref(cssRef);
      if (readyFrame) cancelAnimationFrame(readyFrame);
      if (tabSaveTimer) { clearTimeout(tabSaveTimer); tabSaveTimer = null; plugin.saveSettings(); }
      unmount();
    },
  };
}

module.exports = { mountBottomLine, folderNote };
