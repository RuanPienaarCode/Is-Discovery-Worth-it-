/* The page's building blocks as React components on Chakra UI v3.

   Each one draws exactly the markup the old DOM builders drew (src/dom.js
   el/icon/button and the helpers inside src/bottom-line.js), with the same
   dc- classes, because the look lives in the stylesheet (src/styles.css and
   src/css/*.css: eight palettes, light and dark, three widths). The
   elements are Chakra's style-free factory elements (chakra.div,
   chakra.button, …): they carry the system's tokens (src/ui/theme.js) and
   take style props, but add no styles of their own, so a screenshot after
   the move matches the one before. Chakra's recipe components (Button,
   Input, NativeSelect) are not used: their own padding, heights and colours
   would change the page.

   No innerHTML, no dangerouslySetInnerHTML: icons go in through Obsidian's
   setIcon on a ref; the marks are drawn from art.js's shape lists as JSX. */
import React, { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { chakra } from '@chakra-ui/react';

const { setIcon } = require('obsidian');
const { MARKS } = require('../art');

/* ---- the page context ----------------------------------------------------
   What every component of the page reads: the controller (src/bottom-line.js)
   and its helpers. Leaf screens that are handed a ctx object keep it. */
export const DC = createContext(null);
export const useDC = () => useContext(DC);

/* A class list from parts, falsy parts dropped. */
export const cx = (...parts) => parts.filter(Boolean).join(' ');

/* ---- icons and marks ------------------------------------------------------ */

/* Obsidian's lucide icon in a span.dc-icon, drawn by setIcon after mount and
   again when the name changes. */
export function Icon({ name, className, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const n = ref.current;
    if (!n) return;
    while (n.firstChild) n.removeChild(n.firstChild);
    try { setIcon(n, name); } catch (e) { /* preview harness: no lucide */ }
  }, [name]);
  return <chakra.span ref={ref} className={cx('dc-icon', className)} aria-hidden="true" {...rest} />;
}

