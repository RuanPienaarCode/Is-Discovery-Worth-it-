'use strict';
/* The Latest tab's words and groups (src/offers.js buildLatest gives the
   items). The tab itself is drawn by src/ui/Latest.jsx (React); this module
   keeps what is pure, so node code reaches it without a DOM. Words state
   facts about the offer and the household; they never tell anyone to take
   up, keep or leave a product (tests/no-advice.test.cjs). CSS:
   src/css/offers.css. */

const AREA = { bank: 'Bank', vitality: 'Vitality', health: 'Health', insure: 'Insure', travel: 'Travel', gap: 'Gap cover', life: 'Life', other: 'Discovery' };
const VERDICT = { yes: 'Can use it', check: 'Not sure', no: 'Not on this' };
const GROUPS = [
  { id: 'on', title: 'On now', icon: 'clock' },
  { id: 'soon', title: 'Coming up', icon: 'calendar' },
  { id: 'always', title: 'Always on', icon: 'repeat' },
];
const FOLDED = [
  { id: 'notForUs', title: 'Not for us', icon: 'circle-slash' },
  { id: 'put', title: 'Used or hidden', icon: 'archive' },
  { id: 'ended', title: 'Ended', icon: 'history' },
];

const ENDED_SHOWN = 12;
/* which cards and folded groups are open: kept across re-renders and tab
   switches (src/ui/Latest.jsx reads and writes it) */
const OPEN = new Set();

/* only a web address opens; anything else is shown as text */
const webUrl = u => (/^https?:\/\/[^\s]+$/i.test(u || '') ? u : '');

/* why a person can or cannot use an offer, in a few words */
function whyOf(w) {
  if (w.missing.length) return 'Needs ' + w.missing.join(', ');
  if (w.unknown.length) return 'Not known here: ' + w.unknown.join(', ');
  return VERDICT[w.verdict];
}

module.exports = { AREA, VERDICT, GROUPS, FOLDED, ENDED_SHOWN, OPEN, webUrl, whyOf };
