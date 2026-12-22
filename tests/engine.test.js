import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ASSUMPTIONS,
  computeRetirementReport,
  findMissingFields,
  validatePlanInputs,
  calculateGoalPlan,
  runSingleSimulation,
} from '../finance.js';

function makeAcceptanceInput({ withGoals = true, overrides = {}, assumptions = {} } = {}) {
  return {
    planYear: 2026,
    confirmed: true,
    profile: {
      current_age: 40,
      target_retirement_age: 60,
      plan_end_age: 95,
      monthly_income: 400_000,
      monthly_expenses: 100_000,
      monthly_investment: 200_000,
      annual_step_up_pct: 0,
      liquid_investments: 3_000_000,
      emergency_cash: null,
      health_cover: null,
      life_cover: null,
      retirement_style: 'double_down',
      risk_appetite: 'medium',
      place: 'India',
      currency: 'INR',
      loans: [],
      lock_in_assets: [],
      other_income: [],
      dependents: [],
      ...overrides,
    },
    events: withGoals
      ? [
          { event: 'Goal 2034', event_type: 'education', year: 2034, cost_today: 4_000_000 },
          { event: 'Goal 2036', event_type: 'vehicle', year: 2036, cost_today: 1_500_000 },
          { event: 'Goal 2038', event_type: 'home', year: 2038, cost_today: 2_500_000 },
          { event: 'Goal 2044', event_type: 'family', year: 2044, cost_today: 1_200_000 },
          { event: 'Goal 2048', event_type: 'other', year: 2048, cost_today: 2_000_000 },
        ]
      : [],
    assumptions: {
      withdrawalTaxPct: 0,
      doubleDownMultiplier: 1.25,
      scaleBackMultiplier: 0.8,
      ...assumptions,
    },
  };
}

