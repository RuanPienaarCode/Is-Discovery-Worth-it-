'use strict';
/* The money flow's DOM-free helpers: the band shapes, the column positions
   of the two layouts and how a long label wraps. The diagram itself is the
   React component in src/ui/Flow.jsx. */

/* the pitch between two lines of SVG text: a line is 17px, so lines of text
   do not touch (Nunito's line box is about 16.4px at 12px) */
const LINE = 17;

/* a band from (x0, a0..b0) to (x1, a1..b1) */
const ribbon = (x0, a0, b0, x1, a1, b1) => {
  const m = (x0 + x1) / 2;
  return `M${x0},${a0}C${m},${a0} ${m},${a1} ${x1},${a1}L${x1},${b1}C${m},${b1} ${m},${b0} ${x0},${b0}Z`;
};
/* the line along the middle of a band, for the moving dashes */
const mid = (x0, y0, x1, y1) => {
  const m = (x0 + x1) / 2;
  return `M${x0},${y0}C${m},${y0} ${m},${y1} ${x1},${y1}`;
};

/* Where the "Back to you" column starts, and how wide its labels may be,
   in each layout (one row per product under 600px). */
function narrowCols(W) {
  /* 110px keeps "paid" clear of a five-figure amount on a 320px phone */
  const boxX = Math.round(W * 0.15), boxW = Math.max(110, Math.round(W * 0.34)), backX = boxX + boxW + Math.round(W * 0.08);
  return { boxX, boxW, backX, labelW: W - backX - 13 };
}
function wideCols(W) {
  const backX = W - 188;
  return { backX, labelW: W - backX - 16 };
}
const labelWidth = W => (W < 600 ? narrowCols(W) : wideCols(W)).labelW;

/* A label wider than maxW wraps onto more lines at word breaks (up to
   three, the last one cut with "…" only as a last resort). measure(str)
   gives a string's drawn width; without one the label stays on one line.
   Returns the lines; the extra height they take is LINE × (lines − 1). */
function wrapLabel(s, maxW, measure) {
  if (!measure || measure(s) <= maxW) return [s];
  const words = s.split(' ');
  const lines = [];
  let line = 0, cur = '', i = 0;
  while (i < words.length) {
    const next = cur ? cur + ' ' + words[i] : words[i];
    if (measure(next) <= maxW || !cur) { cur = next; i++; continue; }
    /* this line is full: start the next one */
    line++;
    if (line >= 3) break;
    lines.push(cur);
    cur = '';
  }
  if (i < words.length) {
    /* more words than three lines hold: the third line ends with an ellipsis */
    const rest = (cur ? cur + ' ' : '') + words.slice(i).join(' ');
    let t = rest;
    for (let n = rest.length - 1; n > 1 && measure(t) > maxW; n--) t = rest.slice(0, n) + '…';
    lines.push(t);
    return lines;
  }
  lines.push(cur);
  return lines;
}

module.exports = { LINE, ribbon, mid, narrowCols, wideCols, labelWidth, wrapLabel };
