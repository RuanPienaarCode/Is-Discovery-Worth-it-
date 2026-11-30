'use strict';
/* A browser for the React screens under plain node: happy-dom's window as
   the globals, a stand-in `obsidian` module, and a src/ entry bundled by
   esbuild (JSX, Chakra, React) into a temporary CommonJS file that the test
   can require. `obsidian` stays outside the bundle and resolves to the
   stand-in (pass your own to load() to record Notices and the like). */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');
const { Window } = require('happy-dom');

const win = new Window({ url: 'http://localhost/', width: 1400, height: 1000 });
for (const key of Object.getOwnPropertyNames(win)) {
  if (key in globalThis) continue;
  try { globalThis[key] = win[key]; } catch (e) { /* read-only */ }
}
globalThis.window = win;
globalThis.document = win.document;
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
globalThis.IS_REACT_ACT_ENVIRONMENT = false;
if (typeof globalThis.requestAnimationFrame !== 'function') globalThis.requestAnimationFrame = fn => setTimeout(() => fn(Date.now()), 0);
if (typeof globalThis.cancelAnimationFrame !== 'function') globalThis.cancelAnimationFrame = id => clearTimeout(id);
document.body.classList.add('theme-light');

/* The stand-in for Obsidian: setIcon draws an empty <svg> so a test can see
   an icon went in; Notice records its message. */
const notices = [];
const fakeObsidian = {
  setIcon(node, name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('data-icon', name); node.appendChild(s); },
  Notice: class Notice { constructor(m) { notices.push(m); } },
  ItemView: class ItemView {}, Plugin: class Plugin {}, Modal: class Modal {}, PluginSettingTab: class PluginSettingTab {}, Setting: class Setting {},
  normalizePath: p => p,
};

function load(entry, obsidian) {
  const root = path.join(__dirname, '..');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dc-test-')), 'bundle.cjs');
  esbuild.buildSync({
    entryPoints: [path.join(root, entry)], outfile: out, bundle: true, format: 'cjs', platform: 'browser', target: 'es2020',
    external: ['obsidian'], jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
  });
  const stub = obsidian || fakeObsidian;
  const orig = Module._load;
  Module._load = function (request, ...rest) { return request === 'obsidian' ? stub : orig.call(this, request, ...rest); };
  try { return require(out); } finally { Module._load = orig; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = () => sleep(20);
const text = n => n.textContent.replace(/ /g, ' ');
const all = (root, sel) => Array.from(root.querySelectorAll(sel));

/* React watches an input's value setter: go through the prototype so it
   sees the change. `commit` also fires the native change (blur / Enter). */
function type(input, value, commit) {
  const proto = input.tagName === 'SELECT' ? win.HTMLSelectElement.prototype : win.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value);
  input.dispatchEvent(new win.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  if (commit && input.tagName !== 'SELECT') input.dispatchEvent(new win.Event('change', { bubbles: true }));
}
function click(n) { n.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true })); }
function key(n, k, extra) { n.dispatchEvent(new win.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, extra || {}))); }
function blur(n) { n.dispatchEvent(new win.FocusEvent('focusout', { bubbles: true })); }

module.exports = { win, load, sleep, tick, text, all, type, click, key, blur, notices, fakeObsidian };
