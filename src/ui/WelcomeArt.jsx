/* The welcome illustration (400 x 300) as JSX: the same drawing, node for
   node, as art.js drawWelcomeArt. One balance scale on a soft round stage.
   What you pay drops into the left pan (one coin marked R) and tips it;
   then the five products drop into the right pan, each a coin in its own
   colour carrying its mark, and tip it back; the question at the pivot
   turns into a tick. The motion is all CSS (src/css/art.css), keyed on
   these classes; without it the picture rests on its last frame. Every
   moving part sits in a group of its own inside a positioned group,
   because a CSS transform replaces an SVG transform attribute. */
import React from 'react';
import { PlaceMark } from './kit.jsx';

const { PRODUCTS } = require('../art');

/* right pan: three on the bottom row and two above */
const AT = { bank: [-31, 56], health: [0, 56], gap: [31, 56], insure: [-15.5, 29.2], life: [15.5, 29.2] };

/* the beam turns about the pivot; each pan hangs from a beam end and turns
   back the other way, so it always hangs straight down. The coins drop in
   before the bowl is drawn, so they sit inside it. */
function Pan({ x, side, children }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <g className="dc-hello-pan">
        <path className="dc-hello-string" d="M0 0-50 72M0 0 50 72" />
        <g className={'dc-hello-' + side}>{children}</g>
        <path className="dc-hello-bowl" d="M-58 72h116a58 26 0 0 1-116 0z" />
      </g>
      <circle className="dc-hello-solid" r="7" />
    </g>
  );
}

const Coin = ({ cls, i, children }) => <g className={'dc-hello-coin ' + cls} style={{ '--i': String(i) }}>{children}</g>;

export function WelcomeArt() {
  return (
    <svg viewBox="0 0 400 300" width="400" height="300" aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round" className="dc-art dc-hello-art">
      {/* the stage, the foot and the post */}
      <circle className="dc-hello-stage" cx="200" cy="146" r="140" />
      <path className="dc-hello-solid" d="M146 270h108l-10-16h-88z" strokeWidth="6" />
      <rect className="dc-hello-solid" x="196" y="84" width="8" height="176" rx="4" />
      <g transform="translate(200 84)">
        <g className="dc-hello-beam">
          <rect className="dc-hello-solid" x="-112" y="-4" width="224" height="8" rx="4" />
          {/* left: what you pay, one big coin marked R */}
          <Pan x={-112} side="cost">
            <Coin cls="is-cost" i={0}>
              <circle className="dc-hello-neg" cx="0" cy="40" r="32" />
              <text className="dc-hello-r" x="0" y="51" textAnchor="middle" fontSize="34" fontWeight="800">R</text>
            </Coin>
          </Pan>
          {/* right: the five products */}
          <Pan x={112} side="back">
            {PRODUCTS.map((id, i) => {
              const [x, y] = AT[id];
              return (
                <Coin key={id} cls={'is-back dc-art-' + id} i={i}>
                  <circle className="dc-hello-disc" cx={x} cy={y} r="16" />
                  <PlaceMark name={id} cx={x} cy={y} size={21} className="dc-hello-glyph" />
                </Coin>
              );
            })}
          </Pan>
        </g>
      </g>
      {/* the pivot: a question that becomes a tick */}
      <g transform="translate(200 84)">
        <circle className="dc-hello-knob" r="19" />
        <g className="dc-hello-ask">
          <path d="M-5 -4.5a5 5 0 1 1 6.8 4.7c-1.2.5-1.8 1.4-1.8 2.8v.6" />
          <circle className="dc-hello-dot" cx="0" cy="8.6" r="1.2" />
        </g>
        <path className="dc-hello-tick" d="M-7.5 .5l4.8 4.8L7.8-5.2" />
      </g>
    </svg>
  );
}
