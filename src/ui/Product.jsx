/* A product tab: its figures, its verdict, what comes back; then the
   numbers (statement lines, comparisons), the transactions and its
   settings, each a section with a jump chip at the top. */
import React, { useRef } from 'react';
import { chakra, useDC, Icon, Btn, Card, Figure, ResultFigure, WordsFigure, Hint, Section, SubHead, MoreBtn, MoreBody, Amt, VerdictAmt } from './kit';
import { Group, Total, LineRow, PlainLine, WeightNote, Dates, verdictWords } from './blocks';
import { INPUTS, NotesToggle, notesId } from './fields';

const { money, pct, monthLabel, dayLabel } = require('../format');
const { NEEDS, compareHealth, compareGap, compareInsure, compareLife, compareHome, HOME_RANGE } = require('../compare');
const { suiteOf } = require('../rates');
const W = require('../page-words');

export function Product({ view, p }) {
  const dc = useDC();
  const { st } = view;
  const R = dc.R;
  const anchors = { figures: useRef(null), tx: useRef(null), inputs: useRef(null) };
  let first;
  if (p.id === 'bank') {
    /* what the bank costs differs from what went through it: say by how much */
    const extra = p.paid - st.cost;
    const names = st.lines.filter(l => l.group === 'elsewhere' && l.key !== 'interest.earned' && Math.abs(l.annual) >= 0.5).map(l => l.label.toLowerCase());
    first = <Card p={p.id} cls="dc-kpi" title="Rewards after fees" fig={<ResultFigure v={p.figure} />}
      line={p.paid < 0.5 ? 'Nothing paid in this period.' : extra >= 0.5 && names.length ? `You pay ${R(p.paid)}: ${R(st.cost)} in fees, plus ${R(extra)} for ${names.join(' and ')}.` : `You pay ${R(p.paid)}.`} />;
  } else {
    const what = { health: 'Medical aid and Vitality Health.', insure: 'Cars and Vitality Drive.', gap: 'Gap cover premiums.', life: p.via ? 'Your share, off your salary.' : 'Life cover premiums.' }[p.id];
    /* a product that has ended has no yearly figure */
    first = <Card p={p.id} cls="dc-kpi" title="You pay" line={p.ended && p.lastPaid ? `You stopped paying on ${dayLabel(p.lastPaid)}.` : p.paid >= 0.5 ? what : 'Nothing paid in this period.'} noFig={!!p.ended} fig={p.ended ? null : <Figure v={p.paid} />} />;
  }
  const v = view.verdicts[p.id];
  let verdict = null;
  if (v) {
    const words = verdictWords(dc, v);
    const unknown = W.isUnknown(v);
    let fig = null;
    /* never a figure (or a dash) under "Not enough data" or when there is none to show */
    const noFig = v.amount === null || unknown;
    if (!noFig) {
      if (v.tone === 'quote') fig = <WordsFigure value={money(v.amount)} per="a month: the quote to beat" />;
      else if (v.tone === 'good') fig = <Figure v={v.amount} result label={`${dc.perLabel()} better off`} />;
      else fig = <Figure v={v.amount} label={v.tone === 'check' ? `${dc.perLabel()} less elsewhere, by these figures` : v.tone === 'over' ? `${dc.perLabel()} better off elsewhere` : dc.perLabel()} />;
    }
    verdict = <Card icon="scale" cls={'dc-kpi dc-kpi-verdict is-' + v.tone} k={'pv.' + p.id} title={v.word} line={words.lead} noFig={noFig} fig={fig}
      more={words.why && !unknown ? { label: 'How this is worked out', body: <chakra.p>{words.why}</chakra.p> } : null} />;
  }
  const Inputs = INPUTS[p.id];
  const FIG = { bank: FiguresBank, health: FiguresHealth, gap: FiguresGap, insure: FiguresInsure, life: FiguresLife }[p.id];
  const nk = 'notes.' + p.id;
  return (
    <>
      <chakra.div className="dc-kpis">
        {first}
        {verdict}
        {p.backSum >= 0.5 ? <Card icon="arrow-down-left" cls="dc-kpi" title="Comes back to you" line="Cash and rewards." fig={<Figure v={p.backSum} />} /> : null}
      </chakra.div>
      <chakra.div className="dc-chips dc-jump">
        {[['figures', 'The numbers', 'scale'], ['tx', 'Transactions', 'receipt'], ['inputs', 'Settings', 'sliders-horizontal']].map(([key, label, ic]) => (
          <Btn key={key} className="dc-chip dc-jump-btn" icon={ic} label={label} onClick={() => { const n = anchors[key].current; if (n) n.scrollIntoView({ block: 'start' }); }} />
        ))}
      </chakra.div>
      <FIG view={view} p={p} anchor={anchors.figures} />
      <Section title="Transactions" k={'pt.' + p.id} icon="receipt" ref={anchors.tx}>
        <Transactions p={p} />
      </Section>
      <SettingsSection p={p} nk={nk} anchor={anchors.inputs}>
        <Inputs view={view} o={{}} />
      </SettingsSection>
      <Dates dates={view.pr.dates} product={p.id} />
    </>
  );
}

