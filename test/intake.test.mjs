import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStory, SAMPLE_STORIES, mergeIntoPlan } from '../js/intake.js';
import { DEFAULT_PROFILE, EVENT_CATALOG } from '../js/defaults.js';

const P = { ...DEFAULT_PROFILE, age: 30 };
const ev = (r, type) => r.events.filter(e => e.type === type);
const only = (r, type) => { const l = ev(r, type); assert.equal(l.length, 1, `expected one ${type}, got ${JSON.stringify(r.events)}`); return l[0]; };

test('sample stories: every sample yields profile data and events', () => {
  assert.ok(SAMPLE_STORIES.length >= 4);
  for (const s of SAMPLE_STORIES) {
    const r = parseStory(s.text, DEFAULT_PROFILE);
    assert.ok(s.title && s.text);
    assert.ok(Object.keys(r.profilePatch).length >= 3, s.title);
    assert.ok(r.events.length >= 2, s.title);
  }
});

test('family story from the brief', () => {
  const r = parseStory(SAMPLE_STORIES[0].text, DEFAULT_PROFILE);
  assert.deepEqual(r.profilePatch, { age: 29, retireAge: 48, monthlyExpense: 55000, currentSavings: 800000 });
  assert.equal(only(r, 'wedding').age, 31);
  assert.equal(only(r, 'child').age, 33);
  assert.equal(only(r, 'home').age, 35);
  assert.equal(only(r, 'parents').age, 58);
  assert.equal(r.events.length, 4);
  for (const e of r.events) assert.equal(e.oneTime, undefined); // no invented amounts
});

test('roam-the-world story', () => {
  const r = parseStory(SAMPLE_STORIES[1].text, DEFAULT_PROFILE);
  assert.equal(r.profilePatch.retireAge, 42);
  assert.equal(r.profilePatch.lifeExpectancy, 90);
  assert.equal(r.profilePatch.monthlySaving, 30000);
  assert.equal(only(r, 'sabbatical').age, 32);
  assert.equal(only(r, 'travel').age, 42);
});

test('hinglish story', () => {
  const r = parseStory(SAMPLE_STORIES[2].text, DEFAULT_PROFILE);
  assert.deepEqual(r.profilePatch, { age: 26, retireAge: 50, monthlyExpense: 40000, currentSavings: 300000 });
  assert.equal(only(r, 'wedding').age, 29);
  assert.equal(only(r, 'home').age, 33);
  assert.equal(only(r, 'child').age, 31);
});

test('mid-career story: relative age, amounts, durations', () => {
  const r = parseStory(SAMPLE_STORIES[3].text, DEFAULT_PROFILE);
  assert.equal(r.profilePatch.monthlyExpense, 90000);
  assert.equal(r.profilePatch.currentSavings, 4500000);
  assert.equal(r.profilePatch.monthlySaving, 60000);
  const edu = only(r, 'education');
  assert.equal(edu.age, 50);
  assert.equal(edu.oneTime, 4000000);
  const par = only(r, 'parents');
  assert.equal(par.age, 60);
  assert.equal(par.years, 15);
});

test('number parsing: k, commas, lakh, lac, L, crore, words', () => {
  const cases = [
    ['I spend 55k a month', 'monthlyExpense', 55000],
    ['I spend 55,000 per month', 'monthlyExpense', 55000],
    ['my monthly expenses are 1,20,000', 'monthlyExpense', 120000],
    ['I spend 1.2 lakh a month', 'monthlyExpense', 120000],
    ['I have 8 lakh saved', 'currentSavings', 800000],
    ['I have saved 8 lac', 'currentSavings', 800000],
    ['I have 8L in mutual funds', 'currentSavings', 800000],
    ['my savings are 1.2 cr', 'currentSavings', 12000000],
    ['I have 2 crore invested', 'currentSavings', 20000000],
    ['I have ten lakh saved', 'currentSavings', 1000000],
    ['I have twenty five lakh saved', 'currentSavings', 2500000],
    ['I have half a crore in savings', 'currentSavings', 5000000],
    ['I spend 6 lakh a year', 'monthlyExpense', 50000],
    ['I invest 25k every month', 'monthlySaving', 25000],
    ['I put aside fifty thousand a month', 'monthlySaving', 50000],
    ['my SIP is 15,000 monthly', 'monthlySaving', 15000],
    ['I will get a pension of 30k a month', 'retirementIncomeMonthly', 30000],
    ['rental income 40k per month after retiring', 'retirementIncomeMonthly', 40000],
  ];
  for (const [text, key, want] of cases) assert.equal(parseStory(text, P).profilePatch[key], want, text);
});

