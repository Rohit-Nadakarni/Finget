// Deterministic retirement & financial life-plan engine for Fin Get.
// Ground rule: ALL math happens here in ordinary code. Gemma 4 never calculates, estimates, or rounds numbers.
// Every screen and the PDF consume the single result object returned by computeRetirementReport().

const INDIAN_PLACES = /\b(india|bengaluru|bangalore|mumbai|pune|delhi|gurgaon|gurugram|noida|hyderabad|chennai|kolkata|kochi|ahmedabad|jaipur|surat|chandigarh|goa|indore|lucknow|nagpur|coimbatore|mysuru|mysore|vadodara|thiruvananthapuram|trivandrum|bhopal|patna|kanpur|inr|rupee|rupees)\b/i;

export const DEFAULT_ASSUMPTIONS = Object.freeze({
  base: Object.freeze({
    label: 'Base case',
    preReturnPct: 10.5,
    postReturnPct: 8.5,
    inflationPct: 6,
  }),
  worst: Object.freeze({
    label: 'Worst case',
    preReturnPct: 8,
    postReturnPct: 6.6,
    inflationPct: 7.5,
  }),
  best: Object.freeze({
    label: 'Best case',
    preReturnPct: 13,
    postReturnPct: 10.5,
    inflationPct: 4.5,
  }),
  preVolPct: 12,
  postVolPct: 8.5,
  doubleDownMultiplier: 1.25,
  scaleBackMultiplier: 0.8,
  withdrawalTaxPct: 0,
  monteCarloTrials: 10_000,
  monteCarloSeed: 20260401,
  successThresholdPct: 85,
  freedomMaxAge: 75,
  defaultPlanEndAge: 95,
  defaultDependentIndependentAge: 22,
});

export function parseMoneyAmount(input) {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : null;
  }
  const cleaned = String(input).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const match = /(-?[\d]+(?:\.\d+)?)\s*(cr|crore|crores|lakh|lakhs|lac|lacs|l\b|b\b|billion|m\b|million|k\b|thousand)?/i.exec(cleaned);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'cr' || unit === 'crore' || unit === 'crores') return value * 10_000_000;
  if (unit === 'lakh' || unit === 'lakhs' || unit === 'lac' || unit === 'lacs' || unit === 'l') return value * 100_000;
  if (unit === 'b' || unit === 'billion') return value * 1_000_000_000;
  if (unit === 'm' || unit === 'million') return value * 1_000_000;
  if (unit === 'k' || unit === 'thousand') return value * 1_000;
  return value;
}

export function parseMonthlyAmount(input, fallbackPeriod = 'month') {
  const amount = parseMoneyAmount(input);
  if (amount === null) return null;
  if (typeof input === 'number') return amount;
  const text = String(input || '').toLowerCase();
  const isYearly = /\b(year|yearly|annual|annually|per annum|p\.?a\.?|yr)\b|\/\s*(?:y|yr|year)\b/.test(text);
  const isMonthly = /\b(month|monthly|per month|mo)\b|\/\s*(?:m|mo|month)\b/.test(text);
  if (isYearly && !isMonthly) return amount / 12;
  if (isMonthly) return amount;
  return fallbackPeriod === 'year' ? amount / 12 : amount;
}

function parseOptionalNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function isIndiaContext(place, currency) {
  const c = String(currency || '').toUpperCase();
  if (c === 'INR' || c === '₹' || c === 'RS') return true;
  if (c && ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'AED', 'CHF', 'JPY'].includes(c)) return false;
  return INDIAN_PLACES.test(String(place || ''));
}

export function detectCurrencyCode(profile) {
  const raw = String(profile?.currency || '').trim().toUpperCase();
  if (raw === '₹' || raw === 'RS' || raw === 'RS.' || raw === 'INR') return 'INR';
  if (raw === '$' || raw === 'USD') return 'USD';
  if (raw === '£' || raw === 'GBP') return 'GBP';
  if (raw === '€' || raw === 'EUR') return 'EUR';
  if (raw) return raw.slice(0, 6);
  return '';
}

