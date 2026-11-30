'use strict';
/* The built main.js against Obsidian for iOS, after the move to React 18 and
   Chakra UI v3: the phone parses the bundle, so the gates run on it.
   1. no lookbehind regex (a SyntaxError before iOS 16.4 kills the whole
      bundle; Chakra's CommonJS build carries one, so Chakra must be ESM);
   2. nothing required but `obsidian`, and no Node at all;
   3. no process / Buffer / dangerouslySetInnerHTML in src/ (src/ui too);
   4. React's production build, and a size the phone can live with. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
for (const f of fs.readdirSync(path.join(root, 'src'), { recursive: true }).map(String).filter(n => /\.jsx?$/.test(n))) {
  const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/\(\?<[=!]/.test(src), `src/${f}: lookbehind regex`);
  assert.ok(!/\bprocess\./.test(code), `src/${f}: process`);
  assert.ok(!/\bBuffer\b/.test(code), `src/${f}: Buffer`);
  assert.ok(!/\binnerHTML\b|insertAdjacentHTML|outerHTML|dangerouslySetInnerHTML/.test(code), `src/${f}: HTML injection API`);
  assert.ok(!/\bwindow\.require\b/.test(code), `src/${f}: window.require`);
  assert.ok(!/require\(\s*['"]@chakra-ui\/react['"]\s*\)/.test(code), `src/${f}: Chakra by require() pulls its CommonJS build`);
  assert.ok(!/\.at\(|\.findLast\(|structuredClone/.test(code), `src/${f}: newer than iOS 15`);
}

const bundlePath = path.join(root, 'main.js');
if (!fs.existsSync(bundlePath)) { console.log('bundle mobile OK (src only — main.js not built)'); return; }
const text = fs.readFileSync(bundlePath, 'utf8');
assert.ok(!/\(\?<[=!]/.test(text), 'main.js: lookbehind regex');
const required = [...new Set([...text.matchAll(/\brequire\(\s*["'`]([^"'`]+)["'`]\s*\)/g)].map(m => m[1]))];
assert.deepStrictEqual(required.filter(n => n !== 'obsidian'), [], 'main.js requires only obsidian');
assert.ok(!/\bwindow\.require\b/.test(text), 'main.js: window.require');
assert.ok(!/\b__dirname\b/.test(text), 'main.js: __dirname');
/* React is the production build (no dev warnings, no process.env left behind). */
assert.ok(!/process\.env\.NODE_ENV/.test(text), 'main.js: NODE_ENV defined at build');
assert.ok(!/react\.development|Warning: Each child in a list/.test(text), 'main.js: production React');
assert.ok(text.length < 2400 * 1024, `main.js is ${(text.length / 1024).toFixed(0)} KB: keep it under 2.4 MB for the phone`);
console.log(`bundle mobile OK (${(text.length / 1024).toFixed(0)} KB)`);
