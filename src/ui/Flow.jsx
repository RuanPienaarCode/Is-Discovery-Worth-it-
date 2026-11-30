/* The money flow: your money → the products you have (one to five) → what
   comes back. Band widths follow the rand amounts; dashes move along each
   band in the direction the money goes (out red, back green) and stop under
   prefers-reduced-motion (the stylesheet runs them). Tap or hover a product
   to follow its money.

   Plain SVG as JSX, no innerHTML, no libraries. Drawn in two passes: a
   layout effect reads the pane's width and measures the "Back to you"
   labels that may wrap (getComputedTextLength, on a scratch <text> with the
   diagram's own class), then the diagram is drawn from those numbers. It is
   laid out again when the pane is resized (one row per product under
   600px). A re-render with the same data keeps the same SVG nodes, so the
   dashes do not start over and the product you follow stays followed. */
import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Btn, Icon, ProductLogo } from './kit';

const { money } = require('../format');
const { LINE, ribbon, mid, narrowCols, wideCols, labelWidth, wrapLabel } = require('../ui-flow');

const NS = 'http://www.w3.org/2000/svg';
const has = p => p.paid >= 0.5 || p.backSum >= 0.5;

/* props: { products, totals, per(v) → period value, perLabel(), onOpen(id), open } */
export function Flow(props) {
  /* a product with no money in or out has nothing to draw; with none at
     all (no product chosen, or no payments in this period) say so */
  if (!props.products.some(has)) {
    return (
      <div className="dc-flow">
        <p className="dc-muted dc-fl-empty">
          {props.products.length
            ? 'No money went to or came back from your Discovery products in this period, so there is nothing to draw.'
            : 'You have not chosen any Discovery products yet. Choose them under Your Discovery setup on the Inputs tab.'}
        </p>
      </div>
    );
  }
  return <FlowChart {...props} />;
}

/* one <text> of the diagram */
function T({ x, y, s, cls, anchor }) {
  return <text x={x} y={y} className={'dc-fl-t ' + (cls || '')} textAnchor={anchor || 'start'}>{s}</text>;
}
/* a class list with " is-on" when the element is part of what is followed */
const onCls = (base, on) => (on ? (base ? base + ' is-on' : 'is-on') : base || undefined);

/* The SVG's three layers (bands, boxes, labels on top) and its height, for
   a width W. lines(id, i) gives the wrapped lines of a product's i-th
   "back" label; on(k, isLink) says whether an element is followed. */
