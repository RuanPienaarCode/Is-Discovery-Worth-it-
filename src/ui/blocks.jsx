/* The page's shared blocks: the strips (notes in a dashed box), the lines
   that open to show where a figure comes from, groups and totals, the
   dates, the bill table and the footer. Same markup as the old builders in
   src/bottom-line.js. */
import React from 'react';
import { chakra, cx, useDC, Icon, Btn, Hint, MoreBtn, MoreBody, Paras, Amt, VerdictAmt, Tag, Section } from './kit';
import { RateInput } from './fields';

const { NOTICE_LINE, noticeMore } = require('../notice');
const { marketAge } = require('../market');
const { dayLabel } = require('../format');
const { typedSource } = require('../manual');
const W = require('../page-words');

/* ---- strips ---------------------------------------------------------------- */

/* The not-affiliated notice: one line, and a More for the rest. */
export function NoticeStrip() {
  const dc = useDC();
  return (
    <Hint text={NOTICE_LINE} tone="info" cls="dc-notice">
      <MoreBtn k="notice.more" label="Disclaimer and sources" />
      <MoreBody k="notice.more"><Paras list={noticeMore(marketAge(dc.now()).asOf)} /></MoreBody>
    </Hint>
  );
}

/* When there are only a few months of Discovery payments the figures are
   thin: say so, in the verdicts' own words. */
export function ConfidenceStrip({ st }) {
  const c = st.confidence;
  const notes = c && c.thin ? (c.notes || []).filter(Boolean) : [];
  if (!notes.length) return null;
  return (
    <Hint text={notes[0]} tone="warn" cls="dc-confidence">
      {notes.length > 1 ? <><MoreBtn k="confidence.more" label="Which figures are rough" /><MoreBody k="confidence.more"><Paras list={notes.slice(1)} /></MoreBody></> : null}
    </Hint>
  );
}

/* a short list of notes as one dashed line (the first), the rest behind a
   button that says what it opens */
export function NoteStrip({ notes, cls, tone, k, label }) {
  const list = [].concat(notes || []).map(W.noteText).filter(Boolean);
  if (!list.length) return null;
  return (
    <Hint text={list[0]} tone={tone} cls={cls}>
      {list.length > 1 ? <><MoreBtn k={k} label={label} /><MoreBody k={k}><Paras list={list.slice(1)} /></MoreBody></> : null}
    </Hint>
  );
}

/* Miles CSVs that were not read (too big to be a Miles statement). */
export function CsvNotesStrip() {
  const dc = useDC();
  return <NoteStrip notes={dc.budget && dc.budget.csvNotes} cls="dc-csv-notes" tone="warn" k="csvnotes.more" label="Which files were skipped" />;
}

/* The notes that change how far to trust the numbers. */
export function ReadingNotes({ view }) {
  return (
    <>
      <NoteStrip notes={view.windowNote} cls="dc-window-note" tone="info" k="windownote.more" label="More about these months" />
      <NoteStrip notes={view.issues} cls="dc-status-issues" tone="warn" k="statusissues.more" label="More about these statuses" />
      <NoteStrip notes={view.folderNote} cls="dc-folder-note" tone="info" k="foldernote.more" label="More about the budget folder" />
    </>
  );
}

/* The prices of other companies are typed in by hand and checked twice a
   year: once they may be old, every page that leans on them says so. */
export function StaleStrip() {
  const dc = useDC();
  const age = marketAge(dc.now());
  if (!age.stale) return null;
  return <Hint text={`Prices of other companies may be out of date: we last checked them on ${dayLabel(age.asOf)}. Each company can tell you its price today.`} tone="warn" cls="dc-stale-strip" />;
}

/* Typed numbers: the figures are a typed average month. */
export function TypedStrip() {
  const dc = useDC();
  return (
    <Hint text="Worked out from the rough monthly averages you typed, not from statements." tone="info" cls="dc-typed-strip">
      <Btn className="dc-link" label="Change my numbers" onClick={() => dc.show('inputs')} />
    </Hint>
  );
}

