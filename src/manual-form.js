'use strict';
/* "Type in my numbers": the questions for someone with no Budget-plugin
   budget, as pure steps (no DOM). The screens are src/ui/ManualForm.jsx,
   one question per screen in the first-run questions' look (the .dc-onb
   classes, src/css/onboarding.css). It asks only what the ticked products
   need (src/manual.js QUESTIONS), each with a "Where to find it" line. A
   blank answer is not counted, never guessed.

   Screens: products · bankKind · tier (with the bank; not savings) · the
   money questions that apply (fees, card spend, shops, fuel, interest,
   Health, claims, gym, flights, gap cover, Insure, Life) · done.
   Each Next writes the answers into settings.manual (and the products and
   bank package into settings) and awaits save(), so closing half way keeps
   what was answered. Done sets settings.manual.done. The published fee
   shown is the one in force on the day the form is given (publishedFees
   with a date: the bank's fees change on 1 Jan 2027). */

const { parseTyped, showTyped } = require('./format');
const { MANUAL_DEFAULTS, manualQuestions, applyManual } = require('./manual');

const IDS = ['bank', 'health', 'gap', 'insure', 'life'];
const ICONS = { bank: 'landmark', health: 'heart-pulse', gap: 'shield-check', insure: 'car', life: 'umbrella' };
const BANK_KINDS = [
  { value: 'suite', label: 'The all-in-one package (account and credit card)' },
  { value: 'card', label: 'A credit card on its own' },
  { value: 'transaction', label: 'Only a transaction account' },
  { value: 'savings', label: 'Only savings' },
];
/* "A", "A and B", "A, B and C" */
const joinWords = list => (list.length <= 1 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]);

/* the form's answers so far, from what is stored */
function manualStart(settings) {
  const prev = Object.assign({}, MANUAL_DEFAULTS, settings.manual || {});
  const st = {
    step: 0,
    error: '',
    badKey: '',
    busy: false,
    picked: Object.assign({}, ...IDS.map(id => ({ [id]: (settings.products || {})[id] === true }))),
    bankKind: settings.bankKind || '',
    tier: settings.suite || 'Black',
    feesHow: prev.feesHow === 'typed' ? 'typed' : 'published',
    gapInHealth: !!prev.gapInHealth,
    /* what is in each field, as typed */
    text: {},
  };
  for (const k of Object.keys(MANUAL_DEFAULTS)) if (typeof MANUAL_DEFAULTS[k] !== 'boolean' && k !== 'feesHow' && k !== 'keepTyped') st.text[k] = showTyped(prev[k]);
  return st;
}

/* the answers so far, as settings (what the money questions depend on) */
const manualDraft = (st, settings) => Object.assign({}, settings, { products: st.picked, bankKind: st.bankKind || 'suite', suite: st.tier });
const manualQuestionsOf = (st, settings) => manualQuestions(manualDraft(st, settings));
function manualStepIds(st, settings) {
  const ids = ['products'];
  if (st.picked.bank) {
    ids.push('bankKind');
    if (st.bankKind && st.bankKind !== 'savings') ids.push('tier');
  }
  return ids.concat(manualQuestionsOf(st, settings).map(q => q.id), ['done']);
}

/* a typed amount: blank → null (not counted); anything else must read as a
   number of rands, nought or more */
function typedAmount(text, label) {
  const n = parseTyped(text);
  if (n === null) return { value: null };
  if (!Number.isFinite(n) || n < 0) return { error: `${label}: type an amount in rands, like 1 500. Leave it blank if you are not sure.` };
  return { value: n };
}

/* → true when the screen's answers were good and have been kept in
   settings; false with st.error (and st.badKey, the field) when not */
function manualCommit(st, settings, id) {
  st.error = ''; st.badKey = '';
  const manual = Object.assign({}, MANUAL_DEFAULTS, settings.manual || {});
  if (id === 'products') {
    if (!IDS.some(p => st.picked[p])) { st.error = 'Tick at least one Discovery product.'; return false; }
    settings.products = Object.assign({}, settings.products, st.picked);
  } else if (id === 'bankKind') {
    if (!st.bankKind) { st.error = 'Choose what you have at Discovery Bank.'; return false; }
    settings.bankKind = st.bankKind;
  } else if (id === 'tier') {
    settings.suite = st.tier;
    settings.suiteAnswered = true;
  } else if (id !== 'done') {
    const q = manualQuestionsOf(st, settings).find(x => x.id === id);
    if (id === 'fees') manual.feesHow = st.feesHow;
    for (const f of (q && q.fields) || []) {
      if (id === 'fees' && st.feesHow !== 'typed') continue;
      const a = typedAmount(st.text[f.key], f.label);
      if (a.error) { st.error = a.error; st.badKey = f.key; return false; }
      manual[f.key] = a.value;
    }
    if (id === 'gap') manual.gapInHealth = st.gapInHealth;
  }
  settings.manual = manual;
  applyManual(settings);
  return true;
}

/* the last screen's count: { typed, asked } amounts */
function typedCounts(st, settings) {
  const qs = manualQuestionsOf(st, settings);
  const typed = qs.reduce((t, q) => t + q.fields.filter(f => (q.id !== 'fees' || st.feesHow === 'typed') && parseTyped(st.text[f.key]) > 0).length, 0);
  const asked = qs.reduce((t, q) => t + (q.id === 'fees' && st.feesHow !== 'typed' ? 0 : q.fields.length), 0);
  return { typed, asked };
}

module.exports = { IDS, ICONS, BANK_KINDS, joinWords, manualStart, manualDraft, manualQuestionsOf, manualStepIds, typedAmount, manualCommit, typedCounts };