function approx(actual, expected, tolerance, label) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, got ${actual}`,
  );
}

test('Acceptance: Base case, no goals -> P ₹17.45 Cr / C ₹11.65 Cr / funded 149.8%', () => {
  const report = computeRetirementReport(makeAcceptanceInput({ withGoals: false }));
  const base = report.scenarios.base;
  approx(base.projectedCorpus / 1e7, 17.45, 0.02, 'Base no-goals P (Cr)');
  approx(base.requiredCorpus / 1e7, 11.65, 0.02, 'Base no-goals C (Cr)');
  approx(base.fundedPct, 149.8, 0.2, 'Base no-goals funded %');
  assert.equal(base.planFailed, false, 'Base with goals lasts past plan end age L=95');
  assert.ok(base.depletionAge === null || base.depletionAge >= 95);
});

test('Acceptance: Base case, with goals -> P ₹13.07 Cr / C ₹12.26 Cr / funded 106.6%', () => {
  const report = computeRetirementReport(makeAcceptanceInput({ withGoals: true }));
  const base = report.scenarios.base;
  approx(base.projectedCorpus / 1e7, 13.07, 0.02, 'Base with-goals P (Cr)');
  approx(base.requiredCorpus / 1e7, 12.26, 0.02, 'Base with-goals C (Cr)');
  approx(base.fundedPct, 106.6, 0.2, 'Base with-goals funded %');
  assert.equal(base.planFailed, false, 'Base with goals lasts past plan end age L=95');
  assert.ok(base.depletionAge === null || base.depletionAge >= 95);
});

test('Acceptance: Worst case, with goals -> P ₹8.70 Cr / C ₹26.68 Cr / funded 32.6%, depletion age 71, extra saving ~₹3.16L/mo unaffordable', () => {
  const report = computeRetirementReport(makeAcceptanceInput({ withGoals: true }));
  const worst = report.scenarios.worst;
  approx(worst.projectedCorpus / 1e7, 8.70, 0.02, 'Worst with-goals P (Cr)');
  approx(worst.requiredCorpus / 1e7, 26.68, 0.02, 'Worst with-goals C (Cr)');
  approx(worst.fundedPct, 32.6, 0.2, 'Worst with-goals funded %');
  assert.equal(worst.depletionAge, 71, 'Worst depletion age');
  approx(worst.extraMonthlySaving, 316_000, 1_500, 'Worst extra monthly saving');
  assert.equal(worst.affordability.affordable, false, 'Worst extra saving must be flagged unaffordable');
  assert.match(worst.affordability.message, /saving alone cannot fix/i);
  assert.ok(worst.affordability.laterRetirementAge > 60, 'Should solve later retirement age');
  assert.ok(worst.affordability.lowerMonthlySpend < 100_000, 'Should solve lower monthly spend');
});

test('Acceptance: 2034 goal -> ₹63.75L future cost, ₹43,562/month saving needed', () => {
  const goalPlans = calculateGoalPlan({
    goals: [{ event: 'Goal 2034', event_type: 'education', year: 2034, cost_today: 4_000_000 }],
    planYear: 2026,
    preReturn: 0.105,
    baseInflation: 0.06,
  });
  assert.equal(goalPlans.length, 1);
  approx(goalPlans[0].futureCost / 1e5, 63.75, 0.02, '2034 goal FV (L)');
  approx(goalPlans[0].monthlySavingNeeded, 43_562, 5, '2034 goal monthly saving');
});

test('Acceptance: Monte Carlo (10,000 trials, fixed seed) -> 64% / 55% / 48% (±2), Freedom Age 66 (±1), Safe monthly spend ₹81,500 (±₹2,000)', () => {
  const report = computeRetirementReport(makeAcceptanceInput({ withGoals: true }));
  const mc = report.monteCarlo;
  assert.equal(mc.trials, 10_000);
  approx(mc.probability90, 64, 2, 'MC success to 90');
  approx(mc.probability95, 55, 2, 'MC success to 95');
  approx(mc.probability100, 48, 2, 'MC success to 100');
  assert.ok(mc.probability90 >= mc.probability95, 'p90 must be >= p95');
  assert.ok(mc.probability95 >= mc.probability100, 'p95 must be >= p100');

  approx(report.freedom.freedomAge, 66, 1, 'Freedom Age');
  assert.match(report.freedom.headline, /You can retire at 6[567]\. Your target is 60\./);
  approx(report.freedom.safeMonthlySpend, 81_500, 2_000, 'Safe monthly spend');
});

test('Unit: Missing values stay null and never get invented; validation enforces age < R < L and non-negative amounts', () => {
  const missing = findMissingFields({
    current_age: 40,
    target_retirement_age: null,
    monthly_income: null,
    monthly_expenses: 50_000,
    monthly_investment: null,
    liquid_investments: null,
    place: 'Pune',
    currency: 'INR',
  });
  assert.ok(missing.includes('target_retirement_age'));
  assert.ok(missing.includes('monthly_income'));
  assert.ok(missing.includes('monthly_investment'));
  assert.ok(missing.includes('liquid_investments'));

  const badAgeOrder = validatePlanInputs({
    current_age: 60,
    target_retirement_age: 55,
    plan_end_age: 95,
    monthly_income: 100_000,
    monthly_expenses: 50_000,
    monthly_investment: 20_000,
    liquid_investments: 500_000,
    retirement_style: 'scale_back',
    risk_appetite: 'medium',
    place: 'Pune',
    currency: 'INR',
  });
  assert.equal(badAgeOrder.valid, false);
  assert.ok(badAgeOrder.errors.some((e) => /retire.*current age|age < R/i.test(e)));

  const negativeAmount = validatePlanInputs({
    current_age: 35,
    target_retirement_age: 60,
    plan_end_age: 95,
    monthly_income: 100_000,
    monthly_expenses: -100,
    monthly_investment: 20_000,
    liquid_investments: 500_000,
    retirement_style: 'scale_back',
    risk_appetite: 'medium',
    place: 'Pune',
    currency: 'INR',
  });
  assert.equal(negativeAmount.valid, false);
  assert.ok(negativeAmount.errors.some((e) => /negative/i.test(e)));

  assert.throws(() => computeRetirementReport({
    profile: { current_age: 35 },
    events: [],
  }), /missing/i);
});

test('Unit: Do not assume S = income - expenses', () => {
  const highIncomeLowS = computeRetirementReport(makeAcceptanceInput({
    withGoals: false,
    overrides: { monthly_income: 900_000, monthly_expenses: 100_000, monthly_investment: 200_000 },
  }));
  const baseline = computeRetirementReport(makeAcceptanceInput({ withGoals: false }));
  assert.equal(highIncomeLowS.scenarios.base.projectedCorpus, baseline.scenarios.base.projectedCorpus);
  assert.equal(highIncomeLowS.scenarios.worst.affordability.affordable, true, 'Higher surplus makes extra saving affordable');
});

test('Unit: Withdrawal tax τ increases required corpus W(y) = ... / (1 - τ)', () => {
  const noTax = computeRetirementReport(makeAcceptanceInput({ withGoals: false, assumptions: { withdrawalTaxPct: 0 } }));
  const taxed = computeRetirementReport(makeAcceptanceInput({ withGoals: false, assumptions: { withdrawalTaxPct: 20 } }));
  approx(
    taxed.scenarios.base.requiredCorpus / noTax.scenarios.base.requiredCorpus,
    1 / 0.8,
    0.001,
    '20% withdrawal tax scales C by 1/(1-0.2)',
  );
});

test('Unit: Per-goal inflation overrides global rate', () => {
  const plans = calculateGoalPlan({
    goals: [
      { event: 'College', event_type: 'education', year: 2036, cost_today: 1_000_000, inflation_pct: 10 },
      { event: 'Trip', event_type: 'travel', year: 2036, cost_today: 1_000_000 },
    ],
    planYear: 2026,
    preReturn: 0.105,
    baseInflation: 0.06,
  });
  approx(plans[0].futureCost, 1_000_000 * Math.pow(1.10, 10), 1, 'Custom 10% inflation');
  approx(plans[1].futureCost, 1_000_000 * Math.pow(1.06, 10), 1, 'Default 6% inflation');
});

test('Unit: EMIs roll off at loan end year and reduce emergency/runway months', () => {
  const withLoan = computeRetirementReport(makeAcceptanceInput({
    withGoals: false,
    overrides: {
      emergency_cash: 900_000,
      loans: [{ name: 'Home loan', monthly_emi: 50_000, end_year: 2050, outstanding_principal: 4_000_000 }],
    },
  }));
  // E + EMI = 100k + 50k = 150k -> emergency months = 900k / 150k = 6
  approx(withLoan.adequacy.emergency.months, 6, 0.01, 'Emergency months includes EMI');
  // Runway = (liquid 30L + emergency 9L) / 150k = 26 months
  approx(withLoan.freedom.runwayMonths, 26, 0.01, 'Runway months uses liquid assets / (E + EMI)');
  // In year 2050 (age 64) EMI active -> 600,000/yr; in 2051 (age 65) EMI = 0
  const s2050 = withLoan.scenarios.base.series.find((p) => p.year === 2050);
  const s2051 = withLoan.scenarios.base.series.find((p) => p.year === 2051);
  assert.equal(s2050.emiAnnual, 600_000);
  assert.equal(s2051.emiAnnual, 0);
});

test('Unit: Lock-in assets compound at own rate and unlock on availability date', () => {
  const sim = runSingleSimulation({
    planYear: 2026,
    currentAge: 40,
    retireAge: 60,
    planEndAge: 95,
    liquidInvestments: 1_000_000,
    monthlyInvestment: 0,
    annualStepUp: 0,
    monthlyExpenses: 50_000,
    styleMultiplier: 1,
    withdrawalTax: 0,
    preReturn: 0.105,
    postReturn: 0.085,
    inflation: 0.06,
    goals: [],
    loans: [],
    otherIncome: [],
    lockInAssets: [{ name: 'PPF', balance: 1_000_000, rate_pct: 7.1, available_year: 2036 }],
  });
  const yr2035 = sim.series.find((p) => p.year === 2035);
  const yr2036 = sim.series.find((p) => p.year === 2036);
  assert.ok(yr2035.lockedBalance > 1_000_000, 'Locked asset grows before availability');
  assert.equal(yr2036.lockedBalance, 0, 'Locked asset unlocks in availability year');
  assert.ok(yr2036.unlockedTransfer > 1_900_000, 'Transferred balance includes ~10 yrs at 7.1%');
});

test('Unit: Life cover gap formula floors at 0 and subtracts liquid + existing cover', () => {
  const report = computeRetirementReport(makeAcceptanceInput({
    withGoals: true,
    overrides: {
      liquid_investments: 3_000_000,
      emergency_cash: 500_000,
      life_cover: 10_000_000,
      loans: [{ name: 'Home loan', monthly_emi: 40_000, end_year: 2038, outstanding_principal: 5_000_000 }],
      dependents: [{ name: 'Child', age: 10, independent_age: 22, monthly_expense_today: 40_000 }],
    },
  }));
  const life = report.adequacy.life;
  assert.ok(life.pvDependents > 0, 'Should include PV of dependents expenses');
  assert.equal(life.loansOutstanding, 5_000_000);
  assert.ok(life.unfundedGoals > 0);
  assert.equal(life.gap, Math.max(0, Math.round(life.pvDependents + life.loansOutstanding + life.unfundedGoals - 3_500_000 - 10_000_000)));
});

test('Unit: Retirement Corpus Milestone is excluded from goals and Freedom Age tracks delta + <=75 fallback', () => {
  const prev = computeRetirementReport(makeAcceptanceInput({ withGoals: true }));
  const updated = computeRetirementReport({
    ...makeAcceptanceInput({
      withGoals: true,
      overrides: { monthly_investment: 350_000 },
    }),
    events: [
      ...makeAcceptanceInput({ withGoals: true }).events,
      { event: 'Retirement Corpus Milestone', event_type: 'retirement', year: 2046, cost_today: 36_000_000 },
    ],
    previousFreedom: {
      freedomAge: prev.freedom.freedomAge,
      monthlyInvestment: prev.inputs.monthlyInvestment,
      monthlyExpenses: prev.inputs.monthlyExpenses,
      liquidInvestments: prev.inputs.liquidInvestments,
      retireAge: prev.inputs.retireAge,
      goalsTotalToday: prev.inputs.goalsTotalToday,
    },
  });
  assert.equal(updated.milestones.some((m) => m.event_type === 'retirement'), false, 'Retirement milestone excluded from goals');
  assert.ok(updated.freedom.freedomAge < prev.freedom.freedomAge, 'Higher savings lowers Freedom Age');
  assert.ok(updated.freedom.deltaYears < 0, 'Delta years should be negative (earlier retirement)');
  assert.match(updated.freedom.deltaReason, /monthly investment/i);

  const impossible = computeRetirementReport(makeAcceptanceInput({
    withGoals: true,
    overrides: { liquid_investments: 0, monthly_investment: 1_000, monthly_expenses: 500_000 },
  }));
  assert.equal(impossible.freedom.freedomAge, null);
  assert.match(impossible.freedom.headline, /75/);
});

test('Unit: Deterministic seed produces identical MC results across repeated runs and matches DEFAULT_ASSUMPTIONS', () => {
  assert.equal(DEFAULT_ASSUMPTIONS.base.preReturnPct, 10.5);
  assert.equal(DEFAULT_ASSUMPTIONS.base.postReturnPct, 8.5);
  assert.equal(DEFAULT_ASSUMPTIONS.base.inflationPct, 6);
  assert.equal(DEFAULT_ASSUMPTIONS.worst.preReturnPct, 8);
  assert.equal(DEFAULT_ASSUMPTIONS.worst.postReturnPct, 6.6);
  assert.equal(DEFAULT_ASSUMPTIONS.worst.inflationPct, 7.5);
  const a = computeRetirementReport(makeAcceptanceInput({ withGoals: true }));
  const b = computeRetirementReport(makeAcceptanceInput({ withGoals: true }));
  assert.deepEqual(a.monteCarlo.probability90, b.monteCarlo.probability90);
  assert.deepEqual(a.monteCarlo.probability95, b.monteCarlo.probability95);
  assert.deepEqual(a.monteCarlo.probability100, b.monteCarlo.probability100);
});