function draw(W, flows, OUT, BACK, lines, on, fmt, afterWords) {
  const gl = [], gn = [], gt = [];
  let n = 0;
  const key = () => n++;
  const moneyText = (x, y, v, cls, anchor) => <T key={key()} x={x} y={y} s={fmt(v)} cls={'amt ' + (cls || '')} anchor={anchor} />;
  const txt = (x, y, s, cls, anchor) => <T key={key()} x={x} y={y} s={s} cls={cls} anchor={anchor} />;
  /* a long label wraps; returns its <text>s and the extra height they take */
  const label = (p, i, x, y) => {
    const ls = lines(p.id, i);
    return { els: ls.map((s, j) => txt(x, y + LINE * j, s, '')), extra: LINE * (ls.length - 1) };
  };

  function link(p, kind, x0, a0, b0, x1, a1, b1) {
    if (b0 - a0 < 1.5) { b0 = a0 + 1.5; b1 = a1 + 1.5; }
    const w = b0 - a0;
    const d = ribbon(x0, a0, b0, x1, a1, b1);
    gl.push(
      <g key={key()} className={onCls('dc-fl-link dc-p-' + p.id, on(p.id, true))} data-k={p.id}>
        {p.via && kind === 'out'
          ? <><path d={d} className="dc-fl-rib via-fill" /><path d={d} className="dc-fl-rib via" /></>
          : <path d={d} className={'dc-fl-rib ' + kind} />}
        <path d={mid(x0, (a0 + b0) / 2, x1, (a1 + b1) / 2)} className={'dc-fl-dash ' + kind} strokeWidth={Math.max(1.5, Math.min(3, w * 0.35))} />
      </g>
    );
  }
  const node = (p, x, y, w, h, children) => (
    <g key={key()} className={onCls('dc-fl-node dc-p-' + p.id, on(p.id))} data-k={p.id} tabIndex="0" role="button"
      aria-label={`${p.name}: you pay ${fmt(p.paid)}, ${fmt(p.backSum)} comes back, after rewards ${afterWords(p.net)}`}>
      <rect x={x} y={y} width={w} height={h} rx={6} className="dc-fl-bx" />
      <rect x={x} y={y} width={4} height={h} rx={2} className="dc-fl-stripe" />
      {children}
    </g>
  );
  const you = children => (
    <g key={key()} className={onCls('dc-fl-node dc-fl-you', on('you'))} data-k="you" tabIndex="0" role="button"
      aria-label={`From you: ${fmt(OUT)} to Discovery, ${fmt(BACK)} comes back`}>
      {children}
    </g>
  );
  const plain = (p, children) => <g key={key()} data-k={p.id} className={onCls(null, on(p.id))}>{children}</g>;
  const backG = (p, children) => <g key={key()} className={onCls('dc-p-' + p.id, on(p.id))} data-k={p.id}>{children}</g>;

  let H;
  if (W >= 600) {
    const youW = 104, boxW = Math.round(Math.min(176, Math.max(138, W * 0.2)));
    const prodX = Math.round(Math.max(youW + 120, W * 0.34)), backX = wideCols(W).backX, top = 30, gap = 14;
    const sumMid = flows.reduce((s, p) => s + Math.max(p.paid, p.backSum), 0) || 1;
    const s = (Math.max(380, Math.min(500, W * 0.55)) - gap * 4) / sumMid;
    let y = top;
    const box = {};
    for (const p of flows) { const h = Math.max(66, Math.max(p.paid, p.backSum) * s); box[p.id] = { y, h }; y += h + gap; }
    const midH = y - gap, youH = Math.max(40, OUT * s), youY = top + (midH - top - youH) / 2;
    gt.push(txt(0, 14, 'From you', 'h'), txt(prodX, 14, 'Discovery', 'h'), txt(backX, 14, 'Back to you', 'h'));
    let cum = 0, cursor = top;
    for (const p of flows) {
      const b = box[p.id];
      const a0 = youY + cum * s, b0 = a0 + p.paid * s;
      cum += p.paid;
      if (p.paid >= 0.5) {
        link(p, 'out', youW, a0, b0, prodX, b.y, b.y + p.paid * s);
        const ly = b.y + Math.max(p.paid * s, 2) / 2 + 4;
        gt.push(plain(p, <>
          {moneyText(prodX - 8, ly, p.paid, 'dc-fl-halo', 'end')}
          {p.via ? txt(prodX - 8, ly + LINE, 'via payslip', 'm dc-fl-halo', 'end') : null}
        </>));
      }
      gn.push(node(p, prodX, b.y, boxW, b.h, <>
        {txt(prodX + 12, b.y + 18, p.name, 'b')}
        {txt(prodX + 12, b.y + 34, 'after rewards', 'm')}
        {txt(prodX + 12, b.y + 51, afterWords(p.net), 'amt ' + (p.net >= 0.5 ? 'pos' : ''))}
      </>));
      let bc = 0;
      p.back.forEach((bk, i) => {
        const h = Math.max(bk.v * s, 2), ny = Math.max(cursor, b.y + bc * s);
        link(p, 'back', prodX + boxW, b.y + bc * s, b.y + (bc + bk.v) * s, backX, ny, ny + h);
        bc += bk.v;
        /* a long label wraps, as in the narrow layout: a landscape phone is "wide" too */
        const l = label(p, i, backX + 14, ny + 12);
        gn.push(backG(p, <>
          <rect x={backX} y={ny} width={8} height={h} rx={1} className="dc-fl-bar" />
          {l.els}
          {moneyText(backX + 14, ny + 12 + LINE + l.extra, bk.v, '', 'start')}
        </>));
        cursor = ny + Math.max(h, 18 + LINE + l.extra) + 6;
      });
      if (!p.back.length) {
        gt.push(plain(p, <>
          {txt(prodX + boxW + 12, b.y + 18, 'No money back', 'm')}
          {p.cover ? txt(prodX + boxW + 12, b.y + 18 + LINE, 'cover ' + money(p.cover), 'm') : null}
        </>));
      }
    }
    gn.push(you(<>
      <rect x={0} y={youY} width={youW} height={youH} rx={6} className="dc-fl-bx" />
      {txt(10, youY + 18, 'Your money', 'b')}
      {moneyText(10, youY + 34, OUT, '', 'start')}
      {txt(10, youY + 50, 'salary and card', 'm')}
    </>));
    H = Math.max(midH, cursor) + 8;
  } else {
    const spineW = 6, { boxX, boxW, backX } = narrowCols(W);
    const biggest = Math.max(1, ...flows.map(p => Math.max(p.paid, p.backSum)));
    const s = 84 / biggest, rowGap = 16;
    let y = 38;
    gt.push(txt(0, 13, 'From you', 'h'), moneyText(0, 29, OUT, '', 'start'), txt(backX, 13, 'Back to you', 'h'), moneyText(backX, 29, BACK, '', 'start'));
    const first = y;
    for (const p of flows) {
      const bh = Math.max(98, p.paid * s, p.backSum * s);
      gn.push(node(p, boxX, y, boxW, bh, <>
        {txt(boxX + 10, y + 17, p.short, 'b')}
        {txt(boxX + 10, y + 33, 'you pay', 'm')}{moneyText(boxX + boxW - 6, y + 33, p.paid, '', 'end')}
        {txt(boxX + 10, y + 49, 'after rewards', 'm')}
        {moneyText(boxX + 10, y + 66, p.net, p.net >= 0.5 ? 'pos' : '', 'start')}
        {txt(boxX + 10, y + 82, p.net >= 0.5 ? 'better off' : 'you lose', 'm')}
      </>));
      if (p.paid >= 0.5) link(p, 'out', spineW, y, y + p.paid * s, boxX, y, y + p.paid * s);
      if (p.via) gt.push(plain(p, txt(spineW + 4, y + p.paid * s + 12, 'payslip', 'm dc-fl-halo')));
      let bc = 0, ny = y;
      p.back.forEach((bk, i) => {
        const h = Math.max(bk.v * s, 2);
        link(p, 'back', boxX + boxW, y + bc * s, y + (bc + bk.v) * s, backX, ny, ny + h);
        bc += bk.v;
        const l = label(p, i, backX + 11, ny + 12);
        gn.push(backG(p, <>
          <rect x={backX} y={ny} width={6} height={h} rx={1} className="dc-fl-bar" />
          {l.els}
          {moneyText(backX + 11, ny + 12 + LINE + l.extra, bk.v, '', 'start')}
        </>));
        ny += 20 + LINE + l.extra;
      });
      if (!p.back.length) {
        gt.push(plain(p, <>
          {txt(backX, y + 17, 'No money back', 'm')}
          {p.cover ? txt(backX, y + 17 + LINE, 'cover ' + money(p.cover), 'm') : null}
        </>));
      }
      y += Math.max(bh, ny - y) + rowGap;
    }
    gn.push(you(<>
      <rect x={0} y={first} width={spineW} height={y - rowGap - first} rx={3} className="dc-fl-spine" />
      {/* a 44px-wide tap area over the thin spine */}
      <rect x={0} y={first} width={44} height={y - rowGap - first} fill="transparent" />
    </>));
    H = y - rowGap + 4;
  }
  return { H: Math.ceil(H), gl, gn, gt };
}

