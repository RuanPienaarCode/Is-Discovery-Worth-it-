/* The Benefits page, as React: what Discovery gives this person with their
   setup, which of those they say they actually use, and what that is worth
   to them.

   The statement (model.js buildStatement) already weighs each benefit:
   st.benefits[id] = { level, suggested, why, full, counted, available,
   reason, note }, in rands a year. This page only shows it and lets the
   person change a level. An answer the person gives is stored even when it
   equals the suggestion, so a confirmed "I use it" never flips when later
   statements suggest something else; "Use our suggestion" removes it again.

   The same markup the old renderBenefits drew (src/css/benefits.css under
   .dc-ben); the pure helpers stay in src/ui-benefits.js.

   <Benefits s st save rerender period milesUse />: s = plugin settings
   (mutable), st = buildStatement result, save = async () persisting
   settings, rerender = () redraw the page, period = 'annual' | 'monthly',
   milesUse = the "How do you spend your Miles?" answers (default
   MILES_USE). */
import React, { useEffect, useRef, useState } from 'react';
import { Mark, chakra } from './kit';

const { money } = require('../format');
const { GROUPS, levelOf, offerText } = require('../benefits');
const {
  benefitTotals, setLevel, clearLevel, hasAnswer, perOf, suggestedOf, amount, shareLine, oneLiner, shortReason, plainWords, zeroReason,
  refocus, cancelRefocus, view, moreOpen, LEVELS, MARK_OF, MILES_USE,
} = require('../ui-benefits');

const NAMES = { full: 'I use it', half: 'Sometimes', none: 'Not for me' };
let uid = 0;

/* A button that shows and hides the region after it without a redraw of
   the page, and says what it opens ("How this works"); its open state is
   kept by key in moreOpen. */
function MoreToggle({ k, regionId, name, children }) {
  const [, bump] = useState(0);
  const open = moreOpen.has(k);
  return (
    <>
      <chakra.button
        className="dc-ben-more" type="button" aria-controls={regionId} aria-expanded={String(open)}
        onClick={e => { e.preventDefault(); if (moreOpen.has(k)) moreOpen.delete(k); else moreOpen.add(k); bump(n => n + 1); }}
      >{open ? 'Hide: ' + name : name}</chakra.button>
      <chakra.div className="dc-ben-more-body" id={regionId} hidden={!open}>{children}</chakra.div>
    </>
  );
}

