/* The page's fields and the input sets for each product, used on its tab
   and on Inputs. Same markup and the same saving as the old builders in
   src/bottom-line.js: a number is read when the field is committed (the
   native change event: blur, Enter), refused and put back when it cannot be
   read, and shown back with a decimal comma. A field is drawn again from
   its stored value when that value changes (its key carries it). */
import React from 'react';
import { chakra, useDC, Icon, Btn, useNativeChange } from './kit';

const { money, monthLabel, parseTyped, showTyped } = require('../format');
const { RATES, sourceText } = require('../rates');
const { STATUSES } = require('../constants');
const { NEEDS, GRADES, healthPremium, HEALTH_PLANS, HEALTH_OWN, GAP_PLANS, INSURERS, LIFE_OFFERS, HOME_INSURERS } = require('../compare');
const W = require('../page-words');

/* ---- one field --------------------------------------------------------- */

/* label.dc-fld: its words (and unit), the control, then the hint. */
export function Field({ label, unit, hint, cls, children }) {
  return (
    <chakra.label className={'dc-fld' + (cls ? ' ' + cls : '')}>
      <chakra.span className="dc-fld-l">{label}{unit ? <chakra.span className="dc-fld-u">{` (${unit})`}</chakra.span> : null}</chakra.span>
      {children}
      {hint ? <chakra.span className="dc-fld-h">{hint}</chakra.span> : null}
    </chakra.label>
  );
}

/* A text field read on commit. onCommit(input) does the reading and saving. */
export function TextInput({ value, placeholder, onCommit, numeric, decimal, plain }) {
  const ref = useNativeChange((e, n) => onCommit(n));
  const extra = plain ? {} : decimal ? { inputMode: 'decimal', enterKeyHint: 'done' } : numeric ? { inputMode: 'numeric', pattern: '[0-9]*', enterKeyHint: 'done' } : {};
  return <chakra.input ref={ref} className="dc-inp" type="text" autoComplete="off" spellCheck={plain === 'name' ? undefined : false} placeholder={placeholder} defaultValue={value} {...extra} />;
}

/* A field for a number. A text field with the decimal keypad, not
   type=number: on an iPhone set to South Africa that keypad offers "," and
   a number field quietly drops "2,5" before the page ever sees it.
   Blank clears the setting; a value it cannot read or a negative one is
   refused and the old value put back. */
export function NumberInput({ store, k, onSet, placeholder }) {
  const dc = useDC();
  const shown = showTyped(store[k]);
  return (
    <TextInput key={shown} decimal value={shown} placeholder={placeholder} onCommit={async inp => {
      const prev = store[k];
      const n = parseTyped(inp.value);
      if (n === null) delete store[k];
      else if (!Number.isFinite(n) || n < 0) { inp.value = showTyped(prev); return; }
      else { store[k] = n; inp.value = showTyped(n); }
      if (onSet) onSet();
      await dc.save();
    }} />
  );
}

export function NumField({ label, unit, store, k, onSet, hint }) {
  return <Field label={label} unit={unit} hint={hint}><NumberInput store={store} k={k} onSet={onSet} /></Field>;
}

/* An age in whole years: the digits keypad; blank clears it; anything else
   is refused and the old value put back. */
export function AgeField({ store, k, label, hint }) {
  const dc = useDC();
  const shown = showTyped(store[k]);
  return (
    <Field label={label} unit="years" hint={hint}>
      <TextInput key={shown} numeric value={shown} onCommit={async inp => {
        const n = parseTyped(inp.value);
        if (n === null) store[k] = null;
        else if (!Number.isFinite(n) || Math.floor(n) !== n || n < 16 || n > 110) { inp.value = showTyped(store[k]); return; }
        else store[k] = n;
        await dc.save();
      }} />
    </Field>
  );
}

/* A select whose pick saves at once. options: [[value, label]]. */
export function Select({ options, value, onPick }) {
  return (
    <chakra.select className="dc-inp dropdown" value={value} onChange={e => onPick(e.target.value)}>
      {options.map(([v, l]) => <chakra.option key={v} value={v}>{l}</chakra.option>)}
    </chakra.select>
  );
}

