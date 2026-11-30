/* "Type in my numbers": the questions for someone with no Budget-plugin
   budget. One question per screen, Back and Next, in the first-run
   questions' look (the .dc-onb classes). The steps, the checks on what is
   typed and what is stored are in src/manual-form.js.

   <ManualForm settings save onDone onLeave now />: the controller renders it
   into a <main class="dc-main dc-main-solo"> it owns and keeps it mounted,
   so the step and what is typed live in here. onLeave: "Not now" — the
   caller goes back to the empty screen. now: a function giving today's Date
   (default: the device clock); the published fee shown is the one in force
   that day (the bank's fees change on 1 Jan 2027).

   Each new screen is a fresh card (its key changes), as the old code built
   the card again; a tick or a pick on the same screen only updates it. */
import React, { useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Icon, Btn } from './kit.jsx';
import { RadioGroup, OnbCheck } from './Onboarding.jsx';

const { money } = require('../format');
const { PRODUCT_NAMES } = require('../detect');
const { SUITES } = require('../rates');
const { publishedFees } = require('../manual');
const { reduced, nextUid } = require('../onboarding');
const { IDS, ICONS, BANK_KINDS, joinWords, manualStart, manualDraft, manualQuestionsOf, manualStepIds, manualCommit, typedCounts } = require('../manual-form');

/* "Where to find it", and that a blank is not counted */
function Where({ text, noBlank }) {
  return (
    <>
      <p className="dc-onb-hint dc-man-where">
        <Icon name="search" className="dc-man-where-icon" />
        <span>{text}</span>
      </p>
      {noBlank ? null : <p className="dc-onb-hint">A blank answer is not counted.</p>}
    </>
  );
}

