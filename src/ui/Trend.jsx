/* "Over time" (Flows), as React: a heading, one line saying which way
   things are going (trend.note), and a chart of each quarter — what you
   paid and what came back as two bars, the result after rewards as a marker
   line. Behind "Show the numbers", the same figures as a plain table. With
   more than one product, a row of buttons switches the chart and the table
   between all products and one.

   The same markup the old renderTrend drew (src/css/trend.css under
   .dc-trend); the pure helpers stay in src/ui-trend.js.

   <Trend {...pageCtx} trend /> — trend from trend.js buildTrend. The
   figures are 3-month totals, so per and period do not apply. */
import React, { useState } from 'react';
import { Btn, chakra } from './kit';

const { money } = require('../format');
const { resultText, figuresOf, productIds, chartLabel, chartLayout, view, r1, NAMES, BAR, BAR_GAP, TOP, PLOT_H, MAX_SCALE } = require('../ui-trend');

let seq = 0;

const tone = after => (after >= 0.5 ? 'is-better' : after <= -0.5 ? 'is-worse' : 'is-same');

function Chart({ trend, which, fmt }) {
  const qs = trend.quarters;
  const L = chartLayout(trend, which);
  const base = TOP + PLOT_H;
  let year = null;
  return (
    <svg className="dc-trend-chart" viewBox={`0 0 ${L.width} ${L.height}`} width={L.width} height={L.height} role="img" aria-label={chartLabel(trend, which, fmt)} focusable="false" style={{ maxWidth: Math.round(L.width * MAX_SCALE) + 'px' }}>
      <line className="dc-trend-zero" x1={0} x2={L.width} y1={L.zeroY} y2={L.zeroY} />
      {L.cols.map((c, i) => {
        const q = qs[i];
        const f = figuresOf(q, which);
        const pad = (c.w - 2 * BAR - BAR_GAP) / 2;
        const newYear = q.year !== year;
        year = q.year;
        return (
          <g key={i} className={'dc-trend-col' + (q.rough ? ' is-rough' : '')}>
            <title>{`${q.label}: you paid ${fmt(f.paid)}, ${fmt(f.back)} came back, ${resultText(f.after, fmt)} after rewards${q.rough ? ` (rough: ${q.months} of its 3 months have statements)` : ''}.`}</title>
            <rect className="dc-trend-paid" x={r1(c.x + pad)} y={c.paid.y} width={BAR} height={c.paid.h} rx={2} />
            <rect className="dc-trend-back" x={r1(c.x + pad + BAR + BAR_GAP)} y={c.back.y} width={BAR} height={c.back.h} rx={2} />
            <text className="dc-trend-q" x={c.x + c.w / 2} y={base + 16} textAnchor="middle">{String(q.short)}</text>
            {newYear ? <text className="dc-trend-y" x={c.x + c.w / 2} y={base + 33} textAnchor="middle">{String(q.year)}</text> : null}
          </g>
        );
      })}
      {/* the marker line for after rewards, over the bars */}
      {L.cols.length > 1 ? <polyline className="dc-trend-line" points={L.cols.map(c => `${c.x + c.w / 2},${c.after.y}`).join(' ')} /> : null}
      {L.cols.map((c, i) => (
        <circle key={'d' + i} className={'dc-trend-dot ' + tone(figuresOf(qs[i], which).after) + (qs[i].rough ? ' is-rough' : '')} cx={c.x + c.w / 2} cy={c.after.y} r={4} />
      ))}
    </svg>
  );
}

function Legend({ rough }) {
  const key = (cls, text) => (
    <chakra.span key={cls} className="dc-trend-key">
      <chakra.span className={'dc-trend-swatch ' + cls} aria-hidden="true" />
      <chakra.span>{text}</chakra.span>
    </chakra.span>
  );
  return (
    <chakra.div className="dc-trend-legend">
      {key('is-paid', 'You paid')}
      {key('is-back', 'Came back')}
      {key('is-after', 'After rewards')}
      {rough ? key('is-rough', 'Faded: fewer than 3 months of statements') : null}
    </chakra.div>
  );
}

