'use strict';
/* The page's word tables and pure helpers: tab names, titles, the plain
   words for the comparison data, what the page counts with. No DOM: the
   controller (src/bottom-line.js) and the React screens (src/ui/) read
   them. Moved here unchanged from src/bottom-line.js. */

const { bankProductOf } = require('./rates');
const { resolveSuite } = require('./detect');

const SOURCE = { measured: 'From your statements', statement: 'From your Miles statement', estimated: 'Estimate', entered: 'You entered' };

const MILES_INPUTS = [
  ['card', 'Base Miles on card spend', 'Miles'],
  ['healthyFood', 'HealthyFood Miles (bank and Vitality Health together)', 'Miles'],
  ['healthyCare', 'HealthyCare Miles (bank and Vitality Health together)', 'Miles'],
  ['fuel', 'Vitality Money fuel Miles', 'Miles'],
];
const PRODUCT_IDS = ['bank', 'health', 'gap', 'insure', 'life'];
/* The tabs for what the person has: the same four pages for everyone, then
   one tab per chosen Discovery product, then Inputs. */
const tabsFor = chosen => [
  { id: 'overview', name: 'Overview', icon: 'layout-grid' },
  { id: 'latest', name: 'Latest', icon: 'megaphone' },
  { id: 'compare', name: 'Compare', icon: 'arrow-left-right' },
  { id: 'benefits', name: 'Benefits', icon: 'gift' },
  { id: 'flows', name: 'Flows', icon: 'waypoints' },
  ...PRODUCT_IDS.filter(id => chosen && chosen[id]).map(id => ({ id, product: true })),
  { id: 'inputs', name: 'Inputs', icon: 'sliders-horizontal' },
];
/* What the page counts with. A bank question that was skipped is answered by
   what the account notes show (the product and the tier), never by the plain
   default, so "Skip for now" does not change a verdict. This copy is for
   reading only: anything that writes goes to plugin.settings. */
function effectiveSettings(s, banking) {
  let out = s;
  if (!s.bankKind && banking.kind) out = { ...out, bankKind: banking.kind };
  let tier;
  if (typeof resolveSuite === 'function') tier = resolveSuite(s, banking);
  else tier = s.suiteAnswered === true || s.bankKind ? s.suite : (banking.tier || s.suite);
  if (tier && tier !== out.suite) out = { ...out, suite: tier };
  return out;
}
/* a verdict that says there is not enough to judge */
const isUnknown = v => !!v && v.tone === 'unknown';
const KIND_LABELS = { suite: 'The all-in-one package (account and credit card)', card: 'Credit card account only', transaction: 'Transaction account only', savings: 'Savings only' };
/* "Gold Suite", "Black Credit Card Account", "Transaction Account": the
   person's own Discovery Bank product, as the rates know it (a null kind is
   counted as a Suite, the same as the sums). */
function bankName(s) {
  const kind = s.bankKind || 'suite';
  if (kind === 'savings') return 'Savings account';
  const p = bankProductOf({ suite: s.suite, bankKind: kind, bankFees: s.bankFees });
  return String(p.label).replace(/\s*\(.*\)\s*$/, '');
}
const SUBTITLE = {
  bank: (s, v) => `${bankName(s)}${v.vitality.money ? ` · bank score ${s.status.money}` : ''}`,
  health: (s, v) => `Medical aid${v.vitality.health ? ` · health score ${s.status.health}` : ''}`,
  gap: () => 'Pays what the medical aid does not',
  insure: (s, v) => `Cars${v.vitality.drive ? ` · car score ${s.status.drive}` : ''}${s.home && Number(s.home.monthly) === 0 && s.home.monthly !== '' && s.home.monthly !== null ? ' · home contents not insured' : ''}`,
  life: () => 'Through your payslip or a debit order',
};
/* each page's title and its one line, under the kicker */
const TITLES = { overview: 'Is it worth it?', latest: 'Latest from Discovery', compare: 'Staying or moving', benefits: 'Your benefits', flows: 'Where the money goes', inputs: 'Inputs' };
const SUBS = {
  overview: 'What you pay Discovery, and what comes back.',
  latest: 'Offers on now, checked against what your household has.',
  compare: 'What you pay now, next to moving everything.',
  benefits: 'Pick the ones you use. Only those count.',
  flows: 'Tap a product to follow its money.',
  inputs: 'Everything you can set, in one place.',
};
/* settings.conditions, one line per answer */
const CHECKS = [{ value: 'both', label: 'Both' }, { value: 'one', label: 'Only one of them' }, { value: 'none', label: 'Neither' }];
const YES_NO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];
const INSURE_PLANS = [{ value: 'core', label: 'Core' }, { value: 'essential', label: 'Essential' }, { value: 'classic', label: 'Classic' }, { value: 'purple', label: 'Purple' }, { value: '', label: 'Not sure' }];
const HOME_COVER = [{ value: 'both', label: 'Building and contents' }, { value: 'one', label: 'Only the building, or only the contents' }, { value: 'none', label: 'No' }];
/* a product's name in the rail */
const NAV_NAME = { bank: 'Bank', health: 'Health', gap: 'Gap cover', insure: 'Insure', life: 'Life' };
const TX_SHOWN = 30;
/* the heading over the habits and answers that would make Discovery worth
   more (src/levers.js). The two package-switch levers are left out: those
   figures are calculations that live on the Bank tab, not suggestions. */
