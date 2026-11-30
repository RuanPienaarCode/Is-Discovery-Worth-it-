/* "How to get more out of Discovery": one card per lever (src/levers.js
   computeLevers), as React. The same markup the old renderLevers drew (the
   look is src/css/levers.css under .dc-lev); the words and figureOf stay in
   src/ui-levers.js.

   <Levers {...pageCtx} levers limit onAll heading /> with pageCtx = { s,
   period ('annual'|'monthly'), money, per, save, rerender, now } and:
     limit    show only the first `limit` levers (the Overview's top 3)
     onAll    with limit: a button "All ways to get more" when there are
              more levers than shown; onAll() is called when it is pressed
     heading  false to leave the heading out (the page draws its own), or
              other heading text */
import React, { useState } from 'react';
import { Icon, chakra } from './kit';

const { figureOf, HEADING, NONE, OPEN } = require('../ui-levers');

let seq = 0;

function LeverCard({ lever, ctx }) {
  /* which levers' "How it works" is open, by lever id, is kept in the
     module's OPEN set, so it outlives a page redraw and a tab switch */
  const [, bump] = useState(0);
  const [id] = useState(() => 'dc-lev-body-' + (++seq));
  const on = OPEN.has(lever.id);
  const f = figureOf(lever, ctx);
  return (
    <chakra.article className={'dc-lev-card is-' + (lever.kind || 'habit')}>
      <chakra.h3 className="dc-lev-title">{lever.title}</chakra.h3>
      {lever.line ? <chakra.p className="dc-lev-line">{lever.line}</chakra.p> : null}
      <chakra.p className="dc-lev-fig">
        <chakra.span className="dc-lev-amt">{f.amount}</chakra.span>
        <chakra.span className="dc-lev-per">{f.label}</chakra.span>
      </chakra.p>
      <chakra.button
        className="dc-lev-btn" type="button" aria-controls={id} aria-expanded={String(on)}
        onClick={e => { e.preventDefault(); if (OPEN.has(lever.id)) OPEN.delete(lever.id); else OPEN.add(lever.id); bump(n => n + 1); }}
      >
        <chakra.span className="dc-lev-btn-t">How it works</chakra.span>
        <chakra.span className="dc-lev-chev"><Icon name={on ? 'chevron-up' : 'chevron-down'} /></chakra.span>
      </chakra.button>
      <chakra.div className="dc-lev-body" id={id} hidden={!on}>
        {lever.how ? <chakra.p className="dc-lev-how">{lever.how}</chakra.p> : null}
        {lever.needs ? <chakra.p className="dc-lev-needs">{lever.needs}</chakra.p> : null}
      </chakra.div>
    </chakra.article>
  );
}

export function Levers(props) {
  const c = props || {};
  const levers = Array.isArray(c.levers) ? c.levers.filter(l => l && l.gain > 0) : [];
  const head = c.heading !== false
    ? <chakra.h2 className="dc-lev-h">{typeof c.heading === 'string' && c.heading ? c.heading : HEADING}</chakra.h2>
    : null;
  if (!levers.length) {
    return (
      <chakra.section className="dc-lev">
        {head}
        <chakra.p className="dc-lev-none">{NONE}</chakra.p>
      </chakra.section>
    );
  }
  const limit = Number.isFinite(c.limit) && c.limit > 0 ? Math.floor(c.limit) : levers.length;
  return (
    <chakra.section className="dc-lev">
      {head}
      <chakra.div className="dc-lev-cards">
        {levers.slice(0, limit).map(l => <LeverCard key={l.id} lever={l} ctx={c} />)}
      </chakra.div>
      {levers.length > limit && typeof c.onAll === 'function'
        ? <chakra.button className="dc-lev-all" type="button" onClick={e => { e.preventDefault(); c.onAll(); }}><chakra.span>All ways to get more</chakra.span></chakra.button>
        : null}
    </chakra.section>
  );
}
