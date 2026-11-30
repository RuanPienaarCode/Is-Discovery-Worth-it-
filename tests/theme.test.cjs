'use strict';
/* The Chakra system and the style scoping (src/ui/theme.js, src/ui/scope.js).
   The system is fitted to Obsidian: no reset, no cascade layers, its own
   variables on the page's box; its colour tokens point at the page's own
   custom properties, every one of which the stylesheet defines (so a token
   follows the palette and Obsidian's theme exactly as the stylesheet does).
   The contrast of every palette, light and dark, is checked by
   tests/palettes.test.cjs: this move changed no colour. The scoping plugin
   puts every emotion rule under .dc-view and leaves the root, the page and
   keyframe steps alone. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./_react-env.cjs');
const { config, COLOR_VARS, system } = load('src/ui/theme.js');
const { scopeRules } = require('../src/ui/scope');

assert.strictEqual(config.preflight, false, 'no CSS reset');
assert.strictEqual(config.disableLayers, true, 'no @layer (it loses to app.css, and needs iOS 15.4)');
assert.strictEqual(config.cssVarsRoot, '.dc-app', 'variables on the page, not :root');
assert.strictEqual(config.cssVarsPrefix, 'dcx');
assert.ok(/&\.dark/.test(config.conditions.dark), 'dark matches the element carrying the class');
assert.ok(/&\.light/.test(config.conditions.light), 'light matches the element carrying the class');
assert.deepStrictEqual(config.globalCss, {}, 'no global styles');
assert.ok(system && typeof system.css === 'function', 'a system');

/* every token names a custom property the stylesheet sets on .dc-page */
const css = fs.readFileSync(path.join(__dirname, '../src/styles.css'), 'utf8');
for (const [name, prop] of Object.entries(COLOR_VARS)) {
  assert.ok(new RegExp(prop.replace(/[-]/g, '\\-') + '\\s*:').test(css), `token ${name}: ${prop} is defined in src/styles.css`);
  assert.strictEqual(config.theme.tokens.colors.dc[name].value, `var(${prop})`, `token ${name} reads ${prop}`);
}
for (const prop of ['--dc-font', '--dc-radius', '--dc-shadow']) assert.ok(css.includes(prop + ':'), `${prop} is defined`);
assert.strictEqual(config.theme.tokens.fonts.body.value, 'var(--dc-font)', 'the page font');

/* Scoping. */
const rule = (props, parent) => ({ type: 'rule', props, parent: parent || null });
let e = rule(['.dcx-abc', '.dcx-abc:hover']); scopeRules(e);
assert.deepStrictEqual(e.props, ['.dc-view .dcx-abc', '.dc-view .dcx-abc:hover']);
e = rule(['.dc-view .dc-app', ':root', 'html']); scopeRules(e);
assert.deepStrictEqual(e.props, ['.dc-view .dc-app', '.dc-view :root', '.dc-view html'], 'already scoped left alone; page rules neutralised');
e = rule(['0%', '100%'], { type: '@keyframes', parent: null }); scopeRules(e);
assert.deepStrictEqual(e.props, ['0%', '100%'], 'keyframe steps left alone');
e = rule(['.dcx-x'], { type: '@media', parent: null }); scopeRules(e);
assert.deepStrictEqual(e.props, ['.dc-view .dcx-x'], 'inside @media still scoped');
e = { type: 'decl', props: 'color', parent: null }; scopeRules(e);
assert.strictEqual(e.props, 'color', 'declarations untouched');
console.log('theme OK');
process.exit(0);