/* the Settings section: its Notes button sits in the section's head */
function SettingsSection({ p, nk, anchor, children }) {
  const dc = useDC();
  return (
    <chakra.section className="dc-section" ref={anchor}>
      <chakra.div className="dc-section-head">
        <chakra.h2 className="dc-section-title"><Icon name="sliders-horizontal" /><chakra.span>Settings</chakra.span></chakra.h2>
        <NotesToggle k={nk} />
      </chakra.div>
      <chakra.div id={notesId(nk)} className={'dc-card dc-notes-host dc-p-' + p.id + (dc.isOpen(nk) ? ' is-notes' : '')}>{children}</chakra.div>
    </chakra.section>
  );
}

/* "The numbers": a section whose More (if any) the figures fill. */
function NumbersSection({ p, anchor, more, children }) {
  return (
    <Section title="The numbers" k={'pf.' + p.id} icon="scale" ref={anchor} more={more} moreAfter>
      <chakra.div className={'dc-card dc-p-' + p.id + ' dc-figs'}>{children}</chakra.div>
    </Section>
  );
}

/* a bill item (a claim paid back, say) with how many payments it rests on */
const billItem = (dc, k) => (dc.cur && dc.cur.st.bill && dc.cur.st.bill.items ? dc.cur.st.bill.items.find(i => i.key === k) : null) || null;

function FiguresBank({ view, p, anchor }) {
  const dc = useDC();
  const { st } = view;
  const R = dc.R, perLabel = dc.perLabel;
  const ms = st.milesStatement;
  const more = ms ? { label: 'Where these figures come from', body: <chakra.p>{`Read from your Miles statement: ${ms.rows.toLocaleString('en-US').replace(/,/g, ' ')} entries, ${monthLabel(ms.from)} – ${monthLabel(ms.to)}. Each Mile you spent was worth R ${ms.spentValue ? ms.spentValue.toFixed(3).replace('.', ',') : '0,10'}. You spent ${R(st.cardSpend)} ${perLabel()} on the card.`}</chakra.p> } : null;
  return (
    <NumbersSection p={p} anchor={anchor} more={more}>
      <Group title="What you pay the bank" lines={st.lines.filter(l => l.group === 'cost')} />
      <Total label={`Fees you pay, ${perLabel()}`} v={st.cost} mode="pay" sub />
      <Group title="What you would lose if you left" lines={st.lines.filter(l => l.group === 'bank')} />
      <Total label={`Rewards after fees, ${perLabel()}`} v={st.net} mode="result" />
      <BankCompare st={st} />
      <Downgrade st={st} />
      <SubHead title="You keep these at any bank" k="bank.keep" more={{ label: 'Why these are not counted', body: <chakra.p>These come with the medical aid and Discovery Insure (or any Discovery account), so they are not counted when comparing banks.</chakra.p> }} />
      {st.lines.filter(x => x.group === 'stays' && !/^healthy|^travel\.health|^activeRewards/.test(x.key)).map(l => <LineRow key={l.key} l={l} />)}
      <SubHead title="Any bank would charge or pay these" k="bank.any" />
      {st.lines.filter(x => x.group === 'elsewhere').map(l => <LineRow key={l.key} l={l} />)}
    </NumbersSection>
  );
}