const PAINT = {
  line: { fill: 'none', stroke: 'currentColor' },
  tint: { fill: 'currentColor', fillOpacity: '0.18', stroke: 'none' },
  solid: { fill: 'currentColor', stroke: 'none' },
};
/* art.js shape attributes are SVG attribute names; JSX wants camelCase for a few */
const ATTR = { 'fill-opacity': 'fillOpacity', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin' };
const jsxAttrs = a => { const o = {}; for (const k of Object.keys(a)) o[ATTR[k] || k] = a[k]; return o; };

/* A mark's shapes (art.js MARKS), for inside an <svg> or a <g>. */
export function MarkShapes({ name }) {
  return (MARKS[name] || MARKS.app).map(([paint, Tag, attrs], i) => <Tag key={i} {...PAINT[paint]} {...jsxAttrs(attrs)} />);
}

/* A mark as its own <svg class="dc-art dc-art-<key> <cls>">, the same as
   art.js drawMark. `size` is the width and height attributes: a fallback,
   any CSS size wins. */
export function Mark({ name, className, size }) {
  const k = MARKS[name] ? name : 'app';
  const s = size || 24;
  return (
    <svg viewBox="0 0 24 24" width={s} height={s} aria-hidden="true" focusable="false" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={cx('dc-art', 'dc-art-' + k, className)}>
      <MarkShapes name={k} />
    </svg>
  );
}

/* A mark placed inside a bigger drawing (art.js placeMark): a group `size`
   units wide centred on (cx, cy). */
export function PlaceMark({ name, cx: x, cy: y, size, className }) {
  const s = size / 24;
  return (
    <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${s})`} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={cx('dc-art-' + name, className)}>
      <MarkShapes name={name} />
    </g>
  );
}

/* A product's own mark (logos.js productLogo): svg.dc-tile-logo. */
export const ProductLogo = ({ id }) => <Mark name={id} className="dc-tile-logo" size={18} />;

/* logos.js brandLogo: a mark in a span.dc-logo box. */
const BRAND = { discovery: 'app', vitality: 'rewards' };
export function BrandLogo({ name, className }) {
  return <chakra.span className={cx('dc-logo', className)} aria-hidden="true"><Mark name={BRAND[name] || name} size={20} /></chakra.span>;
}

/* ---- buttons ---------------------------------------------------------------- */

/* dom.js button(): a <button type="button">, an optional icon, the label in
   span.dc-btn-label. The click's default is prevented, as before. */
export const Btn = React.forwardRef(function Btn({ className, label, icon, onClick, children, ...rest }, ref) {
  return (
    <chakra.button ref={ref} type="button" className={className} onClick={onClick ? e => { e.preventDefault(); onClick(e); } : undefined} {...rest}>
      {icon ? <Icon name={icon} /> : null}
      {label ? <chakra.span className="dc-btn-label">{label}</chakra.span> : null}
      {children}
    </chakra.button>
  );
});

/* ---- More: a button and the region it shows and hides ----------------------
   Open state is kept by key in the controller (ctrl.open), so it survives a
   redraw. The button and the region often sit in different parents, so they
   are two components joined by the key. */
const moreId = k => 'dc-more-' + String(k).replace(/[^A-Za-z0-9_-]/g, '-');

export function MoreBtn({ k, label, className }) {
  const dc = useDC();
  const on = dc.isOpen(k);
  return (
    <chakra.button type="button" className={cx('dc-more', className)} aria-controls={moreId(k)} aria-expanded={String(on)} onClick={e => { e.preventDefault(); dc.toggle(k); }}>
      <chakra.span>{on ? 'Less' : (label || 'How this is worked out')}</chakra.span>
      <Icon name={on ? 'chevron-up' : 'chevron-down'} className="dc-more-chev" />
    </chakra.button>
  );
}

export function MoreBody({ k, children }) {
  const dc = useDC();
  return <chakra.div className="dc-more-body" id={moreId(k)} hidden={!dc.isOpen(k)}>{children}</chakra.div>;
}

/* paragraphs from a list of strings */
export const Paras = ({ list, className }) => list.map((t, i) => <chakra.p key={i} className={className || undefined}>{t}</chakra.p>);

/* ---- amounts -------------------------------------------------------------- */

/* An amount, always printed positive; the words around it say which way the
   money goes. `neutral` stays plain; otherwise green or red by the sign. */
export function Amt({ v, raw, neutral, cls, cents, tag, children }) {
  const dc = useDC();
  const shown = raw ? v : dc.per(v);
  const a = Math.abs(shown);
  const tone = neutral ? ' is-plain' : a < 0.5 ? ' is-zero' : shown > 0 ? ' is-pos' : ' is-neg';
  const Tag = chakra[tag || 'span'];
  return <Tag className={'dc-amt ' + (cls || '') + tone}>{dc.money(a, { cents })}{children}</Tag>;
}

/* A result in words: "R 1 197" over "better off" / "worse off". */
export function VerdictAmt({ v, raw, cls, than }) {
  const dc = useDC();
  const shown = raw ? v : dc.per(v);
  if (Math.abs(shown) < 0.5) return <chakra.span className="dc-amt is-zero">About the same</chakra.span>;
  return (
    <Amt v={v} raw={raw} cls={cls}>
      <chakra.span className="dc-amt-w">{`${shown > 0 ? 'better' : 'worse'} off${than ? ' than ' + than : ''}`}</chakra.span>
    </Amt>
  );
}

/* The big figure and what it is: "R 1 671" then "a year". */
export function Figure({ v, result, label }) {
  const dc = useDC();
  return (
    <>
      {v === null || v === undefined
        ? <chakra.span className="dc-amt is-zero dc-kpi-value">—</chakra.span>
        : result ? <Amt v={v} cls="dc-kpi-value" /> : <Amt v={v} neutral cls="dc-kpi-value" />}
      <chakra.span className="dc-per">{label || dc.perLabel()}</chakra.span>
    </>
  );
}

/* a result with its direction in the label: "a year better off after rewards" */
export function ResultFigure({ v, tail }) {
  const dc = useDC();
  const better = dc.per(v) >= 0;
  const label = Math.abs(dc.per(v)) < 0.5 ? `${dc.perLabel()} about the same` : `${dc.perLabel()} ${better ? 'better' : 'worse'} off${tail ? ' ' + tail : ''}`;
  return <Figure v={v} result label={label} />;
}

/* a plain figure with its words, in the card's figure slot */
export function WordsFigure({ value, per: perText, cls }) {
  return (
    <>
      <chakra.span className={cls || 'dc-amt is-plain dc-kpi-value'}>{value}</chakra.span>
      {perText !== undefined ? <chakra.span className="dc-per">{perText}</chakra.span> : null}
    </>
  );
}

/* ---- small blocks ------------------------------------------------------------ */

export const Pill = ({ text, tone }) => <chakra.span className={'dc-pill' + (tone ? ' is-' + tone : '')}>{text}</chakra.span>;

/* one line in a dashed box: a note that matters, kept short. Children go
   after the words (a link, a More). */
export function Hint({ text, tone, cls, children, ...rest }) {
  return (
    <chakra.div className={cx('dc-hint' + (tone ? ' is-' + tone : ''), cls)} {...rest}>
      <Icon name={tone === 'warn' ? 'triangle-alert' : 'info'} />
      <chakra.span className="dc-hint-text">{text}</chakra.span>
      {children}
    </chakra.div>
  );
}

/* A product tag: its mark and short name. */
export function Tag({ p }) {
  return (
    <chakra.span className={'dc-ptag dc-p-' + p.id}>
      <ProductLogo id={p.id} />
      <chakra.span>{p.short}</chakra.span>
    </chakra.span>
  );
}

/* A card: a big heading, one short line and its key figure; anything longer
   behind More. o: title, line, p (product id), icon, cls, k (More's key),
   tag, h, fig (the figure, or null for none), pill (beside the title),
   more: { label, body }, children (after the line, before More). */
export function Card({ title, line, p, icon, cls, k, tag, h, fig, noFig, headExtra, more, children }) {
  const T = chakra[tag || 'section'];
  const H = chakra[h || 'h2'];
  const key = k || 'card.' + title;
  return (
    <T className={'dc-card' + (p ? ' dc-p-' + p : '') + (cls ? ' ' + cls : '')}>
      <chakra.div className="dc-card-head">
        {p ? <chakra.span className="dc-tile"><ProductLogo id={p} /></chakra.span> : icon ? <chakra.span className="dc-tile is-plain"><Icon name={icon} /></chakra.span> : null}
        <H className="dc-card-title">{title}</H>
        {headExtra}
      </chakra.div>
      {noFig ? null : <chakra.div className="dc-card-fig">{fig}</chakra.div>}
      {line ? <chakra.p className="dc-card-line">{line}</chakra.p> : null}
      {children}
      {more ? <><MoreBtn k={key} label={more.label} /><MoreBody k={key}>{more.body}</MoreBody></> : null}
    </T>
  );
}

/* A section of the page: its title, a More on the right whose region comes
   straight after the head (or, with moreAfter, after the content), then the
   content. */
export const Section = React.forwardRef(function Section({ title, k, icon, more, moreAfter, cls, children, ...rest }, ref) {
  const body = more ? <MoreBody k={k}>{more.body}</MoreBody> : null;
  return (
    <chakra.section ref={ref} className={cx('dc-section', cls)} {...rest}>
      <chakra.div className="dc-section-head">
        <chakra.h2 className="dc-section-title">{icon ? <Icon name={icon} /> : null}<chakra.span>{title}</chakra.span></chakra.h2>
        {more ? <MoreBtn k={k} label={more.label} /> : null}
      </chakra.div>
      {moreAfter ? null : body}
      {children}
      {moreAfter ? body : null}
    </chakra.section>
  );
});

/* A smaller heading inside a section, with its own More (the region is the
   next sibling, unless `bodyAt` says the caller places it). */
export function SubHead({ title, k, more }) {
  return (
    <>
      <chakra.div className="dc-sub-head">
        <chakra.h3 className="dc-h3">{title}</chakra.h3>
        {more ? <MoreBtn k={k} label={more.label} /> : null}
      </chakra.div>
      {more && !more.later ? <MoreBody k={k}>{more.body}</MoreBody> : null}
    </>
  );
}

/* A native "change" listener (fires on commit: blur, Enter, a pick), which
   React's onChange is not: React's fires on every keystroke. */
export function useNativeChange(handler) {
  const ref = useRef(null);
  const h = useRef(handler);
  h.current = handler;
  useLayoutEffect(() => {
    const n = ref.current;
    if (!n) return undefined;
    const fn = e => h.current(e, n);
    n.addEventListener('change', fn);
    return () => n.removeEventListener('change', fn);
  }, []);
  return ref;
}

/* dom.js checkRow: a real checkbox in a label. onChange(checked) runs after
   the box has flipped. */
export function CheckRow({ cls, checked, onChange, children }) {
  return (
    <chakra.label className={cls}>
      <chakra.input className="dc-check" type="checkbox" checked={!!checked} onChange={e => onChange(e.target.checked, e.target)} />
      {children}
    </chakra.label>
  );
}

export { chakra };