/* Typed numbers, and a Budget-plugin budget has appeared in the vault:
   ask which to use, once per budget folder. */
export function BudgetFoundStrip() {
  const dc = useDC();
  const s = dc.plugin.settings;
  const found = dc.budget && dc.budget.budgetFound;
  if (found === null || found === undefined || (s.manual || {}).keepTyped === found) return null;
  return (
    <Hint text={`There is a Budget-plugin budget in ${found ? '"' + found + '"' : 'this vault'}. Which figures should the page use?`} tone="info" cls="dc-budget-found">
      <chakra.span className="dc-budget-found-btns">
        <Btn className="dc-btn dc-btn-primary" label="My budget" onClick={() => dc.plugin.setManual(false)} />
        <Btn className="dc-btn" label="My typed numbers" onClick={async () => { s.manual = { ...s.manual, keepTyped: found }; await dc.save(); }} />
      </chakra.span>
    </Hint>
  );
}

/* shown on every page while the example is on */
export function ExampleStrip() {
  const dc = useDC();
  return (
    <Hint text="You are looking at a made-up example household." tone="info" cls="dc-example-strip">
      <Btn className="dc-btn dc-example-leave" label="Leave the example" onClick={() => dc.setExample(false)} />
    </Hint>
  );
}

/* ---- lines ------------------------------------------------------------------- */

/* the words for a figure that rests on one or two payments made into a year */
export function roughNote(x) {
  const word = x.eventWord || 'payment';
  const n = x.events === 1 ? `one ${word}` : `${x.events} ${word}s`;
  const bm = Number(x.basisMonths);
  return `Made into a year from ${n}${Number.isFinite(bm) && bm > 0 ? ` in ${bm === 1 ? 'one month' : bm + ' months'}` : ''}, so it is a rough guess.`;
}

const lineId = k => 'dc-line-' + String(k).replace(/[^A-Za-z0-9_-]/g, '-');

/* A line with an amount; tap it for where the figure comes from (its note
   and its source). raw: v is already for the period shown. text: words in
   place of the amount. fill: more inside the body. after: more at the end
   of the row (the weight note). */
export function ExpandLine({ k, label, v, kind, raw, text, wrongWay, rough, source, note, fill, after }) {
  const dc = useDC();
  const isOpen = dc.isOpen(k);
  const hasBody = !!(note || source || fill || rough);
  const amount = text
    ? <chakra.span className="dc-amt is-plain">{text}</chakra.span>
    : v !== null && v !== undefined
      ? (kind === 'delta' ? <VerdictAmt v={v} raw={raw} /> : <chakra.span className={'dc-amt ' + (Math.abs(raw ? v : dc.per(v)) < 0.5 ? 'is-zero' : 'is-plain')}>{dc.money(Math.abs(raw ? v : dc.per(v)))}</chakra.span>)
      : null;
  const labelBox = (
    <chakra.span className="dc-line-label">
      <chakra.span>{label}</chakra.span>
      {wrongWay ? <chakra.span className="dc-rough">{wrongWay}</chakra.span> : null}
      {rough ? <chakra.span className="dc-rough">rough guess</chakra.span> : null}
    </chakra.span>
  );
  if (!hasBody) {
    return (
      <chakra.div className={'dc-line' + (isOpen ? ' is-open' : '')}>
        <chakra.div className="dc-line-head is-static">{labelBox}{amount}</chakra.div>
        {after}
      </chakra.div>
    );
  }
  /* typed numbers: what would have been read from statements was typed in */
  const src = source && dc.typed() ? typedSource(source) : source;
  return (
    <chakra.div className={'dc-line' + (isOpen ? ' is-open' : '')}>
      <chakra.button type="button" className="dc-line-head" aria-controls={lineId(k)} aria-expanded={String(isOpen)} onClick={e => { e.preventDefault(); dc.toggle(k); }}>
        {labelBox}{amount}
        <Icon name="chevron-down" className={cx('dc-chev', isOpen && 'is-up')} />
      </chakra.button>
      <chakra.div className="dc-line-body" id={lineId(k)} hidden={!isOpen}>
        {src ? <chakra.span className={'dc-badge is-' + src}>{W.SOURCE[src]}</chakra.span> : null}
        {rough ? <chakra.p className="dc-line-note">{roughNote(rough)}</chakra.p> : null}
        {note ? <chakra.p className="dc-line-note">{note}</chakra.p> : null}
        {fill}
      </chakra.div>
      {after}
    </chakra.div>
  );
}

