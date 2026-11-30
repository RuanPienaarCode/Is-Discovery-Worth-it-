'use strict';
/* Discovery Bank's fees and Vitality Money spend bands change on 1 Jan 2027,
   the same way medical-aid prices do (compare.js priceAt reading y2027):
   the 2026 figures before that day, the 2027 ones from it.

     bankFeesAt(product, when) / suiteAt(suite, when)   a row at a date
     bankProductOf(settings, { when })                  the person's row at a date
     rate(settings, key, status, { spend, when })       ccFee and band rates at a date
     bandTable(suite, band, when)                       the spend bands at a date

   `when` is a Date, 'YYYY-MM' or 'YYYY-MM-DD'. No date (or one that cannot
   be read) = the 2026 figures, as compare.js does. The 2027 figures are the
   published ones: the Discovery Bank fees guides "Effective from 1 January
   2027" (reference codes dated 28 Oct 2026) and the 2027 appendix of each
   collection's rewards guide (reissued 25-26 Nov 2026). */
const assert = require('node:assert');
const rates = require('../src/rates');
const { rate, SUITES, SUITE_TABLES, BANK_PRODUCTS, bankProductOf, bankFeesAt, suiteAt, bandTable, BANDS, BANDS_2027 } = rates;
const { PERIODS, MARKET, marketAge, priceValidFor } = require('../src/market');
const { detectBanking } = require('../src/detect');
const { buildStatement } = require('../src/model');
const { manualFiles, publishedFees } = require('../src/manual');
const { DEFAULT_SETTINGS } = require('../src/constants');

const DEC_2026 = ['2026-09-01', '2026-11', '2026-12', '2026-12-31', new Date(2026, 11, 31)];
const JAN_2027 = ['2027-01', '2027-01-01', new Date(2027, 0, 1), '2027-06-15', '2027-12-31', '2028-03'];
const NO_DATE = [undefined, null, '', 'garbage', NaN, {}];

/* ── the published 2027 fees: account, Vitality Money, credit facility, total ── */
const FEES_2027 = {
  'Gold.suite': [125, 75, 69, 269], 'Platinum.suite': [200, 95, 69, 364], 'Black.suite': [460, 125, 69, 654], 'Purple.suite': [570, 150, 69, 789],
  'Gold.card': [32.5, 37.5, 69, 139], 'Platinum.card': [70, 55, 69, 194], 'Black.card': [140, 85, 69, 294],
  'Gold.transaction': [130, 50, 0, 180], 'Platinum.transaction': [220, 70, 0, 290], 'Black.transaction': [315, 90, 0, 405],
  'Gold.transactionPayt': [15, 20, 0, 35], 'Platinum.transactionPayt': [40, 45, 0, 85], 'Black.transactionPayt': [85, 60, 0, 145],
};
const FEES_2026_TOTAL = { 'Gold.suite': 250, 'Platinum.suite': 340, 'Black.suite': 605, 'Purple.suite': 730, 'Gold.card': 125, 'Platinum.card': 180, 'Black.card': 275 };
const row = id => BANK_PRODUCTS.find(p => p.id === id);

// every product but the free savings account has 2027 fees on record
for (const p of BANK_PRODUCTS) {
  if (p.kind === 'savings') continue;
  assert.ok(FEES_2027[p.id], `${p.id}: the test knows its 2027 fees`);
  assert.ok(p.y2027, `${p.id}: carries a 2027 block`);
}
assert.strictEqual(BANK_PRODUCTS.filter(p => p.kind !== 'savings').length, Object.keys(FEES_2027).length, 'no 2027 row left out');

