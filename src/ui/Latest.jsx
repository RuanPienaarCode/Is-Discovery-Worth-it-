/* The Latest tab, as React: Discovery's current offers (src/offers.js
   buildLatest), short. Three groups in view — On now, Coming up, Always on
   — and three folded away: Not for us, Used or hidden, Ended. Each card is
   the when, a title, one line and who can use it; the steps, the partners,
   each person's answer and the source wait behind "Details".

   The same markup the old renderLatest drew (src/css/offers.css); the
   words and groups stay in src/ui-offers.js.

   <Latest latest folder inbox example people openNote setState onSetup />
     latest     buildLatest(...) result, or null when no offers were read
     folder     the offers folder ('' = not set)
     inbox      number of files waiting in <folder>/Inbox, or null
     example    true for the made-up household
     people     how many others are typed under Inputs
     openNote(path), setState(path, state), onSetup()
   Words state facts about the offer and the household; they never tell
   anyone to take up, keep or leave a product (tests/no-advice.test.cjs). */
import React, { useState } from 'react';
import { Icon, chakra } from './kit';

const { AREA, GROUPS, FOLDED, ENDED_SHOWN, OPEN, webUrl, whyOf } = require('../ui-offers');

let seq = 0;

/* a button that shows and hides the body after it; open state by key in
   the module's OPEN set, so it outlives a redraw */
function Toggle({ k, label, cls, children }) {
  const [, bump] = useState(0);
  const [id] = useState(() => 'dc-of-body-' + (++seq));
  const on = OPEN.has(k);
  return (
    <>
      <chakra.button
        className={'dc-of-more' + (cls ? ' ' + cls : '')} type="button" aria-controls={id} aria-expanded={String(on)}
        onClick={e => { e.preventDefault(); if (OPEN.has(k)) OPEN.delete(k); else OPEN.add(k); bump(n => n + 1); }}
      >
        <chakra.span className="dc-of-more-t">{label}</chakra.span>
        <chakra.span className="dc-of-chev"><Icon name={on ? 'chevron-up' : 'chevron-down'} /></chakra.span>
      </chakra.button>
      <chakra.div className="dc-of-body" id={id} hidden={!on}>{children}</chakra.div>
    </>
  );
}

function ActionButton({ label, icon, onClick }) {
  return (
    <chakra.button className="dc-of-act" type="button" onClick={e => { e.preventDefault(); onClick(); }}>
      <Icon name={icon} />
      <chakra.span>{label}</chakra.span>
    </chakra.button>
  );
}

function Details({ item, ctx }) {
  const o = item.offer;
  const url = webUrl(o.url);
  const acts = !ctx.example && o.path;
  return (
    <>
      {o.condition ? (
        <chakra.p className="dc-of-cond">
          <chakra.strong>The catch: </chakra.strong>
          <chakra.span>{o.condition}</chakra.span>
        </chakra.p>
      ) : null}
      {o.how.length ? (
        <>
          <chakra.h4 className="dc-of-h4">How it works</chakra.h4>
          <chakra.ol className="dc-of-how">{o.how.map((step, i) => <chakra.li key={i}>{step}</chakra.li>)}</chakra.ol>
        </>
      ) : null}
      {o.partners.length ? (
        <>
          <chakra.h4 className="dc-of-h4">{o.partners.length > 1 ? 'Partners' : 'Partner'}</chakra.h4>
          <chakra.p className="dc-of-partners">{o.partners.join(' · ')}</chakra.p>
        </>
      ) : null}
      <chakra.h4 className="dc-of-h4">Who</chakra.h4>
      <chakra.ul className="dc-of-who-list">
        {item.who.map((w, i) => (
          <chakra.li key={i} className={'is-' + w.verdict}>
            <chakra.span className="dc-of-who-name">{w.name}</chakra.span>
            <chakra.span className="dc-of-who-why">{whyOf(w)}</chakra.span>
          </chakra.li>
        ))}
      </chakra.ul>
      {o.problems.length ? (
        <chakra.div className="dc-of-problem">
          <Icon name="triangle-alert" />
          <chakra.span>{'In the note: ' + o.problems.join('; ')}</chakra.span>
        </chakra.div>
      ) : null}
      <chakra.p className="dc-of-source">
        <chakra.span>{o.source ? 'From: ' + o.source : 'No source in the note'}</chakra.span>
        {o.added ? <chakra.span className="dc-of-added">{' · added ' + o.added}</chakra.span> : null}
      </chakra.p>
      <chakra.div className="dc-of-acts">
        {url ? (
          <chakra.a className="dc-of-act dc-of-link" href={url} target="_blank" rel="noopener noreferrer">
            <Icon name="external-link" />
            <chakra.span>{'Discovery\'s page'}</chakra.span>
          </chakra.a>
        ) : null}
        {acts ? <ActionButton label="Open note" icon="file-text" onClick={() => ctx.openNote(o.path)} /> : null}
        {acts && o.state ? <ActionButton label="Show again" icon="undo-2" onClick={() => ctx.setState(o.path, '')} /> : null}
        {acts && !o.state ? <ActionButton label="Used it" icon="check" onClick={() => ctx.setState(o.path, 'used')} /> : null}
        {acts && !o.state ? <ActionButton label="Hide" icon="eye-off" onClick={() => ctx.setState(o.path, 'hidden')} /> : null}
      </chakra.div>
    </>
  );
}

