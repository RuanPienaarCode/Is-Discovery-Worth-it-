/* The Inputs tab (your setup, your typed numbers, the offers folder and the
   others at home, the page-wide settings and one card per product), and the
   Latest and Benefits tabs, which hand the page to their own screens. */
import React, { useId } from 'react';
import { chakra, useDC, Icon, Btn, Amt, CheckRow, ProductLogo } from './kit';
import { NoteStrip, CsvNotesStrip } from './blocks';
import { Field, TextInput, NumField, AgeField, Select, StatusSelect, PlanSelect, MembersFields, FNote, INPUTS, NotesToggle, notesId } from './fields';
import { Latest } from './Latest';
import { Levers } from './Levers';
import { Benefits } from './Benefits';

const { money, monthLabel } = require('../format');
const { manualQuestions, publishedFees, applyManual } = require('../manual');
const { SUITES } = require('../rates');
const { PRODUCT_NAMES } = require('../detect');
const { PALETTES, paletteOf } = require('../palettes');
const { householdOf, buildLatest } = require('../offers');
const W = require('../page-words');

/* An Inputs card: a product's (or the page's) mark, heading and figure,
   with a Notes toggle for the hints under the fields. */
function InputCard({ title, p, figureV, k, cls, children }) {
  const dc = useDC();
  return (
    <chakra.section id={notesId(k)} className={'dc-card dc-ch dc-notes-host' + (p ? ' dc-p-' + p : '') + (cls ? ' ' + cls : '') + (dc.isOpen(k) ? ' is-notes' : '')}>
      <chakra.div className="dc-card-head">
        {p ? <chakra.span className="dc-tile"><ProductLogo id={p} /></chakra.span> : <chakra.span className="dc-tile is-plain"><Icon name="sliders-horizontal" /></chakra.span>}
        <chakra.h2 className="dc-card-title">{title}</chakra.h2>
        {figureV !== null && figureV !== undefined ? (
          <chakra.span className="dc-head-fig-wrap">
            <Amt v={figureV} neutral cls="dc-head-fig" />
            <chakra.span className="dc-per">{` you pay ${dc.perLabel()}`}</chakra.span>
          </chakra.span>
        ) : null}
        <NotesToggle k={k} />
      </chakra.div>
      <chakra.div className="dc-ch-body">{children}</chakra.div>
    </chakra.section>
  );
}

/* A question with a few answers, as real radios in a fieldset (the legend
   is the question). onPick(value) runs when one is chosen. */
function Radios({ legend, options, value, onPick, cls }) {
  const name = 'dc-radio-' + useId().replace(/[^A-Za-z0-9]/g, '');
  return (
    <chakra.fieldset className={'dc-radios' + (cls ? ' ' + cls : '')}>
      <chakra.legend className="dc-fld-l">{legend}</chakra.legend>
      <chakra.div className="dc-radios-opts">
        {options.map(o => (
          <chakra.label key={o.value} className={'dc-radio' + (o.value === value ? ' is-on' : '')}>
            <chakra.input className="dc-radio-in" type="radio" name={name} value={o.value} checked={o.value === value} onChange={e => { if (e.target.checked) onPick(o.value); }} />
            <chakra.span className="dc-radio-l">{o.label}</chakra.span>
          </chakra.label>
        ))}
      </chakra.div>
    </chakra.fieldset>
  );
}

const Grp = ({ children }) => <chakra.p className="dc-grp">{children}</chakra.p>;