/* A figure that is not a statement line. kind: 'pay', 'back', 'delta' or
   'plain' (true reads as 'back'). */
export function PlainLine({ label, v, source, note, kind, raw, text, rough }) {
  return <ExpandLine k={'pl.' + label} label={label} v={v} source={source} note={note} kind={kind === true ? 'back' : kind} raw={raw} text={text} rough={rough && rough.extrapolated ? rough : null} />;
}

/* A figure that counts for less than it is worth because of what you said
   on the Benefits tab, or that your setup cannot earn at all. */
export function WeightNote({ id, full, counted, available }) {
  const dc = useDC();
  const b = dc.cur && dc.cur.st.benefits[id];
  if (!b) return null;
  const isOn = available === undefined ? b.available : available;
  if (isOn && (b.level === 'full' || !(Math.abs(full) >= 0.5))) return null;
  return (
    <chakra.div className={'dc-line-weight' + (isOn ? '' : ' is-blocked')}>
      <chakra.span className="dc-weight-text">{isOn ? `Counts ${dc.R(counted)} of ${dc.R(full)}: you said ${b.level === 'half' ? 'Sometimes' : 'Not for me'} on the Benefits tab.` : 'Not available with your setup.'}</chakra.span>
      <Btn className="dc-link dc-weight-link" label="Change on Benefits" onClick={() => dc.show('benefits')} />
    </chakra.div>
  );
}

/* A statement line (model.js), with its rates to change in its body. */
export function LineRow({ l }) {
  const dc = useDC();
  const sign = l.sign || 1;
  const tab = dc.tab();
  const fill = l.rateKeys.length
    ? <chakra.div className="dc-fgrid">{l.rateKeys.filter(k => !(k === 'driveFunderAccount' && /^(insure|inputs)$/.test(tab))).map(k => <RateInput key={k} rk={k} />)}</chakra.div>
    : null;
  const after = l.benefit && (l.weight < 1 || l.available === false) ? <WeightNote id={l.benefit} full={l.full} counted={l.annual} available={l.available} /> : null;
  return (
    <ExpandLine k={l.key} label={l.label} v={sign * l.annual} kind={sign < 0 ? 'pay' : 'back'}
      wrongWay={(sign * l.annual) * sign < -0.5 ? (sign < 0 ? 'comes back' : 'costs you') : ''}
      source={l.source} note={l.detail} rough={l.extrapolated && Math.abs(l.annual) >= 0.5 ? l : null} fill={fill} after={after} />
  );
}

export function Group({ title, lines }) {
  return <><chakra.p className="dc-grp">{title}</chakra.p>{lines.map(l => <LineRow key={l.key} l={l} />)}</>;
}

/* a total: mode 'pay' is a plain "you pay" figure, 'result' is better or
   worse off in words */
export function Total({ label, v, mode, sub }) {
  return (
    <chakra.div className={'dc-tot' + (sub ? ' is-sub' : '')}>
      <chakra.span>{label}</chakra.span>
      {mode === 'result' ? <VerdictAmt v={v} /> : <Amt v={v} neutral />}
    </chakra.div>
  );
}

