/* The Overview tab: the not-affiliated notice, the hero figures, a card per
   product, the trend line, the top ways to get more, the dates to watch
   and the summary note. */
import React from 'react';
import { chakra, useDC, Icon, Btn, Card, Figure, ResultFigure, WordsFigure, Pill, Hint, Section, MoreBtn, MoreBody, ProductLogo } from './kit';
import { NoticeStrip, TypedStrip, ConfidenceStrip, ReadingNotes, CsvNotesStrip, StaleStrip, BillTable, Dates, verdictWords } from './blocks';
import { Levers } from './Levers';

const { dayLabel } = require('../format');
const { MATERIAL } = require('../verdict');
const { BENEFITS } = require('../benefits');
const { suiteOf } = require('../rates');
const W = require('../page-words');

/* what each product's "you pay" figure is made of */
const PAYS = { health: 'medical aid and Vitality Health', insure: 'cars and Vitality Drive', gap: '', life: '' };

export function Overview({ view }) {
  const dc = useDC();
  const { s, eff, st, pr, verdicts, products, vitality } = view;
  const R = dc.R, perLabel = dc.perLabel;
  if (!pr.products.length) return <Hint text="Choose the Discovery products you have on the Inputs tab." tone="info" />;

  let bankCard = null;
  if (products.bank) {
    const alt = st.chosen;
    if (alt) {
      const vb = verdicts.bank;
      const unknown = W.isUnknown(vb);
      const stay = st.verdict === 'stay';
      /* moving would save less than is worth the trouble */
      const close = !unknown && !stay && !!vb && vb.tone === 'good';
      let more = null;
      if (!unknown) {
        const cautious = st.cautious.net - alt.net;
        const low = 'with each Mile at only 10c, no flight discounts and no gameboard (the weekly game in the Discovery Bank app)';
        const d = st.downgrade;
        const off = n => `${R(n)} ${perLabel()} ${n >= 0 ? 'better' : 'worse'} off`;
        const est = st.lines.filter(l => l.group === 'bank' && l.source === 'estimated' && l.annual > 0.5);
        more = {
          label: 'How this is worked out',
          body: (
            <>
              <chakra.p>{stay && cautious >= 0
                ? `Even ${low}, Discovery Bank still leaves you ${R(cautious)} ${perLabel()} better off.`
                : `With each Mile at only 10c, no flight discounts and no gameboard (the weekly game in the Discovery Bank app), ${cautious >= 0 ? 'Discovery Bank' : alt.name} leaves you ${R(cautious)} ${perLabel()} better off${stay ? ', so it is close' : ''}.`}</chakra.p>
              {d ? <chakra.p>{`On Discovery's cheaper ${d.label}, without the full ${suiteOf(eff).label}, you would be ${off(d.gainIfDowngrade)}${d.gainAfterWatch !== null ? `, and ${off(d.gainAfterWatch)} once your Apple Watch contract ends${d.watchEnds ? ` on ${dayLabel(d.watchEnds)}` : ''}` : ''}. See the Bank tab.`}</chakra.p> : null}
              {est.length ? <chakra.p className="dc-small">{`Estimates, not from your statements: ${est.map(l => l.label).join('; ')}.`}</chakra.p> : null}
            </>
          ),
        };
      }
      bankCard = (
        <Card p="bank" cls={'dc-kpi dc-kpi-hero' + (unknown ? ' is-unknown' : '')} k="ov.bank"
          title={unknown ? 'Not enough data on Discovery Bank' : stay ? 'Discovery Bank comes out ahead' : close ? `About the same as ${alt.name}` : `${alt.name} costs less by these figures`}
          line={unknown ? vb.why : stay ? `By these figures, you are better off than with ${alt.name}, after fees.` : close ? `By these figures, the difference is under ${dc.money(MATERIAL)} a year.` : `By these figures, you would be better off with ${alt.name}.`}
          noFig={unknown} fig={unknown ? null : <Figure v={Math.abs(alt.gainIfSwitch)} result label={`${perLabel()} better off ${stay ? 'than with' : 'with'} ${alt.name}`} />}
          more={more} />
      );
    } else {
      bankCard = <Card p="bank" cls="dc-kpi dc-kpi-hero" title="Discovery Bank" line="What comes back, after what you pay in fees." fig={<ResultFigure v={st.net} tail="after fees" />} />;
    }
  }

  const vit = st.vitality;
  let vitCard = null;
  if (products.health && vitality.health) {
    const hu = W.isUnknown(verdicts.health);
    vitCard = (
      <Card p="health" cls="dc-kpi" k="ov.vitality" title="Vitality Health"
        line={hu ? 'Not enough data yet to say whether it pays off.' : vit.premium !== null ? `Costs ${R(vit.premium)}, gives back ${R(vit.value)}.` : 'Type your medical aid premium on Inputs.'}
        noFig={hu} fig={hu ? null : vit.premium !== null ? <ResultFigure v={vit.value - vit.premium} tail="after its fee" /> : <Figure v={null} />}
        more={hu ? null : vit.premium !== null
          ? { label: 'What comes back', body: <chakra.p>What comes back: gym discounts, HealthyFood, flights and other rewards.</chakra.p> }
          : { label: 'Why a figure is missing', body: <chakra.p>With the premium typed, the Vitality part of the Discovery Health debit order can be worked out.</chakra.p> }} />
    );
  }

  /* benefits turned down on the Benefits tab count for less everywhere */
  const trimmed = BENEFITS.filter(b => st.benefits[b.id] && st.benefits[b.id].available && st.benefits[b.id].level !== 'full' && st.benefits[b.id].full >= 0.5);
  /* is it getting better or worse: one line, and Flows has the chart */
  const tr = dc.typed() ? {} : view.trend();

  return (
    <>
      <NoticeStrip />
      {dc.typed() ? <TypedStrip /> : null}
      <ConfidenceStrip st={st} />
      <ReadingNotes view={view} />
      <CsvNotesStrip />
      <StaleStrip />
      <chakra.div className="dc-kpis">
        {bankCard}
        <Card icon="receipt" cls="dc-kpi" k="ov.paid" title="You pay Discovery" line={`${R(pr.totals.cash)} came back in cash.`}
          fig={<Figure v={pr.totals.paid} label={`${perLabel()} in all`} />}
          more={{ label: 'Paid and cash back, by product', body: <><BillTable pr={pr} />{products.bank ? <chakra.p className="dc-small">Bank rewards (Miles, the watch, discounts) are not cash, so they are not here. They are in the Bank figure and on Flows.</chakra.p> : null}</> }} />
        {vitCard}
      </chakra.div>
      {trimmed.length ? (
        <Hint text={`${trimmed.length} benefit${trimmed.length === 1 ? ' counts' : 's count'} for less, as you asked.`} tone="info">
          <Btn className="dc-link" label="Change on Benefits" onClick={() => dc.show('benefits')} />
        </Hint>
      ) : null}
      <Section title="Is each one worth it?" k="ov.each.more" icon="layout-grid"
        more={{ label: 'How to read this', body: <chakra.p>{`Each product against what other companies charge. The figure is what you pay for it ${perLabel()}${products.bank ? '. For the bank it is how much better or worse off you are after rewards' : ''}.`}</chakra.p> }}>
        <chakra.div className="dc-grid">
          {pr.products.map(p => (
            <React.Fragment key={p.id}>
              <ProductCard id={p.id} name={p.name} v={verdicts[p.id]} p={p} target={p.id} />
              {p.id === 'insure' && verdicts.home ? <ProductCard id="insure" name="Home contents" v={verdicts.home} p={null} target="insure" k="home" /> : null}
            </React.Fragment>
          ))}
        </chakra.div>
        {products.bank ? <chakra.p className="dc-small dc-def">After rewards means what you pay, less what comes back.</chakra.p> : null}
      </Section>
      {tr.note ? (
        <Hint text={tr.note} tone="info" cls="dc-trend-strip">
          {tr.enough ? <Btn className="dc-link" label="See over time" onClick={() => dc.show('flows')} /> : null}
        </Hint>
      ) : null}
      {/* the three biggest habits and answers; the rest are on Benefits */}
      <Levers {...dc.pageCtx()} levers={view.levers()} limit={W.TOP_LEVERS} onAll={() => dc.show('benefits')} heading={W.LEVERS_HEADING} />
      <Dates dates={pr.dates} />
      {/* the example's figures are made up: nothing to keep */}
      {!s.sample ? (
        <Section title="Keep a record" k="ov.record" icon="receipt">
          <chakra.p className="dc-small">Saves today's verdicts and figures as a note in your vault, to compare next year.</chakra.p>
          <Btn className="dc-btn dc-summary-save" label="Save a summary note" onClick={() => dc.plugin.saveSummary(dc.summaryText(), dc.now())} />
        </Section>
      ) : null}
    </>
  );
}