test('age phrasing: I am / I\'m / years old / main ... saal', () => {
  for (const t of ["I'm 34", 'I am 34 years old', 'my age is 34', '34 years old and I spend 40k a month', 'Main 34 saal ka hoon', 'im 34.']) {
    assert.equal(parseStory(t, P).profilePatch.age, 34, t);
  }
  assert.equal(parseStory('I am 8 lakh in the green', P).profilePatch.age, undefined);
});

test('retirement phrasing', () => {
  for (const t of ['I want to retire at 48', 'stop working at 48', 'retire by 48', 'I will quit my job at age 48', 'retire early at 48', 'work till 48', 'retirement age 48', 'financially free at 48']) {
    assert.equal(parseStory(t, P).profilePatch.retireAge, 48, t);
  }
  assert.equal(parseStory('retire in 20 years', P).profilePatch.retireAge, 50); // 30 + 20
  assert.equal(parseStory("I'm 40 and want to retire in ten years", P).profilePatch.retireAge, 50);
  assert.equal(parseStory('Main 50 pe retire hona chahta hoon', P).profilePatch.retireAge, 50);
  assert.equal(parseStory('I will live till 92', P).profilePatch.lifeExpectancy, 92);
});

test('relative ages resolve against stated age, else the profile age', () => {
  const a = parseStory("I'm 29. I want a kid in 3 years and to buy a flat after 5 years.", P);
  assert.equal(only(a, 'child').age, 32);
  assert.equal(only(a, 'home').age, 34);
  const b = parseStory('Planning to get married in 2 years', { ...DEFAULT_PROFILE, age: 31 });
  assert.equal(only(b, 'wedding').age, 33);
  const c = parseStory('buy a car next year', P);
  assert.equal(only(c, 'car').age, 31);
  const d = parseStory("I'm 28, shaadi 2 saal baad", P);
  assert.equal(only(d, 'wedding').age, 30);
  const e = parseStory("I'm 28. Wedding at 30, a baby 2 years after the wedding.", P);
  assert.equal(only(e, 'child').age, 32);
});

test('absolute age phrasing: at / by / age / when I turn', () => {
  assert.equal(only(parseStory('get married at 31', P), 'wedding').age, 31);
  assert.equal(only(parseStory('buy a house by 40', P), 'home').age, 40);
  assert.equal(only(parseStory('at age 36 I want a baby', P), 'child').age, 36);
  assert.equal(only(parseStory('buy a car when I turn 35', P), 'car').age, 35);
});

test('hinglish keywords: shaadi, bachcha, ghar, gaadi', () => {
  const r = parseStory('Shaadi 29 ki umar mein, ghar khareedna hai 33 tak, bachcha 5 saal baad, gaadi lena 2 saal mein', { ...DEFAULT_PROFILE, age: 26 });
  assert.equal(only(r, 'wedding').age, 29);
  assert.equal(only(r, 'home').age, 33);
  assert.equal(only(r, 'child').age, 31);
  assert.equal(only(r, 'car').age, 28);
  assert.equal(parseStory('Mera kharcha 50 hazaar mahina hai', P).profilePatch.monthlyExpense, 50000);
  assert.equal(parseStory('paanch lakh ki bachat hai', P).profilePatch.currentSavings, 500000);
});

test('devanagari speech output (hi-IN) is understood', () => {
  const r = parseStory('मैं 29 साल का हूँ, शादी 31 साल की उम्र में, खर्च 50 हज़ार महीना, 8 लाख की बचत', DEFAULT_PROFILE);
  assert.equal(r.profilePatch.age, 29);
  assert.equal(only(r, 'wedding').age, 31);
  assert.equal(r.profilePatch.monthlyExpense, 50000);
  assert.equal(r.profilePatch.currentSavings, 800000);
});