/* A rate the person can change (rates.js RATES[key]). */
export function RateInput({ rk }) {
  const dc = useDC();
  const def = RATES[rk];
  if (!def) return null;
  if (def.unit === 'yes/no') return <YesNoRate rk={rk} def={def} />;
  const s = dc.plugin.settings;
  const over = s.rates[rk];
  const fallback = dc.defaultRate(rk);
  const src = def.source ? sourceText(def.source) : 'Discovery does not publish this, so type your own figure.';
  return (
    <Field label={def.label} unit={def.unit} cls={def.guess ? 'is-guess' : ''} hint={(over !== undefined ? 'You changed this. Clear it to go back to ' + showTyped(fallback) + '. ' : '') + src}>
      <NumberInput store={s.rates} k={rk} placeholder={showTyped(fallback)} />
    </Field>
  );
}

/* what a yes/no rate asks, as a question */
const YES_NO_QUESTION = { driveFunderAccount: 'Do your Drive rewards go into the Insure Funder Account (a savings pot)?' };
/* A yes/no rate (stored as 1 / 0) as a select, not a number to type. */
function YesNoRate({ rk, def }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const fallback = dc.defaultRate(rk) >= 1 ? 'Yes' : 'No';
  return (
    <Field label={YES_NO_QUESTION[rk] || def.label.replace(/ \(1 = yes, 0 = cash\)/, '')} hint={(def.source ? sourceText(def.source) + ' ' : '') + `If you are not sure, we count ${fallback}.`}>
      <Select options={[['', 'Not sure'], ['1', 'Yes'], ['0', 'No']]} value={s.rates[rk] === undefined ? '' : String(Number(s.rates[rk]) >= 1 ? 1 : 0)}
        onPick={async v => { if (v === '') delete s.rates[rk]; else s.rates[rk] = Number(v); await dc.save(); }} />
    </Field>
  );
}

export function StatusSelect({ k, label, hint }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  /* a status saved by an older version that is not a Vitality status: show it, say how it counts */
  const saved = s.status[k];
  const options = STATUSES.map(x => [x, x]);
  if (saved && !STATUSES.includes(saved)) options.push([saved, `${saved} (not a Vitality status, counted as ${STATUSES[0]})`]);
  return (
    <Field label={label} hint={hint}>
      <Select options={options} value={saved} onPick={async v => { s.status[k] = v; await dc.save(); }} />
    </Field>
  );
}

function AltInput({ a, name, label }) {
  const dc = useDC();
  const key = `alt.${a.id}.${name}`;
  const s = dc.plugin.settings;
  const unpublished = /^partner/.test(name) && !(a.partners[Number(name.slice(7))] || {}).pct;
  return <Field label={label}><NumberInput store={s.rates} k={key} placeholder={unpublished ? 'not published' : showTyped(dc.defaultRate(key))} /></Field>;
}

/* One monthly-price field per provider; blank keeps the published figure. */
function QuoteInputs({ product, list, name, published }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.quotes = s.quotes || {};
  const members = s.members || {};
  return (
    <chakra.div className="dc-fgrid">
      {list.map(p => {
        const key = `${product}.${p.id}`;
        const pub = product === 'health' ? healthPremium(p, members, dc.now()) : published(p);
        return (
          <Field key={key} label={name(p)} unit="R/month" hint={p.source + (p.unconfirmed ? ' (unconfirmed)' : '')}>
            <NumberInput store={s.quotes} k={key} placeholder={pub !== null && pub !== undefined ? showTyped(Math.round(pub * 100) / 100) : 'your quote'} />
          </Field>
        );
      })}
    </chakra.div>
  );
}

/* Typed totals (Miles, receipts) belong to the window they were typed in:
   typing one into a new window clears totals left from an earlier one. */
const stampWindow = (store, key, st) => () => {
  const id = `${st.window.from}..${st.window.to}`;
  if (store.period && store.period !== id) for (const k of Object.keys(store)) if (k !== key && k !== 'period') delete store[k];
  if (Object.keys(store).some(k => k !== 'period')) store.period = id;
  else delete store.period;
};
const StaleNote = ({ period, what }) => <chakra.p className="dc-warn">{`${what} typed for ${period.split('..').map(monthLabel).join(' – ')}, not this period. Typing a new one here clears them.`}</chakra.p>;