export function formatMoney(amount, currency, { ascii = false } = {}) {
  if (!Number.isFinite(amount)) return ascii ? '-' : '—';
  const sign = amount < 0 ? (ascii ? '-' : '−') : '';
  const abs = Math.abs(amount);
  const code = String(currency || '').trim().toUpperCase();
  if (code === 'INR' || code === '₹' || code === 'RS' || !code) {
    const sym = ascii ? 'Rs.' : '₹';
    if (abs >= 10_000_000) return `${sign}${sym}${(abs / 10_000_000).toFixed(2)} Cr`;
    if (abs >= 100_000) return `${sign}${sym}${(abs / 100_000).toFixed(2).replace(/\.00$/, '')} L`;
    return `${sign}${sym}${Math.round(abs).toLocaleString('en-IN')}`;
  }
  const symbol = code === 'USD' ? '$' : code === 'EUR' ? (ascii ? 'EUR ' : '€') : code === 'GBP' ? (ascii ? 'GBP ' : '£') : `${code} `;
  if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${sign}${symbol}${Math.round(abs).toLocaleString()}`;
}

export function isRetirementMilestone(event) {
  if (!event) return false;
  if (event.event_type === 'retirement') return true;
  const title = String(event.event || '');
  return /\bretirement\s+corpus\b/i.test(title) || /^retirement(?:\s+milestone)?$/i.test(title.trim());
}

export function normalizeGoals(events, planYear, currentAge = null) {
  if (!Array.isArray(events)) return [];
  const goals = [];
  for (const event of events) {
    if (!event || isRetirementMilestone(event)) continue;
    const rawCost = event.cost_today !== undefined && event.cost_today !== null && event.cost_today !== ''
      ? parseMoneyAmount(event.cost_today)
      : (event.expense_amount !== undefined && event.expense_amount !== null && event.expense_amount !== ''
        ? parseMoneyAmount(event.expense_amount)
        : parseMoneyAmount(event.estimated_expense));
    const costToday = rawCost === null ? 0 : rawCost;

    let year = parseOptionalNumber(event.year);
    let age = parseOptionalNumber(event.age);
    if (year !== null) {
      year = Math.round(year);
      if (age === null && currentAge !== null) age = currentAge + (year - planYear);
    } else if (age !== null && currentAge !== null) {
      age = Math.round(age);
      year = planYear + (age - currentAge);
    }

    const inflationPct = event.inflation_pct !== undefined && event.inflation_pct !== null && event.inflation_pct !== ''
      ? parseOptionalNumber(event.inflation_pct)
      : (event.inflation_rate !== undefined && event.inflation_rate !== null && event.inflation_rate !== ''
        ? (() => {
            const r = parseOptionalNumber(event.inflation_rate);
            return r === null ? null : (Math.abs(r) <= 1 ? r * 100 : r);
          })()
        : null);

    goals.push({
      event: String(event.event || 'Milestone').trim() || 'Milestone',
      event_type: String(event.event_type || 'other'),
      year,
      age,
      cost_today: costToday,
      inflation_pct: inflationPct,
      origin: event.origin === 'assumed' ? 'assumed' : 'mentioned',
      expense_basis: event.expense_basis || (costToday > 0 ? 'stated' : 'unknown'),
      notes: String(event.notes || ''),
    });
  }
  goals.sort((a, b) => (a.year ?? Number.POSITIVE_INFINITY) - (b.year ?? Number.POSITIVE_INFINITY));
  return goals;
}

function normalizeLoans(rawLoans, planYear, currentAge) {
  if (!Array.isArray(rawLoans)) return [];
  return rawLoans
    .filter((l) => l && typeof l === 'object')
    .map((l) => {
      const monthlyEmi = parseMoneyAmount(l.monthly_emi ?? l.emi) ?? 0;
      let endYear = parseOptionalNumber(l.end_year);
      if (endYear === null) {
        const endAge = parseOptionalNumber(l.end_age);
        if (endAge !== null && currentAge !== null) endYear = planYear + (Math.round(endAge) - currentAge);
      }
      if (endYear === null) {
        const monthsLeft = parseOptionalNumber(l.remaining_months);
        if (monthsLeft !== null && monthsLeft > 0) endYear = planYear + Math.ceil(monthsLeft / 12) - 1;
      }
      const outstandingPrincipal = l.outstanding_principal !== undefined && l.outstanding_principal !== null && l.outstanding_principal !== ''
        ? parseMoneyAmount(l.outstanding_principal)
        : null;
      return {
        name: String(l.name || 'Loan').trim() || 'Loan',
        monthly_emi: monthlyEmi,
        end_year: endYear === null ? planYear : Math.round(endYear),
        outstanding_principal: outstandingPrincipal,
      };
    });
}

function normalizeLockInAssets(rawAssets, planYear, currentAge) {
  if (!Array.isArray(rawAssets)) return [];
  return rawAssets
    .filter((a) => a && typeof a === 'object')
    .map((a) => {
      const balance = parseMoneyAmount(a.balance ?? a.amount) ?? 0;
      const ratePct = parseOptionalNumber(a.rate_pct ?? (a.rate !== undefined && a.rate !== null ? (Math.abs(Number(a.rate)) <= 1 ? Number(a.rate) * 100 : Number(a.rate)) : null));
      let availableYear = parseOptionalNumber(a.available_year);
      if (availableYear === null) {
        const availAge = parseOptionalNumber(a.available_age);
        if (availAge !== null && currentAge !== null) availableYear = planYear + (Math.round(availAge) - currentAge);
      }
      const monthlyContribution = parseMoneyAmount(a.monthly_contribution) ?? 0;
      return {
        name: String(a.name || a.type || 'Locked asset').trim() || 'Locked asset',
        type: String(a.type || 'EPF').toUpperCase(),
        balance,
        rate_pct: ratePct === null ? 7.1 : ratePct,
        available_year: availableYear === null ? planYear : Math.round(availableYear),
        monthly_contribution: monthlyContribution,
      };
    });
}

function normalizeOtherIncome(rawIncome, planYear, currentAge) {
  if (!Array.isArray(rawIncome)) return [];
  return rawIncome
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const monthlyAmount = parseMonthlyAmount(item.monthly_amount ?? item.amount, 'month') ?? 0;
      let startYear = parseOptionalNumber(item.start_year);
      if (startYear === null) {
        const startAge = parseOptionalNumber(item.start_age);
        startYear = startAge !== null && currentAge !== null ? planYear + (Math.round(startAge) - currentAge) : planYear;
      }
      let endYear = parseOptionalNumber(item.end_year);
      if (endYear === null) {
        const endAge = parseOptionalNumber(item.end_age);
        if (endAge !== null && currentAge !== null) endYear = planYear + (Math.round(endAge) - currentAge);
      }
      return {
        name: String(item.name || 'Other income').trim() || 'Other income',
        monthly_amount: monthlyAmount,
        start_year: Math.round(startYear),
        end_year: endYear === null ? null : Math.round(endYear),
        grows_with_inflation: Boolean(item.grows_with_inflation),
      };
    });
}

function normalizeDependents(rawDeps) {
  if (!Array.isArray(rawDeps)) return [];
  return rawDeps
    .filter((d) => d && typeof d === 'object')
    .map((d) => ({
      name: String(d.name || 'Dependent').trim() || 'Dependent',
      age: parseOptionalNumber(d.age),
      independent_age: parseOptionalNumber(d.independent_age) ?? DEFAULT_ASSUMPTIONS.defaultDependentIndependentAge,
      monthly_expense_today: parseMoneyAmount(d.monthly_expense_today ?? d.monthly_expense) ?? null,
    }));
}

export function normalizeProfile(rawProfile, planYear = new Date().getFullYear()) {
  const p = rawProfile && typeof rawProfile === 'object' ? rawProfile : {};
  const currentAge = parseOptionalNumber(p.current_age);
  const retireAge = parseOptionalNumber(p.target_retirement_age);
  const planEndAge = p.plan_end_age !== undefined && p.plan_end_age !== null && p.plan_end_age !== ''
    ? parseOptionalNumber(p.plan_end_age)
    : DEFAULT_ASSUMPTIONS.defaultPlanEndAge;

  const monthlyIncome = p.monthly_income !== undefined && p.monthly_income !== null && p.monthly_income !== ''
    ? parseMonthlyAmount(p.monthly_income, 'month')
    : parseMonthlyAmount(p.income, 'month');

  const monthlyExpenses = p.monthly_expenses !== undefined && p.monthly_expenses !== null && p.monthly_expenses !== ''
    ? parseMonthlyAmount(p.monthly_expenses, 'month')
    : parseMonthlyAmount(p.expenses, 'month');

  // CRITICAL: NEVER infer monthly_investment from income - expenses. Keep null if unstated.
  const monthlyInvestment = p.monthly_investment !== undefined && p.monthly_investment !== null && p.monthly_investment !== ''
    ? parseMonthlyAmount(p.monthly_investment, 'month')
    : null;

  const liquidInvestments = p.liquid_investments !== undefined && p.liquid_investments !== null && p.liquid_investments !== ''
    ? parseMoneyAmount(p.liquid_investments)
    : (p.savings !== undefined && p.savings !== null && p.savings !== '' ? parseMoneyAmount(p.savings) : null);

  const annualStepUpPct = p.annual_step_up_pct !== undefined && p.annual_step_up_pct !== null && p.annual_step_up_pct !== ''
    ? parseOptionalNumber(p.annual_step_up_pct)
    : 0;

  const emergencyCash = p.emergency_cash !== undefined && p.emergency_cash !== null && p.emergency_cash !== ''
    ? parseMoneyAmount(p.emergency_cash)
    : parseMoneyAmount(p.emergency_fund);

  const healthCover = parseMoneyAmount(p.health_cover);
  const lifeCover = parseMoneyAmount(p.life_cover);

  const style = p.retirement_style === 'scale_back' || p.retirement_style === 'double_down' ? p.retirement_style : null;
  const risk = p.risk_appetite === 'low' || p.risk_appetite === 'medium' || p.risk_appetite === 'high' ? p.risk_appetite : null;
  const place = typeof p.place === 'string' && p.place.trim() ? p.place.trim() : null;
  const currency = detectCurrencyCode(p) || null;
  const savingTypes = typeof p.saving_types === 'string' && p.saving_types.trim() ? p.saving_types.trim() : null;

  return {
    current_age: currentAge !== null ? Math.round(currentAge) : null,
    target_retirement_age: retireAge !== null ? Math.round(retireAge) : null,
    plan_end_age: planEndAge !== null ? Math.round(planEndAge) : null,
    monthly_income: monthlyIncome,
    monthly_expenses: monthlyExpenses,
    monthly_investment: monthlyInvestment,
    annual_step_up_pct: annualStepUpPct,
    liquid_investments: liquidInvestments,
    emergency_cash: emergencyCash,
    health_cover: healthCover,
    life_cover: lifeCover,
    retirement_style: style,
    risk_appetite: risk,
    place,
    currency,
    saving_types: savingTypes,
    loans: normalizeLoans(p.loans, planYear, currentAge !== null ? Math.round(currentAge) : null),
    lock_in_assets: normalizeLockInAssets(p.lock_in_assets, planYear, currentAge !== null ? Math.round(currentAge) : null),
    other_income: normalizeOtherIncome(p.other_income, planYear, currentAge !== null ? Math.round(currentAge) : null),
    dependents: normalizeDependents(p.dependents),
  };
}

export function findMissingFields(rawProfile) {
  const p = normalizeProfile(rawProfile);
  const missing = [];
  if (p.current_age === null) missing.push('current_age');
  if (p.target_retirement_age === null) missing.push('target_retirement_age');
  if (p.monthly_income === null) missing.push('monthly_income');
  if (p.monthly_expenses === null) missing.push('monthly_expenses');
  if (p.monthly_investment === null) missing.push('monthly_investment');
  if (p.liquid_investments === null) missing.push('liquid_investments');
  if (p.retirement_style === null) missing.push('retirement_style');
  if (p.risk_appetite === null) missing.push('risk_appetite');
  if (p.place === null) missing.push('place');
  if (p.currency === null) missing.push('currency');
  return missing;
}

export const findMissingReportFields = findMissingFields;

export function buildFollowUpQuestions(missingFields) {
  const prompts = {
    current_age: 'What is your current age?',
    target_retirement_age: 'At what age do you hope to retire?',
    plan_end_age: 'What plan end age should we model (for example, 95)?',
    monthly_income: 'What is your take-home (after-tax) monthly income?',
    monthly_expenses: 'What are your usual monthly living expenses today (excluding EMIs)?',
    monthly_investment: 'How much do you actually invest each month (separate from leftover surplus)?',
    liquid_investments: 'What is the current value of your liquid investments (excluding emergency cash)?',
    retirement_style: 'In retirement, do you plan to "Scale back" or "Double down"?',
    risk_appetite: 'What is your risk appetite: low, medium, or high?',
    place: 'Where do you plan to retire?',
    currency: 'Which currency are these numbers in (e.g. INR, USD, GBP)?',
  };
  return missingFields.map((field) => ({
    field,
    question: prompts[field] || `Please provide ${field.replace(/_/g, ' ')}.`,
  }));
}

export function resolveAssumptions(rawAssumptions = {}) {
  const a = rawAssumptions && typeof rawAssumptions === 'object' ? rawAssumptions : {};
  const numOr = (val, fallback) => {
    const n = parseOptionalNumber(val);
    return n === null ? fallback : n;
  };
  const base = {
    label: 'Base case',
    preReturnPct: numOr(a.base?.preReturnPct ?? a.basePreReturnPct, DEFAULT_ASSUMPTIONS.base.preReturnPct),
    postReturnPct: numOr(a.base?.postReturnPct ?? a.basePostReturnPct, DEFAULT_ASSUMPTIONS.base.postReturnPct),
    inflationPct: numOr(a.base?.inflationPct ?? a.baseInflationPct, DEFAULT_ASSUMPTIONS.base.inflationPct),
  };
  const worst = {
    label: 'Worst case',
    preReturnPct: numOr(a.worst?.preReturnPct ?? a.worstPreReturnPct, DEFAULT_ASSUMPTIONS.worst.preReturnPct),
    postReturnPct: numOr(a.worst?.postReturnPct ?? a.worstPostReturnPct, DEFAULT_ASSUMPTIONS.worst.postReturnPct),
    inflationPct: numOr(a.worst?.inflationPct ?? a.worstInflationPct, DEFAULT_ASSUMPTIONS.worst.inflationPct),
  };
  const best = {
    label: 'Best case',
    preReturnPct: numOr(a.best?.preReturnPct ?? a.bestPreReturnPct, DEFAULT_ASSUMPTIONS.best.preReturnPct),
    postReturnPct: numOr(a.best?.postReturnPct ?? a.bestPostReturnPct, DEFAULT_ASSUMPTIONS.best.postReturnPct),
    inflationPct: numOr(a.best?.inflationPct ?? a.bestInflationPct, DEFAULT_ASSUMPTIONS.best.inflationPct),
  };
  return {
    base,
    worst,
    best,
    preVolPct: numOr(a.preVolPct, DEFAULT_ASSUMPTIONS.preVolPct),
    postVolPct: numOr(a.postVolPct, DEFAULT_ASSUMPTIONS.postVolPct),
    doubleDownMultiplier: numOr(a.doubleDownMultiplier, DEFAULT_ASSUMPTIONS.doubleDownMultiplier),
    scaleBackMultiplier: numOr(a.scaleBackMultiplier, DEFAULT_ASSUMPTIONS.scaleBackMultiplier),
    withdrawalTaxPct: numOr(a.withdrawalTaxPct, DEFAULT_ASSUMPTIONS.withdrawalTaxPct),
  };
}

export function validatePlanInputs(rawProfile, rawEvents = [], rawAssumptions = {}, planYear = new Date().getFullYear()) {
  const p = normalizeProfile(rawProfile, planYear);
  const a = resolveAssumptions(rawAssumptions);
  const goals = normalizeGoals(rawEvents, planYear, p.current_age);
  const missingFields = findMissingFields(p);
  const errors = [];

  if (p.current_age !== null && (p.current_age <= 0 || p.current_age >= 120)) {
    errors.push('Current age must be between 1 and 119.');
  }
  if (p.plan_end_age === null) {
    errors.push('Plan end age (L) is required.');
  }
  if (p.current_age !== null && p.target_retirement_age !== null && p.target_retirement_age <= p.current_age) {
    errors.push('Target retirement age must be greater than current age (age < R).');
  }
  if (p.target_retirement_age !== null && p.plan_end_age !== null && p.plan_end_age <= p.target_retirement_age) {
    errors.push('Plan end age must be greater than target retirement age (R < L).');
  }

  const nonNegChecks = [
    ['Take-home monthly income', p.monthly_income],
    ['Monthly expenses', p.monthly_expenses],
    ['Monthly investment', p.monthly_investment],
    ['Annual step-up %', p.annual_step_up_pct],
    ['Liquid investments', p.liquid_investments],
    ['Emergency cash', p.emergency_cash],
    ['Health cover', p.health_cover],
    ['Life cover', p.life_cover],
  ];
  for (const [label, val] of nonNegChecks) {
    if (val !== null && val < 0) errors.push(`${label} must not be negative.`);
  }

  for (const loan of p.loans) {
    if (loan.monthly_emi < 0) errors.push(`EMI for "${loan.name}" must not be negative.`);
    if (loan.outstanding_principal !== null && loan.outstanding_principal < 0) {
      errors.push(`Outstanding principal for "${loan.name}" must not be negative.`);
    }
  }
  for (const asset of p.lock_in_assets) {
    if (asset.balance < 0) errors.push(`Balance for "${asset.name}" must not be negative.`);
    if (asset.monthly_contribution < 0) errors.push(`Contribution for "${asset.name}" must not be negative.`);
    if (asset.rate_pct < -20 || asset.rate_pct > 50) errors.push(`Return rate for "${asset.name}" is out of range.`);
  }
  for (const stream of p.other_income) {
    if (stream.monthly_amount < 0) errors.push(`Other income "${stream.name}" must not be negative.`);
  }
  for (const dep of p.dependents) {
    if (dep.monthly_expense_today !== null && dep.monthly_expense_today < 0) {
      errors.push(`Dependent expense for "${dep.name}" must not be negative.`);
    }
    if (dep.age !== null && dep.age < 0) errors.push(`Age for "${dep.name}" must not be negative.`);
  }
  for (const g of goals) {
    if (g.cost_today < 0) errors.push(`Goal cost for "${g.event}" must not be negative.`);
    if (g.inflation_pct !== null && (g.inflation_pct < -10 || g.inflation_pct > 40)) {
      errors.push(`Inflation rate for "${g.event}" is out of range.`);
    }
  }

  if (a.withdrawalTaxPct < 0 || a.withdrawalTaxPct >= 99) {
    errors.push('Withdrawal tax must be between 0% and 98.9%.');
  }
  if (a.doubleDownMultiplier <= 0 || a.scaleBackMultiplier <= 0) {
    errors.push('Lifestyle multipliers must be positive.');
  }
  for (const key of ['best', 'base', 'worst']) {
    const s = a[key];
    if (s.preReturnPct <= -99 || s.postReturnPct <= -99 || s.inflationPct <= -99) {
      errors.push(`${s.label} rates must be greater than -99%.`);
    }
  }

  return {
    valid: missingFields.length === 0 && errors.length === 0,
    missingFields,
    followUpQuestions: buildFollowUpQuestions(missingFields),
    errors,
    normalizedProfile: p,
    goals,
    assumptions: a,
  };
}

export function getAllocationAtAge(age, currentAge, retireAge, risk) {
  const safeRisk = ['low', 'medium', 'high'].includes(risk) ? risk : 'medium';
  const startEquity = { low: 52, medium: 72, high: 88 }[safeRisk];
  const retireEquity = { low: 32, medium: 46, high: 60 }[safeRisk];
  const lateEquity = { low: 18, medium: 28, high: 38 }[safeRisk];
  const startCash = { low: 10, medium: 6, high: 5 }[safeRisk];
  const lateCash = { low: 18, medium: 14, high: 10 }[safeRisk];

  let equity;
  let cash;
  if (age <= retireAge) {
    const t = retireAge > currentAge ? Math.max(0, Math.min(1, (age - currentAge) / (retireAge - currentAge))) : 1;
    equity = startEquity + (retireEquity - startEquity) * t;
    cash = startCash + ((startCash + lateCash) / 2 - startCash) * t;
  } else {
    const t = Math.max(0, Math.min(1, (age - retireAge) / Math.max(1, 90 - retireAge)));
    equity = retireEquity + (lateEquity - retireEquity) * t;
    cash = (startCash + lateCash) / 2 + (lateCash - (startCash + lateCash) / 2) * t;
  }

  const eq = Math.round(equity);
  const ca = Math.round(cash);
  const debt = Math.max(0, 100 - eq - ca);
  return { age, equity: eq, debt, cash: ca };
}

function buildGoalCostByYearOffset(goals, planYear, inflation) {
  const map = new Map();
  for (const goal of goals) {
    if (!goal || goal.cost_today <= 0 || goal.year === null) continue;
    const y = goal.year - planYear;
    if (y < 0) continue;
    const gf = goal.inflation_pct !== null && goal.inflation_pct !== undefined
      ? goal.inflation_pct / 100
      : inflation;
    const futureCost = goal.cost_today * Math.pow(1 + gf, y);
    const bucket = map.get(y) || { amount: 0, labels: [] };
    bucket.amount += futureCost;
    bucket.labels.push(goal.event);
    map.set(y, bucket);
  }
  return map;
}

function getActiveEmiAnnual(loans, year) {
  let total = 0;
  for (const loan of loans) {
    if (loan.monthly_emi > 0 && loan.end_year >= year) total += loan.monthly_emi * 12;
  }
  return total;
}

function getOtherIncomeAnnual(otherIncome, year, yOffset, inflation) {
  let total = 0;
  for (const stream of otherIncome) {
    if (stream.monthly_amount <= 0) continue;
    if (year < stream.start_year) continue;
    if (stream.end_year !== null && year > stream.end_year) continue;
    const factor = stream.grows_with_inflation ? Math.pow(1 + inflation, yOffset) : 1;
    total += stream.monthly_amount * 12 * factor;
  }
  return total;
}

// Single authoritative deterministic simulation function used by every screen & scenario.
export function runSingleSimulation({
  planYear,
  currentAge,
  retireAge,
  planEndAge,
  liquidInvestments,
  monthlyInvestment,
  annualStepUp,
  monthlyExpenses,
  styleMultiplier,
  withdrawalTax,
  preReturn,
  postReturn,
  inflation,
  goals = [],
  loans = [],
  otherIncome = [],
  lockInAssets = [],
  includeSeries = true,
}) {
  const yR = retireAge - currentAge;
  const yL = planEndAge - currentAge;
  const maxAge = Math.max(planEndAge, 100);
  const maxYears = Math.max(yL, maxAge - currentAge);
  const rm = Math.pow(1 + preReturn, 1 / 12) - 1;
  const goalMap = buildGoalCostByYearOffset(goals, planYear, inflation);

  const lockedState = lockInAssets.map((asset) => ({
    ...asset,
    currentBalance: Math.max(0, asset.balance),
    rate: asset.rate_pct / 100,
    unlocked: false,
  }));

  let B = Math.max(0, liquidInvestments);
  let projectedCorpus = B;
  let lockedAtRetirement = 0;
  let requiredCorpus = 0;
  let requiredCorpus100 = 0;
  let depletionAge = null;
  const series = includeSeries ? [] : null;

  for (let y = 0; y < maxYears; y += 1) {
    const year = planYear + y;
    const age = currentAge + y;
    const Gy = goalMap.get(y)?.amount || 0;
    const emiAnnual = getActiveEmiAnnual(loans, year);
    const otherIncomeAnnual = getOtherIncomeAnnual(otherIncome, year, y, inflation);

    // Unlock any lock-in assets reaching availability date at start of year
    let unlockedTransfer = 0;
    let lockedBalanceStart = 0;
    for (const asset of lockedState) {
      if (!asset.unlocked && year >= asset.available_year) {
        unlockedTransfer += asset.currentBalance;
        B += asset.currentBalance;
        asset.currentBalance = 0;
        asset.unlocked = true;
      }
      lockedBalanceStart += asset.currentBalance;
    }

    if (y === yR) {
      projectedCorpus = B;
      lockedAtRetirement = lockedBalanceStart;
    }

    const startCorpus = B;
    let contribution = 0;
    let withdrawal = 0;

    if (y < yR) {
      // Before retirement: subtract goals at start of year, then 12 months of compounding
      B -= Gy;
      const monthlyContrib = Math.max(0, monthlyInvestment) * Math.pow(1 + annualStepUp, y);
      for (let m = 0; m < 12; m += 1) {
        B = B * (1 + rm) + monthlyContrib;
      }
      contribution = monthlyContrib * 12;
      if (B < 0 && depletionAge === null) depletionAge = age;
    } else {
      // After retirement: subtract W(y) + G(y) at start of year, then grow by (1 + rp)
      const livingSpendAnnual = monthlyExpenses * 12 * styleMultiplier * Math.pow(1 + inflation, y);
      const netAnnualNeed = Math.max(0, livingSpendAnnual + emiAnnual - otherIncomeAnnual);
      withdrawal = netAnnualNeed / (1 - withdrawalTax);

      if (y < yL) {
        requiredCorpus += (withdrawal + Gy) / Math.pow(1 + postReturn, y - yR);
      }
      if (y < 100 - currentAge) {
        requiredCorpus100 += (withdrawal + Gy) / Math.pow(1 + postReturn, y - yR);
      }

      B = B - withdrawal - Gy;
      if (B < 0 && depletionAge === null) depletionAge = age;
      B *= 1 + postReturn;
      if (B < 0 && depletionAge === null) depletionAge = age;
    }

    // Compound still-locked assets with their own return rate
    let lockedBalanceEnd = 0;
    for (const asset of lockedState) {
      if (!asset.unlocked) {
        const assetMonthlyRate = Math.pow(1 + asset.rate, 1 / 12) - 1;
        const assetMonthlyContrib = y < yR ? Math.max(0, asset.monthly_contribution) : 0;
        if (assetMonthlyContrib > 0) {
          for (let m = 0; m < 12; m += 1) {
            asset.currentBalance = asset.currentBalance * (1 + assetMonthlyRate) + assetMonthlyContrib;
          }
        } else {
          asset.currentBalance *= 1 + asset.rate;
        }
      }
      lockedBalanceEnd += asset.currentBalance;
    }

    if (series) {
      series.push({
        age,
        year,
        corpus: Math.round(Math.max(0, startCorpus)),
        rawStartCorpus: Math.round(startCorpus),
        endCorpus: Math.round(Math.max(0, B)),
        rawEndCorpus: Math.round(B),
        contribution: Math.round(contribution),
        withdrawal: Math.round(withdrawal),
        milestone: Math.round(Gy),
        totalOutflow: Math.round(withdrawal + Gy),
        emiAnnual: Math.round(emiAnnual),
        otherIncomeAnnual: Math.round(otherIncomeAnnual),
        lockedBalance: Math.round(lockedBalanceEnd),
        unlockedTransfer: Math.round(unlockedTransfer),
      });
    }
  }

  // If retiring beyond maxYears (edge case), ensure P is captured
  if (yR >= maxYears) {
    projectedCorpus = B;
    lockedAtRetirement = lockedState.reduce((sum, a) => sum + a.currentBalance, 0);
  }

  const fundedPctRaw = requiredCorpus > 0 ? (projectedCorpus / requiredCorpus) * 100 : 100;
  const fundedPct = Math.round(fundedPctRaw * 10) / 10;
  const planFailed = depletionAge !== null && depletionAge < planEndAge;
  const inflationAdjustedMonthlyIncome = monthlyExpenses * styleMultiplier * Math.pow(1 + inflation, Math.max(0, yR));

  return {
    preReturn,
    postReturn,
    inflation,
    projectedCorpus: Math.round(projectedCorpus),
    rawProjectedCorpus: projectedCorpus,
    lockedAtRetirement: Math.round(lockedAtRetirement),
    totalWealthAtRetirement: Math.round(projectedCorpus + lockedAtRetirement),
    requiredCorpus: Math.round(requiredCorpus),
    rawRequiredCorpus: requiredCorpus,
    requiredCorpus100: Math.round(requiredCorpus100),
    fundingGap: Math.round(requiredCorpus - projectedCorpus),
    fundedPct,
    readinessScore: Math.round(fundedPct),
    depletionAge,
    planFailed,
    todayMonthlyIncome: Math.round(monthlyExpenses * styleMultiplier),
    inflationAdjustedMonthlyIncome: Math.round(inflationAdjustedMonthlyIncome),
    series,
  };
}

function solveExtraMonthlySaving(simParams, baseSim) {
  const shortfall = Math.max(0, baseSim.rawRequiredCorpus - baseSim.rawProjectedCorpus);
  if (shortfall <= 0) return { extraMonthlySaving: 0, risePerRupeeMonthly: 0 };
  if (simParams.retireAge <= simParams.currentAge) {
    return { extraMonthlySaving: Math.round(shortfall), risePerRupeeMonthly: 0 };
  }
  const plusOne = runSingleSimulation({
    ...simParams,
    monthlyInvestment: simParams.monthlyInvestment + 1,
    includeSeries: false,
  });
  const F = plusOne.rawProjectedCorpus - baseSim.rawProjectedCorpus;
  const extra = F > 0 ? shortfall / F : shortfall;
  return {
    extraMonthlySaving: Math.round(extra),
    risePerRupeeMonthly: Math.round(F * 100) / 100,
  };
}

function solveAffordability(simParams, baseSim, extraMonthlySaving, monthlyIncome, currentMonthlyEmi) {
  const surplus = monthlyIncome - simParams.monthlyExpenses - currentMonthlyEmi - simParams.monthlyInvestment;
  const affordable = extraMonthlySaving <= Math.max(0, surplus) && (extraMonthlySaving === 0 || surplus >= 0);

  let laterRetirementAge = null;
  let lowerMonthlySpend = null;
  let message = extraMonthlySaving === 0
    ? 'Your current monthly investment covers this scenario’s target corpus.'
    : affordable
      ? 'The extra monthly saving fits within your current monthly surplus.'
      : 'Saving alone cannot fix this plan. Consider retiring later or lowering monthly spending.';

  if (!affordable && extraMonthlySaving > 0) {
    const maxRetireCandidate = Math.max(DEFAULT_ASSUMPTIONS.freedomMaxAge, simParams.planEndAge - 1);
    for (let rCand = simParams.retireAge + 1; rCand <= maxRetireCandidate; rCand += 1) {
      if (rCand >= simParams.planEndAge) break;
      const cand = runSingleSimulation({ ...simParams, retireAge: rCand, includeSeries: false });
      if (cand.rawProjectedCorpus >= cand.rawRequiredCorpus && !cand.planFailed) {
        laterRetirementAge = rCand;
        break;
      }
    }

    // Bisection for highest monthly spend E (today's currency) where P >= C at chosen R
    const worksAtSpend = (eVal) => {
      const cand = runSingleSimulation({ ...simParams, monthlyExpenses: eVal, includeSeries: false });
      return cand.rawProjectedCorpus >= cand.rawRequiredCorpus && !cand.planFailed;
    };
    if (worksAtSpend(0)) {
      let lo = 0;
      let hi = simParams.monthlyExpenses;
      for (let i = 0; i < 40; i += 1) {
        const mid = (lo + hi) / 2;
        if (worksAtSpend(mid)) lo = mid;
        else hi = mid;
      }
      lowerMonthlySpend = Math.round(lo);
    } else {
      lowerMonthlySpend = 0;
    }
  }

  return {
    monthlyIncome: Math.round(monthlyIncome),
    currentMonthlyEmi: Math.round(currentMonthlyEmi),
    surplus: Math.round(surplus),
    extraMonthlySaving: Math.round(extraMonthlySaving),
    affordable,
    message,
    laterRetirementAge,
    lowerMonthlySpend,
  };
}

export function calculateGoalPlan({ goals, planYear, preReturn, baseInflation }) {
  const rm = Math.pow(1 + preReturn, 1 / 12) - 1;
  return goals.map((goal) => {
    const yearsAway = goal.year !== null ? Math.max(0, goal.year - planYear) : 0;
    const inflRate = goal.inflation_pct !== null && goal.inflation_pct !== undefined
      ? goal.inflation_pct / 100
      : baseInflation;
    const futureCost = goal.cost_today * Math.pow(1 + inflRate, yearsAway);
    const months = yearsAway * 12;
    let monthlySavingNeeded = 0;
    if (futureCost > 0) {
      if (months <= 0) monthlySavingNeeded = futureCost;
      else if (Math.abs(rm) < 1e-9) monthlySavingNeeded = futureCost / months;
      else monthlySavingNeeded = (futureCost * rm) / (Math.pow(1 + rm, months) - 1);
    }
    return {
      event: goal.event,
      event_type: goal.event_type,
      year: goal.year,
      age: goal.age,
      yearsAway,
      costToday: Math.round(goal.cost_today),
      inflationPct: Math.round(inflRate * 1000) / 10,
      usesCustomInflation: goal.inflation_pct !== null && goal.inflation_pct !== undefined,
      futureCost: Math.round(futureCost),
      monthlySavingNeeded: Math.round(monthlySavingNeeded),
      origin: goal.origin,
      expense_basis: goal.expense_basis,
    };
  });
}

// Deterministic seeded PRNG (Mulberry32)
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStandardNormalMatrix(trials, numYears, seed) {
  const rng = mulberry32(seed);
  const matrix = new Float64Array(trials * numYears);
  for (let i = 0; i < matrix.length; i += 2) {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    const mag = Math.sqrt(-2 * Math.log(u1));
    matrix[i] = mag * Math.cos(2 * Math.PI * u2);
    if (i + 1 < matrix.length) {
      matrix[i + 1] = mag * Math.sin(2 * Math.PI * u2);
    }
  }
  return matrix;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return Math.round(sorted[idx]);
}

// Reuses the exact same Z matrix across scenario comparisons, Freedom Age, and Safe Spend checks.
function runMonteCarloCore({
  trials,
  zMatrix,
  zStride,
  planYear,
  currentAge,
  retireAge,
  maxAge,
  liquidInvestments,
  monthlyInvestment,
  annualStepUp,
  monthlyExpenses,
  styleMultiplier,
  withdrawalTax,
  preReturn,
  postReturn,
  inflation,
  preVol,
  postVol,
  goals,
  loans,
  otherIncome,
  lockInAssets,
  collectBands = false,
}) {
  const yR = retireAge - currentAge;
  const numYears = Math.max(1, maxAge - currentAge);
  const sPre = preVol / (1 + preReturn);
  const sPost = postVol / (1 + postReturn);
  const logPre = Math.log(1 + preReturn);
  const logPost = Math.log(1 + postReturn);

  // Precompute annual deterministic cashflow vectors once (shared by all 10,000 trials)
  const goalMap = buildGoalCostByYearOffset(goals, planYear, inflation);
  const goalOutflow = new Float64Array(numYears);
  const contribBase = new Float64Array(numYears);
  const withdrawBase = new Float64Array(numYears);
  const unlockedByYear = new Float64Array(numYears);

  const lockedState = lockInAssets.map((asset) => ({
    balance: Math.max(0, asset.balance),
    rate: asset.rate_pct / 100,
    monthlyRate: Math.pow(1 + asset.rate_pct / 100, 1 / 12) - 1,
    monthlyContribution: Math.max(0, asset.monthly_contribution),
    availableYear: asset.available_year,
    unlocked: false,
  }));

  for (let y = 0; y < numYears; y += 1) {
    const year = planYear + y;
    let unlocked = 0;
    for (const asset of lockedState) {
      if (!asset.unlocked && year >= asset.availableYear) {
        unlocked += asset.balance;
        asset.balance = 0;
        asset.unlocked = true;
      }
    }
    unlockedByYear[y] = unlocked;
    goalOutflow[y] = goalMap.get(y)?.amount || 0;
    contribBase[y] = Math.max(0, monthlyInvestment) * Math.pow(1 + annualStepUp, y);

    const emiAnnual = getActiveEmiAnnual(loans, year);
    const otherIncomeAnnual = getOtherIncomeAnnual(otherIncome, year, y, inflation);
    const livingSpendAnnual = monthlyExpenses * 12 * styleMultiplier * Math.pow(1 + inflation, y);
    withdrawBase[y] = Math.max(0, livingSpendAnnual + emiAnnual - otherIncomeAnnual) / (1 - withdrawalTax);

    for (const asset of lockedState) {
      if (!asset.unlocked) {
        if (y < yR && asset.monthlyContribution > 0) {
          for (let m = 0; m < 12; m += 1) {
            asset.balance = asset.balance * (1 + asset.monthlyRate) + asset.monthlyContribution;
          }
        } else {
          asset.balance *= 1 + asset.rate;
        }
      }
    }
  }

  const balancesByYear = collectBands
    ? Array.from({ length: numYears }, () => new Float64Array(trials))
    : null;

  let survive90 = 0;
  let survive95 = 0;
  let survive100 = 0;

  for (let t = 0; t < trials; t += 1) {
    let B = Math.max(0, liquidInvestments);
    let depletedAt = null;
    const rowOffset = t * zStride;

    for (let y = 0; y < numYears; y += 1) {
      B += unlockedByYear[y];
      if (balancesByYear) balancesByYear[y][t] = Math.max(0, B);
      const Gy = goalOutflow[y];
      const z = zMatrix[rowOffset + y];

      if (y < yR) {
        B -= Gy;
        const h = Math.exp(logPre + sPre * z);
        const factor = Math.abs(h - 1) < 1e-9 ? 12 : (h - 1) / (Math.pow(h, 1 / 12) - 1);
        B = B * h + contribBase[y] * factor;
        if (B < 0 && depletedAt === null) depletedAt = currentAge + y;
      } else {
        B = B - withdrawBase[y] - Gy;
        if (B < 0 && depletedAt === null) depletedAt = currentAge + y;
        const h = Math.exp(logPost + sPost * z);
        B *= h;
        if (B < 0 && depletedAt === null) depletedAt = currentAge + y;
      }
    }

    if (depletedAt === null || depletedAt >= 90) survive90 += 1;
    if (depletedAt === null || depletedAt >= 95) survive95 += 1;
    if (depletedAt === null || depletedAt >= 100) survive100 += 1;
  }

  let bands = null;
  if (balancesByYear) {
    bands = [];
    for (let y = 0; y < numYears; y += 1) {
      const sorted = Array.from(balancesByYear[y]).sort((a, b) => a - b);
      bands.push({
        age: currentAge + y,
        p10: percentile(sorted, 0.1),
        p25: percentile(sorted, 0.25),
        p50: percentile(sorted, 0.5),
        p75: percentile(sorted, 0.75),
        p90: percentile(sorted, 0.9),
      });
    }
  }

  const p90 = Math.round((survive90 / trials) * 1000) / 10;
  const p95 = Math.round((survive95 / trials) * 1000) / 10;
  const p100 = Math.round((survive100 / trials) * 1000) / 10;

  return {
    trials,
    probability90: p90,
    probability95: p95,
    probability100: p100,
    probability90Rounded: Math.round(p90),
    probability95Rounded: Math.round(p95),
    probability100Rounded: Math.round(p100),
    bands,
  };
}

function buildFreedomDeltaReason(currentInputs, prev) {
  if (!prev) return null;
  const reasons = [];
  if (Number.isFinite(prev.monthlyInvestment) && Math.abs(currentInputs.monthlyInvestment - prev.monthlyInvestment) >= 100) {
    const diff = currentInputs.monthlyInvestment - prev.monthlyInvestment;
    reasons.push(`monthly investment ${diff > 0 ? 'rose' : 'dropped'} by ${formatMoney(Math.abs(diff), currentInputs.currency)}`);
  }
  if (Number.isFinite(prev.monthlyExpenses) && Math.abs(currentInputs.monthlyExpenses - prev.monthlyExpenses) >= 100) {
    const diff = currentInputs.monthlyExpenses - prev.monthlyExpenses;
    reasons.push(`monthly expenses ${diff > 0 ? 'rose' : 'dropped'} by ${formatMoney(Math.abs(diff), currentInputs.currency)}`);
  }
  if (Number.isFinite(prev.liquidInvestments) && Math.abs(currentInputs.liquidInvestments - prev.liquidInvestments) >= 1000) {
    const diff = currentInputs.liquidInvestments - prev.liquidInvestments;
    reasons.push(`starting investments ${diff > 0 ? 'increased' : 'decreased'} by ${formatMoney(Math.abs(diff), currentInputs.currency)}`);
  }
  if (Number.isFinite(prev.goalsTotalToday) && Math.abs(currentInputs.goalsTotalToday - prev.goalsTotalToday) >= 1000) {
    const diff = currentInputs.goalsTotalToday - prev.goalsTotalToday;
    reasons.push(`planned goals ${diff > 0 ? 'increased' : 'decreased'} by ${formatMoney(Math.abs(diff), currentInputs.currency)} (today’s ${currentInputs.currency === 'INR' ? 'rupees' : currentInputs.currency})`);
  }
  if (Number.isFinite(prev.retireAge) && currentInputs.retireAge !== prev.retireAge) {
    reasons.push(`target retirement age moved from ${prev.retireAge} to ${currentInputs.retireAge}`);
  }
  return reasons.length > 0 ? reasons.join(', ') : 'updated assumptions or milestone timing';
}

function buildAdequacy({ profile, goals, planYear, basePostReturn, baseInflation }) {
  const currentMonthlyEmi = profile.loans
    .filter((l) => l.end_year >= planYear)
    .reduce((sum, l) => sum + l.monthly_emi, 0);
  const essentialMonthly = profile.monthly_expenses + currentMonthlyEmi;
  const liquidAssets = profile.liquid_investments + (profile.emergency_cash || 0);
  const runwayMonths = essentialMonthly > 0
    ? Math.round((liquidAssets / essentialMonthly) * 10) / 10
    : null;

  const emergencyMonths = essentialMonthly > 0 && profile.emergency_cash !== null
    ? Math.round((profile.emergency_cash / essentialMonthly) * 10) / 10
    : null;
  const emergencyTargetMin = Math.round(essentialMonthly * 6);
  const emergencyTargetMax = Math.round(essentialMonthly * 12);
  let emergencyStatus = 'verify';
  if (emergencyMonths !== null) {
    if (emergencyMonths >= 6) emergencyStatus = 'strong';
    else if (emergencyMonths >= 3) emergencyStatus = 'partial';
    else emergencyStatus = 'gap';
  }

  const india = isIndiaContext(profile.place, profile.currency);
  const hasDependents = profile.dependents.length > 0;
  const healthTarget = india
    ? (hasDependents ? 2_000_000 : 1_000_000)
    : Math.round(Math.max(100_000, profile.monthly_expenses * 24));
  let healthStatus = 'verify';
  if (profile.health_cover !== null) {
    if (profile.health_cover >= healthTarget) healthStatus = 'strong';
    else if (profile.health_cover >= healthTarget * 0.5) healthStatus = 'partial';
    else healthStatus = 'gap';
  }

  // Life cover gap = max(0, PV(dependents' expenses until independent) + loans + unfunded goals - liquid assets - existing cover)
  let pvDependents = 0;
  let missingDependentExpenses = false;
  for (const dep of profile.dependents) {
    if (dep.age === null || dep.age >= dep.independent_age) continue;
    if (dep.monthly_expense_today === null) {
      missingDependentExpenses = true;
      continue;
    }
    const yearsLeft = Math.max(0, Math.round(dep.independent_age - dep.age));
    for (let y = 0; y < yearsLeft; y += 1) {
      pvDependents += (dep.monthly_expense_today * 12 * Math.pow(1 + baseInflation, y)) / Math.pow(1 + basePostReturn, y);
    }
  }

  let loansOutstanding = 0;
  for (const loan of profile.loans) {
    if (loan.end_year < planYear) continue;
    if (loan.outstanding_principal !== null) {
      loansOutstanding += loan.outstanding_principal;
    } else if (loan.monthly_emi > 0) {
      const yearsLeft = Math.max(1, loan.end_year - planYear + 1);
      for (let y = 0; y < yearsLeft; y += 1) {
        loansOutstanding += (loan.monthly_emi * 12) / Math.pow(1 + basePostReturn, y);
      }
    }
  }

  const unfundedGoals = goals
    .filter((g) => g.year === null || g.year >= planYear)
    .reduce((sum, g) => sum + Math.max(0, g.cost_today), 0);

  const grossLifeNeed = pvDependents + loansOutstanding + unfundedGoals;
  const existingLifeCover = profile.life_cover || 0;
  const lifeGap = Math.max(0, Math.round(grossLifeNeed - liquidAssets - existingLifeCover));
  let lifeStatus = 'verify';
  if (profile.life_cover !== null) {
    if (lifeGap === 0) lifeStatus = 'strong';
    else if (existingLifeCover >= Math.max(1, grossLifeNeed - liquidAssets) * 0.5) lifeStatus = 'partial';
    else lifeStatus = 'gap';
  }

  return {
    essentialMonthly: Math.round(essentialMonthly),
    currentMonthlyEmi: Math.round(currentMonthlyEmi),
    liquidAssets: Math.round(liquidAssets),
    runwayMonths,
    emergency: {
      label: 'Emergency fund',
      stated: profile.emergency_cash !== null ? Math.round(profile.emergency_cash) : null,
      target: emergencyTargetMin,
      targetMax: emergencyTargetMax,
      months: emergencyMonths,
      monthsTargetMin: 6,
      monthsTargetMax: 12,
      monthsTarget: 6,
      status: emergencyStatus,
      coveragePct: emergencyMonths !== null ? Math.min(100, Math.round((emergencyMonths / 6) * 100)) : null,
      benchmarkNote: 'Target 6 to 12 months of essential spending plus loan EMIs in liquid cash.',
    },
    health: {
      label: 'Health insurance',
      stated: profile.health_cover !== null ? Math.round(profile.health_cover) : null,
      target: healthTarget,
      status: healthStatus,
      coveragePct: profile.health_cover !== null && healthTarget > 0 ? Math.min(100, Math.round((profile.health_cover / healthTarget) * 100)) : null,
      benchmarkNote: india
        ? (hasDependents ? 'Family floater benchmark (₹20L today’s rupees) for dependents.' : 'Individual health cover benchmark (₹10L today’s rupees).')
        : 'Medical cover benchmark (~24 months of expenses in today’s money).',
    },
    life: {
      label: 'Life / term cover',
      stated: profile.life_cover !== null ? Math.round(profile.life_cover) : null,
      target: Math.max(0, Math.round(grossLifeNeed - liquidAssets)),
      grossNeed: Math.round(grossLifeNeed),
      pvDependents: Math.round(pvDependents),
      loansOutstanding: Math.round(loansOutstanding),
      unfundedGoals: Math.round(unfundedGoals),
      liquidAssetsDeducted: Math.round(liquidAssets),
      gap: lifeGap,
      missingDependentExpenses,
      status: lifeStatus,
      coveragePct: profile.life_cover !== null && Math.max(0, grossLifeNeed - liquidAssets) > 0
        ? Math.min(100, Math.round((existingLifeCover / Math.max(1, grossLifeNeed - liquidAssets)) * 100))
        : (profile.life_cover !== null ? 100 : null),
      benchmarkNote: 'PV of dependents’ expenses until independent + loans + unfunded goals − liquid assets − existing cover (today’s money, min 0).',
    },
  };
}

export function computeRetirementReport({
  profile: rawProfile,
  events = [],
  assumptions: rawAssumptions = {},
  planYear = new Date().getFullYear(),
  previousFreedom = null,
} = {}) {
  const validation = validatePlanInputs(rawProfile, events, rawAssumptions, planYear);
  if (!validation.valid) {
    const parts = [];
    if (validation.missingFields.length) parts.push(`Missing required fields: ${validation.missingFields.join(', ')}`);
    if (validation.errors.length) parts.push(validation.errors.join(' '));
    const err = new Error(parts.join('. '));
    err.status = 422;
    err.missingFields = validation.missingFields;
    err.followUpQuestions = validation.followUpQuestions;
    err.validationErrors = validation.errors;
    throw err;
  }

  const profile = validation.normalizedProfile;
  const goals = validation.goals;
  const a = validation.assumptions;

  const currentAge = profile.current_age;
  const retireAge = profile.target_retirement_age;
  const planEndAge = profile.plan_end_age;
  const styleMultiplier = profile.retirement_style === 'double_down'
    ? a.doubleDownMultiplier
    : a.scaleBackMultiplier;
  const withdrawalTax = a.withdrawalTaxPct / 100;
  const annualStepUp = (profile.annual_step_up_pct || 0) / 100;

  const sharedBaseParams = {
    planYear,
    currentAge,
    retireAge,
    planEndAge,
    liquidInvestments: profile.liquid_investments,
    monthlyInvestment: profile.monthly_investment,
    annualStepUp,
    monthlyExpenses: profile.monthly_expenses,
    styleMultiplier,
    withdrawalTax,
    goals,
    loans: profile.loans,
    otherIncome: profile.other_income,
    lockInAssets: profile.lock_in_assets,
  };

  const currentMonthlyEmi = profile.loans
    .filter((l) => l.end_year >= planYear)
    .reduce((sum, l) => sum + l.monthly_emi, 0);

  const runScenarioBundle = (cfg) => {
    const params = {
      ...sharedBaseParams,
      preReturn: cfg.preReturnPct / 100,
      postReturn: cfg.postReturnPct / 100,
      inflation: cfg.inflationPct / 100,
    };
    const sim = runSingleSimulation({ ...params, includeSeries: true });
    const { extraMonthlySaving, risePerRupeeMonthly } = solveExtraMonthlySaving(params, sim);
    const affordability = solveAffordability(params, sim, extraMonthlySaving, profile.monthly_income, currentMonthlyEmi);
    return {
      ...sim,
      extraMonthlySaving,
      risePerRupeeMonthly,
      affordability,
    };
  };

  const best = runScenarioBundle(a.best);
  const base = runScenarioBundle(a.base);
  const worst = runScenarioBundle(a.worst);

  const goalPlans = calculateGoalPlan({
    goals,
    planYear,
    preReturn: a.base.preReturnPct / 100,
    baseInflation: a.base.inflationPct / 100,
  });

  const goalsTotalToday = goals.reduce((sum, g) => sum + g.cost_today, 0);

  // Monte Carlo (10,000 trials, fixed seed, shared normal matrix Z reused across all comparisons)
  const trials = DEFAULT_ASSUMPTIONS.monteCarloTrials;
  const maxAge = Math.max(planEndAge, 100);
  const zStride = Math.max(1, maxAge - currentAge);
  const zMatrix = createStandardNormalMatrix(trials, zStride, DEFAULT_ASSUMPTIONS.monteCarloSeed);
  const preVol = a.preVolPct / 100;
  const postVol = a.postVolPct / 100;
  const baseInflation = a.base.inflationPct / 100;

  const mcParams = {
    trials,
    zMatrix,
    zStride,
    planYear,
    currentAge,
    retireAge,
    maxAge,
    liquidInvestments: profile.liquid_investments,
    monthlyInvestment: profile.monthly_investment,
    annualStepUp,
    monthlyExpenses: profile.monthly_expenses,
    styleMultiplier,
    withdrawalTax,
    inflation: baseInflation,
    preVol,
    postVol,
    goals,
    loans: profile.loans,
    otherIncome: profile.other_income,
    lockInAssets: profile.lock_in_assets,
  };

  const monteCarlo = runMonteCarloCore({
    ...mcParams,
    preReturn: a.base.preReturnPct / 100,
    postReturn: a.base.postReturnPct / 100,
    collectBands: true,
  });

  const worstMonteCarlo = runMonteCarloCore({
    ...mcParams,
    preReturn: a.worst.preReturnPct / 100,
    postReturn: a.worst.postReturnPct / 100,
    collectBands: false,
  });

  // Freedom Age: earliest retirement age (<= 75) with >= 85% MC success to age 95
  const threshold = DEFAULT_ASSUMPTIONS.successThresholdPct;
  let freedomAge = null;
  let freedomSuccessPct = null;
  for (let rCand = currentAge + 1; rCand <= DEFAULT_ASSUMPTIONS.freedomMaxAge; rCand += 1) {
    const check = runMonteCarloCore({
      ...mcParams,
      retireAge: rCand,
      preReturn: a.base.preReturnPct / 100,
      postReturn: a.base.postReturnPct / 100,
      collectBands: false,
    });
    if (check.probability95 >= threshold) {
      freedomAge = rCand;
      freedomSuccessPct = check.probability95;
      break;
    }
  }

  // Safe monthly spend: highest spend (today's currency) giving >= 85% MC success to 95 at chosen R, k = 1
  const safeSpendWorks = (spendVal) => {
    const check = runMonteCarloCore({
      ...mcParams,
      monthlyExpenses: spendVal,
      styleMultiplier: 1,
      preReturn: a.base.preReturnPct / 100,
      postReturn: a.base.postReturnPct / 100,
      collectBands: false,
    });
    return check.probability95 >= threshold;
  };

  let safeMonthlySpend = 0;
  if (safeSpendWorks(0)) {
    let lo = 0;
    let hi = Math.max(profile.monthly_expenses * 2, 100_000);
    let guard = 0;
    while (safeSpendWorks(hi) && guard < 10) {
      hi *= 2;
      guard += 1;
    }
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      if (safeSpendWorks(mid)) lo = mid;
      else hi = mid;
    }
    safeMonthlySpend = Math.round(lo);
  }

  const adequacy = buildAdequacy({
    profile,
    goals,
    planYear,
    basePostReturn: a.base.postReturnPct / 100,
    baseInflation,
  });

  const deltaYears = freedomAge !== null && Number.isFinite(previousFreedom?.freedomAge)
    ? freedomAge - previousFreedom.freedomAge
    : null;
  const currentFreedomSummary = {
    freedomAge,
    monthlyInvestment: Math.round(profile.monthly_investment),
    monthlyExpenses: Math.round(profile.monthly_expenses),
    liquidInvestments: Math.round(profile.liquid_investments),
    retireAge,
    goalsTotalToday: Math.round(goalsTotalToday),
  };
  const deltaReason = deltaYears !== null && deltaYears !== 0
    ? buildFreedomDeltaReason({ ...currentFreedomSummary, currency: profile.currency }, previousFreedom)
    : null;

  const freedomHeadline = freedomAge !== null
    ? `You can retire at ${freedomAge}. Your target is ${retireAge}.`
    : `No retirement age up to 75 reaches ${threshold}% success to age 95 with these inputs. Your target is ${retireAge}.`;

  const glidePath = [];
  for (let age = currentAge; age <= maxAge; age += 1) {
    glidePath.push(getAllocationAtAge(age, currentAge, retireAge, profile.risk_appetite));
  }

  const allDeterministicSurvive = !best.planFailed && !base.planFailed && !worst.planFailed;
  const allDeterministicFunded = best.fundedPct >= 100 && base.fundedPct >= 100 && worst.fundedPct >= 100;

  return {
    generatedAt: new Date().toISOString(),
    planYear,
    inputs: {
      currentAge,
      retireAge,
      planEndAge,
      yearsToRetire: retireAge - currentAge,
      monthlyIncome: Math.round(profile.monthly_income),
      monthlyExpenses: Math.round(profile.monthly_expenses),
      currentMonthlyEmi: Math.round(currentMonthlyEmi),
      monthlyInvestment: Math.round(profile.monthly_investment),
      currentMonthlySavings: Math.round(profile.monthly_investment),
      annualStepUpPct: profile.annual_step_up_pct || 0,
      liquidInvestments: Math.round(profile.liquid_investments),
      currentSavings: Math.round(profile.liquid_investments),
      emergencyCash: profile.emergency_cash !== null ? Math.round(profile.emergency_cash) : null,
      healthCover: profile.health_cover !== null ? Math.round(profile.health_cover) : null,
      lifeCover: profile.life_cover !== null ? Math.round(profile.life_cover) : null,
      retirementStyle: profile.retirement_style,
      savingTypes: profile.saving_types || '',
      riskAppetite: profile.risk_appetite,
      place: profile.place,
      currency: profile.currency,
      retireMonthlyToday: Math.round(profile.monthly_expenses * styleMultiplier),
      goalsTotalToday: Math.round(goalsTotalToday),
      loans: profile.loans,
      lockInAssets: profile.lock_in_assets,
      otherIncome: profile.other_income,
      dependents: profile.dependents,
    },
    assumptions: {
      currency: profile.currency,
      india: isIndiaContext(profile.place, profile.currency),
      best: a.best,
      base: a.base,
      worst: a.worst,
      preVolPct: a.preVolPct,
      postVolPct: a.postVolPct,
      doubleDownMultiplier: a.doubleDownMultiplier,
      scaleBackMultiplier: a.scaleBackMultiplier,
      styleMultiplier,
      withdrawalTaxPct: a.withdrawalTaxPct,
      monteCarloTrials: trials,
      monteCarloSeed: DEFAULT_ASSUMPTIONS.monteCarloSeed,
      successThresholdPct: threshold,
      planEndAge,
    },
    metrics: {
      projectedCorpus: base.projectedCorpus,
      requiredCorpus: base.requiredCorpus,
      requiredCorpus100: base.requiredCorpus100,
      fundingGap: base.fundingGap,
      fundedPct: base.fundedPct,
      readinessScore: base.fundedPct,
      extraMonthlySavingBase: base.extraMonthlySaving,
      extraMonthlySavingWorst: worst.extraMonthlySaving,
      monthlySavingsCurrent: Math.round(profile.monthly_investment),
      monthlySavingsNeeded: Math.round(profile.monthly_investment + base.extraMonthlySaving),
      monthlySavingsGap: base.extraMonthlySaving,
      surplusMonthly: base.affordability.surplus,
      depletionAgeBase: base.depletionAge,
      depletionAgeBest: best.depletionAge,
      depletionAgeWorst: worst.depletionAge,
      inflationAdjustedMonthlyIncome: base.inflationAdjustedMonthlyIncome,
      todayMonthlyIncome: base.todayMonthlyIncome,
      lockedAtRetirementBase: base.lockedAtRetirement,
      totalWealthAtRetirementBase: base.totalWealthAtRetirement,
      allDeterministicSurvive,
      allDeterministicFunded,
    },
    freedom: {
      freedomAge,
      freedomSuccessPct,
      targetRetirementAge: retireAge,
      thresholdPct: threshold,
      headline: freedomHeadline,
      deltaYears,
      deltaReason,
      safeMonthlySpend,
      runwayMonths: adequacy.runwayMonths,
      snapshot: currentFreedomSummary,
    },
    scenarios: { best, base, worst },
    longevity: {
      horizonAge: 100,
      bestSurvivesTo100: best.depletionAge === null,
      baseSurvivesTo100: base.depletionAge === null,
      worstSurvivesTo100: worst.depletionAge === null,
      corpusGapAt100: Math.max(0, base.requiredCorpus100 - base.projectedCorpus),
    },
    monteCarlo,
    worstMonteCarlo,
    goalPlans,
    milestones: goalPlans.map((g) => ({
      event: g.event,
      event_type: g.event_type,
      year: g.year,
      age: g.age,
      amountToday: g.costToday,
      futureCost: g.futureCost,
      inflationPct: g.inflationPct,
      monthlySavingNeeded: g.monthlySavingNeeded,
      origin: g.origin,
      expense_basis: g.expense_basis,
    })),
    glidePath,
    adequacy,
    confirmedProfile: profile,
  };
}