// ── bankFeesAt: the day decides ───────────────────────────────────────
for (const [id, [account, vm, credit, total]] of Object.entries(FEES_2027)) {
  const base = row(id);
  for (const when of DEC_2026.concat(NO_DATE)) {
    const p = bankFeesAt(base, when);
    assert.strictEqual(p.accountFee, base.accountFee, `${id} at ${String(when)}: 2026 account fee`);
    assert.strictEqual(p.total, base.total, `${id} at ${String(when)}: 2026 total`);
    assert.ok(!p.feeYear, `${id}: no fee year before 2027`);
  }
  for (const when of JAN_2027) {
    const p = bankFeesAt(base, when);
    assert.deepStrictEqual([p.accountFee, p.vitalityMoneyFee, p.creditFee, p.total], [account, vm, credit, total], `${id} at ${String(when)}: 2027 fees`);
    assert.strictEqual(p.total, p.accountFee + p.vitalityMoneyFee + p.creditFee, `${id}: total adds up`);
    assert.strictEqual(p.feeYear, 2027);
    assert.strictEqual(p.effective, PERIODS.bankFees2027, `${id}: says which period its fees are for`);
    assert.strictEqual(p.label, base.label, `${id}: same product`);
    assert.strictEqual(p.payt, base.payt);
    assert.deepStrictEqual(p.baseMiles, base.baseMiles, `${id}: Miles are not a fee`);
  }
}
for (const [id, t] of Object.entries(FEES_2026_TOTAL)) assert.strictEqual(row(id).total, t, `${id}: 2026 total is unchanged`);
// the free Ðiscovery Account stays free, and is returned as is
const savings = BANK_PRODUCTS.find(p => p.kind === 'savings');
assert.strictEqual(bankFeesAt(savings, '2027-03'), savings);
assert.strictEqual(bankFeesAt(savings, '2027-03').total, 0);
// a date never changes the row it was read from
bankFeesAt(row('Black.suite'), '2027-01');
assert.strictEqual(row('Black.suite').total, 605, 'the 2026 row is untouched');
assert.strictEqual(bankFeesAt(null, '2027-01'), null);

// Purple's annual card fee: R4 250 before, R4 500 from 1 Jan 2027, the same R1 million waiver
assert.strictEqual(bankFeesAt(row('Purple.suite'), '2026-12').annualFee, 4250);
assert.strictEqual(bankFeesAt(row('Purple.suite'), '2027-01').annualFee, 4500);
assert.strictEqual(bankFeesAt(row('Purple.suite'), '2027-01').annualFeeWaiver, row('Purple.suite').annualFeeWaiver);
assert.ok(/R1 million/.test(bankFeesAt(row('Purple.suite'), '2027-01').annualFeeWaiver));
assert.strictEqual(bankFeesAt(row('Gold.suite'), '2027-01').annualFee, undefined, 'only Purple has an annual fee');

// ── bankProductOf: the person's own row at a date ─────────────────────
const black = { suite: 'Black', bankKind: 'suite' };
assert.strictEqual(bankProductOf(black).total, 605, 'no date: 2026');
assert.strictEqual(bankProductOf(black, {}).total, 605);
assert.strictEqual(bankProductOf(black, { when: '2026-12' }).total, 605, 'December 2026: 2026 fees');
assert.strictEqual(bankProductOf(black, { when: '2026-12-31' }).total, 605);
assert.strictEqual(bankProductOf(black, { when: '2027-01' }).total, 654, 'January 2027: 2027 fees');
assert.strictEqual(bankProductOf(black, { when: '2027-01' }).accountFee, 460);
assert.strictEqual(bankProductOf(black, { when: new Date(2027, 0, 1) }).total, 654, 'takes a Date');
assert.strictEqual(bankProductOf(black, '2027-01').total, 654, 'a date as the second argument is read as the date');
assert.strictEqual(bankProductOf(black, '2026-12').total, 605);
// the kind and the fee option still pick the row, and the date its fees
const pick = (s, when) => bankProductOf(s, { when }).total;
assert.strictEqual(pick({ suite: 'Gold', bankKind: 'card' }, '2026-12'), 125);
assert.strictEqual(pick({ suite: 'Gold', bankKind: 'card' }, '2027-01'), 139);
assert.strictEqual(pick({ suite: 'Platinum', bankKind: 'transaction' }, '2026-12'), 270);
assert.strictEqual(pick({ suite: 'Platinum', bankKind: 'transaction' }, '2027-01'), 290);
assert.strictEqual(pick({ suite: 'Black', bankKind: 'transaction', bankFees: 'payt' }, '2026-12'), 135);
assert.strictEqual(pick({ suite: 'Black', bankKind: 'transaction', bankFees: 'payt' }, '2027-01'), 145);
assert.strictEqual(pick({ suite: 'Purple' }, '2027-01'), 789);
assert.strictEqual(pick({ bankKind: 'savings' }, '2027-01'), 0);
// ctx.when beats nothing else: settings and ctx still combine as before
assert.strictEqual(bankProductOf({ suite: 'Black' }, { when: '2027-01', suite: 'Gold', bankKind: 'card' }).total, 139);