/* a longer explanation among the fields: shown with the notes */
export const FNote = ({ children }) => <chakra.p className="dc-fnote">{children}</chakra.p>;
const Grp = ({ children }) => <chakra.p className="dc-grp">{children}</chakra.p>;

/* who is on the medical aid, and which Discovery Health plan */
const discoveryPlans = () => HEALTH_PLANS.concat(HEALTH_OWN).filter(p => p.discovery);
export function MembersFields() {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.members = s.members || {};
  return (
    <>
      <NumField label="Adults on the medical aid" unit="people" store={s.members} k="adults" hint="You and your spouse or partner. Used to price the plans and other medical aids for your family." />
      <NumField label="Children on the medical aid" unit="children" store={s.members} k="children" hint="Most schemes charge for the first three only." />
    </>
  );
}
export function PlanSelect() {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.health = s.health || {};
  return (
    <Field label="Your Discovery Health plan" hint="Its cover is shown next to the others. Its price also shows how much of your debit order is the medical aid, and how much is Vitality and gap cover.">
      <Select options={[['', 'Not listed']].concat(discoveryPlans().map(x => [x.id, x.plan]))} value={s.health.plan || ''} onPick={async v => { s.health.plan = v || undefined; await dc.save(); }} />
    </Field>
  );
}

/* ---- each product's inputs ----------------------------------------------- */

function BankInputs({ view, o }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const { st } = view;
  const ms = st.milesStatement;
  s.travel = s.travel || {};
  const files = ms ? dc.budget.miles.files.map(p => p.slice(p.lastIndexOf('/') + 1)) : [];
  return (
    <>
      <chakra.div className="dc-fgrid">
        {!o.onInputsPage ? <StatusSelect k="money" label="Your bank score (Vitality Money status)" hint={ms ? 'Your Miles statement already gives the real bank figures; this status only changes the estimates.' : null} /> : null}
      </chakra.div>
      <Grp>Miles</Grp>
      {ms
        ? <FNote>{`We read ${files.join(', ')} (${ms.rows.toLocaleString('en-US').replace(/,/g, ' ')} entries). Anything you type below is used instead.`}</FNote>
        : <FNote>Bank statements do not show Miles. In Discovery Bank online, go to Discovery Miles → Download transactions and save the file anywhere in this vault; it is read automatically. Or type the totals for this period below.</FNote>}
      <chakra.div className="dc-fgrid">
        {W.MILES_INPUTS.map(([k, label, unit]) => <NumField key={k} label={label} unit={unit} store={s.actualMiles} k={k} onSet={stampWindow(s.actualMiles, k, st)} />)}
        <RateInput rk="mileValue" />
      </chakra.div>
      {st.actualStale ? <StaleNote period={st.actualStale} what="These Miles were" /> : null}
      <FNote>If you type a HealthyFood or HealthyCare total, it is split between the bank's part and Vitality Health's part using the published percentages.</FNote>
      <Grp>Vitality Travel receipts</Grp>
      <FNote>Each flight receipt (eReceipt) shows "Total base rate" and "Total Discovery discount". Add them up for all the flights booked in this period.</FNote>
      <chakra.div className="dc-fgrid">
        <NumField label="Total Discovery discount" unit="R" store={s.travel} k="discount" onSet={stampWindow(s.travel, 'discount', st)} />
        <NumField label="Total base rate (full fares)" unit="R" store={s.travel} k="baseFare" onSet={stampWindow(s.travel, 'baseFare', st)} />
      </chakra.div>
      {s.travel.period && s.travel.period !== `${st.window.from}..${st.window.to}`
        ? <><StaleNote period={s.travel.period} what="These totals were" /><FNote>Until you do, their discount percentages are used on this period's Vitality Travel payments.</FNote></>
        : null}
      <Grp>Other banks</Grp>
      {st.alternatives.map(a => (
        <chakra.div key={a.id} className="dc-alt">
          <chakra.p className="dc-alt-name">{a.name}</chakra.p>
          <chakra.div className="dc-fgrid">
            <AltInput a={a} name="fee" label="Monthly fee (R)" />
            <AltInput a={a} name="backPct" label="Rewards on card spend (%)" />
            <AltInput a={a} name="capMonthly" label="Most rewards a month (R, 0 = no limit)" />
            {a.partners.map((p, i) => <AltInput key={i} a={a} name={'partner' + i} label={`${p.label}: cash back (%), up to ${money(p.capMonthly)} a month`} />)}
          </chakra.div>
          {a.source ? <FNote>{a.source.replace(/\btier rates\b/g, 'rates for each level')}</FNote> : null}
        </chakra.div>
      ))}
      <Grp>The cheaper Discovery account</Grp>
      <chakra.div className="dc-fgrid">
        <RateInput rk="ccFee" />
        <RateInput rk="paytFee" />
      </chakra.div>
    </>
  );
}