export function Inputs({ view }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const typed = dc.typed();
  /* three months is always "Not enough data": not offered (one already saved stays visible) */
  const lengths = [6, 12, 24];
  if (!lengths.includes(s.months)) lengths.unshift(s.months);
  const pal = paletteOf(s.palette);
  return (
    <>
      <NoteStrip notes={view.issues} cls="dc-status-issues" tone="warn" k="statusissues.more" label="More about these statuses" />
      <NoteStrip notes={view.folderNote} cls="dc-folder-note" tone="info" k="foldernote.more" label="More about the budget folder" />
      <CsvNotesStrip />
      {typed ? <Typed /> : null}
      <Setup view={view} />
      <OffersInputs />
      <InputCard title="For the whole page" k="notes.page">
        <chakra.div className="dc-fgrid">
          {/* typed numbers are one average month: there are no months to choose */}
          {!typed ? (
            <Field label="Months to look back" hint={`${monthLabel(view.m.from)} – ${monthLabel(view.m.to)}`}>
              <Select options={lengths.map(n => [String(n), `${n} months`])} value={String(s.months)} onPick={async v => { s.months = Number(v); await dc.save(); }} />
            </Field>
          ) : null}
          <Field label="Compare with">
            <Select options={view.st.alternatives.map(a => [a.id, a.name])} value={view.st.chosen ? view.st.chosen.id : ''} onPick={async v => { s.compareWith = v; await dc.save(); }} />
          </Field>
          {/* the colours: a palette shows at once */}
          <Field label="Colours" hint={(PALETTES.find(p => p.id === pal) || PALETTES[0]).blurb}>
            <Select options={PALETTES.map(p => [p.id, p.name])} value={pal} onPick={async v => { s.palette = paletteOf(v); await dc.save(); }} />
          </Field>
        </chakra.div>
      </InputCard>
      {view.pr.products.map(p => {
        const Body = INPUTS[p.id];
        return <InputCard key={p.id} title={p.name} p={p.id} figureV={p.paid} k={'notes.in.' + p.id}><Body view={view} o={{ onInputsPage: true }} /></InputCard>;
      })}
    </>
  );
}

/* Your typed numbers (src/manual.js): every answer the ticked products
   need, to change in place, and the ways to go through the questions again
   or read a Budget-plugin budget instead. */
function Typed() {
  const dc = useDC();
  const s = dc.plugin.settings;
  s.manual = { ...s.manual };
  const store = s.manual;
  const onSet = () => applyManual(s);
  const budget = dc.budget;
  return (
    <InputCard title="Your typed numbers" k="notes.typed" cls="dc-typed">
      <FNote>A normal month, as you typed it. A blank is not counted. The figures stay in this plugin's settings.</FNote>
      {manualQuestions(s).map(q => {
        if (q.id === 'fees') {
          const pub = publishedFees(s, dc.now());
          return (
            <chakra.div key={q.id} className="dc-fgrid">
              <Field label="Discovery Bank fees" hint={`${money(pub.total)} a month for the ${pub.label}${pub.vitalityMoney ? ', Vitality Money included' : ''}.`}>
                <Select options={[['published', 'The published fee for my package'], ['typed', 'What I typed']]} value={store.feesHow === 'typed' ? 'typed' : 'published'} onPick={async v => { store.feesHow = v; await dc.save(); }} />
              </Field>
              {store.feesHow === 'typed' ? <NumField label="Fees you pay" unit="R/month" store={store} k="fees" onSet={onSet} /> : null}
            </chakra.div>
          );
        }
        return (
          <React.Fragment key={q.id}>
            <chakra.div className="dc-fgrid">
              {q.fields.map(f => <NumField key={f.key} label={f.label} unit={q.per === 'year' ? 'R/year' : 'R/month'} store={store} k={f.key} onSet={onSet} hint={q.fields.length === 1 ? q.where : ''} />)}
              {q.id === 'gap' ? (
                <Field label="Part of the Discovery Health debit order?" hint="Then it is counted inside the Health debit order, not twice.">
                  <Select options={[['no', 'No, it has its own'], ['yes', 'Yes']]} value={store.gapInHealth ? 'yes' : 'no'} onPick={async v => { store.gapInHealth = v === 'yes'; applyManual(s); await dc.save(); }} />
                </Field>
              ) : null}
            </chakra.div>
            {q.fields.length > 1 ? <FNote>{q.where}</FNote> : null}
          </React.Fragment>
        );
      })}
      <chakra.div className="dc-setup-again">
        <Btn className="dc-btn" label="Go through the questions again" onClick={async () => { s.manual = { ...s.manual, done: false }; await dc.plugin.saveSettings(); dc.render(); }} />
        <chakra.span className="dc-fld-h">One question at a time, with your answers filled in.</chakra.span>
      </chakra.div>
      {budget && budget.budgetFound !== null && budget.budgetFound !== undefined ? (
        <chakra.div className="dc-setup-again">
          <Btn className="dc-btn" label="Read my budget instead" onClick={() => dc.plugin.setManual(false)} />
          <chakra.span className="dc-fld-h">{`Your Budget-plugin budget in ${budget.budgetFound ? '"' + budget.budgetFound + '"' : 'this vault'}. Your typed numbers are kept.`}</chakra.span>
        </chakra.div>
      ) : null}
    </InputCard>
  );
}

