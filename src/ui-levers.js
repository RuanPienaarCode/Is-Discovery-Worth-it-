'use strict';
/* "How to get more out of Discovery": the words and the figure for each
   lever card (src/levers.js computeLevers). The cards themselves are drawn
   by src/ui/Levers.jsx (React); this module keeps what is pure, so node
   tests reach it without a DOM. CSS lives in src/css/levers.css under
   .dc-lev. */

const { money: formatMoney } = require('./format');

const HEADING = 'What would add more, by these figures';
const NONE = 'By these figures, nothing here would add R 100 or more a year.';

/* which levers' "How it works" is open, by lever id: kept across re-renders
   and tab switches (src/ui/Levers.jsx reads and writes it) */
const OPEN = new Set();

/* lever, ctx → { amount: 'R 900', label: 'a year more' } for the figure */
function figureOf(lever, ctx) {
  const c = ctx || {};
  const monthly = c.period === 'monthly';
  const fmt = typeof c.money === 'function' ? c.money : formatMoney;
  const per = typeof c.per === 'function' ? c.per : v => (monthly ? v / 12 : v);
  const v = Math.max(0, Number(lever && lever.gain) || 0);
  return { amount: fmt(per(v)), label: monthly ? 'a month more' : 'a year more' };
}

module.exports = { figureOf, HEADING, NONE, OPEN };