function Table({ trend, which, fmt }) {
  return (
    <chakra.div className="dc-table-wrap dc-trend-table-wrap">
      <chakra.table className="dc-table dc-trend-table">
        <chakra.caption className="dc-trend-caption" aria-live="polite">{`${which && which !== 'all' ? NAMES[which] || which : 'All your Discovery products'}, 3 months at a time`}</chakra.caption>
        <chakra.thead>
          <chakra.tr>
            {['3 months', 'You paid', 'Came back', 'After rewards'].map(h => <chakra.th key={h} scope="col">{h}</chakra.th>)}
          </chakra.tr>
        </chakra.thead>
        <chakra.tbody>
          {trend.quarters.slice().reverse().map((q, i) => {
            const f = figuresOf(q, which);
            return (
              <chakra.tr key={i} className={q.rough ? 'is-rough' : undefined}>
                <chakra.th className="dc-trend-qcell" scope="row">
                  {q.label}
                  {q.rough ? <chakra.span className="dc-trend-rough">{`rough: ${q.months} month${q.months === 1 ? '' : 's'} of statements`}</chakra.span> : null}
                </chakra.th>
                <chakra.td className="dc-trend-num">{fmt(f.paid)}</chakra.td>
                <chakra.td className="dc-trend-num">{fmt(f.back)}</chakra.td>
                <chakra.td className={'dc-trend-num ' + tone(f.after)}>{resultText(f.after, fmt)}</chakra.td>
              </chakra.tr>
            );
          })}
        </chakra.tbody>
      </chakra.table>
    </chakra.div>
  );
}

export function Trend(props) {
  const c = props || {};
  const trend = c.trend || { quarters: [], enough: false, note: '' };
  const fmt = typeof c.money === 'function' ? c.money : money;
  const [id] = useState(() => 'dc-trend-numbers-' + (++seq));
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const qs = trend.quarters || [];
  const ids = productIds(trend);
  if (view.shown !== 'all' && !ids.includes(view.shown)) view.shown = 'all';
  const shown = view.shown;
  const rough = qs.some(q => q.rough);
  return (
    <chakra.section className="dc-card dc-trend">
      <chakra.h2 className="dc-trend-title">Over time</chakra.h2>
      <chakra.p className="dc-trend-line">{trend.note || ''}</chakra.p>
      {qs.length ? (
        <>
          {ids.length > 1 ? (
            <chakra.div className="dc-trend-pick" role="group" aria-label="Show the chart for">
              {['all', ...ids].map(pid => (
                <Btn
                  key={pid} className="dc-chip dc-trend-chip" label={pid === 'all' ? 'All products' : NAMES[pid] || pid}
                  data-id={pid} aria-pressed={String(pid === shown)}
                  onClick={() => { view.shown = pid; bump(n => n + 1); }}
                />
              ))}
            </chakra.div>
          ) : null}
          <Legend rough={rough} />
          <chakra.div className="dc-trend-figure"><Chart trend={trend} which={shown} fmt={fmt} /></chakra.div>
          <chakra.button className="dc-more dc-trend-more" type="button" aria-controls={id} aria-expanded={String(open)} onClick={e => { e.preventDefault(); setOpen(o => !o); }}>
            <chakra.span>{open ? 'Hide the numbers' : 'Show the numbers'}</chakra.span>
          </chakra.button>
          <chakra.div className="dc-more-body dc-trend-numbers" id={id} hidden={!open}>
            <Table trend={trend} which={shown} fmt={fmt} />
            {/* the card shows its one line; how to read the chart waits here */}
            <chakra.p>Each pair of bars is what you paid and what came back in those 3 months.</chakra.p>
            <chakra.p>After rewards is what you paid less what came back. Better off means more came back than you paid.</chakra.p>
            {rough ? <chakra.p>A rough quarter has fewer than 3 months of statements, so its figures are filled out from the months it has.</chakra.p> : null}
            <chakra.p>{'Every quarter uses your answers as they are today, such as your scores and your plan. What you paid and what came back are read from that quarter\'s statements.'}</chakra.p>
            <chakra.p>Prices change during the year, most in January, so a step between two quarters can be new prices. A lower score shows as less coming back.</chakra.p>
          </chakra.div>
        </>
      ) : null}
    </chakra.section>
  );
}
