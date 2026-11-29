'use strict';
/* Nunito, the page's typeface, from the base64 faces in src/fonts.js.
   Obsidian's community store installs only main.js, manifest.json and
   styles.css, so the faces travel inside main.js and are handed to the
   browser with the FontFace API from an ArrayBuffer (no data: URI, no
   network). A face that fails to load costs only that weight: the CSS
   falls back to the system font. unload() takes every face back off the
   page, so turning the plugin off leaves nothing behind.
   Nunito is under the SIL Open Font License 1.1 (assets/fonts/OFL.txt). */

const FAMILY = 'DW Nunito';
/* Plus Jakarta Sans, the Midnight look's typeface (src/css/midnight.css) */
const JAKARTA_FAMILY = 'DW Jakarta';

/* base64 → ArrayBuffer, with atob (there in every WebView this runs in) */
function toBuffer(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/* opts: { faces: { [weight]: base64 }, doc, FontFaceImpl, log } — the
   defaults are the real document and src/fonts.js; tests pass their own.
   A face that fails is silent unless a `log` with warn() is given: the page
   simply falls back to the system font. */
function makeFontLoader(opts) {
  const o = opts || {};
  const doc = o.doc || (typeof document !== 'undefined' ? document : null);
  const Impl = o.FontFaceImpl || (typeof FontFace === 'function' ? FontFace : null);
  const log = o.log || { warn() {} };
  let loading = null;
  let gen = 0;
  const added = [];

  function load() {
    if (loading) return loading;
    if (!doc || !doc.fonts || !Impl) return Promise.resolve(0);
    const g = gen;
    /* o.faces (tests): one family under FAMILY; otherwise both families */
    let sets;
    if (o.faces) sets = [{ family: FAMILY, faces: o.faces }];
    else { const F = require('./fonts'); sets = [{ family: FAMILY, faces: F.FONTS }, { family: JAKARTA_FAMILY, faces: F.JAKARTA }]; }
    const jobs = [];
    for (const set of sets) for (const w of Object.keys(set.faces)) jobs.push({ family: set.family, w, b64: set.faces[w] });
    loading = Promise.all(jobs.map(async ({ family, w, b64 }) => {
      try {
        const face = new Impl(family, toBuffer(b64), { weight: String(w), style: 'normal', display: 'swap' });
        await face.load();
        /* unloaded while this face was still loading: do not add it */
        if (g !== gen) return 0;
        doc.fonts.add(face);
        added.push(face);
        return 1;
      } catch (e) {
        log.warn(`[discovery-worth-it] font ${family} ${w}: ${e && e.message ? e.message : e}`);
        return 0;
      }
    })).then(n => n.reduce((a, b) => a + b, 0));
    return loading;
  }

  function unload() {
    gen += 1;
    for (const face of added.splice(0)) { try { doc.fonts.delete(face); } catch (e) { /* already gone */ } }
    loading = null;
  }

  return { load, unload };
}

module.exports = { makeFontLoader, FAMILY, JAKARTA_FAMILY };
