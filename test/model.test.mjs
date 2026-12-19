import test from 'node:test';
import assert from 'node:assert/strict';
import { project, projectWith, inflateTo } from '../js/model.js';
import { DEFAULT_PROFILE, DEFAULT_ASSUMPTIONS } from '../js/defaults.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} !~ ${b}`);
const zeroAsm = { inflation: 0, healthInflation: 0, educationInflation: 0, preReturn: 0, postReturn: 0, withdrawalRate: 4, savingsStepUp: 0 };
const mk = (profile = {}, assumptions = {}, events = []) => ({
  profile: { age: 28, retireAge: 30, lifeExpectancy: 32, monthlyExpense: 10000, currentSavings: 100000, monthlySaving: 5000,
    retirementExpenseRatio: 1, retirementIncomeMonthly: 0, ...profile },
  assumptions: { ...zeroAsm, ...assumptions }, events, ui: {} });

// HAND CASE A (0% inflation, 0% returns): ages 28..31, retire at 30.
//  contributions 60k in each of t=0,1 -> projected = 100k+120k = 220k
//  retired t=2,3 draw 120k each -> needed = 240k, gap = 20k
//  required monthly = (240k-100k)/24 = 5833.33
//  earliest: R=1: 160k vs 360k no; R=2: 220k vs 240k no; R=3: 280k vs 120k yes -> age 31
test('hand case A: simple arithmetic', () => {
  const { rows, summary: s } = project(mk());
  assert.equal(rows.length, 4);
  near(s.corpusProjected, 220000); near(s.corpusNeeded, 240000); near(s.gap, 20000);
  assert.equal(s.onTrack, false);
  near(s.requiredMonthlySaving, 140000 / 24);
  assert.equal(s.earliestRetireAge, 31);
  assert.equal(s.depletionAge, 31); // 220k-120k=100k at t=3 start; draw 120k > 100k
  assert.equal(s.yearsFunded, 1);
  near(s.withdrawalRuleCorpus, 120000 / 0.04);
  assert.equal(rows[0].phase, 'saving'); assert.equal(rows[2].phase, 'retired');
});

// HAND CASE B: pre=post=10%, no inflation, savings 100k, no contribution, age28 retire29 life31.
//  projected = 110k; retired t=1,2 draw 12k -> needed = 12k + 12k/1.1 = 22909.09
test('hand case B: returns and discounting', () => {
  const { summary: s, rows } = project(mk({ retireAge: 29, lifeExpectancy: 31, monthlySaving: 0, monthlyExpense: 1000 }, { preReturn: 10, postReturn: 10 }));
  near(s.corpusProjected, 110000); near(s.corpusNeeded, 12000 + 12000 / 1.1);
  assert.equal(s.onTrack, true);
  // rows consistent: last end balance = (110000-12000)*1.1 - 12000)*1.1
  near(rows[2].endBalance, ((110000 - 12000) * 1.1 - 12000) * 1.1);
});

// HAND CASE C: inflation 10%, retired immediately, post 0: draws 120k, 132k -> 252k
test('hand case C: inflation on living cost', () => {
  const { summary: s, rows } = project(mk({ age: 30, retireAge: 30, lifeExpectancy: 32, currentSavings: 0 }, { inflation: 10 }));
  near(s.corpusNeeded, 252000);
  near(rows[1].livingExpense, 132000);
  near(rows[1].realExpense, 120000);
  assert.equal(rows[0].contribution, 0);
});

test('inflateTo', () => {
  near(inflateTo(100, 2, 10), 121); assert.equal(inflateTo(100, 0, 10), 100); assert.equal(inflateTo(NaN, 1, 1), 0);
});