/* Your Discovery setup: the answers to the first-run questions, one place
   to change any of them. */
function Setup({ view }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const typed = dc.typed();
  const { detected, banking, products, vitality, st, eff } = view;
  /* what Discovery sets some rewards by; unanswered counts the lower figure */
  const cond = s.conditions || {};
  const setCond = async (k, v) => { s.conditions = { ...s.conditions, [k]: v }; await dc.save(); };
  const yesNo = (key, label, hint) => (
    <Field label={label} hint={hint || null}>
      <Select options={[['yes', 'Yes'], ['no', 'No']]} value={vitality[key] ? 'yes' : 'no'} onPick={async v => { s.vitality = { ...s.vitality, [key]: v === 'yes' }; await dc.save(); }} />
    </Field>
  );
  const kind = eff.bankKind || 'suite';
  const tiers = kind === 'card' ? SUITES.filter(t => t.creditCard) : SUITES;
  return (
    <InputCard title="Your Discovery setup" k="notes.setup" cls="dc-setup">
      <FNote>{typed ? 'What you have decides which tabs show and which benefits count.' : 'What you have decides which tabs show and which benefits count. The note under each product says what your statements show.'}</FNote>
      <chakra.div className="dc-setup-prods">
        {W.PRODUCT_IDS.map(id => (
          <CheckRow key={id} cls={'dc-setup-prod dc-p-' + id} checked={products[id]} onChange={async on => { s.products = { ...s.products, [id]: on }; await dc.save(); }}>
            <chakra.span className="dc-setup-prod-t">
              <chakra.span className="dc-fld-l">{PRODUCT_NAMES[id]}</chakra.span>
              {!typed && (detected[id] || {}).why ? <chakra.span className="dc-fld-h">{detected[id].why}</chakra.span> : null}
            </chakra.span>
          </CheckRow>
        ))}
      </chakra.div>
      {products.bank ? (
        <>
          <Grp>Discovery Bank</Grp>
          <chakra.div className="dc-fgrid">
            <Field label="Which Discovery Bank package?" hint={typed ? null : (banking.why || '') + (s.bankKind ? '' : banking.kind ? ' Read from your account notes. Choose one to confirm it.' : ' You have not said which one yet, so it is counted as the all-in-one package.')}>
              <Select options={Object.keys(W.KIND_LABELS).map(k => [k, W.KIND_LABELS[k]])} value={kind} onPick={async v => { s.bankKind = v; await dc.save(); }} />
            </Field>
            {kind !== 'savings' ? (
              <Field label={kind === 'card' ? 'Which package is your credit card?' : 'Which Suite?'}>
                <Select options={tiers.map(t => [t.id, kind === 'card' ? t.creditCard.label : t.label])} value={tiers.some(t => t.id === eff.suite) ? eff.suite : tiers[0].id} onPick={async v => { s.suite = v; s.suiteAnswered = true; await dc.save(); }} />
              </Field>
            ) : null}
            {kind === 'transaction' ? (
              <Field label="Fee option" hint="Bundled fees give you a set number of payments for a monthly fee. Pay as you transact charges for each payment.">
                <Select options={[['bundled', 'Bundled fees'], ['payt', 'Pay as you transact']]} value={s.bankFees === 'payt' ? 'payt' : 'bundled'} onPick={async v => { s.bankFees = v; await dc.save(); }} />
              </Field>
            ) : null}
            {yesNo('money', 'Vitality Money', typed ? '' : banking.vitalityMoney ? 'Vitality Money premiums show in your statements.' : 'No Vitality Money premium shows in your statements.')}
            {vitality.money ? <StatusSelect k="money" label="Your bank score (Vitality Money status)" /> : null}
          </chakra.div>
          {st.mileSource === 'statement'
            ? <Field label="How you spend your Miles" hint="Your Miles statement shows what your Miles bought, so there is nothing to choose."><chakra.span className="dc-card-line">Read from your Miles statement.</chakra.span></Field>
            : <Radios legend="How do you spend your Miles?" options={W.MILES_USE} value={s.milesUse || ''} onPick={async v => { s.milesUse = v; await dc.save(); }} cls="dc-miles-use" />}
        </>
      ) : null}
      {products.health ? (
        <>
          <Grp>Discovery Health</Grp>
          <chakra.div className="dc-fgrid">
            {yesNo('health', 'Vitality Health')}
            {vitality.health ? <StatusSelect k="health" label="Your health score (Vitality Health status)" /> : null}
            <PlanSelect />
            <MembersFields />
          </chakra.div>
          {vitality.health ? (
            <>
              <Radios legend="Have you done your Vitality Age and a Vitality Health Check in the last 12 months?" options={W.CHECKS} value={cond.checks || ''} onPick={v => setCond('checks', v)} />
              <Radios legend="At Virgin Active or Planet Fitness 36 times a year or more?" options={W.YES_NO} value={cond.gym36 === true ? 'yes' : cond.gym36 === false ? 'no' : ''} onPick={v => setCond('gym36', v === 'yes')} />
            </>
          ) : null}
        </>
      ) : null}
      {products.gap ? (
        <>
          <Grp>Gap cover</Grp>
          <chakra.div className="dc-fgrid">
            <AgeField store={s.members || (s.members = {})} k="oldestAge" label="Oldest person on your gap cover" hint="Other providers charge more from 45. Their prices shown are for under 45s. Leave blank if you are not sure." />
          </chakra.div>
        </>
      ) : null}
      {products.insure ? (
        <>
          <Grp>Discovery Insure</Grp>
          <chakra.div className="dc-fgrid">
            {yesNo('drive', 'Vitality Drive')}
            {vitality.drive ? <StatusSelect k="drive" label="Your car score (Vitality Drive status)" /> : null}
          </chakra.div>
          <Radios legend="Which Discovery Insure plan are you on?" options={W.INSURE_PLANS} value={cond.insurePlan || ''} onPick={v => setCond('insurePlan', v)} />
          <Radios legend="Does Discovery Insure also cover your home?" options={W.HOME_COVER} value={cond.homeCover || ''} onPick={v => setCond('homeCover', v)} />
        </>
      ) : null}
      {/* the example is already answered */}
      {!s.sample ? (
        <chakra.div className="dc-setup-again">
          <Btn className="dc-btn" label="Ask me the questions again" onClick={async () => { s.onboarded = false; await dc.plugin.saveSettings(); dc.render(); }} />
          <chakra.span className="dc-fld-h">Goes through the first-run questions again, with your answers filled in.</chakra.span>
        </chakra.div>
      ) : null}
    </InputCard>
  );
}