// ── SUITES: the same figures, per Suite ───────────────────────────────
for (const s of SUITES) {
  const [account, vm, credit, total] = FEES_2027[`${s.id}.suite`];
  assert.strictEqual(suiteAt(s, '2026-12'), s, `${s.id}: 2026 is the entry itself`);
  assert.strictEqual(s.fee, FEES_2026_TOTAL[`${s.id}.suite`], `${s.id}: base fee is 2026's`);
  const n = suiteAt(s, '2027-01');
  assert.deepStrictEqual(n.feeParts, { account, vitalityMoney: vm, credit }, `${s.id} 2027 fee parts`);
  assert.strictEqual(n.fee, total, `${s.id} 2027 fee`);
  assert.strictEqual(n.fee, n.feeParts.account + n.feeParts.vitalityMoney + n.feeParts.credit);
  assert.strictEqual(n.id, s.id);
  assert.strictEqual(n.label, s.label);
  assert.strictEqual(n.feeYear, 2027);
  assert.strictEqual(n.annualFee, s.id === 'Purple' ? 4500 : undefined, `${s.id} annual fee`);
  assert.strictEqual(n.baseMiles, s.baseMiles);
  // one source of truth: the Suite and its product row never disagree
  const p = bankFeesAt(row(`${s.id}.suite`), '2027-01');
  assert.strictEqual(n.fee, p.total, `${s.id}: Suite and product agree`);
  if (s.creditCard) {
    const [ca, cv, cc, ct] = FEES_2027[`${s.id}.card`];
    assert.deepStrictEqual(n.creditCard.feeParts, { account: ca, vitalityMoney: cv, credit: cc }, `${s.id} Credit Card Account parts`);
    assert.strictEqual(n.creditCard.fee, ct);
    assert.strictEqual(n.creditCard.label, s.creditCard.label);
    assert.strictEqual(s.creditCard.fee, FEES_2026_TOTAL[`${s.id}.card`], `${s.id}: base card fee is 2026's`);
  } else assert.strictEqual(n.creditCard, null, `${s.id} has no Credit Card Account`);
}
assert.strictEqual(suiteAt(null, '2027-01'), null);

// ── ccFee (the Credit Card Account on its own) follows the date ───────
const cc = (suite, when, extra) => rate(Object.assign({ rates: {}, suite }, extra), 'ccFee', {}, { when });
for (const [suite, was, now] of [['Gold', 125, 139], ['Platinum', 180, 194], ['Black', 275, 294]]) {
  assert.strictEqual(cc(suite), was, `${suite} ccFee, no date`);
  assert.strictEqual(cc(suite, '2026-12'), was, `${suite} ccFee, Dec 2026`);
  assert.strictEqual(cc(suite, '2027-01'), now, `${suite} ccFee, Jan 2027`);
  assert.strictEqual(cc(suite, '2027-01'), suiteAt(SUITES.find(x => x.id === suite), '2027-01').creditCard.fee, `${suite}: the rate is the card's fee`);
}
assert.strictEqual(cc('Purple', '2026-12'), 0);
assert.strictEqual(cc('Purple', '2027-01'), 0, 'Purple has no Credit Card Account');
assert.strictEqual(rate({ rates: { ccFee: '99' }, suite: 'Gold' }, 'ccFee', {}, { when: '2027-01' }), 99, 'a typed figure still wins');
assert.strictEqual(rate({ rates: {}, suite: 'Gold' }, 'paytFee', {}, { when: '2027-01' }), 3.25, 'other rates do not move');