export function Benefits(props) {
  const { s, st, save, rerender, period } = props || {};
  const { per, label } = perOf(period);
  const [run] = useState(() => ++uid);
  /* a pick being saved: { id, value } — that benefit's answers show the pick
     and wait, disabled, until the save is done */
  const [busy, setBusy] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [, bump] = useState(0);
  const rootRef = useRef(null);
  /* after a pick is saved and the page drawn again, focus goes back to that
     benefit's chosen answer (the inputs were disabled while it saved) */
  const focusAfter = useRef(null);
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    const id = focusAfter.current;
    if (id === null) return;
    focusAfter.current = null;
    refocus(scopeOf() || rootRef.current, id);
  }, [focusTick]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; cancelRefocus(); };
  }, []);

  const t = benefitTotals(st);

  /* where to look for the redrawn page: the page wrapper outlives a redraw */
  const scopeOf = () => { const r = rootRef.current; return (r && r.closest('.dc-page')) || null; };
  const done = async (id, scope) => {
    if (typeof rerender === 'function') await rerender();
    /* still on the page: focus once React has drawn the answers enabled
       again; drawn anew by the page (this one unmounted): look there now,
       with refocus's own one retry */
    if (mounted.current) { focusAfter.current = id; setFocusTick(n => n + 1); }
    else refocus(scope, id);
  };

  async function choose(id, value) {
    /* the click and the change of one tap both land here: the second has nothing to do */
    if (s && s.benefits && s.benefits[id] === value) return;
    const scope = scopeOf();
    setBusy({ id, value });
    try {
      setLevel(s, id, value);
      if (typeof save === 'function') await save();
    } finally {
      setBusy(null);
    }
    await done(id, scope);
  }

  async function pickMiles(value) {
    const scope = scopeOf();
    setBusy({ id: 'milesPlus', value });
    try {
      s.milesUse = value;
      if (typeof save === 'function') await save();
    } finally {
      setBusy(null);
    }
    await done('milesPlus', scope);
  }

  /* back to the suggestion: forget the stored answer and redraw */
  async function reset(id) {
    const scope = scopeOf();
    setResetting(id);
    try {
      clearLevel(s, id);
      if (typeof save === 'function') await save();
    } finally {
      setResetting(null);
    }
    await done(id, scope);
  }

  /* I use it / Sometimes / Not for me, as real radios */
  function levelChoice(b, titleId, suggested, level) {
    const wait = busy && busy.id === b.id;
    const showing = wait ? busy.value : level;
    const name = `dc-ben-${run}-${b.id}-level`;
    return (
      <>
        <chakra.div className="dc-ben-seg" role="radiogroup" aria-labelledby={titleId}>
          {LEVELS.map(o => (
            <chakra.label key={o.value} className={'dc-ben-opt' + (o.value === showing ? ' is-on' : '')}>
              <chakra.input
                className="dc-ben-in" type="radio" name={name} value={o.value} checked={o.value === showing} disabled={!!wait} data-ben={b.id}
                onChange={e => { if (e.target.checked) choose(b.id, o.value); }}
                /* a tap on the answer already showing, with nothing stored yet,
                   confirms it: it goes the way a change does, so it is kept
                   and not left to the suggestion */
                onClick={e => { if (e.currentTarget.checked && o.value === level && !hasAnswer(s, b.id)) choose(b.id, o.value); }}
              />
              <chakra.span className="dc-ben-opt-t">
                <chakra.span className="dc-ben-opt-l">{o.label}</chakra.span>
                {o.value === suggested ? <chakra.span className="dc-ben-sug">we suggest this</chakra.span> : null}
              </chakra.span>
            </chakra.label>
          ))}
        </chakra.div>
        {/* an answer of yours is kept; a way back to what the statements suggest */}
        {hasAnswer(s, b.id) ? (
          <chakra.button
            className="dc-ben-reset" type="button" data-ben-reset={b.id} disabled={resetting === b.id}
            aria-label={`Use our suggestion for ${b.label}: ${NAMES[suggested]}`}
            onClick={e => { e.preventDefault(); reset(b.id); }}
          >{`Use our suggestion: ${NAMES[suggested]}`}</chakra.button>
        ) : null}
      </>
    );
  }

  /* How do you spend your Miles? Four real radios; the answer is saved to
     settings.milesUse and the page drawn again. */
  function milesChoice() {
    const wait = busy && busy.id === 'milesPlus';
    const showing = wait ? busy.value : s.milesUse;
    const name = `dc-ben-${run}-miles-use`;
    return (
      <chakra.fieldset className="dc-ben-how">
        <chakra.legend className="dc-ben-how-l">How do you spend your Miles?</chakra.legend>
        <chakra.div className="dc-ben-how-opts">
          {(props.milesUse || MILES_USE).map(o => (
            <chakra.label key={o.value} className={'dc-ben-how-opt' + (showing === o.value ? ' is-on' : '')}>
              <chakra.input
                className="dc-ben-how-in" type="radio" name={name} value={o.value} checked={showing === o.value} disabled={!!wait} data-ben="milesPlus"
                onChange={e => { if (e.target.checked) pickMiles(o.value); }}
              />
              <chakra.span className="dc-ben-how-t">{o.label}</chakra.span>
            </chakra.label>
          ))}
        </chakra.div>
      </chakra.fieldset>
    );
  }

  function card({ b, x }) {
    const suggested = suggestedOf(x);
    const level = levelOf(s, b.id, x.suggested);
    const titleId = `dc-ben-${run}-${b.id}`;
    /* Spending your Miles: the question is how, not how much; a Miles
       statement already says, so then there is nothing to ask */
    const milesHow = b.id === 'milesPlus';
    const fromStatement = milesHow && st && st.mileSource === 'statement';
    const big = (text, n, cls) => (
      <chakra.div className={'dc-ben-amt ' + cls + (amount(n) < 0.5 ? ' is-zero' : '')}>
        <chakra.span className="dc-ben-amt-l">{text}</chakra.span>
        <chakra.span className="dc-ben-amt-n">
          <chakra.span className="dc-ben-amt-r">{money(per(amount(n)))}</chakra.span>
          <chakra.span className="dc-ben-amt-per">{label}</chakra.span>
        </chakra.span>
      </chakra.div>
    );
    /* why a card counts R0: your answer, or what H2's model found */
    const why = amount(x.counted) < 0.5 ? zeroReason(s, b, x, level) : '';
    return (
      <chakra.article key={b.id} className="dc-ben-card" data-ben-card={b.id}>
        <chakra.div className="dc-ben-card-head">
          {MARK_OF[b.id] ? <chakra.span className="dc-ben-mark"><Mark name={MARK_OF[b.id]} /></chakra.span> : null}
          <chakra.h4 className="dc-ben-card-h" id={titleId}>{b.label}</chakra.h4>
        </chakra.div>
        <chakra.p className="dc-ben-one">{fromStatement ? 'Read from your Miles statement' : oneLiner(b, s)}</chakra.p>
        {milesHow && !fromStatement ? milesChoice() : !milesHow ? levelChoice(b, titleId, suggested, level) : null}
        <chakra.div className="dc-ben-worth">
          {big('If you use it fully', x.full, 'is-full')}
          {big('What we count', x.counted, 'is-got')}
        </chakra.div>
        {why ? <chakra.p className="dc-ben-zero">{why}</chakra.p> : null}
        <MoreToggle k={'card:' + b.id} regionId={`dc-ben-${run}-${b.id}-more`} name="How this works">
          <chakra.p className="dc-ben-offer">{plainWords(offerText(b, s) || b.offer || '')}</chakra.p>
          {b.needs ? <chakra.p className="dc-ben-small">{'What you need: ' + plainWords(b.needs)}</chakra.p> : null}
          {x.why ? <chakra.p className="dc-ben-why">{'From your statements: ' + plainWords(x.why)}</chakra.p> : null}
          {x.note ? <chakra.p className="dc-ben-small">{'Part of this does not count for you. ' + plainWords(x.note)}</chakra.p> : null}
          {b.measuredBy ? <chakra.p className="dc-ben-small">{'How we find out: ' + plainWords(b.measuredBy)}</chakra.p> : null}
        </MoreToggle>
      </chakra.article>
    );
  }

  const fig = (title, n, cls, sub) => (
    <chakra.div className={'dc-ben-fig ' + cls + (amount(n) < 0.5 ? ' is-zero' : '')}>
      <chakra.p className="dc-ben-fig-t">{title}</chakra.p>
      <chakra.p className="dc-ben-fig-v">
        <chakra.span className="dc-ben-fig-n">{money(per(n))}</chakra.span>
        <chakra.span className="dc-ben-fig-per">{' ' + label}</chakra.span>
      </chakra.p>
      {sub ? <chakra.p className="dc-ben-fig-sub">{sub}</chakra.p> : null}
    </chakra.div>
  );

  /* the page's own head (bottom-line.js) gives the title and its one line, so
     none is drawn here */
  return (
    <chakra.section ref={rootRef} className="dc-ben">
      {!t.available.length
        ? <chakra.p className="dc-ben-empty">Your setup has none of these benefits. Change your products or Vitality on the Inputs tab.</chakra.p>
        : (
          <>
            <chakra.div className="dc-ben-figs">
              {fig('Available to you', t.full, 'is-offer', '')}
              {fig('You actually get', t.counted, 'is-got', shareLine(t.full, t.counted))}
            </chakra.div>
            {GROUPS.map(g => {
              const rows = t.available.filter(r => r.b.group === g.id);
              if (!rows.length) return null;
              return (
                <chakra.section key={g.id} className="dc-ben-group">
                  <chakra.h3 className="dc-ben-group-h">{g.label}</chakra.h3>
                  <chakra.div className="dc-ben-cards">{rows.map(card)}</chakra.div>
                </chakra.section>
              );
            })}
          </>
        )}
      {t.unavailable.length ? (
        <chakra.details className="dc-ben-off" open={view.offOpen} onToggle={e => { if (view.offOpen !== e.currentTarget.open) { view.offOpen = e.currentTarget.open; bump(n => n + 1); } }}>
          <chakra.summary className="dc-ben-off-sum">{`Not available with your setup (${t.unavailable.length})`}</chakra.summary>
          <chakra.ul className="dc-ben-off-list">
            {t.unavailable.map(({ b, x }) => (
              <chakra.li key={b.id} className="dc-ben-off-item">
                <chakra.p className="dc-ben-off-h">{b.label}</chakra.p>
                {x.reason ? <chakra.p className="dc-ben-one">{plainWords(shortReason(x.reason))}</chakra.p> : null}
                <MoreToggle k={'off:' + b.id} regionId={`dc-ben-${run}-${b.id}-offmore`} name="Why it is not available">
                  {b.offer ? <chakra.p className="dc-ben-offer">{plainWords(b.offer)}</chakra.p> : null}
                  {x.reason ? <chakra.p className="dc-ben-small">{'Why not: ' + plainWords(x.reason)}</chakra.p> : null}
                </MoreToggle>
              </chakra.li>
            ))}
          </chakra.ul>
        </chakra.details>
      ) : null}
    </chakra.section>
  );
}

export { cancelRefocus };