function FiguresHealth({ view, p, anchor }) {
  const dc = useDC();
  const { st } = view;
  const R = dc.R, perLabel = dc.perLabel, per = dc.per;
  const v = st.vitality;
  const stale = st.bill && st.bill.priceStale ? billItem(dc, 'product.medical') : null;
  const notes = [p.splitNote, p.note].filter(Boolean);
  const cmp = compareHealth(p, dc.plugin.settings, undefined, { now: dc.now() });
  let market = null;
  if (cmp) {
    const mem = cmp.members || {};
    const fam = `${Math.max(1, Number(mem.adults) || 1)} adult${(Number(mem.adults) || 1) > 1 ? 's' : ''}${Number(mem.children) > 0 ? ` and ${mem.children} child${mem.children > 1 ? 'ren' : ''}` : ''}`;
    const needLabel = id => (NEEDS.find(n => n.id === id) || { label: id }).label.toLowerCase();
    market = (
      <>
        <Needs cmp={cmp} />
        <Market o={{
          key: 'mk.health', title: 'Compared with other medical aids', line: `${dc.now().getFullYear() >= 2027 ? '2027 prices (most still to be approved)' : '2026 prices'} for ${fam}.`,
          intro: `Change the family on the Inputs tab. If you leave Discovery Health you also lose Vitality Health, so what Vitality is worth to you after its fee (${R(cmp.vitalityNet)} ${perLabel()} ${cmp.vitalityNet >= 0 ? 'better off' : 'worse off'}) is added to the other medical aids' cost. Discovery's own cheaper plans keep Vitality.`,
          you: 'Discovery Health (now)', cmp, lostLabel: 'Vitality rewards you would lose',
          name: r => r.scheme + ' ' + r.plan,
          sub: r => [r.misses.length ? 'does not cover ' + r.misses.map(needLabel).join(', ') : '', r.unsure.length ? 'not sure about ' + r.unsure.map(needLabel).join(', ') : '', r.gapExtra >= 0.5 ? `gap cover costs ${money(per(r.gapExtra))} ${perLabel()} more on this plan (included)` : '', W.plainWords(r.dayToDay), W.plainWords(r.network)].filter(Boolean).join('. '),
          foot: 'A plan that does not cover something you need is left out of the verdict. Plans differ in the hospitals you may use, the cover for day-to-day visits and the list of chronic conditions; the scheme or a licensed financial adviser can tell you what each plan covers. A new scheme can make you wait before some cover starts, and charges more if you join after 35 having ever been without a medical aid. You can keep part of Vitality without Discovery Health: Discovery Bank account holders can join Vitality Active (R159 a month, one person, HealthyFood included) in the banking app. Discovery Gap Cover stops when you leave Discovery Health; the Gap tab shows others.',
        }} />
      </>
    );
  }
  return (
    <NumbersSection p={p} anchor={anchor}>
      {/* the plan's price table is out of date for the latest debit: nothing is split */}
      {stale && stale.note ? <Hint text={stale.note} tone="warn" /> : null}
      <chakra.p className="dc-grp">What you pay</chakra.p>
      {p.vitalityYear ? (
        <>
          <PlainLine label="Medical aid" v={p.medicalYear} source="entered" note="The Discovery Health debit order, less the gap cover and Vitality parts." kind="pay" />
          <PlainLine label="Vitality Health and other" v={p.vitalityYear} source="entered" note={`${money(p.vitalityYear / 12, { cents: true })} a month: what is left of the debit order after the medical aid and gap cover amounts you typed.`} kind="pay" />
        </>
      ) : <PlainLine label="Discovery Health debit order" v={p.medicalYear} source="measured" note="Type your medical aid and gap cover amounts on the Inputs tab to see what this pays for." kind="pay" />}
      <Total label={`You pay Discovery Health, ${perLabel()}`} v={p.paid} mode="pay" sub />
      {notes.length ? <><MoreBtn k="health.pay.notes" label="How the split is worked out" /><MoreBody k="health.pay.notes">{notes.map((n, i) => <chakra.p key={i}>{n}</chakra.p>)}</MoreBody></> : null}
      <chakra.p className="dc-grp">Comes back</chakra.p>
      <PlainLine label="Claims paid to you" v={p.refunds} source="measured" note="Money back for doctor and pharmacy bills you paid yourself first (shown as DISC MEMB on your statements)." kind="back" rough={billItem(dc, 'product.medicalBack')} />
      <SubHead title="Is Vitality Health worth it?" k="health.vit" more={{ label: 'Does the bank matter?', body: <chakra.p>This has nothing to do with the bank: you keep these whichever bank you use.</chakra.p> }} />
      {v.premium !== null ? <PlainLine label="Vitality Health fee" v={v.premium} source="entered" note="The Vitality part of the Discovery Health debit order." kind="pay" /> : null}
      <PlainLine label="Gym discount" v={v.gymSaving} source="measured" note="What Virgin Active or Planet Fitness would cost without the Vitality discount, less what you pay now." kind="back" />
      <WeightNote id="gym" full={v.gymSavingFull} counted={v.gymSaving} />
      {['healthyFood.health', 'healthyCare.health', 'travel.health', 'activeRewards', 'activeRewards.basic'].map(k => {
        const l = st.lines.find(x => x.key === k);
        return l && Math.abs(l.annual) >= 0.5 ? <LineRow key={k} l={l} /> : null;
      })}
      {v.premium !== null ? <Total label={`Vitality rewards after its fee, ${perLabel()}`} v={v.value - v.premium} mode="result" /> : null}
      {market}
    </NumbersSection>
  );
}