// ── the spend bands (lower bounds) ────────────────────────────────────
const B2027 = [3250, 5900, 9150, 12400, 15700, 19000, 24300, 29800];
const FLIGHT_2027 = B2027.concat([36000, 42250, 48500]);
const SHORT_2027 = B2027.slice(0, 5);
assert.deepStrictEqual(BANDS_2027, B2027);
assert.deepStrictEqual(BANDS, [3150, 5750, 8900, 12050, 15250, 18450, 23600, 29000], '2026 bands are unchanged');
const EXPECT_BANDS_2027 = {
  Black: { healthyFood: B2027, healthyCare: B2027, fuel: B2027, flightsLocal: FLIGHT_2027, ccFlightsLocal: FLIGHT_2027 },
  Platinum: { healthyFood: B2027, healthyCare: B2027, fuel: SHORT_2027, flightsLocal: B2027, ccFlightsLocal: B2027 },
  Gold: { healthyFood: SHORT_2027, healthyCare: SHORT_2027, fuel: SHORT_2027, flightsLocal: SHORT_2027, ccFlightsLocal: SHORT_2027 },
  Purple: { healthyFood: [3250, 24300, 29800, 36000, 42250, 48500], healthyCare: [3250, 24300, 29800], fuel: [3250, 24300, 29800], flightsLocal: [3250, 24300, 29800, 36000, 42250, 48500] },
};
/* The one table whose percentages moved: Platinum fuel's top band (R15 700 or
   more) pays Blue 3% and Bronze 4% in the 2027 appendix, where R15 250 or more
   paid 4% and 5% in 2026. Every other table keeps its percentages. */
const CHANGED_2027 = { 'Platinum.fuel': { Blue: [3, 3, 3, 3, 3], Bronze: [3, 3, 3.5, 4, 4] } };
assert.deepStrictEqual(SUITE_TABLES.Platinum.fuel.Blue, [3, 3, 3, 3, 4], '2026 Platinum fuel Blue');
assert.deepStrictEqual(SUITE_TABLES.Platinum.fuel.Bronze, [3, 3, 3.5, 4, 5], '2026 Platinum fuel Bronze');
for (const [suite, tables] of Object.entries(EXPECT_BANDS_2027)) {
  for (const [band, want] of Object.entries(tables)) {
    const t26 = bandTable(suite, band, '2026-12'), t27 = bandTable(suite, band, '2027-01');
    assert.deepStrictEqual(t27.bands, want, `${suite}.${band}: 2027 bands`);
    assert.strictEqual(t27.bands.length, t26.bands.length, `${suite}.${band}: the same number of bands, so the same percentages`);
    assert.strictEqual(bandTable(suite, band), t26, `${suite}.${band}: no date is 2026`);
    assert.strictEqual(bandTable(suite, band, '2026-12'), SUITE_TABLES[suite][band], `${suite}.${band}: 2026 is the table itself`);
    for (const st of ['Blue', 'Bronze', 'Silver', 'Gold', 'Diamond']) {
      const moved = (CHANGED_2027[`${suite}.${band}`] || {})[st];
      assert.deepStrictEqual(t27[st], moved || t26[st], `${suite}.${band}.${st}: ${moved ? 'the 2027 appendix figures' : 'percentages are unchanged'}`);
    }
    for (let i = 1; i < t27.bands.length; i++) assert.ok(t27.bands[i] > t27.bands[i - 1], `${suite}.${band}: bands rise`);
  }
}
assert.strictEqual(bandTable('Purple', 'ccFlightsLocal', '2027-01'), null, 'Purple has no Credit Card Account');
assert.deepStrictEqual(SUITE_TABLES.Black.healthyFood.bands, BANDS, 'the table itself is not changed by reading 2027');