/* A verdict in words: the lead for the card's one line, the reason for its More. */
export function verdictWords(dc, v) {
  const { verdictLead } = require('../verdict');
  const a = v.amount === null ? null : `${dc.money(dc.per(Math.abs(v.amount)))} ${dc.perLabel()}`;
  if (W.isUnknown(v)) return { lead: v.why, why: '' };
  const lead = verdictLead(v, a, v.amount === null ? null : dc.money(v.amount));
  if (!lead) return { lead: v.why, why: '' };
  return v.tone === 'none' ? { lead: v.why, why: lead } : { lead, why: v.why };
}

/* Paid and back in cash, per product: the table in the Overview's More. */
export function BillTable({ pr }) {
  return (
    <chakra.div className="dc-table-wrap">
      <chakra.table className="dc-table">
        <chakra.thead><chakra.tr>
          <chakra.th>Product</chakra.th><chakra.th className="dc-right">You pay</chakra.th><chakra.th className="dc-right">Back in cash</chakra.th>
        </chakra.tr></chakra.thead>
        <chakra.tbody>
          {pr.products.map(p => (
            <chakra.tr key={p.id}>
              <chakra.td><Tag p={p} /></chakra.td>
              <chakra.td className="dc-right"><Amt v={p.paid} neutral /></chakra.td>
              <chakra.td className="dc-right">{p.cashBack >= 0.5 ? <Amt v={p.cashBack} neutral /> : <chakra.span className="dc-amt is-zero">–</chakra.span>}</chakra.td>
            </chakra.tr>
          ))}
          <chakra.tr className="dc-row-total">
            <chakra.td>All products</chakra.td>
            <chakra.td className="dc-right"><Amt v={pr.totals.paid} neutral /></chakra.td>
            <chakra.td className="dc-right"><Amt v={pr.totals.cash} neutral /></chakra.td>
          </chakra.tr>
        </chakra.tbody>
      </chakra.table>
    </chakra.div>
  );
}

export function Dates({ dates, product }) {
  const dc = useDC();
  const list = product ? dates.filter(d => d.product === product) : dates;
  if (!list.length) return null;
  return (
    <Section title="Dates to watch" k={'dates.' + (product || 'all')} icon="calendar">
      <chakra.ul className="dc-rows dc-dates">
        {list.map((d, i) => {
          const p = product ? null : dc.parentProduct(d.product);
          return (
            <chakra.li key={i} className="dc-row dc-date">
              <chakra.span className="dc-date-d">{dayLabel(d.date)}</chakra.span>
              <chakra.span className="dc-date-t">{p ? <Tag p={p} /> : null}<chakra.span>{' ' + d.text}</chakra.span></chakra.span>
            </chakra.li>
          );
        })}
      </chakra.ul>
    </Section>
  );
}

export function Foot({ view }) {
  const dc = useDC();
  const { m, st } = view;
  const excl = Object.entries(m.excludedFromSpend).filter(([, v]) => Math.abs(v) >= 1);
  const scale = 12 / st.window.months;
  return (
    <chakra.footer className="dc-foot">
      <chakra.div className="dc-foot-line">
        <chakra.span>{NOTICE_LINE}</chakra.span>
        <MoreBtn k="foot.more" label="About these figures" />
      </chakra.div>
      <MoreBody k="foot.more">
        <Paras list={noticeMore(marketAge(dc.now()).asOf)} />
        <chakra.p>Some figures are estimates; each product tab shows the rate behind them. Discovery changes its rates every year.</chakra.p>
        {excl.length && dc.tab() === 'bank'
          ? <chakra.p>{`Left out of card spend, ${dc.perLabel()}: ` + excl.map(([k, v]) => `${k} ${dc.money(dc.per(Math.abs(v * scale)))}`).join(' · ') + '.'}</chakra.p>
          : null}
      </MoreBody>
    </chakra.footer>
  );
}