const COVER_OPTS = [['unknown', 'Not sure'], ['yes', 'On the list'], ['limited', 'Covered, but you pay part'], ['no', 'Not on the list']];

function HealthInputs({ o }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.bill = s.bill || {};
  s.members = s.members || {};
  s.health = s.health || {};
  s.health.cover = s.health.cover || {};
  const ticked = Array.isArray(s.health.needs) ? s.health.needs : NEEDS.map(n => n.id);
  return (
    <>
      <chakra.div className="dc-fgrid">
        {!o.onInputsPage ? <StatusSelect k="health" label="Your health score (Vitality Health status)" hint="For reference: HealthyFood and flight discounts depend on the yearly Vitality Age assessment (an online health quiz) and Health Check, not on this status." /> : null}
        <NumField label="Medical aid premium" unit="R/month" store={s.bill} k="medical" hint="From your Discovery Health contribution table. The rest of the debit order is shown as Vitality and other." />
        <RateInput rk="gymDiscountPct" />
        <RateInput rk="activeRewardsWithoutBank" />
      </chakra.div>
      <Grp>Other medical aids</Grp>
      {!o.onInputsPage ? <chakra.div className="dc-fgrid"><MembersFields /></chakra.div> : null}
      <QuoteInputs product="health" list={HEALTH_PLANS} name={p => p.scheme + ' ' + p.plan} published={() => null} />
      <Grp>What the medical aid must cover</Grp>
      {!o.onInputsPage ? <PlanSelect /> : null}
      <chakra.div className="dc-fgrid">
        {NEEDS.map(n => {
          const on = ticked.includes(n.id);
          /* toggle buttons, not checkboxes: a whole row to tap on a phone */
          return (
            <Btn key={n.id} className="dc-need-tog" aria-pressed={String(on)} onClick={async () => {
              const now = Array.isArray(s.health.needs) ? s.health.needs.slice() : NEEDS.map(x => x.id);
              s.health.needs = on ? now.filter(x => x !== n.id) : Array.from(new Set(now.concat(n.id)));
              await dc.save();
            }}>
              <chakra.span className="dc-need-mark">{on ? '✓' : ''}</chakra.span>
              <chakra.span className="dc-need-t"><chakra.span className="dc-fld-l">{n.label}</chakra.span><chakra.span className="dc-fld-h">{n.hint}</chakra.span></chakra.span>
            </Btn>
          );
        })}
      </chakra.div>
      <Grp>Is your hospital on each plan's list?</Grp>
      <FNote>Check each plan's list of hospitals for planned operations. At a hospital not on the list, most plans pay less or make you pay part yourself.</FNote>
      <chakra.div className="dc-fgrid">
        {HEALTH_PLANS.map(p => {
          const cur = (s.health.cover[p.id] || {}).hospital;
          return (
            <Field key={p.id} label={p.scheme + ' ' + p.plan} hint={p.coverNote && p.coverNote.hospital ? p.coverNote.hospital : null}>
              <Select options={COVER_OPTS} value={GRADES.includes(cur) ? cur : 'unknown'} onPick={async v => { s.health.cover[p.id] = { ...(s.health.cover[p.id] || {}), hospital: v }; await dc.save(); }} />
            </Field>
          );
        })}
      </chakra.div>
    </>
  );
}

function GapInputs({ o }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.bill = s.bill || {};
  if (!o || !o.onInputsPage) s.members = s.members || {};
  return (
    <>
      <chakra.div className="dc-fgrid">
        <NumField label="Gap cover, if it is in the Discovery Health debit order" unit="R/month" store={s.bill} k="gap" hint="Leave blank if gap cover has its own debit order." />
        {!o || !o.onInputsPage ? <AgeField store={s.members} k="oldestAge" label="Oldest person on your gap cover" hint="Other providers charge more from 45. Their prices shown are for under 45s." /> : null}
      </chakra.div>
      <Grp>Other gap cover</Grp>
      <QuoteInputs product="gap" list={GAP_PLANS} name={p => p.provider + ' ' + p.plan} published={p => p.monthly} />
    </>
  );
}