// rate(): the month decides which bands pick the percentage
const band = (suite, key, money, spend, when) => rate({ rates: {}, suite }, key, { money }, { spend, when });
// Black fuel, Diamond: R3 200 earns 5% on the 2026 bands (from R3 150) and nothing on the 2027 ones (from R3 250)
assert.strictEqual(band('Black', 'fuelMoneyPct', 'Diamond', 3200, '2026-12'), 5, 'Dec 2026: R3 200 is in the first band');
assert.strictEqual(band('Black', 'fuelMoneyPct', 'Diamond', 3200, '2027-01'), 0, 'Jan 2027: R3 200 is under the first band');
assert.strictEqual(band('Black', 'fuelMoneyPct', 'Diamond', 3200), 5, 'no date: 2026');
assert.strictEqual(band('Black', 'fuelMoneyPct', 'Diamond', 3250, '2027-01'), 5);
assert.strictEqual(band('Black', 'fuelMoneyPct', 'Diamond', 3249, '2027-01'), 0);
// Gold HealthyFood, Diamond: R15 500 is the top band in 2026 (R15 250) but the one below in 2027 (R15 700)
assert.strictEqual(band('Gold', 'healthyFoodMoneyPct', 'Diamond', 15500, '2026-12'), 15);
assert.strictEqual(band('Gold', 'healthyFoodMoneyPct', 'Diamond', 15500, '2027-01'), 12.5);
assert.strictEqual(band('Gold', 'healthyFoodMoneyPct', 'Diamond', 15700, '2027-01'), 15);
// Purple HealthyFood, Blue: R23 700 reached the R23 600 band in 2026, not the R24 300 one in 2027
assert.strictEqual(band('Purple', 'healthyFoodMoneyPct', 'Blue', 23700, '2026-12'), 8);
assert.strictEqual(band('Purple', 'healthyFoodMoneyPct', 'Blue', 23700, '2027-01'), 7);
assert.strictEqual(band('Purple', 'healthyFoodMoneyPct', 'Blue', 24300, '2027-01'), 8);
// Black local flights (a 12-month average), Diamond: R41 500 is the R41 000 band in 2026, the R36 000 one in 2027
assert.strictEqual(band('Black', 'travelMoneyPct', 'Diamond', 41500, '2026-12'), 45);
assert.strictEqual(band('Black', 'travelMoneyPct', 'Diamond', 41500, '2027-01'), 40);
assert.strictEqual(band('Black', 'travelMoneyPct', 'Diamond', 48500, '2027-01'), 50);
// the Credit Card Account's flights and a Platinum fuel table
assert.strictEqual(band('Black', 'ccTravelMoneyPct', 'Silver', 36000, '2027-01'), 16.5);
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Gold', 15500, '2027-01'), 6, 'Platinum fuel: R15 500 is under the R15 700 band');
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Gold', 15500, '2026-12'), 7.5);
// Platinum fuel's top band pays less at Blue and Bronze from 1 Jan 2027, and the same at Silver and above
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Blue', 16000, '2026-12'), 4);
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Blue', 16000, '2027-01'), 3);
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Bronze', 16000, '2026-12'), 5);
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Bronze', 16000, '2027-01'), 4);
for (const st of ['Silver', 'Gold', 'Diamond']) assert.strictEqual(band('Platinum', 'fuelMoneyPct', st, 16000, '2026-12'), band('Platinum', 'fuelMoneyPct', st, 16000, '2027-01'), `Platinum fuel ${st}: same`);
assert.strictEqual(band('Platinum', 'fuelMoneyPct', 'Bronze', 16000), 5, 'no date: 2026');
assert.strictEqual(SUITE_TABLES.Platinum.fuel.Bronze[4], 5, 'reading 2027 does not change the table');
// a card on its own reads its own band table at the date too
assert.strictEqual(rate({ rates: {}, suite: 'Gold', bankKind: 'card' }, 'healthyFoodMoneyPct', { money: 'Diamond' }, { spend: 3200, when: '2027-01' }), 0);
assert.strictEqual(rate({ rates: {}, suite: 'Gold', bankKind: 'card' }, 'healthyFoodMoneyPct', { money: 'Diamond' }, { spend: 3200, when: '2026-12' }), 7.5);
// figures that are not bands are the same either year
for (const key of ['milesRandPerMile', 'milesThreshold', 'milesAboveThreshold', 'savingsBoostPct']) {
  assert.strictEqual(band('Black', key, 'Gold', 10000, '2026-12'), band('Black', key, 'Gold', 10000, '2027-01'), key);
}

