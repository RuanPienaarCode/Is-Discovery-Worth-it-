'use strict';
/* Lets plain node require the React screens: every .jsx, and every src/ .js
   written with `import` (src/ui/theme.js, scope.js), is compiled by esbuild
   to CommonJS on load. The wiring tests require src/main.js directly, and
   main.js reaches the screens through bottom-line.js → ui/mount.jsx. */
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const SRC = path.join(__dirname, '..', 'src') + path.sep;
const compile = (loader) => function (module, filename) {
  const { code } = esbuild.transformSync(fs.readFileSync(filename, 'utf8'), {
    loader, jsx: 'automatic', format: 'cjs', target: 'node18', sourcefile: filename,
  });
  module._compile(code, filename);
};
const plainJs = require.extensions['.js'];
const jsx = compile('jsx');
require.extensions['.jsx'] = jsx;
require.extensions['.js'] = function (module, filename) {
  if (filename.startsWith(SRC) && /^\s*(import|export)\s/m.test(fs.readFileSync(filename, 'utf8'))) return jsx(module, filename);
  return plainJs(module, filename);
};
