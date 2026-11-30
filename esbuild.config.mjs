/* The build, as one reproducible Node script (same layout as rhythm-vault,
   gym-vault and budget-vault). BOTH root main.js and root styles.css are
   BUILD OUTPUT:
     main.js    <- bundled from src/*.js
     styles.css <- src/styles.css, then every src/css/*.css in name order
                   (one file per feature, so parallel work never shares a file)
   An edit made directly to a root artifact is lost on the next build. */

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as esbuild from 'esbuild';

const root = dirname(fileURLToPath(import.meta.url));
const rel = p => join(root, p);

const cssParts = ['src/styles.css', ...readdirSync(rel('src/css')).filter(f => f.endsWith('.css')).sort().map(f => 'src/css/' + f)];
writeFileSync(rel('styles.css'), cssParts.map(p => readFileSync(rel(p), 'utf8')).join('\n'));

/* target safari15 = the engine floor this plugin must parse on (Obsidian
   mobile runs the OS WebView; minAppVersion is not the floor). format cjs +
   external obsidian/@codemirror: Obsidian loads main.js as CommonJS and
   provides those modules itself — bundling a second copy of CodeMirror
   breaks every editor extension. */
/* lodash.mergewith (inside Chakra) probes Node's util module in a try. In
   Obsidian it finds nothing either way; drop the probe so the bundle names no
   Node module (tests/bundle-mobile.test.cjs). Same as Storage Compare. */
const noNodeProbe = {
  name: 'no-node-probe',
  setup(b) {
    b.onLoad({ filter: /[\\/]lodash\.mergewith[\\/]index\.js$/ }, args => {
      const src = readFileSync(args.path, 'utf8');
      const out = src.replace("freeModule && freeModule.require && freeModule.require('util').types", 'undefined');
      if (out === src) throw new Error('lodash.mergewith changed: the util probe was not found');
      return { contents: out, loader: 'js' };
    });
  },
};

/* React 18 + Chakra UI v3 (src/ui/): JSX by esbuild's automatic runtime, the
   production React (NODE_ENV defined), Chakra imported as ESM only so it is
   tree-shaken and its CommonJS build (with a lookbehind regex) never lands. */
await esbuild.build({
  entryPoints: [rel('src/main.js')],
  outfile: rel('main.js'),
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'safari15',
  external: ['obsidian', '@codemirror/view', '@codemirror/state'],
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [noNodeProbe],
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
});