/* One product on the Overview: a button to its tab (heading, verdict,
   figure, one line) and a More with the reason. */
function ProductCard({ id, name, v, p, target, k }) {
  const dc = useDC();
  const unknown = W.isUnknown(v);
  let fig = null;
  /* never a figure under "Not enough data" */
  if (!unknown) {
    if (!p) {
      fig = v && v.tone === 'none' && v.amount !== null
        ? <WordsFigure value={dc.R(v.amount)} per={`would cost ${dc.perLabel()}`} />
        : <chakra.span className="dc-amt is-zero dc-kpi-value">—</chakra.span>;
    } else if (id === 'bank') fig = <ResultFigure v={p.figure} tail="after rewards, on its own" />;
    else {
      const what = id === 'life' ? (p.via ? 'your share, off your salary' : '') : PAYS[id];
      fig = <Figure v={p.paid} label={`you pay ${dc.perLabel()}${what ? ` (${what})` : ''}`} />;
    }
  }
  const words = v ? verdictWords(dc, v) : { lead: '', why: '' };
  const mk = 'ov.p.' + (k || id);
  return (
    <chakra.article className={'dc-card dc-pcard dc-p-' + id}>
      <Btn className="dc-pcard-main" onClick={() => dc.show(target)}>
        <chakra.span className="dc-card-head">
          <chakra.span className="dc-tile"><ProductLogo id={id} /></chakra.span>
          <chakra.span className="dc-card-title">{name}</chakra.span>
          {v ? <Pill text={v.word} tone={v.tone} /> : null}
        </chakra.span>
        {unknown ? null : <chakra.span className="dc-card-fig">{fig}</chakra.span>}
        <chakra.span className="dc-card-line">{words.lead}</chakra.span>
        <Icon name="chevron-right" className="dc-pcard-chev" />
      </Btn>
      {words.why && !unknown ? <><MoreBtn k={mk} label="Why this verdict" /><MoreBody k={mk}><chakra.p>{words.why}</chakra.p></MoreBody></> : null}
    </chakra.article>
  );
}