export function ManualForm(props) {
  const [, redraw] = useReducer(x => x + 1, 0);
  const live = useRef(props);
  live.current = props;
  const [st] = useState(() => Object.assign(manualStart(props.settings), { settings: props.settings, headId: `dc-man-h-${nextUid()}`, drawn: 0, focus: false }));
  const { settings } = st;
  const today = () => (typeof live.current.now === 'function' ? live.current.now() : new Date());
  const head = useRef(null);
  const cardRef = useRef(null);

  const draft = () => manualDraft(st, settings);
  const questions = () => manualQuestionsOf(st, settings);
  const stepIds = () => manualStepIds(st, settings);

  /* a new screen: a fresh card; focusHead moves the reader to its heading,
     or to the field that was refused */
  function draw(focusHead) { st.drawn++; st.focus = !!focusHead; redraw(); }
  function setBusy(on) { st.busy = on; redraw(); }

  async function next() {
    if (st.busy) return;
    const ids = stepIds();
    const id = ids[st.step];
    if (!manualCommit(st, settings, id)) { draw(true); return; }
    if (id === 'done') settings.manual = Object.assign({}, settings.manual, { done: true });
    setBusy(true);
    try { await live.current.save(); } finally { setBusy(false); }
    if (id === 'done') { if (live.current.onDone) live.current.onDone(); return; }
    st.step = Math.min(st.step + 1, stepIds().length - 1);
    draw(true);
  }
  function back() {
    if (st.busy || st.step === 0) return;
    st.error = ''; st.badKey = '';
    st.step--;
    draw(true);
  }

  const set = fn => v => { fn(v); redraw(); };

  /* one amount field: its label, R, and what is typed */
  function amountField(key, label, per) {
    return (
      <label key={key} className="dc-onb-field">
        <span className="dc-onb-field-label">{`${label} (R ${per === 'year' ? 'a year' : 'a month'})`}</span>
        <input className="dc-onb-num" type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" spellCheck={false}
          defaultValue={st.text[key] || ''} data-key={key} aria-invalid={st.badKey === key ? 'true' : undefined}
          onChange={e => { st.text[key] = e.target.value; e.target.removeAttribute('aria-invalid'); }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); next(); } }} />
      </label>
    );
  }

  function moneyScreen(q) {
    return {
      h: q.title,
      lead: q.lead,
      body: (
        <>
          <fieldset className="dc-onb-group">
            <legend className="dc-onb-legend">{q.fields.length > 1 ? 'Each shop on its own' : q.fields[0].label}</legend>
            <div className="dc-onb-fields">{q.fields.map(f => amountField(f.key, f.label, q.per))}</div>
          </fieldset>
          {q.id === 'gap' ? (
            <OnbCheck cls="dc-onb-opt dc-man-tick" checked={st.gapInHealth} onChange={set(on => { st.gapInHealth = on; })}>
              <span className="dc-onb-opt-text"><span className="dc-onb-opt-label">It is part of my Discovery Health debit order</span></span>
            </OnbCheck>
          ) : null}
          <Where text={q.where} />
        </>
      ),
    };
  }

  const SCREENS = {
    products: () => ({
      h: 'Which Discovery products do you have?',
      lead: 'Tick each one. Only these get questions and a page.',
      body: (
        <>
          <div className="dc-onb-products">
            {IDS.map(id => (
              <OnbCheck key={id} cls={'dc-onb-opt dc-onb-prod dc-p-' + id} checked={!!st.picked[id]} onChange={set(on => { st.picked[id] = on; })}>
                <span className="dc-onb-opt-text">
                  <span className="dc-onb-opt-label">
                    <Icon name={ICONS[id]} className="dc-onb-prod-icon" />
                    <span>{PRODUCT_NAMES[id]}</span>
                  </span>
                </span>
              </OnbCheck>
            ))}
          </div>
          <p className="dc-onb-hint">Your answers are a rough average month. They stay in this plugin's settings, on this device.</p>
        </>
      ),
    }),
    bankKind: () => ({
      h: 'What do you have at Discovery Bank?',
      lead: 'It decides your fees and rewards.',
      body: <RadioGroup legend="Your Discovery Bank product" options={BANK_KINDS} value={st.bankKind} onChange={set(v => { st.bankKind = v; })} />,
    }),
    tier: () => {
      const isCard = st.bankKind === 'card';
      const list = isCard ? SUITES.filter(t => t.creditCard) : SUITES;
      if (!list.some(t => t.id === st.tier)) st.tier = 'Black';
      return {
        h: isCard ? 'Which package is your credit card?' : 'Which Discovery Bank package?',
        lead: 'The package sets your fees and your Miles.',
        body: (
          <RadioGroup legend={isCard ? 'Your credit card package' : 'Your package'}
            hint="Where to find it: the Discovery app, or the top of your Discovery Bank statement."
            options={list.map(t => ({ value: t.id, label: (isCard ? t.creditCard.label : t.label) || t.id }))}
            value={st.tier} onChange={set(v => { st.tier = v; })} />
        ),
      };
    },
    fees: q => {
      /* read once when the screen is drawn: picking "I will type" only shows
         the field */
      if (!st.pub || st.pub.drawn !== st.drawn) st.pub = { drawn: st.drawn, fees: publishedFees(draft(), today()) };
      const pub = st.pub.fees;
      return {
        h: q.title,
        lead: q.lead,
        body: (
          <>
            <div className="dc-man-fees">
              <RadioGroup legend="Your monthly fees"
                options={[
                  { value: 'published', label: 'The published fee for my package', hint: `${money(pub.total)} a month for the ${pub.label}${pub.vitalityMoney ? ', Vitality Money included' : ''}` },
                  { value: 'typed', label: 'I will type what I pay' },
                ]}
                value={st.feesHow} onChange={set(v => { st.feesHow = v; })} />
              <div className="dc-onb-fields dc-man-fee-field" hidden={st.feesHow !== 'typed'}>
                {st.feesHow === 'typed' ? amountField('fees', 'Fees', 'month') : null}
              </div>
            </div>
            <Where text={q.where} noBlank />
          </>
        ),
      };
    },
    done: () => {
      const { typed, asked } = typedCounts(st, settings);
      const items = [`You have ${joinWords(IDS.filter(p => st.picked[p]).map(p => PRODUCT_NAMES[p]))}.`];
      if (st.picked.bank && st.bankKind !== 'savings') {
        const pub = publishedFees(draft(), today());
        items.push(st.feesHow === 'typed' ? 'Bank fees are what you typed.' : `Bank fees are the published ${money(pub.total)} a month for the ${pub.label}.`);
      }
      items.push(`You typed ${typed} of ${asked} amounts. The figures use only those, as a normal month.`);
      return {
        h: 'Your numbers are in',
        lead: settings.onboarded ? 'Next, the figures.' : 'Next, a few questions about Vitality and your plan. Then the figures.',
        body: (
          <>
            <ul className="dc-onb-points">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
            <p className="dc-onb-hint">You can change any of them later on the Inputs tab, under Your typed numbers.</p>
          </>
        ),
      };
    },
  };

  const ids = stepIds();
  if (st.step > ids.length - 1) st.step = ids.length - 1;
  const id = ids[st.step];
  const q = questions().find(x => x.id === id);
  const screen = SCREENS[id] ? SCREENS[id](q) : moneyScreen(q);

  useLayoutEffect(() => {
    if (!st.focus) return;
    st.focus = false;
    const card = cardRef.current;
    const bad = st.badKey && card && card.querySelector ? card.querySelector(`input[data-key="${st.badKey}"]`) : null;
    const n = bad || head.current;
    if (n) n.focus({ preventScroll: false });
  });

  return (
    <section className="dc-onb dc-man" aria-labelledby={st.headId}>
      <div className="dc-onb-top">
        <div className="dc-onb-progress">
          <p className="dc-onb-stepno">{id === 'done' ? 'All done' : `Question ${st.step + 1}`}</p>
        </div>
        <Btn className="dc-onb-skip" label="Not now" onClick={() => { if (!st.busy && live.current.onLeave) live.current.onLeave(); }} disabled={st.busy} />
      </div>
      <div key={st.drawn} ref={cardRef} className={'dc-onb-card' + (reduced() ? '' : ' is-animated')} data-step={id}>
        <h2 ref={head} className="dc-onb-h" id={st.headId} tabIndex={-1}>{screen.h}</h2>
        <p className="dc-onb-lead">{screen.lead}</p>
        <div className="dc-onb-body">{screen.body}</div>
        {st.error ? <p className="dc-onb-error" role="alert">{st.error}</p> : null}
      </div>
      <div className="dc-onb-nav">
        {st.step > 0 ? <Btn className="dc-onb-btn is-quiet" label="Back" icon="arrow-left" onClick={back} disabled={st.busy} /> : <span className="dc-onb-nav-gap" />}
        <Btn className="dc-onb-btn is-primary" label={id === 'done' ? (settings.onboarded ? 'Show me the numbers' : 'Next') : 'Next'} icon={id === 'done' ? 'check' : 'arrow-right'} onClick={next} disabled={st.busy} />
      </div>
    </section>
  );
}
