/* The first-run screens (welcome, the questions, typed numbers) for the
   tests: bundled by tests/_react-env.cjs load(). mount(name, props) draws
   one inside Chakra's provider, as the page does, into a new <div> on the
   page and returns { host, rerender, unmount }. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ChakraProvider } from '@chakra-ui/react';
import { system } from '../src/ui/theme';
import { Welcome } from '../src/ui/Welcome.jsx';
import { WelcomeArt } from '../src/ui/WelcomeArt.jsx';
import { Onboarding } from '../src/ui/Onboarding.jsx';
import { ManualForm } from '../src/ui/ManualForm.jsx';

const SCREENS = { Welcome, WelcomeArt, Onboarding, ManualForm };

export function mount(name, props) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const Comp = SCREENS[name];
  const draw = p => flushSync(() => root.render(<ChakraProvider value={system}><Comp {...p} /></ChakraProvider>));
  draw(props);
  /* rerender(props): the controller drawing the page again (after a save) */
  return { host, rerender: draw, unmount: () => { root.unmount(); host.remove(); } };
}

export { stopWelcome, welcomeWasShown } from '../src/welcome';