test('events inflate by class; EMI does not', () => {
  const ev = [
    { id: 'a', age: 30, oneTime: 100000, monthlyDelta: 0, years: 0, inflationClass: 'general', enabled: true },
    { id: 'b', age: 28, oneTime: 100000, monthlyDelta: 0, years: 0, inflationClass: 'health', enabled: true },
    { id: 'emi', age: 28, oneTime: 0, monthlyDelta: 10000, years: 2, inflates: false, inflationClass: 'general', enabled: true },
    { id: 'off', age: 28, oneTime: 999999, monthlyDelta: 0, years: 0, enabled: false },
    { id: 'rent', age: 29, oneTime: 0, monthlyDelta: 1000, years: 2, inflationClass: 'general', enabled: true },
  ];
  const { rows } = project(mk({ age: 28, retireAge: 40, lifeExpectancy: 45 }, { inflation: 10, healthInflation: 20 }, ev));
  near(rows[2].eventOneTime, 121000);            // general 10%, 2 years
  near(rows[0].eventOneTime, 100000);            // health at t=0
  near(rows[0].eventRecurring, 120000); near(rows[1].eventRecurring, 120000 + 12000 * 1.1); near(rows[2].eventRecurring, 12000 * 1.21);
  assert.equal(rows[3].eventRecurring, 0);
  assert.ok(rows[0].activeEventIds.includes('emi') && !rows.some(r => r.activeEventIds.includes('off')));
  near(rows[0].totalExpense, rows[0].livingExpense + rows[0].eventOneTime + rows[0].eventRecurring);
});

test('years:null runs to life expectancy; events in retirement are funded by corpus', () => {
  const base = project(mk({ age: 28, retireAge: 30, lifeExpectancy: 34 }));
  const ev = [{ id: 'x', age: 31, oneTime: 50000, monthlyDelta: 1000, years: null, enabled: true }];
  const w = project(mk({ age: 28, retireAge: 30, lifeExpectancy: 34 }, {}, ev));
  // recurring at t=3,4,5 : 12k each + 50k one-time
  near(w.summary.corpusNeeded - base.summary.corpusNeeded, 50000 + 36000);
  assert.equal(w.rows[5].eventRecurring, 12000);
});

test('pauseSavingsYears reduces corpusProjected', () => {
  const s0 = project(mk({ retireAge: 40, lifeExpectancy: 60 })).summary;
  const s1 = project(mk({ retireAge: 40, lifeExpectancy: 60 }, {}, [{ id: 'p', age: 30, oneTime: 0, monthlyDelta: 0, years: 0, pauseSavingsYears: 2, enabled: true }])).summary;
  near(s0.corpusProjected - s1.corpusProjected, 120000);
  const rows = project(mk({ retireAge: 40, lifeExpectancy: 60 }, {}, [{ id: 'p', age: 30, pauseSavingsYears: 2, enabled: true }])).rows;
  assert.equal(rows[2].contribution, 0); assert.equal(rows[3].contribution, 0); assert.ok(rows[4].contribution > 0);
});

test('requiredMonthlySaving fed back closes the gap (with step-up, returns, events)', () => {
  const st = { profile: { ...DEFAULT_PROFILE }, assumptions: { ...DEFAULT_ASSUMPTIONS }, ui: {},
    events: [{ id: 'h', age: 33, oneTime: 3000000, monthlyDelta: 40000, years: 20, inflates: false, enabled: true },
             { id: 's', age: 36, pauseSavingsYears: 1, enabled: true }] };
  const s = project(st).summary;
  assert.ok(s.gap > 0 && s.requiredMonthlySaving > 0);
  const fixed = projectWith(st, { monthlySaving: s.requiredMonthlySaving });
  assert.ok(Math.abs(fixed.summary.gap) < 1, `gap ${fixed.summary.gap}`);
  const slightlyMore = projectWith(st, { monthlySaving: s.requiredMonthlySaving * 1.001 }).summary;
  assert.equal(slightlyMore.onTrack, true); assert.equal(slightlyMore.depletionAge, null);
  // on-track plan returns 0 required
  assert.equal(projectWith(st, { monthlySaving: s.requiredMonthlySaving * 2 }).summary.requiredMonthlySaving, 0);
});

