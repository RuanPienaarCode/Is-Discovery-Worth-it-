/* The first-run questions. One question per screen, Back and Next, a plain
   "Question N" (the total moves as you tick products, so none is shown), and
   "Skip the questions". Works down to 320px wide. The screens and their
   order are listed in src/onboarding.js, with the word lists and helpers.

   <Onboarding settings budget detected measured statement save onDone skip
   manual />: the controller renders it into a <main class="dc-main
   dc-main-solo"> it owns and keeps it mounted while onboarding, so a
   refresh does not restart it: the step and the answers so far live in
   here. The data it asks about is read from the props it was first given.
   skip: screen ids to leave out (typed-numbers mode has already asked the
   products and the bank package, ManualForm.jsx). manual: true when the
   figures were typed in, not read from statements: the words about
   statements are said about the typed figures (src/manual.js).

   Each Next writes the answers to settings and awaits save(), so closing the
   page half way keeps what was answered. A benefit level you chose is stored
   even when it equals the suggestion, so a confirmed "I use it" never flips
   later; a row you did not touch stays on the suggestion.

   Each new screen is a fresh card (its key changes), as the old code built
   the card again; a tick or a pick on the same screen only updates it. */
import React, { useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Icon, Btn, cx } from './kit.jsx';

const { money, parseTyped, showTyped, monthLabel } = require('../format');
const { plainWords } = require('../ui-benefits');
const { welcomeWasShown } = require('../welcome');
const { STATUSES } = require('../constants');
const { healthPremium, HEALTH_PLANS, HEALTH_OWN } = require('../compare');
const { PRODUCT_NAMES, detectProducts, detectBanking, resolveProducts, resolveVitality, guessHealthPlan, resolveSuite } = require('../detect');
const { rewordTree } = require('../manual');
const {
  IDS, ICONS, PLAN_FAMILIES, planFamily, LEVELS, suitesList, benefitsFor, benefitQuestion, statusProblemsOf,
  MILES_USE, CHECKS, INSURE_PLANS, HOME_COVER, BANK_KINDS, BANK_KIND_WORDS, WHERE, joinWords, reduced, nextUid, NOTICE_LINE,
} = require('../onboarding');

/* A group of real radio buttons in a fieldset: the legend is its question,
   and the arrow keys, the keyboard and screen readers all work. The longer
   reason (more) waits behind a button that says what it opens; which ones
   are open is kept in `opened` (a Set the caller owns) across screens. */
export function RadioGroup({ legend, hint, more, moreLabel, moreKey, opened, options, value, onChange, compact, cls, ...rest }) {
  const [n] = useState(nextUid);
  const [, bump] = useReducer(x => x + 1, 0);
  const name = `dc-onb-${n}`;
  const moreId = `dc-onb-more-${n}`;
  const on = !!(more && opened && opened.has(moreKey));
  const label = moreLabel || 'Why we suggest this';
  const rows = [];
  let lastGroup = null;
  for (const opt of options) {
    /* a header before the first option of each group (the plan families) */
    if (opt.group && opt.group !== lastGroup) { rows.push(<p key={'h:' + opt.group} className="dc-onb-opts-h">{opt.group}</p>); lastGroup = opt.group; }
    /* a tap on the answer that is already ticked counts too: it confirms it
       (a benefit you said you use is then kept, not left to the suggestion) */
    const pick = e => { if (e.target.checked) onChange(opt.value); };
    rows.push(
      <label key={'o:' + opt.value} className={cx('dc-onb-opt', opt.value === value && 'is-on')}>
        <input className="dc-onb-in" type="radio" name={name} value={opt.value} checked={opt.value === value} onChange={pick} onClick={pick} />
        <span className="dc-onb-opt-text">
          <span className="dc-onb-opt-label">{opt.label}</span>
          {opt.hint ? <span className="dc-onb-opt-hint">{opt.hint}</span> : null}
        </span>
      </label>,
    );
  }
  return (
    <fieldset className={'dc-onb-group' + (cls ? ' ' + cls : '')} {...rest}>
      <legend className="dc-onb-legend">{legend}</legend>
      {hint ? <p className="dc-onb-hint">{hint}</p> : null}
      {more ? (
        <>
          <button className="dc-onb-more" type="button" aria-controls={moreId} aria-expanded={String(on)} onClick={e => {
            e.preventDefault();
            if (opened.has(moreKey)) opened.delete(moreKey); else opened.add(moreKey);
            bump();
          }}>{on ? 'Hide: ' + label : label}</button>
          <p className="dc-onb-hint dc-onb-more-body" id={moreId} hidden={!on}>{more}</p>
        </>
      ) : null}
      <div className={'dc-onb-opts' + (compact ? ' is-compact' : '')}>{rows}</div>
    </fieldset>
  );
}

