'use strict';
/* The first-run questions: the word lists and pure helpers. The screens
   themselves are src/ui/Onboarding.jsx (one question per screen, Back and
   Next, a plain "Question N", "Skip the questions"; the end screen carries
   the not-affiliated notice, NOTICE_LINE from src/notice.js). Pure: no DOM.

   Screens, one question each, in this order. A screen shows only when it
   applies to what has been ticked and answered so far:
     hello (only when the welcome screen was not shown) · products ·
     bank:   bankKind · tier (the package; not savings) · vmQ · vmStatus (bank score) ·
               milesUse (with Vitality Money, unless a Miles statement says)
     health: household · plan · vhQ · vhStatus (health score)
               (who is on the aid first, so the plan guess prices the right family)
               checks · gym36 (with Vitality Health)
     gap:    gapAge (the oldest person on the cover: other providers charge
               more from 45)
     insure: insurePlan · homeCover · vdQ · vdStatus (car score)
     benefits · done */

const { NOTICE_LINE } = require('./notice');

const IDS = ['bank', 'health', 'gap', 'insure', 'life'];
const ICONS = { bank: 'landmark', health: 'heart-pulse', gap: 'shield-check', insure: 'car', life: 'umbrella' };
const FALLBACK_SUITES = [{ id: 'Black', label: 'Black Suite' }];
/* the Discovery Health plan families, in the order they are listed: a plan
   belongs to the family named by the first word of its name */
const PLAN_FAMILIES = ['Essential', 'Classic', 'Coastal', 'KeyCare', 'Active', 'Executive'];
const planFamily = p => { const w = String(p.plan || '').split(/[\s(]/)[0]; return w || 'Other plans'; };
const LEVELS = [
  { value: 'full', label: 'I use it' },
  { value: 'half', label: 'Sometimes' },
  { value: 'none', label: 'Not for me' },
];

/* rates.js and benefits.js are written in step with this file; a missing
   export must not stop the questions. */
function suitesList() {
  try {
    const r = require('./rates');
    const s = r.SUITES;
    /* the fees in force today (2027 fees from 1 Jan 2027) */
    return Array.isArray(s) && s.length ? (typeof r.suiteAt === 'function' ? s.map(x => r.suiteAt(x, new Date())) : s) : FALLBACK_SUITES;
  } catch (e) { return FALLBACK_SUITES; }
}
/* The benefits to ask about: benefits.js benefitsFor(products, settings,
   vitality) when it takes the third argument (the older one-argument form
   ignores the extras, which is fine), else BENEFITS filtered by product. */
function benefitsFor(products, settings, vitality) {
  let mod;
  try { mod = require('./benefits'); } catch (e) { return []; }
  if (typeof mod.benefitsFor === 'function') {
    try { const r = mod.benefitsFor(products, settings, vitality); if (Array.isArray(r)) return r; } catch (e) { /* fall through */ }
  }
  return (Array.isArray(mod.BENEFITS) ? mod.BENEFITS : []).filter(b => (b.products || []).some(x => products[x]));
}
/* a benefit's question, worded for this person's setup (the gameboard needs
   the bank) */
function benefitQuestion(b, settings) {
  try { const q = require('./benefits').questionText; return q ? q(b, settings) : b.question; } catch (e) { return b.question; }
}
/* rates.js statusIssues(settings), when it is there: answers that do not fit
   together, each said as a plain sentence */
function statusProblemsOf(settings) {
  try {
    const f = require('./rates').statusIssues;
    if (typeof f !== 'function') return [];
    const r = f(settings);
    return (Array.isArray(r) ? r : []).map(x => (typeof x === 'string' ? x : x && x.text)).filter(Boolean);
  } catch (e) { return []; }
}
/* how you spend your Miles (settings.milesUse) */
const MILES_USE = [
  { value: 'dday', label: 'On Ð-Day (the 15th of each month)' },
  { value: 'partners', label: 'At Discovery Miles partners' },
  { value: 'utilities', label: 'Electricity, data or airtime' },
  { value: 'none', label: 'I don\'t spend them' },
];
/* settings.conditions: what Discovery sets some rewards by (health checks,
   gym visits, the Insure plan, home cover); '' or null = not answered */
const CHECKS = [{ value: 'both', label: 'Both' }, { value: 'one', label: 'Only one of them' }, { value: 'none', label: 'Neither' }];
const INSURE_PLANS = [{ value: 'core', label: 'Core' }, { value: 'essential', label: 'Essential' }, { value: 'classic', label: 'Classic' }, { value: 'purple', label: 'Purple' }, { value: '', label: 'Not sure' }];
const HOME_COVER = [{ value: 'both', label: 'Building and contents' }, { value: 'one', label: 'Only the building, or only the contents' }, { value: 'none', label: 'No' }];
const BANK_KINDS = [
  { value: 'suite', label: 'The all-in-one package (account and credit card)' },
  { value: 'card', label: 'A credit card on its own' },
  { value: 'transaction', label: 'Only a transaction account' },
  { value: 'savings', label: 'Only savings' },
];
/* the same four, said inside a sentence on the last screen */
const BANK_KIND_WORDS = { suite: 'the all-in-one package (account and credit card)', card: 'a credit card on its own', transaction: 'a transaction account only', savings: 'savings only' };
/* where each score lives in the Discovery app */
const WHERE = { money: 'Vitality Money', health: 'Vitality Health', drive: 'Vitality Drive' };

/* "A", "A and B", "A, B and C" */
const joinWords = list => (list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]);

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* a sequence for the ids and radio names the screens give out */
let uid = 0;
const nextUid = () => ++uid;
const lastUid = () => uid;

module.exports = {
  IDS, ICONS, FALLBACK_SUITES, PLAN_FAMILIES, planFamily, LEVELS, suitesList, benefitsFor, benefitQuestion, statusProblemsOf,
  MILES_USE, CHECKS, INSURE_PLANS, HOME_COVER, BANK_KINDS, BANK_KIND_WORDS, WHERE, joinWords, reduced, nextUid, lastUid, NOTICE_LINE,
};