const BANKS = [['transaction', 'Transaction account'], ['suite', 'Suite (account and credit card)'], ['card', 'Credit card account'], ['savings', 'Savings only'], ['none', 'No Discovery Bank account'], ['', 'Not sure']];

/* The offers folder and the others at home (settings.people), for the
   Latest tab. */
function OffersInputs() {
  const dc = useDC();
  const s = dc.plugin.settings;
  const people = Array.isArray(s.people) ? s.people : (s.people = []);
  return (
    <InputCard title="Latest offers" k="notes.latest">
      <chakra.div className="dc-fgrid">
        <Field label="Offers folder" hint="One note per offer. Emails and PDFs to be read go in its Inbox folder.">
          <TextInput key={s.offersFolder || ''} plain value={s.offersFolder || ''} placeholder="Discovery offers" onCommit={async inp => { s.offersFolder = inp.value.trim().replace(/^\/+|\/+$/g, ''); await dc.save(); await dc.refresh(); }} />
        </Field>
      </chakra.div>
      <chakra.h3 className="dc-h3">Others at home</chakra.h3>
      <FNote>Each offer says who can use it. You are checked from your answers above; each person here by their own bank account and whether they are on the medical aid. Cars, home and life cover count as the household's.</FNote>
      {people.map((p, i) => (
        <chakra.div key={i} className="dc-fgrid dc-of-person">
          <Field label="Name"><TextInput key={p.name || ''} plain="name" value={p.name || ''} onCommit={async inp => { p.name = inp.value.trim(); await dc.save(); }} /></Field>
          <Field label="Discovery Bank"><Select options={BANKS} value={p.bank || ''} onPick={async v => { p.bank = v; await dc.save(); }} /></Field>
          <Field label="On the medical aid"><Select options={[['yes', 'Yes'], ['no', 'No'], ['', 'Not sure']]} value={p.aid === true ? 'yes' : p.aid === false ? 'no' : ''} onPick={async v => { p.aid = v === 'yes' ? true : v === 'no' ? false : null; await dc.save(); }} /></Field>
          <Btn className="dc-link dc-of-remove" icon="trash-2" label={'Remove ' + (p.name || 'this person')} onClick={async () => { people.splice(i, 1); await dc.save(); }} />
        </chakra.div>
      ))}
      <Btn className="dc-btn dc-of-addp" icon="user-plus" label="Add someone" onClick={async () => { people.push({ name: '', bank: '', aid: null }); await dc.save(); }} />
    </InputCard>
  );
}

