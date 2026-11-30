'use strict';
/* The colour palettes the page can wear. The first is the page as it was
   first built (Discovery's colours, the base tokens in src/styles.css, no
   class); each other one is a class on .dc-page (dc-pal dc-pal-<id>) whose
   tokens live in src/css/palettes.css (Midnight's in src/css/midnight.css,
   Discovery app's in src/css/app.css),
   light and dark. Midnight is the default (29 Nov 2026, replacing Meadow);
   everyone can still choose another. Colour only — except Midnight and Discovery app, which
   also bring its own type, corners, cards and side menu; words and layout
   order are the same in every palette.
   tests/palettes.test.cjs checks every palette here has both token sets and
   that every text and shape pair passes WCAG AA. */

const PALETTES = [
  { id: 'discovery', name: 'Discovery colours', blurb: 'Discovery navy, sky blue and pink.' },
  { id: 'midnight', name: 'Midnight', blurb: 'Deep navy dashboard: glassy cards, indigo and violet.' },
  { id: 'app', name: 'Discovery app', blurb: 'Like the Discovery phone app: white cards, navy labels and a pink-to-violet ribbon.' },
  { id: 'sunrise', name: 'Sunrise', blurb: 'Bright and friendly: warm cream and tangerine.' },
  { id: 'meadow', name: 'Meadow', blurb: 'Bright and friendly: fresh greens and sky blue.' },
  { id: 'onyx', name: 'Onyx and gold', blurb: 'Premium and dark: near-black and warm gold.' },
  { id: 'plum', name: 'Plum', blurb: 'Premium and dark: deep aubergine and soft lilac.' },
  { id: 'graphite', name: 'Graphite', blurb: 'Clean and minimal: black, white and grey with one blue.' },
];

/* the palette with no class: the base tokens in src/styles.css */
const BASE_PALETTE = 'discovery';
/* what a new install (or a saved id no longer offered) gets */
const DEFAULT_PALETTE = 'midnight';

/* a saved id that is no longer offered falls back to the default */
const paletteOf = id => (PALETTES.some(p => p.id === id) ? id : DEFAULT_PALETTE);

/* Put the palette's classes on the page (and take any other off). */
function applyPalette(page, id) {
  const want = paletteOf(id);
  for (const p of PALETTES) {
    const on = p.id === want && want !== BASE_PALETTE;
    if (page.classList.contains('dc-pal-' + p.id) !== on) page.classList.toggle('dc-pal-' + p.id, on);
  }
  const any = want !== BASE_PALETTE;
  if (page.classList.contains('dc-pal') !== any) page.classList.toggle('dc-pal', any);
  if (want === 'app') addInkGradients(page);
}

/* The Discovery app look draws its line icons in a fade, as the app does
   (measured 30 Nov 2026: violet #b233c2 at the top right to pink #ee1677
   at the bottom left). CSS can't fade a stroke by itself, so the page
   carries two hidden SVG gradients that src/css/app.css points the icon
   lines at (stroke: url(#dc-ap-ink)). Units are the icons' own 24-unit
   box, so a straight line still gets its colour. They go on the page's
   container, not the page: each render clears the page. Built once, no
   innerHTML. */
const INKS = [['dc-ap-ink', '#b233c2', '#ee1677'], ['dc-ap-ink-dark', '#d98bff', '#ff6fb0']];
function addInkGradients(page) {
  const host = page && page.parentNode;
  if (!host || typeof host.querySelector !== 'function' || host.querySelector('.dc-ap-inks')) return;
  const doc = page.ownerDocument;
  if (!doc || typeof doc.createElementNS !== 'function') return;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'dc-ap-inks');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none');
  const defs = doc.createElementNS(NS, 'defs');
  for (const [id, from, to] of INKS) {
    const g = doc.createElementNS(NS, 'linearGradient');
    g.setAttribute('id', id);
    g.setAttribute('gradientUnits', 'userSpaceOnUse');
    g.setAttribute('x1', '22'); g.setAttribute('y1', '2'); g.setAttribute('x2', '2'); g.setAttribute('y2', '22');
    for (const [off, col] of [['0', from], ['1', to]]) {
      const st = doc.createElementNS(NS, 'stop');
      st.setAttribute('offset', off);
      st.setAttribute('stop-color', col);
      g.appendChild(st);
    }
    defs.appendChild(g);
  }
  svg.appendChild(defs);
  host.appendChild(svg);
}

module.exports = { PALETTES, BASE_PALETTE, DEFAULT_PALETTE, paletteOf, applyPalette };