/* The longer words under the totals wait behind a button that says what it
   opens. Open state lives in the page's `open` Set (it survives redraws). */
function More({ opened, k, label, children }) {
  const [, bump] = useReducer(x => x + 1, 0);
  const id = 'dc-fl-more-' + k.replace(/[^A-Za-z0-9_-]/g, '-');
  const on = opened.has(k);
  return (
    <>
      <button className="dc-more" type="button" aria-controls={id} aria-expanded={String(on)}
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (opened.has(k)) opened.delete(k); else opened.add(k); bump(); }}>
        <span>{on ? 'Less' : label}</span>
        <Icon name={on ? 'chevron-up' : 'chevron-down'} className="dc-more-chev" />
      </button>
      <div className="dc-more-body" id={id} hidden={!on}>{children}</div>
    </>
  );
}

/* What is followed, in figures, under the diagram. */
function Detail({ k, flows, OUT, BACK, fmt, perLabel, onOpen, opened, detailRef }) {
  const p = flows.find(x => x.id === k);
  const rows = [];
  /* an amount is plain; only the "after rewards" result is coloured */
  const row = (label, v, tone, cls) => {
    rows.push(<dt key={rows.length} className={cls || undefined}>{label}</dt>);
    rows.push(<dd key={rows.length} className={cls || undefined}><span className={'dc-amt ' + (tone === 'result' ? (v >= 0.5 ? 'is-pos' : 'is-plain') : 'is-plain')}>{fmt(v)}</span></dd>);
  };
  const netLabel = v => (v >= 0.5 ? `Better off after rewards, ${perLabel()}` : `What you lose after rewards, ${perLabel()}`);
  let title, after = null;
  if (!p && k !== 'you') {
    title = <span>Tap a product to follow it</span>;
    row('You pay Discovery', OUT);
    row('Comes back to you, in cash and rewards', BACK);
    row(netLabel(BACK - OUT), BACK - OUT, 'result', 'net');
    after = <>
      <p className="dc-fl-d-note">After rewards means what you pay, less what comes back. What comes back is cash and rewards together.</p>
      <More opened={opened} k="flow.all" label="How this is worked out"><p>Rewards include Miles (at what yours were worth) and a few estimates, so this mixes cash with other value. The Overview's cash table counts cash only.</p></More>
    </>;
  } else if (k === 'you') {
    title = <span>{`Your money, ${perLabel()}`}</span>;
    for (const q of flows) row(q.name, q.paid);
    row('You pay Discovery', OUT, null, 'net');
  } else {
    title = <><ProductLogo id={p.id} /><span>{`${p.name}, ${perLabel()}`}</span></>;
    row(`You pay: ${p.outLabel}`, p.paid);
    for (const [label, v] of p.outParts || []) row(label, v, null, 'sub');
    for (const b of p.back) {
      row(`Comes back: ${b.label}`, b.v);
      for (const [label, v] of b.parts || []) row(label, v, null, 'sub');
    }
    row(netLabel(p.net), p.net, 'result', 'net');
    after = <>
      {onOpen ? <Btn className="dc-link" label={`Open ${p.name}`} icon="chevron-right" onClick={() => onOpen(p.id)} /> : null}
      {p.note ? <More opened={opened} k={'flow.' + p.id} label="About these figures"><p>{p.note}</p></More> : null}
    </>;
  }
  return (
    <div ref={detailRef} className={'dc-fl-detail' + (p ? ' dc-p-' + p.id : '')}>
      <h3 className="dc-fl-d-t">{title}</h3>
      <dl className="dc-fl-rows">{rows}</dl>
      {after}
    </div>
  );
}

