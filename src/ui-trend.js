'use strict';
/* "Over time" (Flows): a heading, one line saying which way things are
   going (trend.note), and a chart of each quarter — what you paid and what
   came back as two bars, the result after rewards as a marker line. Behind
   "Show the numbers", the same figures as a plain table. With more than one
   product, a row of buttons switches the chart and the table between all
   products and one.

   The card is drawn by src/ui/Trend.jsx (React, the chart as JSX SVG);
   this module keeps the pure helpers it and the tests share. No innerHTML,
   no libraries, no glows. Colours come from the --dc-* tokens in
   src/css/trend.css (under .dc-trend). */

const { money } = require('./format');

const NAMES = { bank: 'Bank', health: 'Health', gap: 'Gap cover', insure: 'Insure', life: 'Life' };
const ORDER = ['bank', 'health', 'gap', 'insure', 'life'];

/* the chart's grid, in viewBox units: 8 quarters fit 320 wide */
const COL = 40, BAR = 13, BAR_GAP = 3, TOP = 12, PLOT_H = 150, LABEL_H = 38, MAX_COLS = 8;
/* the chart grows with the pane up to this many times its viewBox width */
const MAX_SCALE = 1.8;

/* which products the chart shows ('all' or a product id), kept while the
   page re-renders and across tab switches (src/ui/Trend.jsx reads and
   writes view.shown) */
const view = { shown: 'all' };

const r1 = v => Math.round(v * 10) / 10;

/* ── pure helpers (node-testable) ─────────────────────────────────────── */

/* A result in words, never a minus sign: "R 1 200 better off",
   "R 300 worse off", "about the same". */
function resultText(after, fmt) {
  const f = fmt || money;
  if (!Number.isFinite(after) || Math.abs(after) < 0.5) return 'about the same';
  return `${f(Math.abs(after))} ${after > 0 ? 'better' : 'worse'} off`;
}

/* The figures one quarter shows for `which` ('all' or a product id). */
function figuresOf(q, which) {
  if (which && which !== 'all') return (q.products && q.products[which]) || { paid: 0, back: 0, after: 0 };
  return q.total;
}

/* Products the trend has, in page order. */
function productIds(trend) {
  const seen = new Set();
  for (const q of trend.quarters || []) for (const id of Object.keys(q.products || {})) seen.add(id);
  return ORDER.filter(id => seen.has(id));
}

/* The chart's spoken summary: what it shows and the newest quarter. */
function chartLabel(trend, which, fmt) {
  const qs = trend.quarters || [];
  if (!qs.length) return 'No quarters to show yet.';
  const last = qs[qs.length - 1];
  const f = figuresOf(last, which);
  const what = which && which !== 'all' ? NAMES[which] || which : 'all your Discovery products';
  return `Chart of ${qs.length} quarter${qs.length === 1 ? '' : 's'} for ${what}: bars for what you paid and what came back, a line for the result after rewards. `
    + `In ${last.label} you paid ${(fmt || money)(f.paid)}, ${(fmt || money)(f.back)} came back, ${resultText(f.after, fmt)} after rewards.`;
}

/* The chart's geometry, so the drawing and the tests share it.
   → { width, height, zeroY, cols: [{ x, paid: {y, h}, back: {y, h}, after: {y} }] } */
function chartLayout(trend, which) {
  const qs = trend.quarters || [];
  const figs = qs.map(q => figuresOf(q, which));
  const fin = v => (Number.isFinite(v) ? v : 0);
  let hi = 0, lo = 0;
  for (const f of figs) {
    hi = Math.max(hi, fin(f.paid), fin(f.back), fin(f.after));
    lo = Math.min(lo, fin(f.after));
  }
  if (hi - lo < 1) hi = lo + 1;
  const y = v => TOP + ((hi - fin(v)) / (hi - lo)) * PLOT_H;
  const zeroY = y(0);
  const bar = v => { const top = y(Math.max(0, fin(v))); return { y: r1(top), h: r1(Math.max(0, zeroY - top)) }; };
  /* always the full 8-quarter width: fewer quarters get wider columns, so
     the chart fills its card instead of sitting small in a corner, and the
     text keeps its size */
  const width = Math.max(qs.length, MAX_COLS) * COL;
  const w = qs.length ? width / qs.length : COL;
  const cols = figs.map((f, i) => ({ x: i * w, w, paid: bar(f.paid), back: bar(f.back), after: { y: r1(y(f.after)) } }));
  return { width, height: TOP + PLOT_H + LABEL_H, zeroY: r1(zeroY), cols };
}

module.exports = { resultText, figuresOf, productIds, chartLabel, chartLayout, view, r1, NAMES, ORDER, BAR, BAR_GAP, TOP, PLOT_H, MAX_SCALE };