/* Cover for what the family needs: your plan, then each option, one mark per need. */
const MARK = { yes: '✓', limited: '◐', no: '✗', unknown: '?' };
/* a whole word for each need on a phone (the column wraps), never "Psy" or "Hosp" */
const NEED_SHORT = { doctors: 'Doctors', psychology: 'Psychology', babies: 'Babies', checkups: 'Check-ups', hospital: 'Hospital' };
const MARK_TEXT = { yes: 'covered', limited: 'covered, with limits', no: 'not covered', unknown: 'not confirmed' };
function Needs({ cmp }) {
  const notes = cmp.own && cmp.own.coverNote ? cmp.own.coverNote : null;
  const line = (name, cover, cls, key) => (
    <chakra.div key={key} className={'dc-needs-r' + (cls ? ' ' + cls : '')}>
      <chakra.span className="dc-cmp-name">{name}</chakra.span>
      {cmp.needs.map(n => {
        const g = cover[n.id] || 'unknown';
        return <chakra.span key={n.id} className={'dc-mark is-' + g} aria-label={`${n.label}: ${MARK_TEXT[g]}`} title={`${n.label}: ${MARK_TEXT[g]}`}>{MARK[g]}</chakra.span>;
      })}
    </chakra.div>
  );
  return (
    <>
      <SubHead title="Does it cover what you need?" k="needs.more" more={{ label: 'What the columns mean', later: true }} />
      <chakra.p className="dc-card-line">✓ covered · ◐ with limits · ✗ not covered · ? not sure</chakra.p>
      <MoreBody k="needs.more">
        <chakra.p>{`${cmp.needs.map(n => n.label).join(', ')}. Choose which matter to you, and whether your hospital is in each plan's list, on the Inputs tab.`}</chakra.p>
        {notes ? <chakra.p className="dc-small">{'Your plan: ' + NEEDS.filter(n => notes[n.id]).map(n => `${n.label}: ${notes[n.id]}`).join(' · ')}</chakra.p> : null}
      </MoreBody>
      <chakra.div className="dc-needs" style={{ '--n': String(cmp.needs.length) }}>
        <chakra.div className="dc-needs-r dc-cmp-h">
          <chakra.span>Plan</chakra.span>
          {cmp.needs.map(n => (
            <chakra.span key={n.id} title={n.label + ': ' + n.hint}>
              <chakra.span className="dc-n-long">{n.label.replace(/^Your (\w)/, (_, ch) => ch.toUpperCase())}</chakra.span>
              <chakra.span className="dc-n-short">{NEED_SHORT[n.id] || n.label}</chakra.span>
            </chakra.span>
          ))}
        </chakra.div>
        {cmp.own ? line(cmp.own.scheme + ' ' + cmp.own.plan + ' (now)', cmp.own.cover, 'is-you', 'own') : null}
        {cmp.rows.map((r, i) => line(r.scheme + ' ' + r.plan, r.cover, r.likeForLike ? '' : 'is-miss', i))}
      </chakra.div>
    </>
  );
}

function FiguresGap({ view, p, anchor }) {
  const dc = useDC();
  const s = dc.plugin.settings;
  const cmp = compareGap(p, s, undefined, { now: dc.now() });
  /* the rival prices are for someone under 45 */
  const oldest = Number((s.members || {}).oldestAge);
  const known = Number.isFinite(oldest) && oldest > 0;
  return (
    <NumbersSection p={p} anchor={anchor}>
      <PlainLine label="Gap cover" v={p.paid} source={p.inDebit ? 'entered' : 'measured'} note={p.note || 'Your gap cover debit orders.'} kind="pay" />
      <PlainLine label="Claims paid to you" v={p.claims} source="measured" note={p.claims ? 'Gap-cover claim payments on your statements (shown as INSGAPCLA).' : 'None in this period.'} kind="back" rough={billItem(dc, 'product.gapClaim')} />
      <Total label={`Claims after what you pay, ${dc.perLabel()}`} v={p.net} mode="result" />
      {p.claims ? <><MoreBtn k="gap.claims" label="Why this year may look unusual" /><MoreBody k="gap.claims"><chakra.p>One big claim can make a year look unusual. In most years gap cover costs money and pays nothing back; it is there for the year something big happens.</chakra.p></MoreBody></> : null}
      {cmp ? <Market o={{
        key: 'mk.gap', title: 'Compared with other gap cover', line: known && oldest < 45 ? `${dc.now().getFullYear() >= 2027 ? '2027' : '2026'} family prices, oldest member under 45.` : `Rival prices shown are for under 45s.${known ? ' Yours may be higher.' : ''}`,
        intro: 'Most charge more after 45, so type your own quote on the Inputs tab. Gap cover pays what the medical aid does not when you are in hospital. Discovery Gap Cover is only for Discovery Health members, so if you leave the medical aid it has to go too. The others work with any medical aid.',
        you: 'Discovery Gap Cover (now)', cmp,
        name: r => r.provider + ' ' + r.plan, sub: r => r.cover || '',
        foot: 'A cheaper option usually pays out less. Check how much more than the medical aid rate each one pays, the yearly limit per person, and whether it pays the amounts the medical aid makes you pay yourself. If you are without gap cover for 90 days or more, a new one makes you wait before it pays.',
      }} /> : null}
    </NumbersSection>
  );
}