function OfferCard({ item, ctx, compact }) {
  const o = item.offer;
  const urgent = item.timing.phase === 'on' && item.timing.daysLeft <= 3;
  return (
    <chakra.article className={'dc-of-card is-' + o.area + ' fit-' + item.fit + (compact ? ' is-compact' : '')}>
      <chakra.div className="dc-of-top">
        <chakra.span className="dc-of-area">{AREA[o.area] || AREA.other}</chakra.span>
        <chakra.span className={'dc-of-when' + (urgent ? ' is-urgent' : '')}>{o.state === 'used' ? 'Used' : o.state === 'hidden' ? 'Hidden' : item.when}</chakra.span>
      </chakra.div>
      <chakra.h3 className="dc-of-title">{o.title}</chakra.h3>
      {compact && item.reason
        ? <chakra.p className="dc-of-line">{item.reason}</chakra.p>
        : o.benefit ? <chakra.p className="dc-of-line">{o.benefit}</chakra.p> : null}
      {!compact ? (
        <chakra.p className={'dc-of-who' + (item.fit === 'check' ? ' is-check' : '')}>
          <Icon name={item.fit === 'check' ? 'circle-help' : 'users'} />
          <chakra.span>{item.whoLine ? item.whoLine : 'Not sure who: Details says why'}</chakra.span>
        </chakra.p>
      ) : null}
      <Toggle k={'card:' + (o.path || o.title)} label="Details"><Details item={item} ctx={ctx} /></Toggle>
    </chakra.article>
  );
}

function Empty({ ctx }) {
  return (
    <chakra.div className="dc-of-empty">
      <chakra.span className="dc-of-empty-mark"><Icon name="inbox" /></chakra.span>
      <chakra.h2 className="dc-of-empty-title">No offers yet</chakra.h2>
      <chakra.p className="dc-of-empty-text">
        {ctx.folder
          ? `Offer notes go in "${ctx.folder}", one note per offer. Emails and PDFs waiting to be read go in "${ctx.folder}/Inbox".`
          : 'Set a folder for offer notes under Inputs, then add one note per offer.'}
      </chakra.p>
      <Toggle k="empty:how" label="How the notes are made">
        <chakra.p>{'An AI agent (Claude Code, say) reads Discovery\'s emails, the Latest news pages and posts you paste in, and writes one note per offer with the frontmatter this tab reads: discovery: offer, title, benefit, area, starts, ends, requires, condition, how, source. The plugin itself only reads notes, so it works on a phone too.'}</chakra.p>
        <chakra.p>{'The whole format is in docs/offer-notes.html in the plugin\'s repository.'}</chakra.p>
      </Toggle>
      <chakra.button className="dc-of-act" type="button" onClick={e => { e.preventDefault(); ctx.onSetup(); }}>
        <Icon name="sliders-horizontal" />
        <chakra.span>Offers folder and household</chakra.span>
      </chakra.button>
    </chakra.div>
  );
}

