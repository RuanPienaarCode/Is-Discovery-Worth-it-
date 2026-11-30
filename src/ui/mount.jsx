/* Puts the React page into the view's root, on Chakra UI v3. The system
   (src/ui/theme.js) has no reset and no cascade layers and keeps its
   variables on the page's own box; emotion's rules are scoped under
   .dc-view (src/ui/scope.js). The page subscribes to its controller
   (src/bottom-line.js) with useSyncExternalStore and draws again whenever
   it emits. One style cache serves every open view and is removed when the
   last one closes. */
import React, { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { CacheProvider } from '@emotion/react';
import { ChakraProvider } from '@chakra-ui/react';
import { system } from './theme';
import { makeCache, dropCache } from './scope';
import { App } from './App';

let shared = null;
let users = 0;

function Root({ ctrl }) {
  useSyncExternalStore(ctrl.subscribe, ctrl.snapshot);
  return (
    <CacheProvider value={shared}>
      <ChakraProvider value={system}>
        <App ctrl={ctrl} />
      </ChakraProvider>
    </CacheProvider>
  );
}

export function mountApp(el, ctrl) {
  if (!shared) shared = makeCache();
  users++;
  const root = createRoot(el);
  root.render(<Root ctrl={ctrl} />);
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    root.unmount();
    users--;
    if (users <= 0 && shared) { dropCache(shared); shared = null; users = 0; }
  };
}