const LEVERS_HEADING = 'Ways to get more from what you have';
const NOT_ADVICE = new Set(['downgrade', 'upgrade']);
const TOP_LEVERS = 3;
/* how you spend your Miles (settings.milesUse): one line each */
const MILES_USE = [
  { value: 'dday', label: 'On Ð-Day (the 15th of each month)' },
  { value: 'partners', label: 'At Discovery Miles partners' },
  { value: 'utilities', label: 'Electricity, data or airtime' },
  { value: 'none', label: 'I don\'t spend them' },
];
/* The rival data in compare.js is written for a table; these map its jargon
   to everyday words so a card reads as a sentence. Anything not listed
   passes through unchanged. */
const decimalComma = n => String(n).replace('.', ',');
function plainWords(text) {
  let s = String(text || '');
  if (!s) return s;
  s = s.replace(/^(?:Up to )?(\d{3})% on top of the plan/i, (m, n) => `Pays up to ${decimalComma(n / 100)} times the medical aid rate, on top of the plan`)
    .replace(/^(?:Up to )?(\d{3})%/i, (m, n) => `Pays up to ${decimalComma(n / 100)} times the medical aid rate`)
    .replace(/^(\d+)× tariff/, (m, n) => `Pays up to ${n} times the medical aid rate`)
    .replace(/one co-payment a year/g, 'covers one amount you pay yourself a year')
    .replace(/no co-payment cover/g, 'does not cover the amounts you pay yourself')
    .replace(/co-payments covered/g, 'covers the amounts you pay yourself')
    .replace(/co-payments and sub-limits/g, 'covers the amounts you pay yourself')
    .replace(/co-payments (?=up to|\()/g, 'covers the amounts you pay yourself ')
    .replace(/co-payments?/g, 'amounts you pay yourself')
    .replace(/Integrator discounts/g, 'Discounts for having more Discovery products')
    .replace(/^Quote only$/, 'Prices on request')
    .replace(/Needs-matched cover, no reward programme/, 'Cover built around your needs, with no rewards')
    .replace(/Medical savings account, then Above Threshold Benefit( \(unlimited\))?/, 'A savings account for everyday doctor visits, then more cover once you have spent a set amount')
    .replace(/Medical savings account/g, 'A savings account for everyday doctor visits')
    .replace(/Savings, threshold, network GP/, 'Savings for everyday visits, then more cover once you have spent a set amount, at network doctors')
    .replace(/Hospital plan(?:, screenings only| only| with HealthSaver optional|; HealthSaver optional)?/g, 'Covers hospital stays, not everyday visits')
    .replace(/Day-to-day limit, nominated network GPs/, 'A limit for everyday visits, at chosen network doctors')
    .replace(/Day-to-day limit/g, 'A limit for everyday doctor visits')
    .replace(/Network hospitals/g, 'Only hospitals in its network')
    .replace(/; income (R[\d ]+\+?) band; every child charged/, '; the price depends on your income (from $1), and every child is charged')
    .replace(/; household income (R[\d ]+\+?) band/, '; the price depends on your household income (from $1)')
    .replace(/ — not counted/g, ' (we do not count this)')
    .replace(/\(not counted\)/g, '(we do not count this)');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/* "OUTbonus: 10% of premiums back..." → "10% of premiums back...": the
   scheme's own name adds nothing */
const plainReward = text => plainWords(String(text || '').replace(/^[A-Z][A-Za-z+ ]{2,22}: /, ''));
/* why a Compare row had to keep today's price, in a sentence */
const ASSUMED_WHY = {
  age: 'No fair comparison yet: rival prices are for people under 45.',
  noQuote: 'No quote yet, so we used today\'s price.',
  unsplit: 'We cannot tell the medical aid from Vitality in your debit order yet, so we used today\'s price.',
  stale: 'The price list for your plan is out of date, so we used today\'s price.',
};
/* a note (a string, or an object with its words in text / note / why) */
const noteText = x => (typeof x === 'string' ? x : x && (x.text || x.note || x.why || x.message)) || '';


module.exports = { SOURCE, MILES_INPUTS, PRODUCT_IDS, tabsFor, effectiveSettings, isUnknown, KIND_LABELS, bankName, SUBTITLE, TITLES, SUBS, CHECKS, YES_NO, INSURE_PLANS, HOME_COVER, NAV_NAME, TX_SHOWN, LEVERS_HEADING, NOT_ADVICE, TOP_LEVERS, MILES_USE, decimalComma, plainWords, plainReward, ASSUMED_WHY, noteText };