// ── detect: the fees on the statements are matched against BOTH years ─
const rowOf = (date, description, amount, account) => ({ date, description, category: '', amount, excluded: false, note: '', split: '', account });
const acct = (type) => ({ institution: 'Discovery Bank', type });
const both = { Cheque: acct('checking'), Card: acct('credit_card') };
const feeRows = (ym, account, vm, credit) => [
  rowOf(ym + '-25', 'MONTHLY ACCOUNT FEE', -account, 'Cheque'),
  rowOf(ym + '-25', 'FACILITY FEE', -credit, 'Card'),
  rowOf(ym + '-25', 'VITALITY MONEY PREMIUM', -vm, 'Cheque'),
];
const bank = (accounts, rows) => detectBanking({ accounts, categories: {}, rows });
// a 2027 Black Suite fee of R654 is a Black Suite, read as the 2027 fee
const b27 = bank(both, feeRows('2027-01', 460, 125, 69));
assert.strictEqual(b27.tier, 'Black', b27.why);
assert.strictEqual(b27.feeSeen, 654);
assert.strictEqual(b27.feeYear, 2027, 'matched against the 2027 fees');
assert.strictEqual(b27.vitalityMoney, true);
assert.ok(/R\s?654/.test(b27.why) && /Black Suite/.test(b27.why), b27.why);
// every Suite's 2027 total names its Suite
for (const id of ['Gold', 'Platinum', 'Black', 'Purple']) {
  const [a, v, c, total] = FEES_2027[`${id}.suite`];
  const b = bank(both, feeRows('2027-02', a, v, c));
  assert.strictEqual(b.tier, id, `${id} 2027: ${b.why}`);
  assert.strictEqual(b.feeSeen, total);
  assert.strictEqual(b.feeYear, 2027, `${id}: 2027 fees`);
  // and the same Suite's 2026 total, still read as 2026's
  const old = suiteAt(SUITES.find(x => x.id === id), null);
  const b26 = bank(both, feeRows('2026-10', old.feeParts.account, old.feeParts.vitalityMoney, old.feeParts.credit));
  assert.strictEqual(b26.tier, id);
  assert.strictEqual(b26.feeYear, 2026, `${id}: 2026 fees`);
}
// both years are recognised whatever the month: a 2027 fee on a December 2026 statement, a 2026 fee in 2027
assert.strictEqual(bank(both, feeRows('2026-12', 460, 125, 69)).tier, 'Black');
assert.strictEqual(bank(both, feeRows('2026-12', 460, 125, 69)).feeYear, 2027);
assert.strictEqual(bank(both, feeRows('2027-01', 435, 101, 69)).tier, 'Black');
assert.strictEqual(bank(both, feeRows('2027-01', 435, 101, 69)).feeYear, 2026);
// the whole fee with Vitality Money inside it, in 2027
const inside = bank(both, [rowOf('2027-01-25', 'MONTHLY ACCOUNT FEE', -585, 'Cheque'), rowOf('2027-01-25', 'FACILITY FEE', -69, 'Card')]);
assert.strictEqual(inside.tier, 'Black', inside.why);
assert.strictEqual(inside.vitalityMoney, true, inside.why);
// a credit card on its own: the Credit Card Account's 2027 fees
const cardOnly = bank({ Card: acct('credit_card') }, [rowOf('2027-01-25', 'MONTHLY ACCOUNT FEE', -140, 'Card'), rowOf('2027-01-25', 'VITALITY MONEY PREMIUM', -85, 'Card'), rowOf('2027-01-25', 'FACILITY FEE', -69, 'Card')]);
assert.strictEqual(cardOnly.kind, 'card');
assert.strictEqual(cardOnly.tier, 'Black');
assert.strictEqual(cardOnly.feeSeen, 294);
assert.strictEqual(cardOnly.feeYear, 2027);
const goldCard = bank({ Card: acct('credit_card') }, [rowOf('2027-01-25', 'MONTHLY ACCOUNT FEE', -32.5, 'Card'), rowOf('2027-01-25', 'VITALITY MONEY PREMIUM', -37.5, 'Card'), rowOf('2027-01-25', 'FACILITY FEE', -69, 'Card')]);
assert.strictEqual(goldCard.tier, 'Gold', goldCard.why);
assert.strictEqual(goldCard.feeYear, 2027);
// a fee that fits neither year is still left alone
assert.strictEqual(bank(both, [rowOf('2027-01-25', 'MONTHLY ACCOUNT FEE', -3000, 'Cheque')]).tier, null);
assert.strictEqual(bank(both, [rowOf('2027-01-25', 'MONTHLY ACCOUNT FEE', -3000, 'Cheque')]).feeYear, null);