const Stat = ({ n, label, cls }) => (
  <chakra.span className={'dc-of-stat' + (cls ? ' ' + cls : '')}>
    <chakra.strong>{String(n)}</chakra.strong>
    <chakra.span>{label}</chakra.span>
  </chakra.span>
);

export function Latest(props) {
  const c = props || {};
  const L = c.latest;
  const total = L ? L.on.length + L.soon.length + L.always.length + L.notForUs.length + L.put.length + L.ended.length : 0;
  const folded = total ? FOLDED.filter(g => L[g.id].length) : [];
  return (
    <chakra.div className="dc-of">
      {c.example ? (
        <chakra.div className="dc-of-note">
          <Icon name="info" />
          <chakra.span>Made-up offers for the example household.</chakra.span>
        </chakra.div>
      ) : null}
      {Number(c.inbox) > 0 ? (
        <chakra.div className="dc-of-note is-inbox">
          <Icon name="inbox" />
          <chakra.span>{`${c.inbox} ${c.inbox === 1 ? 'file is' : 'files are'} in the Inbox, not read into notes yet.`}</chakra.span>
        </chakra.div>
      ) : null}
      {!total ? <Empty ctx={c} /> : (
        <>
          <chakra.div className="dc-of-strip">
            <Stat n={L.counts.on} label="on now" />
            {L.counts.endingThisWeek ? <Stat n={L.counts.endingThisWeek} label="end this week" cls="is-urgent" /> : null}
            <Stat n={L.counts.soon} label="coming up" />
            <Stat n={L.counts.always} label="always on" />
          </chakra.div>
          {!c.people && !c.example ? (
            <chakra.p className="dc-of-hint">
              <chakra.span>Only your own accounts are checked. </chakra.span>
              <chakra.button className="dc-of-inline" type="button" onClick={e => { e.preventDefault(); c.onSetup(); }}>Add the others at home</chakra.button>
            </chakra.p>
          ) : null}
          {GROUPS.filter(g => L[g.id].length).map(g => (
            <chakra.section key={g.id} className={'dc-of-group is-' + g.id}>
              <chakra.h2 className="dc-of-h">
                <Icon name={g.icon} />
                <chakra.span>{g.title}</chakra.span>
                <chakra.span className="dc-of-count">{String(L[g.id].length)}</chakra.span>
              </chakra.h2>
              <chakra.div className="dc-of-grid">
                {L[g.id].map((it, i) => <OfferCard key={i + ":" + (it.offer.path || it.offer.title)} item={it} ctx={c} compact={false} />)}
              </chakra.div>
            </chakra.section>
          ))}
          {folded.length ? (
            <chakra.div className="dc-of-folded">
              {folded.map(g => {
                const items = L[g.id];
                const shown = g.id === 'ended' ? items.slice(0, ENDED_SHOWN) : items;
                return (
                  <chakra.section key={g.id} className={'dc-of-fold is-' + g.id}>
                    <Toggle k={'fold:' + g.id} label={`${g.title} (${items.length})`} cls="dc-of-fold-btn">
                      <chakra.div className="dc-of-grid">
                        {shown.map((it, i) => <OfferCard key={i + ":" + (it.offer.path || it.offer.title)} item={it} ctx={c} compact />)}
                      </chakra.div>
                      {shown.length < items.length ? <chakra.p className="dc-of-hint">{`The ${ENDED_SHOWN} most recent are shown; ${items.length - shown.length} older ones are still in the folder.`}</chakra.p> : null}
                    </Toggle>
                  </chakra.section>
                );
              })}
            </chakra.div>
          ) : null}
        </>
      )}
    </chakra.div>
  );
}