test('on track <=> rows never deplete; earliestRetireAge consistent', () => {
  const st = { profile: { ...DEFAULT_PROFILE, monthlySaving: 80000 }, assumptions: { ...DEFAULT_ASSUMPTIONS }, events: [], ui: {} };
  for (const retireAge of [35, 40, 45, 50, 55, 60, 70]) {
    const s = projectWith(st, { retireAge }).summary;
    assert.equal(s.onTrack, s.gap <= 1 && s.depletionAge === null);
    assert.equal(s.depletionAge === null, s.gap <= 1e-6 * s.corpusNeeded + 1e-6 || s.depletionAge === null);
    if (s.gap > 1) assert.notEqual(s.depletionAge, null);
    if (s.gap < -1) assert.equal(s.depletionAge, null);
  }
  const e = project(st).summary.earliestRetireAge;
  assert.ok(e !== null);
  assert.equal(projectWith(st, { retireAge: e }).summary.onTrack, true);
  if (e - 1 > st.profile.age) assert.equal(projectWith(st, { retireAge: e - 1 }).summary.onTrack, false);
});

test('default state is sane for India', () => {
  const st = { profile: { ...DEFAULT_PROFILE }, assumptions: { ...DEFAULT_ASSUMPTIONS }, events: [], ui: {} };
  const t0 = performance.now(); for (let i = 0; i < 200; i++) project(st); const ms = (performance.now() - t0) / 200;
  const { rows, summary: s } = project(st);
  console.log('DEFAULT', JSON.stringify({ ...s, ms: +ms.toFixed(3) }, null, 1));
  assert.equal(rows.length, 62);
  // 28yo, 60k/mo, 0.8 ratio, 6% inflation, retire 50: yr-1 expense ~Rs 20.8L nominal; 3.5% rule => ~Rs 5.9 Cr; PV-based need ~Rs 7 Cr (about Rs 1.9 Cr in today's money)
  assert.ok(s.corpusNeeded > 5e7 && s.corpusNeeded < 5e8, `needed ${s.corpusNeeded}`);
  assert.ok(s.withdrawalRuleCorpus > 3e7 && s.withdrawalRuleCorpus < 3e8);
  assert.ok(ms < 5, `slow: ${ms}ms`);
});

test('edge cases never throw or yield NaN', () => {
  const weird = [
    { retireAge: 20 }, { retireAge: 28 }, { retireAge: 95 }, { retireAge: 90 }, { age: 95 }, { age: 120, lifeExpectancy: 90 },
    { monthlySaving: 0, currentSavings: 0 }, { monthlyExpense: 1e15, currentSavings: 1e15 }, { monthlyExpense: -5, monthlySaving: -10 },
    { lifeExpectancy: 29 }, { age: NaN, retireAge: undefined, monthlyExpense: 'abc' }, { retirementExpenseRatio: -1 }, {},
  ];
  for (const p of weird) {
    for (const a of [{}, { withdrawalRate: 0, inflation: 1000, preReturn: -100, postReturn: 1e6, savingsStepUp: 99 }, { inflation: NaN }]) {
      const st = { profile: { ...DEFAULT_PROFILE, ...p }, assumptions: { ...DEFAULT_ASSUMPTIONS, ...a },
        events: [{ id: 'z', age: 1e9, oneTime: 1e30, years: 1e9 }, { id: 'y', age: -50, oneTime: -1, monthlyDelta: 1e20, years: null }, null, { age: 'x' }] };
      const out = project(st);
      assert.ok(Array.isArray(out.rows));
      const bad = JSON.stringify(out, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? '__BAD__' : v)).includes('__BAD__');
      assert.equal(bad, false, JSON.stringify(p) + JSON.stringify(a));
    }
  }
  assert.doesNotThrow(() => project(undefined)); assert.doesNotThrow(() => project({}));
  const w = project(mk({ retireAge: 95 })).summary.warnings; assert.ok(w.length > 0 && typeof w[0] === 'string');
});