// ── market: the 1 Jan 2027 change is already in the tables ────────────
assert.strictEqual(PERIODS.bankFees.next, 'bankFees2027');
assert.strictEqual(PERIODS.bankFees.from, '2026-09-01');
assert.strictEqual(PERIODS.bankFees.to, '2026-12-31');
assert.strictEqual(PERIODS.bankFees.changes, '2027-01-01');
assert.deepStrictEqual([PERIODS.bankFees2027.from, PERIODS.bankFees2027.to, PERIODS.bankFees2027.changes], ['2027-01-01', null, null]);
assert.ok(PERIODS.bankFees2027.label && /2027/.test(PERIODS.bankFees2027.label));
assert.strictEqual(PERIODS.rewards.next, 'rewards2027', 'the 2027 bands follow the same way');
assert.deepStrictEqual([PERIODS.rewards2027.from, PERIODS.rewards2027.to, PERIODS.rewards2027.changes], ['2027-01-01', null, null]);
assert.strictEqual(priceValidFor('bankFees', '2026-12'), true);
assert.strictEqual(priceValidFor('bankFees', '2027-01'), true, '2027 fees are good for 2027');
assert.strictEqual(priceValidFor('bankFees', '2026-08'), false, 'before the 2026 fees guide');
assert.strictEqual(priceValidFor('rewards', '2027-01'), true);
{
  /* only the bank's periods: the market is not stale on 1 Jan 2027 */
  const bankOnly = periods => ({ asOf: '2026-11-29', reviewBy: '2027-05-29', periods });
  const mine = { bankFees: PERIODS.bankFees, bankFees2027: PERIODS.bankFees2027, rewards: PERIODS.rewards, rewards2027: PERIODS.rewards2027 };
  for (const day of ['2026-12-31', '2027-01-01', '2027-02-01', '2027-05-29']) {
    assert.strictEqual(marketAge(day, bankOnly(mine)).stale, false, `not stale on ${day} because of bank fees`);
  }
  assert.strictEqual(marketAge('2027-05-30', bankOnly(mine)).stale, true, 'reviewBy still ends it');
  /* negative control: with no `next` the same change WOULD make it stale, and say it is the bank */
  const noNext = { bankFees: Object.assign({}, PERIODS.bankFees, { next: undefined }), bankFees2027: PERIODS.bankFees2027 };
  const stale = marketAge('2027-01-01', bankOnly(noNext));
  assert.strictEqual(stale.stale, true, 'the change is only harmless because the new fees are in');
  assert.ok(/Discovery Bank fees change on 1 Jan 2027/.test(stale.staleWhy), stale.staleWhy);
  /* and the shipped data never blames the bank for going stale on 1 Jan 2027 */
  assert.ok(!/Bank/.test(marketAge('2027-01-01').staleWhy), marketAge('2027-01-01').staleWhy);
  assert.strictEqual(marketAge('2027-01-01', { asOf: MARKET.asOf, reviewBy: '2027-05-03', periods: mine }).stale, false);
}

// ── typed months: the fee of the month it is for ──────────────────────
{
  const files = (extra, now) => manualFiles(Object.assign(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), {
    products: { bank: true, health: false, gap: false, insure: false, life: false }, bankKind: 'suite', suite: 'Black', manual: { feesHow: 'published' },
  }, extra), now);
  const feeOf = (fs, re) => {
    const out = {};
    for (const [path, text] of Object.entries(fs)) {
      const ym = (/(\d{4}-\d\d)\.md$/.exec(path) || [])[1];
      for (const line of text.split('\n')) if (re.test(line) && ym) out[ym] = Number(line.split('|')[4]);
    }
    return out;
  };
  const acc = feeOf(files({}, new Date(2027, 5, 15)), /Monthly Account fee/);
  assert.strictEqual(Object.keys(acc).length, 12);
  assert.strictEqual(acc['2026-12'], -435, 'December 2026: the 2026 account fee');
  assert.strictEqual(acc['2027-01'], -460, 'January 2027: the 2027 account fee');
  assert.strictEqual(acc['2026-06'], -435);
  assert.strictEqual(acc['2027-05'], -460);
  const vm = feeOf(files({}, new Date(2027, 5, 15)), /Vitality Money Premium/);
  assert.strictEqual(vm['2026-12'], -101);
  assert.strictEqual(vm['2027-01'], -125);
  // a twelve-month window that ends in 2026 is all 2026
  const old = feeOf(files({}, new Date(2026, 11, 20)), /Monthly Account fee/);
  assert.ok(Object.values(old).every(v => v === -435), 'all 2026');
  // Purple's annual card fee is the one of the month it lands in (the first of the twelve)
  const annual = (now) => Object.values(feeOf(files({ suite: 'Purple' }, now), /Annual card fee/));
  assert.deepStrictEqual(annual(new Date(2027, 5, 15)), [-4250], 'first month in 2026: R4 250');
  assert.deepStrictEqual(annual(new Date(2028, 1, 10)), [-4500], 'first month in 2027: R4 500');
  // publishedFees takes the date too (what the questions screen shows)
  assert.strictEqual(publishedFees({ suite: 'Black', bankKind: 'suite' }).total, 605, 'no date: 2026');
  assert.strictEqual(publishedFees({ suite: 'Black', bankKind: 'suite' }, '2026-12').total, 605);
  assert.strictEqual(publishedFees({ suite: 'Black', bankKind: 'suite' }, '2027-01').total, 654);
  assert.strictEqual(publishedFees({ suite: 'Purple', bankKind: 'suite' }, '2027-01').annual, 4500);
  assert.strictEqual(publishedFees({ suite: 'Black', bankKind: 'suite', vitality: { money: false } }, '2027-01').total, 529, 'without Vitality Money');
}