/* today as 'YYYY-MM-DD' on this device's calendar */
const todayYmd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function LatestTab({ view }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const house = householdOf({ eff: { ...view.eff, people: s.people }, products: view.products, vitality: view.vitality });
  const o = dc.offers || { folder: s.offersFolder || '', offers: [], inbox: null, example: !!s.sample };
  return (
    <Latest
      latest={buildLatest(o.offers || [], house, todayYmd(dc.now()))}
      folder={o.folder} inbox={o.inbox} example={!!o.example}
      people={house.length - 1}
      openNote={path => dc.plugin.openNote && dc.plugin.openNote(path)}
      /* the note is written, and the card moves at once: the metadata cache
         has the new frontmatter only a moment later */
      setState={async (path, state) => {
        if (dc.plugin.setOfferState) await dc.plugin.setOfferState(path, state);
        if (dc.offers && dc.offers.offers) dc.setOffers({ ...dc.offers, offers: dc.offers.offers.map(x => (x.path === path ? { ...x, state } : x)) });
        dc.render();
      }}
      onSetup={() => { dc.open.add('notes.latest'); dc.show('inputs'); }}
    />
  );
}

export function BenefitsTab({ view }) {
  const dc = useDC();
  /* every way to get more, first; below it, which benefits count */
  return (
    <>
      <Levers {...dc.pageCtx()} levers={view.levers()} heading={W.LEVERS_HEADING} />
      <Benefits s={view.s} st={view.st} save={dc.save} rerender={dc.render} period={dc.period()} milesUse={W.MILES_USE} />
    </>
  );
}