/* dom.js checkRow with the questions' look: a real checkbox in a label,
   the box also .dc-onb-in. onChange(checked) runs after the box flipped. */
export function OnbCheck({ cls, checked, onChange, children }) {
  return (
    <label className={cx(cls, checked && 'is-on')}>
      <input className="dc-check dc-onb-in" type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/* what the questions start from: the answers given before, else what the
   budget shows */
function startState(ctx) {
  const { settings, budget, statement } = ctx;
  const detected = ctx.detected || detectProducts(budget);
  const picked = resolveProducts(settings, detected);
  /* a product you stopped paying for is not ticked for you (you can still
     tick it); an answer you gave before is left as it was */
  for (const id of IDS) {
    const d = detected[id];
    if (d && d.ended && typeof (settings.products || {})[id] !== 'boolean') picked[id] = false;
  }
  const banking = detectBanking(budget);
  const vit = resolveVitality(settings, detected, banking);
  /* the tier the page will count with if you skip: detect.resolveSuite when
     it is there, else what the account notes show until you answered */
  const startTier = () => {
    if (typeof resolveSuite === 'function') {
      const t = resolveSuite(settings, banking);
      if (t) return t;
    }
    return (settings.bankKind ? settings.suite : banking.tier || settings.suite) || 'Black';
  };
  return {
    settings, budget, statement, detected, picked, banking,
    headId: `dc-onb-h-${nextUid()}`,
    showHello: !welcomeWasShown(),
    skipIds: new Set(ctx.skip || []),
    manual: !!ctx.manual,
    /* which "Why we suggest this" notes are open, across screens */
    opened: new Set(),
    /* the card's key: a new one for each screen drawn */
    drawn: 0,
    focus: false,
    step: 0,
    error: '',
    /* once the bank question has been answered, what is stored is the answer */
    bankKind: settings.bankKind || banking.kind || '',
    tier: startTier(),
    vm: vit.money,
    vh: vit.health,
    vd: vit.drive,
    status: Object.assign({ money: 'Blue', health: 'Blue', drive: 'Blue' }, settings.status || {}),
    gapAge: showTyped((settings.members || {}).oldestAge),
    adults: showTyped((settings.members || {}).adults || 1),
    children: showTyped((settings.members || {}).children || 0),
    plan: (settings.health || {}).plan || '',
    planTouched: !!(settings.health || {}).plan,
    levels: {},
    milesUse: settings.milesUse || '',
    cond: Object.assign({ checks: '', gym36: null, insurePlan: '', homeCover: '' }, settings.conditions || {}),
    busy: false,
  };
}

/* "You stopped paying in May 2026": the month a product's payments ended,
   '' when it ended at an unknown month, null when it did not end */
function endedMonth(d) {
  const e = d && d.ended;
  if (!e) return null;
  const src = typeof e === 'string' ? e : d.lastPaid || d.last || '';
  return /^\d{4}-\d{2}/.test(String(src)) ? monthLabel(String(src).slice(0, 7)) : '';
}

export function Onboarding(props) {
  const [, redraw] = useReducer(x => x + 1, 0);
  const [st] = useState(() => startState(props));
  const live = useRef(props);
  live.current = props;
  const head = useRef(null);
  const cardRef = useRef(null);
  const { settings, budget, statement, detected, picked, banking, opened, manual } = st;

  /* a Miles statement already says what your Miles bought */
  const milesKnown = () => !!(statement && statement.mileSource === 'statement');
  /* Vitality as answered so far; a programme only counts with its product */
  const vitNow = () => ({ money: !!(picked.bank && st.vm), health: !!(picked.health && st.vh), drive: !!(picked.insure && st.vd) });
  /* Spending your Miles has its own question (milesUse), so it is not asked
     again as "do you use it" */
  const benefitRows = () => benefitsFor(picked, settings, vitNow()).filter(b => b.id !== 'milesPlus');
  const stepIds = () => {
    /* the welcome screen already said what this is; the intro only shows
       when it was not on screen */
    const ids = st.showHello ? ['hello', 'products'] : ['products'];
    if (picked.bank) {
      ids.push('bankKind');
      if (st.bankKind !== 'savings') ids.push('tier');
      ids.push('vmQ');
      if (st.vm) ids.push('vmStatus');
      if (st.vm && !milesKnown()) ids.push('milesUse');
    }
    if (picked.health) {
      ids.push('household', 'plan', 'vhQ');
      if (st.vh) ids.push('vhStatus', 'checks', 'gym36');
    }
    if (picked.gap) ids.push('gapAge');
    if (picked.insure) {
      ids.push('insurePlan', 'homeCover', 'vdQ');
      if (st.vd) ids.push('vdStatus');
    }
    if (benefitRows().length) ids.push('benefits');
    ids.push('done');
    return st.skipIds.size ? ids.filter(id => !st.skipIds.has(id)) : ids;
  };

  /* the tiers you can pick: a credit card on its own has no Purple */
  const tiers = () => {
    const all = suitesList();
    const own = st.bankKind === 'card' && all.some(t => t.creditCard) ? all.filter(t => t.creditCard) : all;
    return own.map(t => {
      const part = st.bankKind === 'card' && t.creditCard ? t.creditCard : t;
      return { value: t.id, label: part.label || t.label || t.id, hint: Number.isFinite(part.fee) ? `${money(part.fee)} a month in fees` : '' };
    });
  };
  /* what Vitality Money costs you a month on the chosen tier, when known */
  const vmFee = () => {
    const t = suitesList().find(x => x.id === st.tier);
    const part = t && (st.bankKind === 'card' ? t.creditCard : t);
    const v = part && part.feeParts && part.feeParts.vitalityMoney;
    return Number.isFinite(v) ? v : null;
  };

  const members = () => {
    const a = parseTyped(st.adults), c = parseTyped(st.children);
    const whole = n => n !== null && Number.isFinite(n) && Math.floor(n) === n;
    if (!whole(a) || a < 1) return { error: 'Type how many adults are on the medical aid, as a whole number like 2.' };
    if (!whole(c) || c < 0) return { error: 'Type how many children are on the medical aid, as a whole number like 0 or 2.' };
    return { adults: a, children: c };
  };

  const discoveryPlans = () => HEALTH_PLANS.concat(HEALTH_OWN).filter(p => p.discovery);
  /* What guessHealthPlan says for these people: { guess, candidates, why }.
     guess is a plan only when it is sure (it has an id); when it is not, it
     may still name the plans that fit (candidates, as ids or plan objects). */
  function planGuess() {
    const m = members();
    if (m.error) return { m, guess: null, candidates: [], why: '' };
    const g = guessHealthPlan(budget, m, discoveryPlans());
    const guess = g && g.id ? g : null;
    const raw = g && Array.isArray(g.candidates) ? g.candidates : [];
    const candidates = raw.map(c => (typeof c === 'string' ? c : c && (c.id || (c.plan && c.plan.id)))).filter(Boolean);
    return { m, guess, candidates, why: g && g.why ? g.why : '' };
  }

  /* ── writing answers ── */
  /* → true when the screen's answers were good and have been kept */
  function commit(id) {
    st.error = '';
    if (id === 'products') {
      settings.products = Object.assign({}, settings.products);
      for (const p of IDS) settings.products[p] = !!picked[p];
    } else if (id === 'bankKind') {
      settings.bankKind = st.bankKind || null;
    } else if (id === 'tier') {
      settings.suite = st.tier;
      /* the tier is now an answer, not the default */
      settings.suiteAnswered = true;
    } else if (id === 'vmQ') {
      settings.vitality = Object.assign({}, settings.vitality, { money: st.vm });
    } else if (id === 'vmStatus') {
      settings.status = Object.assign({}, settings.status, { money: st.status.money });
    } else if (id === 'checks' || id === 'gym36' || id === 'insurePlan' || id === 'homeCover') {
      settings.conditions = Object.assign({}, settings.conditions, { [id]: st.cond[id] });
    } else if (id === 'milesUse') {
      settings.milesUse = st.milesUse;
    } else if (id === 'plan') {
      settings.health = Object.assign({}, settings.health);
      if (st.plan) settings.health.plan = st.plan; else delete settings.health.plan;
    } else if (id === 'household') {
      const m = members();
      if (m.error) { st.error = m.error; return false; }
      settings.members = Object.assign({}, settings.members, { adults: m.adults, children: m.children });
      /* the plan follows who is on the aid until you picked one yourself */
      settings.health = Object.assign({}, settings.health);
      if (st.plan) settings.health.plan = st.plan; else delete settings.health.plan;
    } else if (id === 'gapAge') {
      const a = parseTyped(st.gapAge);
      if (a !== null && (!Number.isFinite(a) || Math.floor(a) !== a || a < 16 || a > 110)) { st.error = 'Type the age in whole years, like 38. Leave it blank if you are not sure.'; return false; }
      settings.members = Object.assign({}, settings.members, { oldestAge: a });
    } else if (id === 'vhQ') {
      settings.vitality = Object.assign({}, settings.vitality, { health: st.vh });
    } else if (id === 'vhStatus') {
      settings.status = Object.assign({}, settings.status, { health: st.status.health });
    } else if (id === 'vdQ') {
      settings.vitality = Object.assign({}, settings.vitality, { drive: st.vd });
    } else if (id === 'vdStatus') {
      settings.status = Object.assign({}, settings.status, { drive: st.status.drive });
    } else if (id === 'benefits') {
      /* every level you chose is kept, even one equal to the suggestion, so
         a confirmed answer never flips when the budget changes; a row you
         did not touch stays on the suggestion */
      settings.benefits = Object.assign({}, settings.benefits);
      for (const b of benefitRows()) {
        if (st.levels[b.id] === undefined) continue;
        settings.benefits[b.id] = st.levels[b.id];
      }
    }
    return true;
  }

  /* what is shown for a benefit: your answer, else what the budget
     suggested, else "I use it" */
  function suggestedOf(b) {
    const s = statement && statement.benefits && statement.benefits[b.id];
    return (s && s.suggested) || 'full';
  }
  function levelOf(b) {
    if (st.levels[b.id]) return st.levels[b.id];
    const own = (settings.benefits || {})[b.id];
    return own || suggestedOf(b);
  }

  /* a new screen: a fresh card; focusHead moves the reader to its heading */
  function draw(focusHead) { st.drawn++; st.focus = !!focusHead; redraw(); }
  /* while a save is running: no second click, no Back */
  function setBusy(on) { st.busy = on; redraw(); }

  async function finish(skipped) {
    if (st.busy) return;
    setBusy(true);
    settings.onboarded = true;
    try { await live.current.save(); } finally { setBusy(false); }
    if (live.current.onDone) live.current.onDone(skipped === true);
  }

  async function next() {
    if (st.busy) return;
    const ids = stepIds();
    const id = ids[st.step];
    if (id === 'done') { await finish(false); return; }
    if (!commit(id)) { draw(true); return; }
    if (id !== 'hello') {
      setBusy(true);
      try { await live.current.save(); } finally { setBusy(false); }
    }
    st.step = Math.min(st.step + 1, stepIds().length - 1);
    draw(true);
  }

  function back() {
    if (st.busy || st.step === 0) return;
    st.error = '';
    st.step--;
    draw(true);
  }

  /* an answer on the screen: kept in st, the screen updated in place */
  const set = fn => v => { fn(v); redraw(); };

  function yesNo(legend, value, hint, onChange) {
    return (
      <RadioGroup legend={legend} hint={hint} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]}
        value={value ? 'yes' : 'no'} compact onChange={set(v => onChange(v === 'yes'))} />
    );
  }

  function statusGroup(key, legend) {
    return (
      <RadioGroup legend={legend} hint={`Where to find it: the Discovery app, then ${WHERE[key]}. If you are unsure, pick Blue (this lowers the estimate).`}
        options={STATUSES.map(s => ({ value: s, label: s }))} value={st.status[key]} compact onChange={set(v => { st.status[key] = v; })} />
    );
  }

  /* one number field on the household screen */
  function num(label, key) {
    const bad = st.error && ((key === 'adults' && /adults/.test(st.error)) || (key === 'children' && /children/.test(st.error)));
    return (
      <label className="dc-onb-field">
        <span className="dc-onb-field-label">{label}</span>
        <input className="dc-onb-num" type="text" inputMode="decimal" autoComplete="off" defaultValue={st[key]} aria-invalid={bad ? 'true' : undefined}
          onChange={e => { st[key] = e.target.value; e.target.removeAttribute('aria-invalid'); redraw(); }} />
      </label>
    );
  }

  /* ── screens: each gives its heading, its lead line and its body ── */
  const SCREENS = {
    hello: () => ({
      h: 'Is Discovery worth it for you?',
      lead: 'What Discovery costs you, against what comes back.',
      body: (
        <ul className="dc-onb-points">
          <li>Nothing leaves your vault.</li>
          <li>A benefit counts only if you use it.</li>
          <li>A minute of questions first.</li>
        </ul>
      ),
    }),

    products: () => ({
      h: 'Which Discovery products do you have?',
      lead: 'We ticked what your statements show. Fix anything wrong.',
      body: (
        <>
          <div className="dc-onb-products">
            {IDS.map(id => {
              const d = detected[id] || {};
              const gone = endedMonth(d);
              const note = gone !== null
                ? (gone ? `You stopped paying in ${gone}, so we did not tick it.` : 'You seem to have stopped paying, so we did not tick it.')
                : d.why || null;
              return (
                <OnbCheck key={id} cls={'dc-onb-opt dc-onb-prod dc-p-' + id} checked={!!picked[id]} onChange={set(on => { picked[id] = on; })}>
                  <span className="dc-onb-opt-text">
                    <span className="dc-onb-opt-label">
                      <Icon name={ICONS[id]} className="dc-onb-prod-icon" />
                      <span>{PRODUCT_NAMES[id]}</span>
                    </span>
                    {note ? <span className="dc-onb-opt-hint">{note}</span> : null}
                  </span>
                </OnbCheck>
              );
            })}
          </div>
          <p className="dc-onb-hint">Only ticked products get a page.</p>
        </>
      ),
    }),

    bankKind: () => ({
      h: 'What do you have at Discovery Bank?',
      lead: 'It decides your fees and rewards.',
      body: (
        <RadioGroup legend="Your Discovery Bank product" hint={banking.kind ? banking.why : 'Your statements do not say which one it is, so choose.'}
          options={BANK_KINDS} value={st.bankKind} onChange={set(v => { st.bankKind = v; })} />
      ),
    }),

    tier: () => {
      const isCard = st.bankKind === 'card';
      const opts = tiers();
      if (!opts.some(o => o.value === st.tier)) st.tier = opts.some(o => o.value === 'Black') ? 'Black' : opts[0].value;
      return {
        h: isCard ? 'Which package is your credit card?' : 'Which Discovery Bank package?',
        lead: 'The package sets your fees and your Miles.',
        body: (
          <RadioGroup legend={isCard ? 'Your credit card package' : 'Your package'}
            hint={banking.tier ? 'Your monthly fees match the package that is ticked. Change it if that is wrong.' : 'Your fees do not clearly match one package, so check yours.'}
            options={opts} value={st.tier} onChange={set(v => { st.tier = v; })} />
        ),
      };
    },

    vmQ: () => {
      const fee = vmFee();
      return {
        h: 'Do you have Vitality Money?',
        lead: `The monthly add-on${fee === null ? '' : ` (${money(fee)} a month on your package)`} for the bank's extra rewards.`,
        body: yesNo('Vitality Money', st.vm, manual ? 'Where to find it: the Discovery app, under Vitality Money.' : banking.vitalityMoney ? 'We saw Vitality Money payments in your statements.' : 'We saw no Vitality Money payment in your statements.', v => { st.vm = v; }),
      };
    },

    vmStatus: () => ({
      h: 'Your bank score',
      lead: 'Your bank score is your Vitality Money status, from Blue (the lowest) to Diamond.',
      body: statusGroup('money', 'Your bank score (Vitality Money status)'),
    }),

    milesUse: () => ({
      h: 'How do you mostly spend your Miles?',
      lead: 'Some ways make a Mile worth more.',
      body: <RadioGroup legend="How you spend your Miles" options={MILES_USE} value={st.milesUse} onChange={set(v => { st.milesUse = v; })} />,
    }),

    plan: () => {
      const { m, guess, candidates, why } = planGuess();
      /* a plan is chosen for you only when the guess is sure */
      if (!st.planTouched) st.plan = guess ? guess.id : '';
      const who = m.error ? '' : `for ${m.adults === 1 ? '1 adult' : m.adults + ' adults'}${m.children ? ' and ' + (m.children === 1 ? '1 child' : m.children + ' children') : ''}`;
      const all = discoveryPlans();
      const first = guess ? [] : candidates.map(id => all.find(p => p.id === id)).filter(Boolean);
      const option = (p, group) => {
        const price = m.error ? null : healthPremium(p, m, new Date());
        const text = price === null ? 'Price not listed' : `${money(price)} a month ${who}`;
        return { value: p.id, label: p.plan, group, hint: first.includes(p) ? `Could be yours. ${text}` : text };
      };
      /* the plans that could fit come first, then every plan under its family */
      const options = first.map(p => option(p, 'Plans that could be yours'));
      const rest = all.filter(p => !first.includes(p));
      const fams = PLAN_FAMILIES.filter(f => rest.some(p => planFamily(p) === f))
        .concat([...new Set(rest.map(planFamily))].filter(f => !PLAN_FAMILIES.includes(f)));
      for (const f of fams) for (const p of rest.filter(x => planFamily(x) === f)) options.push(option(p, `${f} plans`));
      options.push({ value: '', label: 'I am not sure', hint: 'You can set it later on the Inputs tab.' });
      return {
        h: 'Which Discovery Health plan are you on?',
        lead: 'It splits your debit order into medical aid and Vitality.',
        body: (
          <RadioGroup legend="Your Discovery Health plan"
            hint={guess ? guess.why : `We could not tell which plan; pick yours.${first.length ? ' The ones that could fit are first.' : ''}`}
            more={guess ? '' : why} moreLabel="Why we could not tell" moreKey="plan.why" opened={opened}
            options={options} value={st.plan} onChange={set(v => { st.plan = v; st.planTouched = true; })} />
        ),
      };
    },

    household: () => {
      /* the plan follows who is on the aid until you pick one yourself */
      const { guess } = planGuess();
      if (!st.planTouched) st.plan = guess ? guess.id : '';
      return {
        h: 'Who is on the medical aid?',
        lead: 'Plan prices depend on who is covered. Count yourself as one adult.',
        body: (
          <>
            <fieldset className="dc-onb-group">
              <legend className="dc-onb-legend">People on the medical aid</legend>
              <div className="dc-onb-fields">
                {num('Adults on the plan', 'adults')}
                {num('Children on the plan', 'children')}
              </div>
            </fieldset>
            <p className="dc-onb-hint dc-onb-guess" aria-live="polite">{guess && !st.planTouched ? guess.why : ''}</p>
            <p className="dc-onb-hint">We start you at 1 adult and 0 children. Change them if that is not you.</p>
          </>
        ),
      };
    },

    gapAge: () => ({
      h: 'How old is the oldest person on your gap cover?',
      lead: 'Gap cover costs more from 45, so it changes which prices fit you.',
      body: (
        <>
          <fieldset className="dc-onb-group">
            <legend className="dc-onb-legend">Age of the oldest person</legend>
            <div className="dc-onb-fields">
              <label className="dc-onb-field">
                <span className="dc-onb-field-label">Age in years</span>
                <input className="dc-onb-num" type="text" inputMode="numeric" pattern="[0-9]*" enterKeyHint="next" autoComplete="off" defaultValue={st.gapAge}
                  aria-invalid={st.error ? 'true' : undefined}
                  onChange={e => { st.gapAge = e.target.value; e.target.removeAttribute('aria-invalid'); }} />
              </label>
            </div>
          </fieldset>
          <p className="dc-onb-hint">Not sure? Leave it blank. The prices we show for other providers are for people under 45.</p>
        </>
      ),
    }),

    vhQ: () => ({
      h: 'Do you have Vitality Health?',
      lead: 'The add-on for gym and healthy food rewards.',
      body: yesNo('Vitality Health', st.vh, '', v => { st.vh = v; }),
    }),

    vhStatus: () => ({
      h: 'Your health score',
      lead: 'Your health score is your Vitality Health status, from Blue (the lowest) to Diamond.',
      body: statusGroup('health', 'Your health score (Vitality Health status)'),
    }),

    checks: () => ({
      h: 'Have you done your Vitality Age and a Vitality Health Check in the last 12 months?',
      lead: 'Some rewards need them. Vitality Age is an online health-age test. A Vitality Health Check is a screening at a clinic or pharmacy.',
      body: <RadioGroup legend="In the last 12 months" hint="Not sure? Pick Neither (this lowers the estimate)." options={CHECKS} value={st.cond.checks} compact onChange={set(v => { st.cond.checks = v; })} />,
    }),

    gym36: () => ({
      h: 'Do you work out at Virgin Active or Planet Fitness at least 36 times a year?',
      lead: 'Some rewards need regular gym visits.',
      body: (
        <RadioGroup legend="36 gym visits a year" options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]}
          value={st.cond.gym36 === true ? 'yes' : st.cond.gym36 === false ? 'no' : ''} compact onChange={set(v => { st.cond.gym36 = v === 'yes'; })} />
      ),
    }),

    insurePlan: () => ({
      h: 'Which Discovery Insure plan are you on?',
      lead: 'The plan sets your Drive rewards.',
      body: <RadioGroup legend="Your Discovery Insure plan" hint="Where to look: your Discovery Insure policy schedule, or the Discovery app under Insure." options={INSURE_PLANS} value={st.cond.insurePlan} compact onChange={set(v => { st.cond.insurePlan = v; })} />,
    }),

    homeCover: () => ({
      h: 'Does Discovery Insure also cover your home?',
      lead: 'Home cover can raise your rewards.',
      body: <RadioGroup legend="Home cover with Discovery Insure" hint="The building is the walls and roof. The contents are your furniture and belongings." options={HOME_COVER} value={st.cond.homeCover} onChange={set(v => { st.cond.homeCover = v; })} />,
    }),

    vdQ: () => ({
      h: 'Do you have Vitality Drive?',
      lead: 'The Insure add-on for fuel rewards.',
      body: yesNo('Vitality Drive', st.vd, '', v => { st.vd = v; }),
    }),

    vdStatus: () => ({
      h: 'Your car score',
      lead: 'Your car score is your Vitality Drive status, from Blue (the lowest) to Diamond.',
      body: statusGroup('drive', 'Your car score (Vitality Drive status)'),
    }),

    benefits: () => ({
      h: 'Which of these do you actually use?',
      lead: 'Each counts only as much as you use it.',
      body: benefitRows().map(b => {
        const s = statement && statement.benefits && statement.benefits[b.id];
        return (
          <RadioGroup key={b.id} legend={b.label}
            /* worded for this person's setup (the gameboard needs the bank) */
            hint={plainWords(benefitQuestion(b, settings) || '')}
            more={s && s.why ? 'From your statements: ' + plainWords(s.why) : ''}
            moreLabel="Why we suggest this" moreKey={'why.' + b.id} opened={opened}
            options={LEVELS} value={levelOf(b)} compact cls="dc-onb-benefit" data-benefit={b.id}
            onChange={set(v => { st.levels[b.id] = v; })} />
        );
      }),
    }),

    done: () => {
      const names = IDS.filter(p => picked[p]).map(p => PRODUCT_NAMES[p]);
      const items = [names.length ? `You have ${joinWords(names)}.` : 'You ticked no Discovery products, so there is nothing to work out yet. Go back and tick the ones you have.'];
      if (picked.bank && st.bankKind) {
        const pkg = (tiers().find(o => o.value === st.tier) || {}).label || st.tier;
        items.push(`At Discovery Bank you have ${BANK_KIND_WORDS[st.bankKind]}${st.bankKind === 'savings' ? '' : `, the ${pkg}`}.`);
      }
      const v = vitNow();
      const vn = [v.money && 'Vitality Money', v.health && 'Vitality Health', v.drive && 'Vitality Drive'].filter(Boolean);
      if (picked.bank || picked.health || picked.insure) items.push(vn.length ? `You have ${joinWords(vn)}.` : 'You have no Vitality programme, so no Vitality rewards are counted.');
      const sc = [v.money && `your bank score is ${st.status.money}`, v.health && `your health score is ${st.status.health}`, v.drive && `your car score is ${st.status.drive}`].filter(Boolean);
      if (sc.length) items.push(`${sc.join(', ').replace(/^./, c => c.toUpperCase())}.`);
      const rows = benefitRows();
      if (rows.length) {
        const n = lv => rows.filter(b => levelOf(b) === lv).length;
        items.push(`You said you use ${n('full')} of the benefits in full, ${n('half')} some of the time, and ${n('none')} not at all.`);
      }
      for (const t of statusProblemsOf(Object.assign({}, settings, { status: st.status, vitality: Object.assign({}, settings.vitality, vitNow()) }))) items.push(t);
      return {
        h: 'You are all set',
        lead: 'You can change any answer later on the Inputs tab, under Ask me the questions again.',
        body: (
          <>
            <ul className="dc-onb-points">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
            <p className="dc-onb-hint">{NOTICE_LINE}</p>
          </>
        ),
      };
    },
  };

  /* ── drawing ── */
  const ids = stepIds();
  if (st.step > ids.length - 1) st.step = ids.length - 1;
  const id = ids[st.step];
  const screen = SCREENS[id]();

  /* typed numbers: the words about statements are said about the figures
     typed in, after each paint (rewordTree only changes text nodes) */
  useLayoutEffect(() => { if (manual && cardRef.current) rewordTree(cardRef.current); });
  useLayoutEffect(() => {
    if (!st.focus) return;
    st.focus = false;
    if (head.current) head.current.focus({ preventScroll: false });
  });

  /* "Question 2": no total, because a tick on the products screen changes
     how many questions there are without redrawing the screen under the
     finger */
  return (
    <section className="dc-onb" aria-labelledby={st.headId}>
      <div className="dc-onb-top">
        <div className="dc-onb-progress">
          <p className="dc-onb-stepno">{id === 'done' ? 'All done' : `Question ${st.step + 1}`}</p>
        </div>
        <Btn className="dc-onb-skip" label="Skip the questions" onClick={() => finish(true)} hidden={id === 'done'} disabled={st.busy} />
      </div>
      <div key={st.drawn} ref={cardRef} className={'dc-onb-card' + (reduced() ? '' : ' is-animated')} data-step={id}>
        <h2 ref={head} className="dc-onb-h" id={st.headId} tabIndex={-1}>{screen.h}</h2>
        <p className="dc-onb-lead">{screen.lead}</p>
        <div className="dc-onb-body">{screen.body}</div>
        {st.error ? <p className="dc-onb-error" role="alert">{st.error}</p> : null}
      </div>
      <div className="dc-onb-nav">
        {st.step > 0 ? <Btn className="dc-onb-btn is-quiet" label="Back" icon="arrow-left" onClick={back} disabled={st.busy} /> : <span className="dc-onb-nav-gap" />}
        <Btn className="dc-onb-btn is-primary" label={id === 'hello' ? 'Start' : id === 'done' ? 'Show me the numbers' : 'Next'} icon={id === 'done' ? 'check' : 'arrow-right'} onClick={next} disabled={st.busy} />
      </div>
    </section>
  );
}