function FiguresInsure({ view, p, anchor }) {
  const dc = useDC();
  const { st } = view;
  const drive = st.lines.find(l => l.key === 'fuel.drive');
  const cmp = compareInsure(p, dc.plugin.settings);
  return (
    <NumbersSection p={p} anchor={anchor}>
      {p.latestMonthly ? <PlainLine label="Latest monthly debit order" v={p.latestMonthly} source="measured" note="The cars, Vitality Drive and SASRIA (riot and strike cover) together." kind="pay" raw /> : null}
      <PlainLine label="Discovery Insure debit orders" v={p.paid} source="measured" note="Discovery Insure debit orders on your statements (shown as DISCINSURE)." kind="pay" />
      {drive ? <LineRow l={drive} /> : null}
      <PlainLine label="Claims paid to you" v={p.claims} source="measured" note={p.claims ? 'Claim payments from Discovery Insure on your statements.' : 'None in this period.'} kind="back" rough={billItem(dc, 'product.insureClaim')} />
      <Total label={`After rewards and claims, ${dc.perLabel()}`} v={p.net} mode="result" />
      {cmp ? <Market o={{
        key: 'mk.insure', title: 'Compared with other car insurers', line: 'Nobody publishes a price for you, so only quotes you type are compared.',
        intro: `Car insurance depends on the car, the drivers and where you live. Full cover for one car costs about R980 a month in the Western Cape, R1 371 in Gauteng and R800–R1 400 across the country (Hippo via Pineapple, March 2026). Type a quote for the same cars and cover on the Inputs tab. Until then, each insurer shows the most it could charge a month and still cost less than Discovery, after its own rewards and the Vitality Drive rewards you would lose (${money(dc.per(cmp.driveValue))} ${dc.perLabel()}).`,
        you: 'Discovery Insure (now)', cmp, lostLabel: 'Their rewards', lost: r => r.rewards,
        name: r => r.name, sub: r => r.rewardNote || '',
        foot: 'A fair comparison has the same things: the same excess (what you pay yourself on a claim), car hire, and the same drivers.',
      }} /> : null}
      <Home />
    </NumbersSection>
  );
}

function Home() {
  const dc = useDC();
  const h = compareHome(dc.plugin.settings);
  if (!h) {
    return <><SubHead title="Home contents" k="home.none" /><chakra.p className="dc-card-line">Type what you pay for contents cover on Inputs (0 if none).</chakra.p></>;
  }
  const none = !(h.current.monthly > 0);
  const value = h.contents !== null ? money(h.contents) : null;
  return <Market o={{
    key: 'mk.home', title: none ? 'Home contents: not insured' : 'Home contents',
    line: none ? 'What cover would cost.' : 'Against what you pay today.',
    intro: none
      ? `If a burglary, fire or burst geyser damages your things, you pay to replace them. ${value ? `Prices are for ${value} of contents` : 'Type what your things would cost to replace on the Inputs tab to see prices'}. If you rent, the building is the landlord's to insure.`
      : `Prices are for ${value || 'the contents value you typed'}, against what you pay today.`,
    extra: h.range ? `Most insurers charge about R${HOME_RANGE.low}–R${HOME_RANGE.high} a month for every R100 000 of contents (${money(h.range.low)}–${money(h.range.high)} a month for ${money(h.contents)}), depending on your suburb, security and excess. Source: ${h.range.source}.` : '',
    you: none ? 'No cover today' : 'Your cover (now)', cmp: h, lostLabel: 'Their rewards', lost: r => r.rewards,
    name: r => r.name, sub: r => [r.per100k ? `about ${money(r.per100k)} a month per R100 000` : '', r.rewardNote].filter(Boolean).join(' · '),
    vsLabel: none ? `It would cost ${dc.perLabel()}` : null, vs: none ? r => (r.annual === null ? null : r.annual) : null,
    foot: 'Contents cover is usually for what it would cost to buy everything again new. With less cover, the insurer pays only part of a claim. Discovery Insure can add contents cover to your car policy.',
  }} />;
}