function FlowChart({ products, per, perLabel, onOpen, open }) {
  const flows = products.filter(has);
  const OUT = flows.reduce((s, p) => s + p.paid, 0), BACK = flows.reduce((s, p) => s + p.backSum, 0);
  /* what is open under the totals, kept across redraws (the page's own set
     when it passes one) */
  const own = useRef(null);
  const opened = open || own.current || (own.current = new Set());
  /* an amount is always positive here: the words around it say which way it goes */
  const fmt = v => money(per(Math.abs(v)));
  /* what is left after rewards, as words: "R 3 092 better off" or "R 65 580 you lose" */
  const afterWords = net => (net >= 0.5 ? `${fmt(net)} better off` : `${fmt(net)} you lose`);

  const hostRef = useRef(null), detailRef = useRef(null);
  const sel = useRef(null), lastW = useRef(0), wantReveal = useRef(false);
  /* what is shown as followed: the selection, or what the pointer is over */
  const [shown, setShown] = useState(null);
  /* the measured layout: the width and the wrapped "back" labels */
  const [layout, setLayout] = useState(null);

  /* the labels that may wrap: a change of these lays the diagram out again */
  const labels = flows.map(p => p.id + ':' + p.back.map(b => b.label).join('\u0001')).join('\u0002');

  /* pass one: the pane's width, and each "back" label wrapped to fit it */
  const measure = force => {
    const host = hostRef.current;
    if (!host) return;
    const W = Math.floor(host.clientWidth);
    if (W < 200 || (W === lastW.current && !force)) return;
    lastW.current = W;
    const maxW = labelWidth(W);
    /* a scratch <text> with the diagram's class, in the same host so the
       same font applies; gone again before anything paints */
    const svg = document.createElementNS(NS, 'svg');
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('class', 'dc-fl-t ');
    svg.appendChild(t);
    host.appendChild(svg);
    const m = t.getComputedTextLength ? str => { t.textContent = str; return t.getComputedTextLength(); } : null;
    const wraps = {};
    for (const p of flows) p.back.forEach((b, i) => { wraps[p.id + '|' + i] = wrapLabel(b.label, maxW, m); });
    host.removeChild(svg);
    setLayout({ W, wraps });
    setShown(sel.current);
  };
  const measureRef = useRef(measure);
  measureRef.current = measure;

  useLayoutEffect(() => { measureRef.current(true); }, [labels]);

  /* laid out again when the pane is resized; a hidden tab has no width yet,
     so it draws when it is shown */
  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === 'undefined') return undefined;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = 0; measureRef.current(false); });
    });
    ro.observe(host);
    return () => { ro.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, []);

  /* hover follows for a moment; a tap or Enter/Space selects (again: lets go) */
  useEffect(() => {
    const host = hostRef.current;
    const keyOf = t => { const e = t && t.closest ? t.closest('[data-k]') : null; return e ? e.getAttribute('data-k') : null; };
    const pick = k => { sel.current = k; setShown(k); wantReveal.current = true; };
    const over = e => { const k = keyOf(e.target); if (k) setShown(k); };
    const leave = () => setShown(sel.current);
    const tap = e => { const k = keyOf(e.target); pick(k && k !== sel.current ? k : null); };
    const press = e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('dc-fl-node')) {
        e.preventDefault();
        const k = e.target.getAttribute('data-k');
        pick(k !== sel.current ? k : null);
      }
    };
    host.addEventListener('mouseover', over);
    host.addEventListener('mouseleave', leave);
    host.addEventListener('click', tap);
    host.addEventListener('keydown', press);
    return () => {
      host.removeEventListener('mouseover', over);
      host.removeEventListener('mouseleave', leave);
      host.removeEventListener('click', tap);
      host.removeEventListener('keydown', press);
    };
  }, []);

  /* On a narrow pane the totals sit below a tall diagram: bring them into
     view when a tap selects something, or the tap seems to do nothing. */
  useLayoutEffect(() => {
    if (!wantReveal.current) return;
    wantReveal.current = false;
    const d = detailRef.current;
    if (sel.current && lastW.current < 600 && d && d.scrollIntoView) d.scrollIntoView({ block: 'nearest' });
  });

  /* pass two: the diagram from the measured numbers */
  let svg = null;
  if (layout) {
    const on = (k, isLink) => (!shown ? false : shown === 'you' ? (k === 'you' || !!isLink) : (k === shown || k === 'you'));
    const lines = (id, i) => layout.wraps[id + '|' + i] || [(flows.find(p => p.id === id).back[i] || {}).label || ''];
    const d = draw(layout.W, flows, OUT, BACK, lines, on, fmt, afterWords);
    svg = (
      <svg width={layout.W} role="group" aria-label="Money flow between you and each Discovery product" height={d.H} viewBox={`0 0 ${layout.W} ${d.H}`}>
        <g>{d.gl}</g>
        <g>{d.gn}</g>
        <g>{d.gt}</g>
      </svg>
    );
  }

  return (
    <div className="dc-flow">
      <div className="dc-fl-legend">
        <span><span className="dc-fl-sw out" /><span>You pay</span></span>
        <span><span className="dc-fl-sw back" /><span>Comes back</span></span>
        <span className="dc-fl-legend-note">A thicker stripe means more money</span>
      </div>
      <div ref={hostRef} className={'dc-fl-host' + (layout && shown ? ' has-focus' : '')}>{svg}</div>
      {layout
        ? <Detail k={shown} flows={flows} OUT={OUT} BACK={BACK} fmt={fmt} perLabel={perLabel} onOpen={onOpen} opened={opened} detailRef={detailRef} />
        : <div ref={detailRef} className="dc-fl-detail" />}
    </div>
  );
}