// ── the model: the window's own months and end date ───────────────────
{
  const fig = perMonth => ({ total: Object.values(perMonth).reduce((a, b) => a + b, 0), count: 1, perMonth });
  const window = months => ({
    from: months[0], to: months[months.length - 1], months, rowsSeen: 20,
    figures: {
      'fee.account': fig(Object.fromEntries(months.map(ym => [ym, 400]))),
      'spend.card': fig(Object.fromEntries(months.map(ym => [ym, 3200]))),
      'fuel.bp': fig(Object.fromEntries(months.map(ym => [ym, 1000]))),
    },
  });
  const settings = { suite: 'Black', bankKind: 'suite', status: { money: 'Diamond', health: 'Blue', drive: 'Blue' }, rates: {}, actualMiles: {}, compareWith: 'gotyme' };
  const opts = { products: { bank: true, health: false, gap: false, insure: false, life: false }, vitality: { money: true, health: false, drive: false } };
  const line = (st, key) => st.lines.find(l => l.key === key);
  const run = months => buildStatement(window(months), JSON.parse(JSON.stringify(settings)), null, opts);
  // R3 200 of card spend a month: the 2026 bands pay 5% of the fuel, the 2027 bands nothing
  const in2026 = run(['2026-11', '2026-12']);
  const mixed = run(['2026-12', '2027-01']);
  const in2027 = run(['2027-01', '2027-02']);
  const fuel = st => line(st, 'fuel.money').annual;
  assert.ok(fuel(in2026) > 0, 'two 2026 months earn the bank\'s fuel extra');
  assert.ok(Math.abs(fuel(mixed) - fuel(in2026) / 2) < 1e-9, 'December 2026 earns it, January 2027 does not');
  assert.strictEqual(fuel(in2027), 0, 'two 2027 months: R3 200 is under the first band');
  // the published fee named in the detail is the one of the window's last month
  assert.ok(/published account fee is R\s?435 a month/.test(line(in2026, 'fee.account').detail), line(in2026, 'fee.account').detail);
  assert.ok(/published account fee is R\s?460 a month/.test(line(in2027, 'fee.account').detail), line(in2027, 'fee.account').detail);
  assert.ok(/published account fee is R\s?460 a month/.test(line(mixed, 'fee.account').detail), 'a window that ends in 2027 names the 2027 fee');
}

// ── the page: every place that shows a published fee or rate passes today ──
{
  const fs = require('node:fs');
  const path = require('node:path');
  const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  const page = src('bottom-line.js');
  const inputs = src('ui/Inputs.jsx');
  assert.ok(/publishedFees\(s, dc\.now\(\)\)/.test(inputs), 'Inputs: the published fee is today\'s');
  assert.ok(/\}, key, s\.status, \{ when: now\(\) \}\)/.test(page), 'Inputs: the published rate is today\'s');
  assert.ok(/onLeave: \(\) => plugin\.setManual\(false\),\s*now,/.test(page), 'the typed-numbers form is given the page clock');
  assert.ok(!/publishedFees\(draft\(\)\)/.test(src('manual-form.js')), 'the form never reads a fee without a date');
}

console.log('bank-fees-2027 OK');
