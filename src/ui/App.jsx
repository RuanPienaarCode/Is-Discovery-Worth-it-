/* The page on React 18 and Chakra UI v3: the welcome, the questions, the
   empty screen, or the shell (the rail, or the phone's bar and side menu)
   around one tab. Everything it shows comes from the controller
   (src/bottom-line.js); every action goes back to it. The markup and the
   dc- classes are the ones the old DOM builders drew, so the stylesheet
   (src/styles.css, src/css/*.css) styles it unchanged: the colours, the
   eight palettes, light and dark, and the three widths all live there. */
import React, { useCallback, useLayoutEffect } from 'react';
import { chakra, cx, DC, useDC, Icon, Btn, Mark, ProductLogo, MoreBtn, MoreBody, Hint } from './kit';
import { ExampleStrip, BudgetFoundStrip, StaleStrip, Foot } from './blocks';
import { Overview } from './Overview';
import { Compare, Flows } from './Compare';
import { Product } from './Product';
import { Inputs, LatestTab, BenefitsTab } from './Inputs';
import { Welcome } from './Welcome';
import { Onboarding } from './Onboarding';
import { ManualForm } from './ManualForm';

const { monthLabel, dayLabel } = require('../format');
const { rewordTree } = require('../manual');
const { PALETTES, BASE_PALETTE, paletteOf } = require('../palettes');
const W = require('../page-words');

/* The Discovery app look draws its line icons in a fade (src/css/app.css
   points the icon lines at these two hidden gradients). */
