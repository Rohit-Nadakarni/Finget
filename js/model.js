// Finget projection engine. Pure JS, no DOM, no deps.
//
// CASH-FLOW TIMING CONVENTION (one year = one row, t = years from now, t=0 is the current age)
//   * Saving years (t < retireIdx): the balance first grows at preReturn on the start balance,
//     then the year's contribution is added at END of year (it earns nothing that year).
//       end = start*(1+pre) + contribution
//     Living costs and events in saving years are paid from income, not from the corpus
//     (the user's monthlySaving is what is left over). pauseSavingsYears just zeroes contributions.
//   * Retired years: the year's net draw = max(0, totalExpense - retirementIncome) is taken at
//     START of year, the remainder then grows at postReturn:
//       end = (start - draw)*(1+post)
//   * corpusNeeded = sum over retired years k=0.. of draw_k/(1+post)^k  (PV at retirement, same timing),
//     so corpusProjected >= corpusNeeded  <=>  rows never deplete. Surplus income (income > expense) is ignored.
//   * Inflation: a today's-rupee amount in year t becomes amount*(1+rate)^t (start-of-year price level).
//     Events: oneTime in year (event.age - age); recurring from event.age for `years` years
//     (null = to lifeExpectancy); inflates:false keeps recurring amount fixed nominal.
//   * requiredMonthlySaving: the accumulated balance is exactly linear in the monthly saving, so it is
//     solved with the same accumulation (balance with s=0 and s=1), no approximation.
//   * earliestRetireAge: scans every candidate year with the same needed/projected maths (O(N) total).
// Everything is O(years) so project() costs microseconds.

const MAX_MONEY = 1e12;

const isNum = x => typeof x === 'number' && Number.isFinite(x);
function num(x, def, min, max) {
  let v = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
  if (!isNum(v)) v = def;
  return Math.min(max, Math.max(min, v));
}

export function inflateTo(amountToday, years, ratePct) {
  const a = isNum(amountToday) ? amountToday : 0;
  const y = isNum(years) ? years : 0;
  const r = isNum(ratePct) ? ratePct : 0;
  const v = a * Math.pow(1 + r / 100, y);
  return Number.isFinite(v) ? v : 0;
}

export function projectWith(state, profilePatch) {
  return project({ ...state, profile: { ...(state && state.profile), ...profilePatch } });
}

function clean(state, warnings) {
  const p = (state && state.profile) || {};
  const a = (state && state.assumptions) || {};
  const warn = m => { if (!warnings.includes(m)) warnings.push(m); };

  const age = Math.round(num(p.age, 30, 0, 119));
  let life = Math.round(num(p.lifeExpectancy, 90, 1, 120));
  if (life <= age) { warn('Plan-until age must be above your current age; adjusted.'); life = Math.min(120, age + 1); }
  if (life <= age) life = age + 1;
  let retire = Math.round(num(p.retireAge, 60, 0, 200));
  let neverRetire = false;
  if (retire >= life) { warn('Retirement age is at or beyond the plan-until age, so the plan assumes you never retire.'); neverRetire = true; retire = life; }
  if (retire < age) retire = age;

  const money = (v, name) => {
    const raw = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (isNum(raw) && raw < 0) warn(`${name} cannot be negative; treated as 0.`);
    if (isNum(raw) && raw > MAX_MONEY) warn(`${name} is unrealistically large; capped.`);
    return num(raw, 0, 0, MAX_MONEY);
  };
  const prof = {
    age, life, retire, neverRetire,
    monthlyExpense: money(p.monthlyExpense, 'Monthly spending'),
    currentSavings: money(p.currentSavings, 'Savings'),
    monthlySaving: money(p.monthlySaving, 'Monthly saving'),
    ratio: num(p.retirementExpenseRatio, 0.8, 0, 10),
    income: money(p.retirementIncomeMonthly, 'Retirement income'),
  };
  const asm = {
    inflation: num(a.inflation, 6, -5, 50),
    health: num(a.healthInflation, 10, -5, 50),
    education: num(a.educationInflation, 10, -5, 50),
    pre: num(a.preReturn, 8, -50, 50),
    post: num(a.postReturn, 7, -50, 50),
    wr: num(a.withdrawalRate, 3.5, 0.1, 50),
    stepUp: num(a.savingsStepUp, 0, -50, 50),
  };
  return { prof, asm, warn };
}