test('event amounts only when stated', () => {
  const r = parseStory('wedding at 31 with a budget of 25 lakh, buy a car at 33 for 12 lakh, kid at 32 costing 15k a month', P);
  assert.equal(only(r, 'wedding').oneTime, 2500000);
  assert.equal(only(r, 'car').oneTime, 1200000);
  const kid = only(r, 'child');
  assert.equal(kid.monthlyDelta, 15000);
  assert.equal(kid.oneTime, undefined);
  const plain = parseStory('get married at 30', P);
  assert.equal(only(plain, 'wedding').oneTime, undefined);
  assert.equal(only(plain, 'wedding').monthlyDelta, undefined);
});

test('home: price becomes a 20% down payment (flagged in notes); EMI and down payment respected', () => {
  const r = parseStory('buy a 1 cr flat at 35', P);
  const h = only(r, 'home');
  assert.equal(h.oneTime, 2000000);
  assert.ok(r.notes.some(n => /down payment/.test(n)));
  const r2 = parseStory('buy a flat at 35 with 15 lakh down payment and 45k emi', P);
  const h2 = only(r2, 'home');
  assert.equal(h2.oneTime, 1500000);
  assert.equal(h2.monthlyDelta, 45000);
});

test('retirement spending vs today, assumptions', () => {
  const r = parseStory('I spend 50k a month. After retirement I will spend 40k a month.', P);
  assert.equal(r.profilePatch.monthlyExpense, 50000);
  assert.equal(r.profilePatch.retirementExpenseRatio, 0.8);
  const a = parseStory('assume inflation 7% and medical inflation 12% and returns of 10%', P);
  assert.deepEqual(a.assumptionsPatch, { inflation: 7, healthInflation: 12, preReturn: 10 });
});

test('no false positives for facts that are not plans', () => {
  assert.equal(parseStory("I'm already married and have a kid", P).events.length, 0);
  assert.equal(parseStory('I work from home and travel by car', P).events.length, 0);
  assert.equal(parseStory('I spend 20k on rent', P).events.length, 0);
});

test('"after retirement" events attach to the retirement age', () => {
  const r = parseStory('I want to retire at 45 and travel the world after retirement', P);
  assert.equal(r.profilePatch.retireAge, 45);
  assert.equal(only(r, 'travel').age, 45);
});

test('only known keys are ever returned', () => {
  for (const s of SAMPLE_STORIES) {
    const r = parseStory(s.text, DEFAULT_PROFILE);
    for (const k of Object.keys(r.profilePatch)) assert.ok(k in DEFAULT_PROFILE, k);
    for (const e of r.events) assert.ok(EVENT_CATALOG[e.type], e.type);
  }
});

test('garbage and odd input never throws and returns empty results', () => {
  for (const g of ['', '   ', 'asdf qwerty', '!!!???', '😀😀😀', null, undefined, 42, {}, [], 'a'.repeat(5000), '999999999999 lakh crore at 5000 years']) {
    const r = parseStory(g, P);
    assert.deepEqual(r.profilePatch, {}, String(g).slice(0, 20));
    assert.deepEqual(r.events, [], String(g).slice(0, 20));
    assert.deepEqual(r.assumptionsPatch, {});
    assert.ok(Array.isArray(r.notes));
  }
  assert.doesNotThrow(() => parseStory('retire at', undefined));
});

test('out-of-range values are rejected or clamped, with a note', () => {
  const r = parseStory("I'm 29. retire at 20. I spend 2k a month.", P);
  assert.equal(r.profilePatch.retireAge, undefined);
  assert.equal(r.profilePatch.monthlyExpense, 10000);
  assert.ok(r.notes.length >= 2);
});

test('mergeIntoPlan replaces earlier voice events and applies the profile', () => {
  const calls = [];
  const state = { events: [{ id: 'a', source: 'voice' }, { id: 'b', source: 'swipe' }] };
  const store = {
    getState: () => state,
    setProfile: p => calls.push(['profile', p]),
    setAssumptions: p => calls.push(['assume', p]),
    removeEvent: id => calls.push(['remove', id]),
    addEvents: (l, src) => { calls.push(['add', l.length, src]); return l; },
  };
  mergeIntoPlan(parseStory(SAMPLE_STORIES[0].text, DEFAULT_PROFILE), store);
  assert.deepEqual(calls.map(c => c[0]), ['profile', 'remove', 'add']);
  assert.deepEqual(calls[1], ['remove', 'a']);
  assert.deepEqual(calls[2], ['add', 4, 'voice']);
});
