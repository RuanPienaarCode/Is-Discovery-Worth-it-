/* The page parts (levers, benefits, the trend chart, the Latest tab) for
   the tests: bundled by tests/_react-env.cjs load(). mount(name, props)
   draws one inside Chakra's provider, as the page does, into a new <div>
   (inside a .dc-page wrapper, as on the page) and returns { host, page,
   rerender, unmount }. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ChakraProvider } from '@chakra-ui/react';
import { system } from '../src/ui/theme';
import { Levers } from '../src/ui/Levers.jsx';
import { Benefits } from '../src/ui/Benefits.jsx';
import { Trend } from '../src/ui/Trend.jsx';
import { Latest } from '../src/ui/Latest.jsx';

const PARTS = { Levers, Benefits, Trend, Latest };

export function mount(name, props) {
  const page = document.createElement('div');
  page.className = 'dc-page';
  const host = document.createElement('div');
  page.appendChild(host);
  document.body.appendChild(page);
  const root = createRoot(host);
  const Comp = PARTS[name];
  const draw = p => flushSync(() => root.render(<ChakraProvider value={system}><Comp {...p} /></ChakraProvider>));
  draw(props);
  /* rerender(props): the controller drawing the page again (after a save) */
  return { host, page, rerender: draw, unmount: () => { root.unmount(); page.remove(); } };
}

export { cancelRefocus } from '../src/ui/Benefits.jsx';
/* the module state the page parts keep across redraws, from the bundled
   copies (the ones the components use) */
export { OPEN as leversOpen } from '../src/ui-levers';
export { OPEN as offersOpen } from '../src/ui-offers';
export { view as trendView } from '../src/ui-trend';
export { view as benefitsView, moreOpen as benefitsMoreOpen } from '../src/ui-benefits';