export function project(state) {
  const warnings = [];
  let out;
  try { out = run(state, warnings); } catch (e) { out = null; }
  if (!out || !finiteDeep(out.summary)) {
    warnings.push('Could not compute a projection from these inputs.');
    return { rows: [], summary: emptySummary(warnings) };
  }
  return out;
}

function finiteDeep(s) {
  for (const k of Object.keys(s)) { const v = s[k]; if (typeof v === 'number' && !Number.isFinite(v)) return false; }
  return true;
}

function emptySummary(warnings) {
  return { valid: false, warnings, corpusNeeded: 0, corpusProjected: 0, gap: 0, onTrack: false, depletionAge: null,
    requiredMonthlySaving: null, earliestRetireAge: null, withdrawalRuleCorpus: 0, firstYearRetirementExpense: 0,
    firstYearRetirementExpenseToday: 0, yearsFunded: 0 };
}

function run(state, warnings) {
  const { prof, asm, warn } = clean(state, warnings);
  const { age, life } = prof;
  const N = life - age;                       // rows: t = 0..N-1
  const infl = 1 + asm.inflation / 100, pre = 1 + asm.pre / 100, post = 1 + asm.post / 100, step = 1 + asm.stepUp / 100;
  const rateOf = c => (c === 'health' ? asm.health : c === 'education' ? asm.education : asm.inflation);

  // ---- per-year event arrays ----
  const evOne = new Float64Array(N), evRec = new Float64Array(N), paused = new Uint8Array(N);
  const active = Array.from({ length: N }, () => []);
  const events = Array.isArray(state && state.events) ? state.events : [];
  for (const e of events) {
    if (!e || e.enabled === false) continue;
    const ea = Math.round(Number(e.age));
    if (!Number.isFinite(ea)) { warn('An event without a valid age was ignored.'); continue; }
    if (ea >= life) continue;
    const rate = 1 + rateOf(e.inflationClass) / 100;
    const one = num(e.oneTime, 0, 0, MAX_MONEY), mon = num(e.monthlyDelta, 0, 0, MAX_MONEY);
    const yrs = e.years == null ? Infinity : Math.floor(num(e.years, 0, 0, 1000));
    const pz = Math.floor(num(e.pauseSavingsYears, 0, 0, 1000));
    const t0 = ea - age, id = e.id;
    const mark = t => { if (!active[t].includes(id)) active[t].push(id); };
    if (one > 0 && t0 >= 0) { evOne[t0] += one * Math.pow(rate, t0); mark(t0); }
    if (mon > 0 && yrs > 0) {
      const from = Math.max(0, t0), to = Math.min(N, t0 + yrs);
      for (let t = from; t < to; t++) { evRec[t] += mon * 12 * (e.inflates === false ? 1 : Math.pow(rate, t)); mark(t); }
    }
    if (pz > 0) {
      const from = Math.max(0, t0), to = Math.min(N, t0 + pz);
      for (let t = from; t < to; t++) { paused[t] = 1; mark(t); }
    }
  }

  // ---- phase-independent yearly figures ----
  const infFactor = new Float64Array(N), baseLiving = new Float64Array(N), baseIncome = new Float64Array(N);
  const retDraw = new Float64Array(N);       // net draw if retired in year t
  for (let t = 0; t < N; t++) {
    infFactor[t] = Math.pow(infl, t);
    baseLiving[t] = prof.monthlyExpense * 12 * infFactor[t];
    baseIncome[t] = prof.income * 12 * infFactor[t];
    retDraw[t] = Math.max(0, baseLiving[t] * prof.ratio + evOne[t] + evRec[t] - baseIncome[t]);
  }

  // V[R] = PV at start of year R of retired draws t>=R (post rate, start-of-year draws)
  const V = new Float64Array(N + 1);
  for (let t = N - 1; t >= 0; t--) V[t] = retDraw[t] + V[t + 1] / post;

  // accumulation: bal(s)[R] = balance at start of year R given monthly saving s
  const accum = s => {
    const b = new Float64Array(N + 1); b[0] = prof.currentSavings;
    for (let t = 0; t < N; t++) {
      const c = paused[t] ? 0 : s * 12 * Math.pow(step, t);
      b[t + 1] = b[t] * pre + c;
    }
    return b;
  };
  const balA = accum(0), balU = accum(1), balS = accum(prof.monthlySaving);
  const tolOf = need => 1e-9 * Math.abs(need) + 1e-6;

  const R = prof.neverRetire ? N : prof.retire - age;     // retire index
  const corpusNeeded = prof.neverRetire ? 0 : V[R];
  const corpusProjected = balS[R];
  const gap = corpusNeeded - corpusProjected;

  // ---- rows ----
  const rows = [];
  let bal = prof.currentSavings, depletionAge = null;
  for (let t = 0; t < N; t++) {
    const retired = t >= R;
    const living = baseLiving[t] * (retired ? prof.ratio : 1);
    const total = living + evOne[t] + evRec[t];
    const income = retired ? baseIncome[t] : 0;
    const start = bal;
    let growth, withdrawal = 0, contribution = 0;
    if (retired) {
      const draw = Math.max(0, total - income);
      withdrawal = Math.min(draw, start);
      if (draw > start + tolOf(draw) && depletionAge === null) depletionAge = age + t;
      growth = (start - withdrawal) * (post - 1);
      bal = Math.max(0, start - withdrawal + growth);
    } else {
      contribution = paused[t] ? 0 : prof.monthlySaving * 12 * Math.pow(step, t);
      growth = start * (pre - 1);
      bal = start + growth + contribution;
    }
    rows.push({ age: age + t, t, phase: retired ? 'retired' : 'saving', livingExpense: living, eventOneTime: evOne[t],
      eventRecurring: evRec[t], totalExpense: total, contribution, retirementIncome: income, startBalance: start, growth,
      withdrawal, endBalance: bal, realExpense: total / infFactor[t], activeEventIds: active[t].slice() });
  }

  const onTrack = !prof.neverRetire && gap <= tolOf(corpusNeeded) && depletionAge === null;

  // required monthly saving (today's rupees), exact via linearity
  let requiredMonthlySaving;
  if (prof.neverRetire || gap <= tolOf(corpusNeeded)) requiredMonthlySaving = 0;
  else {
    const per = balU[R] - balA[R];
    requiredMonthlySaving = per > 1e-9 ? Math.max(0, (corpusNeeded - balA[R]) / per) : null;
    if (requiredMonthlySaving === null) warn('Retiring this soon, extra monthly saving cannot close the gap.');
  }

  // earliest retire age: smallest candidate year in [1, N-1] where projected >= needed
  let earliestRetireAge = null;
  for (let r = 1; r <= N - 1; r++) {
    if (balS[r] >= V[r] - tolOf(V[r])) { earliestRetireAge = age + r; break; }
  }

  // cross-checks
  const rr = Math.min(R, N - 1);
  const firstLiving = prof.neverRetire ? 0 : baseLiving[rr] * prof.ratio;
  const firstIncome = prof.neverRetire ? 0 : baseIncome[rr];
  const withdrawalRuleCorpus = Math.max(0, firstLiving - firstIncome) / (asm.wr / 100);
  const firstYearToday = prof.monthlyExpense * 12 * prof.ratio;
  const yearsFunded = prof.neverRetire ? 0 : (depletionAge === null ? life - prof.retire : Math.max(0, depletionAge - prof.retire));

  if (asm.post >= asm.pre + 0.0001 && asm.post > 0) warn('Return after retiring is higher than while saving; that is unusual.');

  return {
    rows,
    summary: { valid: warnings.length === 0, warnings, corpusNeeded, corpusProjected, gap, onTrack, depletionAge,
      requiredMonthlySaving, earliestRetireAge, withdrawalRuleCorpus, firstYearRetirementExpense: firstLiving,
      firstYearRetirementExpenseToday: firstYearToday, yearsFunded },
  };
}
