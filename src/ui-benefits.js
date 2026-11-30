'use strict';
/* The Benefits page: what Discovery gives this person with their setup, which
   of those they say they actually use, and what that is worth to them.

   The statement (model.js buildStatement) already weighs each benefit:
   st.benefits[id] = { level, suggested, why, full, counted, available,
   reason, note }, in rands a year. This page only shows it and lets the
   person change a level. An answer the person gives is stored even when it
   equals the suggestion, so a confirmed "I use it" never flips when later
   statements suggest something else; "Use our suggestion" removes it again.

   The page is drawn by src/ui/Benefits.jsx (React); this module keeps the
   pure helpers it and the tests share, and the refocus after a level
   change. No innerHTML. CSS lives in src/css/benefits.css under .dc-ben. */

const { money } = require('./format');
const { FACE_VALUE } = require('./rates');
const { BENEFITS, GROUPS, levelOf, offerText } = require('./benefits');

/* The three answers, in the order they are shown. */
const LEVELS = [
  { value: 'full', label: 'I use it' },
  { value: 'half', label: 'Sometimes' },
  { value: 'none', label: 'Not for me' },
];

/* How you spend your Miles (settings.milesUse), for the "Spending your
   Miles" card: one line each. */
const MILES_USE = [
  { value: 'dday', label: 'On Ð-Day (the 15th of each month)' },
  { value: 'partners', label: 'At Discovery Miles partners' },
  { value: 'utilities', label: 'Electricity, data or airtime' },
  { value: 'none', label: 'I don\'t spend them' },
];

/* The plugin's own mark for each kind of benefit (src/art.js). */
const MARK_OF = {
  miles: 'card',
  milesPlus: 'spend',
  healthyFood: 'groceries',
  healthyCare: 'pharmacy',
  gym: 'gym',
  gameboard: 'exercise',
  appleWatch: 'watch',
  fuel: 'fuel',
  flights: 'flights',
  interest: 'savings',
};

const isLevel = v => v === 'full' || v === 'half' || v === 'none';
const amount = v => (Number.isFinite(v) && v > 0 ? v : 0);
/* what the statement suggests, read the way levelOf reads it */
const suggestedOf = b => (b && isLevel(b.suggested) ? b.suggested : 'full');

/* ── pure helpers (node-testable) ─────────────────────────────────────── */

/* st → { available: [entry], unavailable: [entry], full, counted, share }
   entry = { b (BENEFITS row), x (st.benefits[id]) }, in GROUPS order then
   BENEFITS order. full and counted are annual rands summed over the
   available benefits; share = counted / full (0 when full is 0). */
function benefitTotals(st) {
  const all = (st && st.benefits) || {};
  const rank = g => { const i = GROUPS.findIndex(x => x.id === g); return i < 0 ? GROUPS.length : i; };
  const rows = BENEFITS.map((b, i) => ({ b, i, x: all[b.id] }))
    .filter(r => r.x)
    .sort((p, q) => rank(p.b.group) - rank(q.b.group) || p.i - q.i)
    .map(({ b, x }) => ({ b, x }));
  const available = rows.filter(r => r.x.available !== false);
  const unavailable = rows.filter(r => r.x.available === false);
  const full = available.reduce((t, r) => t + amount(r.x.full), 0);
  const counted = available.reduce((t, r) => t + amount(r.x.counted), 0);
  return { available, unavailable, full, counted, share: full > 0 ? Math.min(1, counted / full) : 0 };
}

/* Write a chosen level into settings. An explicit answer is kept even when
   it equals the suggestion (the `suggested` argument is no longer read; it
   stays so callers do not change). Returns true when settings changed. */
function setLevel(s, id, level) {
  if (!s || !isLevel(level)) return false;
  if (!s.benefits || typeof s.benefits !== 'object') s.benefits = {};
  const before = s.benefits[id];
  s.benefits[id] = level;
  return before !== level;
}

/* Forget the stored answer, so the benefit follows the suggestion again.
   Returns true when settings changed. */
function clearLevel(s, id) {
  if (!s || !s.benefits || typeof s.benefits !== 'object' || !isLevel(s.benefits[id])) return false;
  delete s.benefits[id];
  return true;
}

/* is there a stored answer for this benefit? */
const hasAnswer = (s, id) => !!(s && s.benefits && isLevel(s.benefits[id]));

/* Amounts per year or per month. */
function perOf(period) {
  const monthly = period === 'monthly';
  return { per: n => (monthly ? n / 12 : n), label: monthly ? 'a month' : 'a year' };
}

/* "about 41%" of what is on offer: a fragment for under the big figure, or
   '' when nothing is measurable. */
function shareLine(full, counted) {
  if (!(full >= 0.5)) return '';
  if (counted >= full - 0.5) return 'The full value of what is on offer';
  if (!(counted >= 0.5)) return 'None of what is on offer yet';
  const p = Math.round((counted / full) * 100);
  return (p < 1 ? 'Less than 1%' : p > 99 ? 'Almost all' : `About ${p}%`) + ' of what is on offer';
}

/* ── one-liners: what a benefit is, in a few words ────────────────────── */