function FiguresLife({ view, p, anchor }) {
  const dc = useDC();
  const cmp = compareLife(p, dc.plugin.settings);
  let first;
  if (p.monthly) first = <PlainLine label="Your share of the cost" v={p.monthly * 12} source="entered" note={`${money(p.monthly, { cents: true })} a month off your salary, so it is not on your bank statements.`} kind="pay" />;
  else if (p.paid) first = <PlainLine label="Life cover cost" v={p.paid} source="measured" note="Discovery Life debit orders on your statements." kind="pay" />;
  else first = <chakra.p className="dc-card-line">No Discovery Life payment in your bank. If it is off your salary, type it on Inputs.</chakra.p>;
  return (
    <NumbersSection p={p} anchor={anchor}>
      {first}
      {p.cover ? <PlainLine label="Amount you are covered for" v={p.cover} source="entered" note="" kind="plain" raw /> : null}
      {cmp ? (
        <>
          {cmp.employer.monthly >= 0.5 ? <PlainLine label="Your employer pays" v={cmp.employer.annual} source="entered" note={`The cover costs ${money(cmp.total.monthly, { cents: true })} a month in all; you pay ${money(cmp.total.monthly - cmp.employer.monthly, { cents: true })} of it.`} kind="back" /> : null}
          {cmp.payback
            ? <PlainLine label="Group Risk PayBack" v={cmp.payback} source="entered" note="Money paid back to you, so your share costs less." kind="back" />
            : <><MoreBtn k="life.payback" label="About Group Risk PayBack" /><MoreBody k="life.payback"><chakra.p>From 1 January 2026, if your employer's scheme offers Group Risk PayBack, Diamond members get up to 15% of the yearly cost back after a Vitality Health Check. If you get it, type it on the Inputs tab.</chakra.p></MoreBody></>}
          {cmp.lifeOnly ? <PlainLine label="Life cover alone, own policy" v={null} source="estimated" note={`For your cover amount and age, if you are healthy and do not smoke (smokers pay 50–100% more). Cover for severe illness and lost income would cost extra. Source: ${cmp.lifeOnly.source}.`} kind="plain" text={`${money(cmp.lifeOnly.low)}–${money(cmp.lifeOnly.high)} a month`} /> : null}
          <Market o={{
            key: 'mk.life', title: 'Compared with a policy of your own', line: `To cost less, it would have to come under your share: ${money(cmp.current.monthly)} a month.`,
            intro: 'Cover through your employer needs no medical tests up to a set amount, and stops when you leave the job (you can then usually keep similar cover without new tests). A policy of your own is all yours to pay, so for the same cover (life, severe illness and lost income together) it has to cost less than your share. Type a quote for the same cover on the Inputs tab.',
            you: 'Through your employer, your share (now)', cmp, lostLabel: 'Their rewards', lost: r => r.rewards,
            name: r => r.name, sub: r => [r.example, r.rewardNote].filter(Boolean).join(' · '),
            foot: 'A fair comparison has the same things: the same cover amounts, how long the income cover waits before it pays and how long it pays, and the same list of severe illnesses.',
          }} />
        </>
      ) : null}
    </NumbersSection>
  );
}

/* ---- transactions ------------------------------------------------------------ */
function Transactions({ p }) {
  const dc = useDC();
  const txs = p.transactions;
  if (!txs.length) return <Hint text={p.id === 'life' && p.monthly ? 'None: it comes off your salary.' : 'None in this period.'} tone="info" />;
  const all = dc.isOpen('tx.' + p.id);
  const shown = all ? txs : txs.slice(0, W.TX_SHOWN);
  const groups = [];
  for (const t of shown) {
    const ym = t.date.slice(0, 7);
    if (!groups.length || groups[groups.length - 1].ym !== ym) groups.push({ ym, list: [] });
    groups[groups.length - 1].list.push(t);
  }
  return (
    <chakra.div className="dc-card dc-txs-card">
      {groups.map(g => (
        <React.Fragment key={g.ym}>
          <chakra.p className="dc-subhead dc-tx-month">{monthLabel(g.ym)}</chakra.p>
          <chakra.ul className="dc-txs">
            {g.list.map((t, i) => (
              <chakra.li key={i} className="dc-tx">
                <chakra.span className="dc-tx-main">
                  <chakra.span className="dc-tx-desc">{t.description}</chakra.span>
                  <chakra.span className="dc-tx-meta">
                    <chakra.span>{t.month ? 'Miles statement' : dayLabel(t.date)}</chakra.span>
                    {t.account ? <chakra.span>{t.account}</chakra.span> : null}
                    {t.note ? <chakra.span>{t.note}</chakra.span> : null}
                    {/* always a positive figure; the words say which way it went */}
                    <chakra.span>{t.miles !== undefined ? (t.miles >= 0 ? 'Miles earned' : 'Miles spent') : (t.amount < 0 ? 'you paid' : 'paid to you')}</chakra.span>
                  </chakra.span>
                </chakra.span>
                {t.miles !== undefined
                  ? <chakra.span className="dc-amt is-plain">{`${Math.round(Math.abs(t.miles)).toLocaleString('en-US').replace(/,/g, ' ')} Miles`}</chakra.span>
                  : <Amt v={t.amount} raw cents neutral />}
              </chakra.li>
            ))}
          </chakra.ul>
        </React.Fragment>
      ))}
      {txs.length > W.TX_SHOWN ? <Btn className="dc-link" icon={all ? 'chevron-up' : 'chevron-down'} label={all ? 'Show the latest only' : `Show all ${txs.length}`} onClick={() => dc.toggle('tx.' + p.id)} /> : null}
    </chakra.div>
  );
}

/* ---- comparison and downgrade (Bank tab) ----------------------------------- */
function BankCompare({ st }) {
  const dc = useDC();
  if (!st.alternatives.length) return null;
  const R = dc.R;
  const chosen = st.alternatives.find(a => st.chosen && a.id === st.chosen.id);
  const paras = [];
  if (st.cardSpendSource === 'statement') paras.push('Card spend as counted on your Miles statement; payments and debit orders from the card account earn nothing.');
  if (chosen && chosen.note) paras.push(chosen.note);
  for (const a of st.alternatives) {
    if (a.breakEven === null || !a.partners.some(x => !x.known)) continue;
    const names = a.partners.filter(x => !x.known).map(x => x.label).join(' and ');
    paras.push(`${a.name} would only match Discovery if it paid ${pct(a.breakEven, 0)} back on ${names} (${pct(a.breakEvenCautious, 0)} if each Mile is worth only 10c, with no flight discounts and no gameboard, the weekly game in the Discovery Bank app). Look it up in the ${a.app} app and type it on Inputs.`);
  }
  if (!paras.length) paras.push('Fees and rewards for the same card spend at each bank.');
  return (
    <>
      <SubHead title="Compared with other banks" k="bank.cmp" more={{ label: 'How to read this', later: true }} />
      <chakra.p className="dc-card-line">{`On your card spend of ${R(st.cardSpend)} ${dc.perLabel()}. Tap one to compare with it.`}</chakra.p>
      <MoreBody k="bank.cmp">{paras.map((t, i) => <chakra.p key={i}>{t}</chakra.p>)}</MoreBody>
      <chakra.div className="dc-cmp">
        <chakra.div className="dc-cmp-r dc-cmp-h">
          {[['Bank', ''], ['Fees you pay', 'c-fees'], ['Rewards', 'c-rew'], ['Rewards after fees', ''], ['If you moved', '']].map(([x, cls]) => <chakra.span key={x} className={cls || undefined}>{x}</chakra.span>)}
        </chakra.div>
        <chakra.div className="dc-cmp-r is-you">
          <chakra.span>Discovery Bank (now)</chakra.span>
          <Amt v={st.cost} neutral cls="c-fees" />
          <Amt v={st.value} neutral cls="c-rew" />
          <VerdictAmt v={st.net} />
          <chakra.span className="dc-amt is-zero">now</chakra.span>
        </chakra.div>
        {st.alternatives.map(a => (
          <Btn key={a.id} className="dc-cmp-r" aria-pressed={String(!!(st.chosen && st.chosen.id === a.id))} onClick={async () => { dc.plugin.settings.compareWith = a.id; await dc.save(); }}>
            <chakra.span>{a.name}</chakra.span>
            <Amt v={a.fees} neutral cls="c-fees" />
            <Amt v={a.rewards} neutral cls="c-rew" />
            <VerdictAmt v={a.net} />
            <VerdictAmt v={a.gainIfSwitch} />
          </Btn>
        ))}
      </chakra.div>
    </>
  );
}

/* Another provider's price for the same thing, beside Discovery's. A row
   with no price shows the quote that would match (car insurance). */
function Market({ o }) {
  const dc = useDC();
  const { cmp } = o;
  /* a column that is empty on every row is left out */
  const vsOf = r => (o.vs ? o.vs(r) : r.gainIfSwitch);
  const hasVs = cmp.rows.some(r => (vsOf(r) !== null && vsOf(r) !== undefined) || (!o.vs && r.breakEven));
  const cols = 1 + (o.lostLabel ? 1 : 0) + (hasVs ? 1 : 0);
  const heads = [['Option', ''], ['You pay a month', ''], ...(o.lostLabel ? [[o.lostLabel, 'c-lost']] : []), ...(hasVs ? [[o.vsLabel || 'If you moved', '']] : [])];
  return (
    <>
      <SubHead title={o.title} k={o.key} more={{ label: 'How to read this', later: true }} />
      {o.line ? <chakra.p className="dc-card-line">{o.line}</chakra.p> : null}
      <MoreBody k={o.key}>
        {o.intro ? <chakra.p>{o.intro}</chakra.p> : null}
        {o.extra ? <chakra.p>{o.extra}</chakra.p> : null}
        {!o.vs ? <chakra.p className="dc-small">{`"${o.vsLabel || 'If you moved'}" says how much better or worse off you would be ${dc.perLabel()}.`}</chakra.p> : null}
        {o.foot ? <chakra.p className="dc-small">{o.foot}</chakra.p> : null}
      </MoreBody>
      <chakra.div className="dc-cmp is-market" style={{ '--c': String(cols), '--pc': String(1 + (hasVs ? 1 : 0)) }}>
        <chakra.div className="dc-cmp-r dc-cmp-h">{heads.map(([x, cls], i) => <chakra.span key={i} className={cls || undefined}>{x}</chakra.span>)}</chakra.div>
        <chakra.div className="dc-cmp-r is-you">
          <chakra.span>{o.you}</chakra.span>
          <Amt v={cmp.current.monthly} raw neutral />
          {o.lostLabel ? <chakra.span className="dc-amt is-zero c-lost">—</chakra.span> : null}
          {hasVs ? <chakra.span className="dc-amt is-zero">now</chakra.span> : null}
        </chakra.div>
        {cmp.rows.map((r, i) => {
          const sub = W.plainReward(o.sub(r));
          const lost = o.lostLabel ? (o.lost ? o.lost(r) : r.vitalityLost ? r.vitalityLost : 0) : null;
          const vs = hasVs ? vsOf(r) : null;
          let vsCell = null;
          if (hasVs) {
            /* the home table's own column is what the cover would cost: a plain figure */
            if (o.vs) vsCell = vs === null ? <chakra.span className="dc-amt is-zero">—</chakra.span> : <Amt v={vs} neutral />;
            else if (vs !== null) vsCell = <VerdictAmt v={vs} />;
            else if (r.breakEven) vsCell = <chakra.span className="dc-amt is-zero is-words">{`By these figures, a quote under ${money(r.breakEven)} a month would cost less`}</chakra.span>;
            else vsCell = <chakra.span className="dc-amt is-zero">—</chakra.span>;
          }
          return (
            <chakra.div key={i} className="dc-cmp-r">
              <chakra.span className="dc-cmp-name">
                <chakra.span>{o.name(r)}</chakra.span>
                {sub || r.quoted || r.unconfirmed ? <chakra.span className="dc-cmp-sub">{[r.quoted ? 'your quote' : r.unconfirmed ? 'price not confirmed' : '', sub].filter(Boolean).join(' · ')}</chakra.span> : null}
              </chakra.span>
              {r.monthly === null ? <chakra.span className="dc-amt is-zero is-words">{r.breakEven ? 'no quote yet' : 'not published'}</chakra.span> : <Amt v={r.monthly} raw neutral />}
              {o.lostLabel ? (lost !== null && Math.abs(lost) >= 0.5 ? <Amt v={lost} neutral cls="c-lost" /> : <chakra.span className="dc-amt is-zero c-lost">—</chakra.span>) : null}
              {vsCell}
            </chakra.div>
          );
        })}
      </chakra.div>
    </>
  );
}

function Downgrade({ st }) {
  const dc = useDC();
  const d = st.downgrade;
  if (!d) return null;
  const R = dc.R, perLabel = dc.perLabel;
  const suite = suiteOf(dc.cur ? dc.cur.eff : dc.plugin.settings).label;
  const row = (label, v, note, kind) => <PlainLine key={label} label={label} v={v} source={null} note={note} kind={kind || 'delta'} />;
  return (
    <>
      <SubHead title="Discovery's cheaper account" k="bank.down" more={{ label: 'How this is worked out', later: true }} />
      <chakra.p className="dc-card-line">{`The ${d.label} instead of the full ${suite}.`}</chakra.p>
      <MoreBody k="bank.down">
        <chakra.p>{`The ${d.label} in place of the full ${suite}, with Vitality Money kept. The changes to your rewards are listed below.`}</chakra.p>
        {d.gainAfterWatch !== null ? <chakra.p>{`Once your Apple Watch contract ends${d.watchEnds ? ` on ${dayLabel(d.watchEnds)}` : ''}, the Suite no longer gives you the watch, so the cheaper account would leave you ${d.gainAfterWatch >= 0 ? `${R(d.gainAfterWatch)} ${perLabel()} better off` : `${R(d.gainAfterWatch)} ${perLabel()} worse off`}, unless you take a new watch.`}</chakra.p> : null}
      </MoreBody>
      {row(`${suite} fees you would stop paying`, st.cost, '', 'pay')}
      {row(`${d.label} fee you would pay`, d.fees, '', 'pay')}
      {row('Fees for each payment you make', d.payt, `About ${Math.round(d.payments)} debit orders and payments a year; the Suite includes them.`, 'pay')}
      {d.changes.map(ch => row(ch.label, ch.delta))}
      <Total label={`Compared with the ${suite}, ${perLabel()}`} v={d.gainIfDowngrade} mode="result" />
    </>
  );
}