const INKS = [['dc-ap-ink', '#b233c2', '#ee1677'], ['dc-ap-ink-dark', '#d98bff', '#ff6fb0']];
function InkGradients() {
  return (
    <svg className="dc-ap-inks" aria-hidden="true" width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <defs>
        {INKS.map(([id, from, to]) => (
          <linearGradient key={id} id={id} gradientUnits="userSpaceOnUse" x1="22" y1="2" x2="2" y2="22">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

export function App({ ctrl: c }) {
  const s = c.plugin.settings;
  const wrapRef = useCallback(el => c.setWrap(el), [c]);
  /* after each draw: typed numbers reword what was said about statements;
     then focus and scroll the controller asked for */
  useLayoutEffect(() => {
    if (c.mode === 'page' && c.typed() && c.wrap) rewordTree(c.wrap);
    c.applyWidth();
    c.drained();
  });
  const pal = paletteOf(s.palette);
  const w = c.width;
  const cls = cx(
    'dc-page', 'dc-app', c.dark ? 'dark' : 'light',
    pal !== BASE_PALETTE && 'dc-pal', pal !== BASE_PALETTE && 'dc-pal-' + pal,
    c.mode === 'welcome' && 'has-welcome',
    w.medium && 'is-medium', w.narrow && 'is-narrow', w.phone && 'is-phone', w.touch && 'is-touch',
    w.menuReady && w.narrow && 'dc-menu-ready', c.menuOpen && 'dc-menu-open',
  );
  let body = null;
  if (c.mode === 'welcome') body = <Welcome onEnter={c.enterFromWelcome} onSkip={c.skipWelcome} onReady={c.applyWidth} />;
  else if (c.mode === 'manual') body = <chakra.main className="dc-main dc-main-solo"><ManualForm {...c.manual} /></chakra.main>;
  else if (c.mode === 'onboarding') body = <chakra.main className="dc-main dc-main-solo"><Onboarding {...c.onb} /></chakra.main>;
  else if (c.mode === 'empty') body = <Empty />;
  else if (c.mode === 'page') body = <Shell view={c.cur} />;
  return (
    <DC.Provider value={c}>
      <chakra.div ref={wrapRef} className={cls}>{body}</chakra.div>
      {pal === 'app' ? <InkGradients /> : null}
    </DC.Provider>
  );
}

/* No budget in the vault: type numbers in, or try the example. */
function Empty() {
  const dc = useDC();
  return (
    <chakra.main className="dc-main dc-main-solo">
      <chakra.div className="dc-empty">
        <chakra.h2 className="dc-empty-title">No budget found</chakra.h2>
        <chakra.p className="dc-empty-text">This reads the Budget plugin's Transactions folder.</chakra.p>
        <MoreBtn k="empty.more" label="Where it looks for the budget" />
        <MoreBody k="empty.more"><chakra.p>The notes it reads look like Transactions/&lt;account&gt;/&lt;YYYY-MM&gt;.md. Set the budget folder in this plugin's settings if it lives somewhere unusual.</chakra.p></MoreBody>
        <Btn id="dc-manual-go" className="dc-btn dc-btn-primary dc-example-go dc-manual-go" label="Type in my numbers" onClick={() => dc.plugin.setManual(true)} />
        <chakra.p className="dc-empty-text">A rough average month, typed by you. The figures stay only in this plugin's settings.</chakra.p>
        <Btn id="dc-example-go" className="dc-btn dc-example-go" label="Try it with example data" onClick={() => dc.setExample(true)} />
        <chakra.p className="dc-empty-text">A made-up household, so you can see how it works. Nothing in your vault changes.</chakra.p>
      </chakra.div>
    </chakra.main>
  );
}

/* today as 'YYYY-MM-DD' on this device's calendar */
const todayYmd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* The shell: rail (or the phone's bar and menu) and the page. */
function Shell({ view }) {
  const dc = useDC();
  const { m, st, P } = view;
  const t = dc.tab();
  const curTab = dc.currentTabs.find(x => x.id === t);
  const curP = curTab.product ? P(curTab.id) : null;
  const typed = dc.typed();
  /* the Overview says it with the confidence notes when there are any */
  const notes = st.confidence && st.confidence.thin && (st.confidence.notes || []).length;
  const pm = curP && st.confidence && st.confidence.productMonths ? st.confidence.productMonths[curP.id] : undefined;
  let monthsHint = null;
  if (curP && Number.isFinite(pm) && pm > 0 && pm < st.window.months) {
    monthsHint = <Hint text={`Only ${pm} of ${st.window.months} months have ${W.NAV_NAME[curP.id]} payments, so the rest is scaled up.`} tone="info" />;
  } else if (st.window.dataMonths < st.window.months && ((t === 'overview' && !notes) || curP)) {
    monthsHint = <Hint text={`Only ${st.window.dataMonths} of ${st.window.months} months have Discovery payments, so the rest is scaled up.`} tone="info" />;
  }
  let page;
  if (t === 'overview') page = <Overview view={view} />;
  else if (t === 'latest') page = <LatestTab view={view} />;
  else if (t === 'compare') page = <Compare view={view} />;
  else if (t === 'benefits') page = <BenefitsTab view={view} />;
  else if (t === 'flows') page = <Flows view={view} />;
  else if (t === 'inputs') page = <Inputs view={view} />;
  else page = <Product view={view} p={P(t)} />;
  return (
    <chakra.div className="dc-shell">
      <chakra.nav className="dc-nav" aria-label="Is Discovery Worth It?">
        <chakra.div className="dc-brand">
          <Mark name="app" className="dc-brand-mark" size={30} />
          <chakra.div className="dc-brand-text">
            <chakra.span className="dc-brand-name">IS DISCOVERY</chakra.span>
            <chakra.span className="dc-brand-sub">worth it?</chakra.span>
          </chakra.div>
        </chakra.div>
        {/* the phone's bar: the open page, then the menu button */}
        <chakra.div className={'dc-nav-current' + (curP ? ' dc-p-' + curP.id : '')} aria-hidden="true">
          <chakra.span className="dc-nav-current-icon">{curP ? <ProductLogo id={curP.id} /> : <Icon name={curTab.icon} />}</chakra.span>
          <chakra.span className="dc-nav-current-name">{curP ? W.NAV_NAME[curP.id] : curTab.name}</chakra.span>
        </chakra.div>
        <Btn className="dc-nav-menu" icon="menu" onClick={() => dc.setMenu(!dc.menuOpen)} aria-expanded={String(dc.menuOpen)} aria-label={dc.menuOpen ? 'Close menu' : 'Open menu'} aria-controls="dc-nav-drawer" />
        <chakra.div className="dc-nav-drawer" id="dc-nav-drawer">
          <chakra.div className="dc-nav-drawer-head">
            <chakra.span className="dc-nav-drawer-title">Pages</chakra.span>
            <Btn className="dc-nav-close" icon="x" onClick={() => dc.setMenu(false)} aria-label="Close menu" />
          </chakra.div>
          <Tabs P={P} />
          <chakra.div className="dc-nav-foot">
            <chakra.p className="dc-nav-window">{typed ? 'Typed averages' : `${monthLabel(m.from)} – ${monthLabel(m.to)}`}</chakra.p>
            <chakra.p className="dc-nav-meta">{typed ? 'A normal month, made into a year' : `${st.window.months} months · ${m.rowsSeen.toLocaleString('en-US').replace(/,/g, ' ')} transactions`}</chakra.p>
          </chakra.div>
        </chakra.div>
      </chakra.nav>
      <chakra.div className="dc-nav-scrim" onClick={() => dc.setMenu(false)} />
      <chakra.div className="dc-stage">
        <chakra.main className="dc-main">
          <chakra.div id="dc-panel" role="tabpanel" aria-labelledby={'dc-tab-' + t} className={'dc-content dc-content-' + (curTab.product ? 'product' : t) + (dc.entering ? ' is-entering' : '')}>
            {view.s.sample ? <ExampleStrip /> : null}
            {typed ? <BudgetFoundStrip /> : null}
            <PageHead view={view} curTab={curTab} p={curP} />
            {monthsHint}
            {/* prices typed in by hand: where a page leans on them, say when they may be old */}
            {curP ? <StaleStrip /> : null}
            {page}
            <Foot view={view} />
          </chakra.div>
        </chakra.main>
      </chakra.div>
    </chakra.div>
  );
}

function Tabs({ P }) {
  const dc = useDC();
  const TABS = dc.currentTabs;
  const cur = dc.tab();
  const out = [];
  TABS.forEach((t, i) => {
    if (t.product && !TABS[i - 1].product) out.push(<chakra.p key="label" className="dc-nav-label" aria-hidden="true">Your products</chakra.p>);
    if (t.id === 'inputs') out.push(<chakra.div key="gap" className="dc-nav-gap" aria-hidden="true" />);
    const p = t.product ? P(t.id) : null;
    const on = cur === t.id;
    out.push(
      <Btn key={t.id} id={'dc-tab-' + t.id} className={'dc-tab' + (p ? ' dc-p-' + p.id : '') + (on ? ' is-active' : '')} role="tab" aria-controls="dc-panel" aria-selected={String(on)} tabIndex={on ? 0 : -1}
        onClick={() => dc.show(t.id)} onKeyDown={e => { if (dc.stepTab(i, e.key)) e.preventDefault(); }}>
        <chakra.span className="dc-tab-icon">{p ? <ProductLogo id={p.id} /> : <Icon name={t.icon} />}</chakra.span>
        <chakra.span className="dc-tab-name">{p ? W.NAV_NAME[p.id] : t.name}</chakra.span>
      </Btn>,
    );
  });
  return <chakra.div className="dc-tabs-list" role="tablist" aria-label="Pages" aria-orientation="vertical">{out}</chakra.div>;
}

/* The page's head: a small tracked kicker, the title, one line under it,
   and Monthly / Yearly on the right. */
function PageHead({ view, curTab, p }) {
  const dc = useDC();
  const { m, eff } = view;
  /* Latest has no amounts and no statement window: today's date instead,
     and no Monthly / Yearly */
  const latest = curTab.id === 'latest';
  const sub = p ? W.SUBTITLE[p.id](eff, view) : W.SUBS[curTab.id];
  return (
    <chakra.header className="dc-head">
      <chakra.div className="dc-head-titles">
        <chakra.p className="dc-kicker">{latest ? `As of ${dayLabel(todayYmd(dc.now()))}` : dc.typed() ? 'Your typed averages' : `${monthLabel(m.from)} – ${monthLabel(m.to)}`}</chakra.p>
        <chakra.div className="dc-title-row">
          {p ? <chakra.span className={'dc-tile dc-tile-lg dc-p-' + p.id}><ProductLogo id={p.id} /></chakra.span> : null}
          <chakra.h1 className="dc-title">{p ? p.name : W.TITLES[curTab.id]}</chakra.h1>
        </chakra.div>
        {sub ? <chakra.p className="dc-sub">{sub}</chakra.p> : null}
      </chakra.div>
      {latest ? null : (
        <chakra.div className="dc-seg" role="group" aria-label="Show amounts">
          {[['monthly', 'Monthly'], ['annual', 'Yearly']].map(([k, label]) => (
            <Btn key={k} className="dc-seg-btn" label={label} aria-pressed={String(dc.period() === k)} onClick={async () => { dc.plugin.settings.period = k; await dc.save(); }} />
          ))}
        </chakra.div>
      )}
    </chakra.header>
  );
}

export { PALETTES };
