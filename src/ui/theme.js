/* The page's design tokens as a Chakra UI v3 system.

   The colours, type, corners and shadows are the plugin's own, and they stay
   where they always were: CSS custom properties on .dc-page (src/styles.css,
   with each palette's light and dark values in src/css/palettes.css,
   midnight.css and app.css). Eight palettes, each light and dark, are chosen
   by a class on the page; the tokens here point at those properties, so a
   Chakra value such as color="dc.text" follows the palette and Obsidian's
   theme exactly as the stylesheet does. Nothing about the look moved.

   Fitted to Obsidian (the shared brief, _design/react-chakra-v3.md):
   - preflight: false   no CSS reset: Obsidian owns the page;
   - disableLayers      no @layer: layered rules lose to Obsidian's unlayered
                        app.css whatever their weight (and @layer needs iOS 15.4);
   - cssVarsRoot        Chakra's own variables live on the page's box (.dc-app),
                        not :root, so nothing leaks into the rest of the app;
   - dark / light       a class on .dc-app itself as well as an ancestor, set
                        from Obsidian's theme (src/ui/mount.jsx).

   ESM on purpose: a require() of @chakra-ui/react pulls its whole CommonJS
   build (2.6 MB, and a lookbehind regex the phone can't parse) past
   tree-shaking. */

import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

/* token name → the page's custom property */
const COLOR_VARS = {
  bg: '--dc-bg', rail: '--dc-rail', surface: '--dc-surface', surface2: '--dc-surface-2', surface3: '--dc-surface-3',
  line: '--dc-line', line2: '--dc-line-2', text: '--dc-text', text2: '--dc-text-2', muted: '--dc-muted',
  accent: '--dc-accent', accentInk: '--dc-accent-ink', navy: '--dc-navy', navy2: '--dc-navy-2', pink: '--dc-pink',
  pos: '--dc-pos', neg: '--dc-neg', amber: '--dc-amber',
  bank: '--c-bank', bankInk: '--c-bank-ink', health: '--c-health', healthInk: '--c-health-ink', gap: '--c-gap', gapInk: '--c-gap-ink',
  insure: '--c-insure', insureInk: '--c-insure-ink', life: '--c-life', lifeInk: '--c-life-ink',
};

const v = name => ({ value: `var(${name})` });
const colors = { dc: {} };
for (const [k, name] of Object.entries(COLOR_VARS)) colors.dc[k] = v(name);

const config = defineConfig({
  preflight: false,
  disableLayers: true,
  cssVarsRoot: '.dc-app',
  cssVarsPrefix: 'dcx',
  conditions: {
    dark: '.dark &, &.dark',
    light: '.light &, &.light',
  },
  globalCss: {},
  theme: {
    tokens: {
      colors,
      fonts: { body: v('--dc-font'), heading: v('--dc-font'), mono: v('--dc-mono') },
      radii: { card: v('--dc-radius'), small: v('--dc-radius-sm') },
      shadows: { card: v('--dc-shadow') },
      easings: { dc: v('--dc-ease') },
    },
  },
});

const system = createSystem(defaultConfig, config);

export { system, config, COLOR_VARS };