function InsureInputs({ view, o }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const { st } = view;
  s.home = s.home || {};
  const contents = Number(s.home.contents) > 0 ? Number(s.home.contents) : null;
  return (
    <>
      <chakra.div className="dc-fgrid">
        {!o.onInputsPage ? <StatusSelect k="drive" label="Your car score (Vitality Drive status)" /> : null}
        <RateInput rk="driveFunderAccount" />
        <RateInput rk="fuelDrivePct" />
        <RateInput rk="fuelCap" />
        <NumField label="Vitality Drive rewards this period, if you know them" unit="R" store={s.actualMiles} k="fuelDriveCash" onSet={stampWindow(s.actualMiles, 'fuelDriveCash', st)} hint="From the Insure app: cash paid or Insure Funder Account deposits. Replaces the estimate." />
      </chakra.div>
      {st.actualStale && s.actualMiles.fuelDriveCash !== undefined ? <StaleNote period={st.actualStale} what="The Drive rewards were" /> : null}
      <Grp>Quotes from other insurers</Grp>
      <FNote>For the same cars, drivers and cover. Most give a quote online in a few minutes.</FNote>
      <QuoteInputs product="insure" list={INSURERS} name={a => a.name} published={() => null} />
      <Grp>Home contents</Grp>
      <chakra.div className="dc-fgrid">
        <NumField label="What you pay for contents insurance" unit="R/month" store={s.home} k="monthly" hint="Type 0 if you have no contents cover." />
        <NumField label="Value of your contents" unit="R" store={s.home} k="contents" hint="What it would cost to replace everything new: furniture, clothes, appliances, electronics." />
      </chakra.div>
      <QuoteInputs product="home" list={HOME_INSURERS} name={a => a.name} published={a => (a.per100k && contents ? (a.per100k * contents) / 100000 : null)} />
    </>
  );
}

function LifeInputs() {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.life = s.life || {};
  return (
    <>
      <chakra.div className="dc-fgrid">
        <NumField label="Your share of the life cover cost" unit="R/month" store={s.life} k="monthly" hint="If it comes off your salary, it is not on your bank statements." />
        <NumField label="Cover" unit="R" store={s.life} k="cover" />
        <NumField label="Full cost, employer and you together" unit="R/month" store={s.life} k="total" hint="From the cost summary on your benefit statement. Leave blank if you pay all of it." />
        <NumField label="Your age" unit="years" store={s.life} k="age" hint="Used to price life cover alone on a policy of your own." />
        <NumField label="Group Risk PayBack received" unit="R/year" store={s.life} k="payback" hint="If your employer's scheme pays it: find it in the Discovery app under Group Risk." />
      </chakra.div>
      <Grp>Quotes for a policy of your own</Grp>
      <FNote>For the same life, severe illness and income cover, all together.</FNote>
      <QuoteInputs product="life" list={LIFE_OFFERS} name={x => x.name} published={x => x.monthly} />
    </>
  );
}

export const INPUTS = { bank: BankInputs, health: HealthInputs, gap: GapInputs, insure: InsureInputs, life: LifeInputs };

/* The Notes button for a card of fields: shows the hints under them. */
export function NotesToggle({ k }) {
  const dc = useDC();
  const on = dc.isOpen(k);
  return (
    <chakra.button type="button" className="dc-more dc-notes-btn" aria-controls={'dc-notes-' + String(k).replace(/[^A-Za-z0-9_-]/g, '-')} aria-expanded={String(on)} onClick={e => { e.preventDefault(); dc.toggle(k); }}>
      <chakra.span>{on ? 'Less' : 'About these settings'}</chakra.span>
      <Icon name={on ? 'chevron-up' : 'chevron-down'} className="dc-more-chev" />
    </chakra.button>
  );
}
export const notesId = k => 'dc-notes-' + String(k).replace(/[^A-Za-z0-9_-]/g, '-');