/* the first percentage in a sentence ("25%", "18,5%"), or '' */
const firstPct = text => { const m = /\d+(?:,\d+)?%/.exec(text || ''); return m ? m[0] : ''; };
const upTo = (p, rest, fallback) => (p ? `Up to ${p} ${rest}` : fallback);
const SHORT = {
  miles: () => 'Earned on every card payment',
  healthyFood: p => upTo(p, 'back on healthy food', 'Cash back on healthy food'),
  healthyCare: p => upTo(p, 'back at Clicks and Dis-Chem', 'Cash back at Clicks and Dis-Chem'),
  fuel: p => upTo(p, 'back on bp and Shell fuel', 'Cash back on bp and Shell fuel'),
  flights: p => upTo(p, 'off flights', 'Money off flights'),
  gameboard: () => 'Miles for your weekly exercise goals, won on the gameboard (the weekly game in the Discovery Bank app)',
  appleWatch: () => 'A watch you pay off by exercising',
  interest: p => upTo(p, 'extra interest', 'Extra interest on your money'),
  milesPlus: () => 'Miles buy more at partner shops',
  gym: p => upTo(p, 'off gym fees', 'Money off gym fees'),
};
/* benefit, settings → one short line (the gameboard's is longer: it says what
   the gameboard is; the card line wraps) */
function oneLiner(b, s) {
  const text = offerText(b, s) || b.offer || '';
  if (SHORT[b.id]) return SHORT[b.id](firstPct(text));
  const first = text.split('. ')[0].replace(/\.$/, '');
  return first.length > 38 ? first.slice(0, 37).replace(/\s+\S*$/, '') + '…' : first;
}

/* ── plain words for text that comes from benefits.js ─────────────────
   The offer, needs and reason sentences are written there; this puts the
   page's glossary on them (no "face value", no "Suite" as a question, the
   health checks said in words, "Ð-Day" with its date) without changing the
   figures in them. Text that already reads plainly passes through. */
const CENTS = `${Math.round(FACE_VALUE * 100)}c`;
function plainWords(text) {
  return String(text || '')
    .replace(/Partners take (\d+) Miles as (R[\s\u00a0\u2009]?\d+)/g, 'At partners, $1 Miles pay for $2 of shopping')
    .replace(/a Mile buys its face value/g, `a Mile is worth only ${CENTS}`)
    .replace(/no more than their face value/g, `no more than ${CENTS} a Mile would have bought`)
    .replace(/than their face value/g, `than ${CENTS} a Mile would have bought`)
    .replace(/Vitality Age and a Vitality Health Check/g, 'Vitality Age (an online health-age test) and a Vitality Health Check (a screening at a clinic or pharmacy)')
    .replace(/The Discovery Bank Suite with a credit card/g, 'The all-in-one package (account and credit card)')
    .replace(/Ð-Day \(the 15th\)/g, 'Ð-Day (the 15th of each month)');
}

/* a reason cut to its first idea: "It needs Vitality Health, which you do
   not have." → "It needs Vitality Health" */
function shortReason(reason) {
  return String(reason || '').split('. ')[0].split(', ')[0].replace(/\.$/, '');
}

/* One plain sentence for a card that counts R0, or '' when there is nothing
   to add. The model's own reason (st.benefits[id].zeroWhy) comes first; when
   it has none, your own "Not for me" or the suggestion from the statements
   is said. s = settings. */
function zeroReason(s, b, x, level) {
  const why = x && typeof x.zeroWhy === 'string' ? x.zeroWhy : '';
  if (why) return why;
  if (b.id === 'milesPlus') {
    return s && s.milesUse === 'none' ? 'You said you do not spend your Miles, so this counts as ' + money(0) + '.' : '';
  }
  if (level === 'none') {
    return hasAnswer(s, b.id)
      ? 'You said Not for me, so this counts as ' + money(0) + '.'
      : 'We suggest Not for me from your statements, so this counts as ' + money(0) + '.';
  }
  return '';
}

/* ── what the page keeps open across redraws and tab switches ────────
   (src/ui/Benefits.jsx reads and writes these) */
const view = { offOpen: false };
const moreOpen = new Set();

/* After a redraw, put focus back on the same benefit's chosen answer. The
   one retry is kept in refocusTimer so cancelRefocus() (view.js, on close,
   and Benefits.jsx, on unmount) can stop it; it also does nothing once the
   page has gone. */
let refocusTimer = null;
function cancelRefocus() {
  if (refocusTimer !== null) { clearTimeout(refocusTimer); refocusTimer = null; }
}
function refocus(scope, id) {
  if (typeof document === 'undefined') return;
  const sel = `input[data-ben="${id}"]:checked`;
  const find = () => {
    const inScope = scope && scope.isConnected !== false ? scope.querySelector(sel) : null;
    return inScope || document.querySelector(sel);
  };
  const go = () => { const n = find(); if (n && document.activeElement !== n) n.focus(); return !!n; };
  cancelRefocus();
  if (!go()) refocusTimer = setTimeout(() => { refocusTimer = null; go(); }, 0);
}

module.exports = { benefitTotals, setLevel, clearLevel, hasAnswer, perOf, suggestedOf, amount, shareLine, oneLiner, shortReason, plainWords, zeroReason, refocus, cancelRefocus, view, moreOpen, LEVELS, MARK_OF, MILES_USE };
