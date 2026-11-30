/* The Compare tab (stay with Discovery or move everything: the answer, the
   two sides, one card per product, the competitors and every amount) and
   the Flows tab. Written for someone who does not read statements: every
   amount is a positive rand amount; the words say which way it goes. */
import React from 'react';
import { chakra, useDC, Icon, Btn, Card, Figure, Pill, Hint, Section, MoreBtn, MoreBody, ProductLogo } from './kit';
import { TypedStrip } from './blocks';
import { Flow } from './Flow';
import { Trend } from './Trend';

const { dayLabel, monthLabel } = require('../format');
const { marketAge, MARKET } = require('../market');
const { byKind } = require('../switch');
const { NEEDS } = require('../compare');
const { wrongPriceUrl } = require('../wrong-price');
const W = require('../page-words');

const LOGO = { bank: 'bank', medical: 'health', car: 'insure', gap: 'gap', life: 'life' };

export function Compare({ view }) {
  const dc = useDC();
  const { sw, st, rivals, pr, products, verdicts } = view;
  const R = dc.R, perLabel = dc.perLabel;
  /* the prices are typed in by hand and checked twice a year: say when. Once
     they may be out of date the warning IS the visible line */
  const age = marketAge(dc.now());
  const banner = (
    <chakra.div className={'dc-market-banner dc-hint' + (age.stale ? ' is-warn is-stale' : '')} role="status">
      <Icon name={age.stale ? 'triangle-alert' : 'calendar'} />
      <chakra.span className={'dc-hint-text dc-market-line' + (age.stale ? ' dc-market-warn' : '')}>{age.stale ? `These prices may be out of date: we last checked them on ${dayLabel(age.asOf)}. Each company can tell you its price today.` : `Prices checked on ${dayLabel(age.asOf)}.`}</chakra.span>
      <ReportLink label="" name="" />
      <MoreBtn k="market.more" label="When prices were checked" />
      <MoreBody k="market.more">
        <chakra.p>{`Prices checked on ${dayLabel(age.asOf)}. Next update ${age.stale ? 'was due by' : 'due by'} ${monthLabel(age.reviewBy.slice(0, 7))}.`}</chakra.p>
        <chakra.p>{MARKET.note || 'Banks, medical aids and insurers change prices every year.'}</chakra.p>
      </MoreBody>
    </chakra.div>
  );
  if (!pr.products.length) {
    return <>{dc.typed() ? <TypedStrip /> : null}{banner}<Hint text="Choose your Discovery products on the Inputs tab to compare them." tone="info" /></>;
  }
  const diff = Math.abs(sw.gain);
  const stayBetter = sw.gain <= 0;
  /* too few months, or every product's own figures too thin: no answer */
  const unknownAll = pr.products.length > 0 && pr.products.every(p => W.isUnknown(verdicts && verdicts[p.id]));
  const thin = !!(st.confidence && st.confidence.thin) || unknownAll;
  const thinNote = ((st.confidence && st.confidence.notes) || []).filter(Boolean)[0];
  const assumedList = sw.assumed.length ? (() => { const n = sw.assumed.map(x => x.toLowerCase()); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0]; })() : '';

  const movedTo = sw.rows.filter(r => r.kind === 'cost' && r.goName && !r.assumed).map(r => r.goName);
  const kept = sw.rows.filter(r => r.kind === 'cost' && r.assumed).map(r => r.label.toLowerCase());
  const names = xs => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '');
  const sideItems = k => sw.rows.filter(r => r.kind === 'benefit').flatMap(r => r[k] || []);
  const side = (title, x, win, who, key, items) => (
    <Card icon={key === 'stay' ? 'anchor' : 'shuffle'} cls={'dc-sw-side' + (win ? ' is-win' : '')} k={'sw.side.' + key} title={title}
      line={`You pay ${R(x.cost)}. ${R(x.benefit)} comes back.`} headExtra={win ? <Pill text="Cheaper" tone="good" /> : null}
      fig={<Figure v={x.real} label={x.real >= 0 ? `you pay ${perLabel()} after rewards` : `${perLabel()} more comes back than you pay`} />}
      more={{ label: 'What comes back', body: <>{who ? <chakra.p className="dc-small">{who}</chakra.p> : null}{x.benefit >= 0.5 ? <BackBreakdown items={items} /> : null}</> }} />
  );

  return (
    <>
      {dc.typed() ? <TypedStrip /> : null}
      {banner}
      <Card icon="scale" cls={'dc-kpi dc-kpi-hero dc-sw-answer' + (thin ? ' is-unknown' : diff < 0.5 ? '' : stayBetter ? ' is-stay' : ' is-move')} k="sw.answer"
        title={thin ? 'Not enough data to say' : diff < 0.5 ? 'Both cost about the same' : stayBetter ? 'Staying looks cheaper' : 'Moving looks cheaper'}
        line={thin ? (thinNote || `Only ${st.window.dataMonths} months of Discovery payments.`) : diff < 0.5 ? 'Staying or moving costs the same.' : stayBetter ? 'By these figures, moving everything would cost more.' : 'By these figures, moving everything would cost less.'}
        noFig={thin || diff < 0.5}
        fig={thin || diff < 0.5 ? null : <Figure v={stayBetter ? -diff : diff} result label={stayBetter ? `${perLabel()} worse off if you move` : `${perLabel()} better off if you move`} />}
        more={{
          label: 'What moving means',
          body: (
            <>
              <chakra.p>Compare uses today's prices: your latest debit orders for a year, not the average of the months on Overview and Flows.</chakra.p>
              {sw.assumed.length ? <chakra.p>{`No quote yet for ${assumedList}, so both sides use what you pay now. Type quotes on the Inputs tab.`}</chakra.p> : null}
              <chakra.p>{`Moving everything means ${products.bank && st.chosen ? st.chosen.name + ' instead of Discovery Bank, ' : ''}the cheapest medical aid and gap cover that cover what you need, and your own quotes for car and life cover.`}</chakra.p>
              <chakra.p className="dc-small">Insurance claims are left out, because any insurer pays claims. Cover is never exactly the same. Each product's tab shows what differs, and the provider or a licensed financial adviser can tell you more.</chakra.p>
            </>
          ),
        }} />
      <chakra.div className="dc-sw-sides">
        {side('Staying with Discovery', sw.stay, diff >= 0.5 && stayBetter && !thin, `${names(pr.products.map(p => p.name))}, as you have them now.`, 'stay', sideItems('stayItems'))}
        {side('Moving everything', sw.go, diff >= 0.5 && !stayBetter && !thin, movedTo.length ? `To ${names(movedTo)}${kept.length ? `. ${names(kept).replace(/^./, x => x.toUpperCase())} stay${kept.length > 1 ? '' : 's'} at today's price until you get a quote` : ''}.` : '', 'go', sideItems('goItems'))}
      </chakra.div>
      <chakra.p className="dc-small dc-def">After rewards means what you pay, less what comes back. Both sides use today's prices.</chakra.p>
      <Section title="Where the difference comes from" k="sw.why" icon="arrow-left-right"
        more={{ label: 'How to read this', body: <chakra.p>{`Each card is one product: how much cheaper it is ${perLabel()} to stay with Discovery or to move, after rewards.`}</chakra.p> }}>
        <chakra.div className="dc-grid">
          {sw.groups.map(g => {
            const even = Math.abs(g.saving) < 0.5;
            const uv = verdicts && verdicts[LOGO[g.id]];
            const unknown = W.isUnknown(uv);
            let pill = null, fig = null, noFig = false;
            /* never a figure under "Not enough data" */
            if (!even && unknown) { pill = <Pill text={uv.word} tone="unknown" />; noFig = true; }
            else if (!even) pill = <Pill text={g.saving > 0 ? 'Cheaper to move' : 'Cheaper to stay'} tone={g.saving > 0 ? 'check' : 'good'} />;
            if (even) { if (g.assumed) noFig = true; else fig = <chakra.span className="dc-amt is-zero dc-kpi-value">No difference</chakra.span>; }
            else if (!unknown) fig = <Figure v={g.saving} label={`${perLabel()} cheaper to ${g.saving > 0 ? 'move' : 'stay'}`} />;
            return <Card key={g.id} p={LOGO[g.id]} cls="dc-sw-item" h="h3" k={'sw.g.' + g.id} title={g.label} line={switchReason(g, R, !even) || 'No difference yet.'} headExtra={pill} noFig={noFig} fig={fig} />;
          })}
        </chakra.div>
      </Section>
      <Rivals rivals={rivals} />
      <Section title="Every amount" k="sw.table.sec" icon="table" more={{ label: 'Every amount, in a table', body: <SwitchTable sw={sw} /> }} />
    </>
  );
}

/* "Report a wrong price": opens a new issue on the plugin's GitHub page
   with only the product and the rival's name in it */
function ReportLink({ label, name }) {
  return <Btn className="dc-link dc-report" icon="external-link" label="Report a wrong price" onClick={() => window.open(wrongPriceUrl(label, name))} />;
}

const NOTE = {
  medical: 'Discovery\'s cost after rewards counts the Vitality rewards you get back; the other medical aids have no Vitality.',
  car: 'Nobody publishes car insurance prices, so each insurer shows the most a quote could be and still cost less than Discovery (after its own rewards and the Drive fuel rewards you would lose).',
  gap: 'A plan pays up to a number of times the medical aid\'s own rate for hospital doctors: for example 3,5 times that rate. A higher number pays more.',
  life: 'Life cover is priced per person, so there is no price until you type a quote for the same cover.',
};
const NOTE_LABEL = { medical: 'How to compare plans', car: 'Why there are no prices', gap: 'What the % means', life: 'How to compare quotes' };
const SHORT = { age: 'Not comparable yet', noQuote: 'No price yet', unsplit: 'Not comparable yet', stale: 'Price may be out of date' };

/* The top five competitors for each product, beside what Discovery costs
   you now: one row each; the costs and what comes back wait behind More. */
function Rivals({ rivals }) {
  const dc = useDC();
  if (!rivals.length) return null;
  const R = dc.R, perLabel = dc.perLabel, per = dc.per, money = dc.money;
  return (
    <Section title="Discovery next to its competitors" k="rv.more" icon="layout-grid"
      more={{ label: 'How to read this', body: <chakra.p>{`For each product: what Discovery costs you now after rewards, and how much better or worse off you would be with each of the five closest competitors. "After rewards" is what you pay, less what comes back. Amounts are ${perLabel()}.`}</chakra.p> }}>
      {rivals.map(sec => {
        const d = sec.discovery;
        const nk = 'rv.note.' + sec.id;
        const row = (cls, name, line, figText, figCls, key, body) => (
          <chakra.li key={key} className={'dc-row dc-rv-row' + cls}>
            <chakra.div className="dc-rv-l">
              <chakra.span className="dc-rv-name">{name}</chakra.span>
              {line ? <chakra.span className={'dc-rv-what' + (line.miss ? ' is-miss' : '')}>{line.text}</chakra.span> : null}
            </chakra.div>
            <chakra.span className={'dc-rv-cmp ' + (figCls || '')}>{figText}</chakra.span>
            <MoreBtn k={key} label="Costs and rewards" />
            <MoreBody k={key}>{body}</MoreBody>
          </chakra.li>
        );
        return (
          <chakra.div key={sec.id} className={'dc-card dc-rv-card dc-p-' + LOGO[sec.id]}>
            <chakra.div className="dc-card-head">
              <chakra.span className="dc-tile"><ProductLogo id={LOGO[sec.id]} /></chakra.span>
              <chakra.h3 className="dc-card-title">{sec.label}</chakra.h3>
              {NOTE[sec.id] ? <MoreBtn k={nk} label={NOTE_LABEL[sec.id]} /> : null}
            </chakra.div>
            {NOTE[sec.id] ? <MoreBody k={nk}><chakra.p>{NOTE[sec.id]}</chakra.p></MoreBody> : null}
            {/* a section that cannot be compared fairly says why */}
            {sec.comparable === false ? <Hint text={sec.note || W.ASSUMED_WHY[sec.assumedWhy] || 'No fair comparison yet.'} tone="info" /> : null}
            <chakra.ul className="dc-rows dc-rv">
              {row(' is-you', d.name, { text: 'What you have now' }, d.real >= 0 ? `${R(d.real)} after rewards` : `${R(d.real)} more comes back than you pay`, 'is-plain', `rv.${sec.id}.d`,
                <><chakra.p>{`Costs ${R(d.pay)}. Gives back ${R(d.back)}.`}</chakra.p>{d.back >= 0.5 ? <BackBreakdown items={d.items} /> : null}</>)}
              {sec.rivals.map((r, ri) => {
                const missing = r.misses.length ? 'Does not cover ' + r.misses.map(id => (NEEDS.find(n => n.id === id) || { label: id }).label.toLowerCase()).join(', ') : '';
                /* a rival with no fees and no rewards: say so instead of "R 0" twice */
                const bare = r.pay !== null && r.pay < 0.5 && r.back < 0.5;
                const what = bare ? 'No fees and no rewards' : W.plainReward(r.what);
                const line = missing ? { text: missing, miss: true } : what ? { text: what } : null;
                /* r.gap is null when this rival cannot be compared fairly */
                const gap = 'gap' in r ? r.gap : (r.pay === null ? null : r.real - d.real);
                const noFig = gap === null || gap === undefined;
                const fig = noFig ? (r.pay === null && !r.assumedWhy ? 'No published price' : SHORT[r.assumedWhy] || 'No published price') : Math.abs(per(gap)) < 0.5 ? 'About the same' : `${R(gap)} ${perLabel()} ${gap < 0 ? 'better' : 'worse'} off than Discovery`;
                const cls = noFig || Math.abs(per(gap)) < 0.5 ? 'is-zero' : gap < 0 ? 'is-cheaper' : 'is-dearer';
                /* a price you typed yourself is not ours to correct */
                const report = r.quoted ? null : <ReportLink label={sec.label} name={r.name} />;
                let body;
                const pre = (
                  <>
                    {missing && r.what ? <chakra.p className="dc-small">{W.plainReward(r.what)}</chakra.p> : null}
                    {r.unconfirmed && r.unconfirmedNote ? <chakra.p className="dc-small">{r.unconfirmedNote}</chakra.p> : null}
                    {noFig && r.assumedWhy && W.ASSUMED_WHY[r.assumedWhy] ? <chakra.p>{W.ASSUMED_WHY[r.assumedWhy]}</chakra.p> : null}
                  </>
                );
                if (r.pay === null) body = <>{pre}{r.quoteUnder ? <chakra.p>{`By these figures, a quote under ${money(r.quoteUnder)} a month would cost less.`}</chakra.p> : null}{report}</>;
                else if (bare) body = <>{pre}<chakra.p>No fees and no rewards.</chakra.p>{report}</>;
                else {
                  body = (
                    <>
                      {pre}
                      <chakra.p>{`Costs ${R(r.pay)}. Gives back ${R(r.back)}. ${r.real >= 0 ? `After rewards you pay ${R(r.real)}.` : `After rewards, ${R(r.real)} more comes back than you pay.`}`}</chakra.p>
                      {r.back >= 0.5 ? <BackBreakdown items={r.items} /> : null}
                      {report}
                    </>
                  );
                }
                return row('', r.name + (r.quoted ? ' (your quote)' : ''), line, fig, cls, `rv.${sec.id}.${ri}`, body);
              })}
            </chakra.ul>
          </chakra.div>
        );
      })}
    </Section>
  );
}

/* What the money that comes back actually is: how much is cash, then each
   kind (Miles, discounts, the watch…) with what it means and its items. */
function BackBreakdown({ items }) {
  const dc = useDC();
  const R = dc.R, per = dc.per;
  const kinds = byKind(items);
  const total = items.reduce((t, i) => t + i.annual, 0);
  const cash = (kinds.find(k => k.kind === 'cash') || { annual: 0 }).annual;
  return (
    <chakra.div className="dc-bk">
      <chakra.p className="dc-bk-sum">{Math.abs(per(total)) < 0.5 ? 'Nothing comes back.'
        : Math.abs(per(total - cash)) < 0.5 ? 'All of this is cash in your account.'
          : Math.abs(per(cash)) < 0.5 ? 'None of this is cash. It is only worth something when you use it.'
            : `Only ${R(cash)} ${dc.perLabel()} of this is cash. The rest is only worth something when you use it.`}</chakra.p>
      {kinds.map(k => (
        <chakra.div key={k.kind} className={'dc-bk-grp is-' + k.kind}>
          <chakra.div className="dc-bk-head"><chakra.span>{k.label}</chakra.span><chakra.span className="dc-bk-v">{R(k.annual)}</chakra.span></chakra.div>
          <chakra.p className="dc-bk-note">{k.note}</chakra.p>
          {k.items.map((i, n) => (
            <chakra.div key={n} className="dc-bk-item">
              <chakra.span>{i.label}{i.estimated ? <chakra.span className="dc-bk-est"> (estimate)</chakra.span> : null}</chakra.span>
              <chakra.span className="dc-bk-v">{R(i.annual)}</chakra.span>
            </chakra.div>
          ))}
        </chakra.div>
      ))}
    </chakra.div>
  );
}

/* Why one product comes out the way it does, in a sentence. */
function switchReason(g, R, decided) {
  const ASSUMED_WHY = W.ASSUMED_WHY;
  const row = k => g.rows.find(r => r.key === k);
  const vit = row('vitality') || row('vitality.rewards');
  const drive = row('drive');
  /* a row that kept today's price says why */
  const kept = (x, fallback) => (x && x.assumed ? ASSUMED_WHY[x.assumedWhy] || fallback : '');
  if (g.id === 'bank') return g.saving <= 0 ? 'Its rewards are worth more than its extra fees.' : `${row('bank').goName} costs less once you count the rewards.`;
  if (g.id === 'medical') {
    const m = row('medical');
    if (!m || m.assumed) return kept(m, 'No other plan is priced for your family yet, so we used today\'s price.') || 'No other plan is priced for your family yet.';
    const cheaper = m.stay - m.go;
    const first = cheaper >= 0.5 ? `${m.goName} is ${R(cheaper)} cheaper.` : `${m.goName} costs ${R(cheaper)} more.`;
    /* the card's figure counts Vitality too: say both */
    if (vit || row('vitality')) return `${first} Counting Vitality, ${g.saving > 0 ? 'moving' : 'staying'} is ${R(g.saving)} cheaper.`;
    return first;
  }
  if (g.id === 'car') {
    const c = row('car');
    if (!c || c.assumed) return kept(c, 'No quote yet, so we used today\'s price.') || 'No quote yet, so we used today\'s price.';
    const cheaper = c.stay - c.go;
    const lost = drive ? drive.stay - drive.go : 0;
    return `Your ${c.goName} quote is ${R(cheaper)} ${cheaper >= 0 ? 'cheaper' : 'more'}${lost >= 0.5 ? `, but you would lose ${R(lost)} of Drive fuel rewards` : ''}.`;
  }
  if (g.id === 'gap') {
    const x = row('gap');
    if (x.assumed) return kept(x, ASSUMED_WHY.age);
    return x.go < x.stay ? `${x.goName} is cheaper.` : 'Discovery\'s gap cover is cheaper.';
  }
  const l = row('life');
  if (!l || l.assumed) return decided ? '' : kept(l, ASSUMED_WHY.noQuote) || ASSUMED_WHY.noQuote;
  return `Your ${l.goName} quote ${l.go < l.stay ? 'is cheaper' : 'costs more'}.`;
}

/* Every amount behind the cards, for whoever wants to check them. */
function SwitchTable({ sw }) {
  const dc = useDC();
  const m = v => dc.money(dc.per(v));
  const rows = [];
  const line = r => {
    const sub = [r.goName, r.assumed && W.ASSUMED_WHY[r.assumedWhy] ? W.ASSUMED_WHY[r.assumedWhy] : r.goNote].filter(Boolean).join(' · ');
    rows.push(
      <chakra.tr key={'l' + rows.length}>
        <chakra.td className="dc-cell-name"><chakra.span>{r.label}</chakra.span>{sub ? <chakra.span className="dc-cell-sub">{'If you move: ' + W.plainWords(sub)}</chakra.span> : null}</chakra.td>
        {[r.stay, r.go].map((v, i) => <chakra.td key={i} className="dc-right"><chakra.span className={'dc-amt is-plain' + (r.assumed && v === r.go && r.go === r.stay ? ' is-assumed' : '')}>{m(v)}</chakra.span></chakra.td>)}
      </chakra.tr>,
    );
  };
  const sum = (label, a, b, cls) => rows.push(
    <chakra.tr key={'s' + rows.length} className={cls}>
      <chakra.td>{label}</chakra.td>
      {[a, b].map((v, i) => <chakra.td key={i} className="dc-right"><chakra.span className="dc-amt is-plain">{m(v)}</chakra.span></chakra.td>)}
    </chakra.tr>,
  );
  const part = (title, kind) => {
    rows.push(<chakra.tr key={'g' + rows.length} className="dc-row-group"><chakra.td colSpan="3">{title}</chakra.td></chakra.tr>);
    for (const r of sw.rows.filter(x => x.kind === kind)) line(r);
  };
  part('You pay', 'cost');
  sum('Total you pay', sw.stay.cost, sw.go.cost, 'dc-row-sub');
  part('You get back in rewards', 'benefit');
  sum('Total you get back', sw.stay.benefit, sw.go.benefit, 'dc-row-sub');
  sum('After rewards (what you pay, less what comes back)', sw.stay.real, sw.go.real, 'dc-row-total');
  return (
    <chakra.div className="dc-table-wrap">
      <chakra.table className="dc-table dc-sw-table">
        <chakra.thead><chakra.tr><chakra.th /><chakra.th className="dc-right">Stay</chakra.th><chakra.th className="dc-right">Move</chakra.th></chakra.tr></chakra.thead>
        <chakra.tbody>{rows}</chakra.tbody>
      </chakra.table>
    </chakra.div>
  );
}

/* ---- Flows ------------------------------------------------------------------ */
export function Flows({ view }) {
  const dc = useDC();
  const { pr } = view;
  const perLabel = dc.perLabel;
  const net = pr.totals.flowNet;
  return (
    <>
      <chakra.div className="dc-kpis">
        <Card icon="arrow-up-right" cls="dc-kpi" title="You pay Discovery" line="Every product you have." fig={<Figure v={pr.totals.paid} label={`${perLabel()} in all`} />} />
        <Card icon="arrow-down-left" cls="dc-kpi" title="Comes back to you" line="Cash and rewards." fig={<Figure v={pr.totals.value} label={`${perLabel()} in all`} />} />
        <Card icon="scale" cls="dc-kpi" title={net >= 0.5 ? 'Better off after rewards' : 'What you lose after rewards'} line="Tap a product below." fig={<Figure v={net} result={net >= 0.5} label={net >= 0.5 ? `${perLabel()} better off` : perLabel()} />} />
      </chakra.div>
      <chakra.section className="dc-card dc-flow-card">
        <Flow products={pr.products} totals={pr.totals} per={dc.per} perLabel={dc.perLabel} onOpen={id => dc.show(id)} open={dc.open} />
      </chakra.section>
      {/* typed numbers are the same every month: there is no change over time */}
      {!dc.typed() ? <Trend {...dc.pageCtx()} trend={view.trend()} /> : null}
    </>
  );
}
