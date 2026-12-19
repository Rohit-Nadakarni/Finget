// Deterministic retirement & financial life-plan engine for Fin Get.
// All math is computed here (not by the LLM); Sarvam Gemma 4 writes the narrative on top.

const INDIAN_PLACES = /\b(india|bengaluru|bangalore|mumbai|pune|delhi|gurgaon|gurugram|noida|hyderabad|chennai|kolkata|kochi|ahmedabad|jaipur|surat|chandigarh|goa|indore|lucknow|nagpur|coimbatore|mysuru|mysore|vadodara|thiruvananthapuram|trivandrum|bhopal|patna|kanpur|inr|rupee|rupees)\b/i;

export function parseMoneyAmount(input) {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input === 'number' && Number.isFinite(input) && input >= 0) return input;
  const cleaned = String(input).replace(/,/g, '').trim();
  const match = /([\d]+(?:\.\d+)?)\s*(cr|crore|crores|lakh|lakhs|lac|lacs|l\b|b\b|billion|m\b|million|k\b|thousand)?/i.exec(cleaned);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0) return null;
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
  const text = String(input || '').toLowerCase();
  const isYearly = /\b(year|yearly|annual|annually|per annum|p\.?a\.?|yr)\b|\/\s*(?:y|yr|year)\b/.test(text);
  const isMonthly = /\b(month|monthly|per month|mo)\b|\/\s*(?:m|mo|month)\b/.test(text);
  if (isYearly && !isMonthly) return amount / 12;
  if (isMonthly) return amount;
  return fallbackPeriod === 'year' ? amount / 12 : amount;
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
  const joined = [profile?.income, profile?.savings, profile?.expenses, profile?.place].filter(Boolean).join(' ');
  if (/₹|lakh|crore|\binr\b/i.test(joined) || INDIAN_PLACES.test(joined)) return 'INR';
  if (/£|\bgbp\b/i.test(joined)) return 'GBP';
  if (/€|\beur\b/i.test(joined)) return 'EUR';
  if (/\$|\busd\b/i.test(joined)) return 'USD';
  return '';
}

export function getAssumptions(profile) {
  const currency = detectCurrencyCode(profile);
  const india = isIndiaContext(profile?.place, currency);
  const risk = ['low', 'medium', 'high'].includes(profile?.risk_appetite) ? profile.risk_appetite : 'medium';

  const baseReturnTable = india
    ? { low: 0.075, medium: 0.105, high: 0.125 }
    : { low: 0.06, medium: 0.082, high: 0.10 };
  const returnSpread = { low: 0.018, medium: 0.025, high: 0.032 }[risk];
  const baseInflation = india ? 0.06 : 0.028;
  const bestInflation = india ? 0.045 : 0.02;
  const worstInflation = india ? 0.075 : 0.042;
  const preVol = { low: 0.065, medium: 0.12, high: 0.175 }[risk];
  const postVol = { low: 0.05, medium: 0.085, high: 0.115 }[risk];
  const postDrop = { low: 0.01, medium: 0.02, high: 0.028 }[risk];

  const styleMultiplier = profile?.retirement_style === 'double_down'
    ? 1.25
    : profile?.retirement_style === 'scale_back'
      ? 0.78
      : 1.0;

  return {
    currency,
    india,
    risk,
    styleMultiplier,
    preVol,
    postVol,
    scenarios: {
      best: {
        label: 'Best case',
        preReturn: baseReturnTable[risk] + returnSpread,
        postReturn: Math.max(0.03, baseReturnTable[risk] + returnSpread - postDrop),
        inflation: bestInflation,
      },
      base: {
        label: 'Base case',
        preReturn: baseReturnTable[risk],
        postReturn: Math.max(0.025, baseReturnTable[risk] - postDrop),
        inflation: baseInflation,
      },
      worst: {
        label: 'Worst case',
        preReturn: Math.max(0.025, baseReturnTable[risk] - returnSpread),
        postReturn: Math.max(0.02, baseReturnTable[risk] - returnSpread - postDrop * 0.7),
        inflation: worstInflation,
      },
    },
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

function buildEventOutflowsByAge(events, currentAge, currentYear) {
  const map = new Map();
  for (const event of events) {
    if (!event || event.event_type === 'retirement') continue;
    const amount = typeof event.expense_amount === 'number' && Number.isFinite(event.expense_amount)
      ? event.expense_amount
      : parseMoneyAmount(event.estimated_expense);
    if (!amount || amount <= 0) continue;

    let eventAge = null;
    if (Number.isFinite(event.year)) {
      eventAge = currentAge + (Math.round(event.year) - currentYear);
    } else if (Number.isFinite(event.age)) {
      eventAge = Math.round(event.age);
    }
    if (eventAge === null || eventAge < currentAge || eventAge > 100) continue;
    const bucket = map.get(eventAge) || { amount: 0, labels: [] };
    bucket.amount += amount;
    bucket.labels.push(String(event.event || 'Milestone'));
    map.set(eventAge, bucket);
  }
  return map;
}

function calcRequiredCorpusAtRetirement({
  retireAge,
  currentAge,
  horizonAge,
  retireMonthlyToday,
  postReturn,
  inflation,
  eventOutflows,
}) {
  const yearsInRetirement = Math.max(1, horizonAge - retireAge);
  const yearsToRetire = Math.max(0, retireAge - currentAge);
  const firstYearSpend = retireMonthlyToday * 12 * Math.pow(1 + inflation, yearsToRetire);
  const realReturn = (1 + postReturn) / (1 + inflation) - 1;

  let pv = Math.abs(realReturn) < 1e-6
    ? firstYearSpend * yearsInRetirement
    : firstYearSpend * ((1 - Math.pow(1 + realReturn, -yearsInRetirement)) / realReturn);

  // Add present value of post-retirement milestone expenses discounted back to retireAge
  for (let age = retireAge; age <= horizonAge; age += 1) {
    const entry = eventOutflows.get(age);
    if (!entry) continue;
    const futureOutflow = entry.amount * Math.pow(1 + inflation, age - currentAge);
    pv += futureOutflow / Math.pow(1 + postReturn, age - retireAge);
  }
  return Math.max(0, pv);
}

function simulateScenario({
  currentAge,
  currentYear,
  retireAge,
  currentSavings,
  monthlySavings,
  retireMonthlyToday,
  preReturn,
  postReturn,
  inflation,
  eventOutflows,
}) {
  const series = [];
  let corpus = Math.max(0, currentSavings);
  let projectedCorpus = corpus;
  let depletionAge = null;

  for (let age = currentAge; age <= 100; age += 1) {
    const yearsFromNow = age - currentAge;
    const year = currentYear + yearsFromNow;
    const inflationFactor = Math.pow(1 + inflation, yearsFromNow);
    const milestoneToday = eventOutflows.get(age)?.amount || 0;
    const milestoneNominal = milestoneToday * inflationFactor;

    if (age === retireAge) {
      projectedCorpus = Math.max(0, corpus);
    }

    const startCorpus = corpus;
    let contribution = 0;
    let withdrawal = 0;

    if (age < retireAge) {
      contribution = Math.max(0, monthlySavings) * 12 * inflationFactor;
      corpus = corpus * (1 + preReturn) + contribution - milestoneNominal;
    } else {
      withdrawal = retireMonthlyToday * 12 * inflationFactor;
      corpus = corpus * (1 + postReturn) - withdrawal - milestoneNominal;
      if (corpus <= 0 && depletionAge === null) {
        depletionAge = age;
      }
    }

    series.push({
      age,
      year,
      corpus: Math.round(Math.max(0, startCorpus)),
      endCorpus: Math.round(Math.max(0, corpus)),
      contribution: Math.round(contribution),
      withdrawal: Math.round(withdrawal + milestoneNominal),
      milestone: Math.round(milestoneNominal),
    });
  }

  const required95 = calcRequiredCorpusAtRetirement({
    retireAge,
    currentAge,
    horizonAge: 95,
    retireMonthlyToday,
    postReturn,
    inflation,
    eventOutflows,
  });
  const required100 = calcRequiredCorpusAtRetirement({
    retireAge,
    currentAge,
    horizonAge: 100,
    retireMonthlyToday,
    postReturn,
    inflation,
    eventOutflows,
  });

  const yearsToRetire = Math.max(0, retireAge - currentAge);
  const inflationAdjustedMonthlyIncome = retireMonthlyToday * Math.pow(1 + inflation, yearsToRetire);
  const fundingGap95 = required95 - projectedCorpus;
  const readinessScore = required95 > 0
    ? Math.max(0, Math.round((projectedCorpus / required95) * 100))
    : 100;

  return {
    preReturn,
    postReturn,
    inflation,
    projectedCorpus: Math.round(projectedCorpus),
    requiredCorpus95: Math.round(required95),
    requiredCorpus100: Math.round(required100),
    fundingGap: Math.round(fundingGap95),
    readinessScore,
    depletionAge,
    inflationAdjustedMonthlyIncome: Math.round(inflationAdjustedMonthlyIncome),
    todayMonthlyIncome: Math.round(retireMonthlyToday),
    series,
  };
}

function solveMonthlySavingsNeeded({
  currentAge,
  currentYear,
  retireAge,
  currentSavings,
  retireMonthlyToday,
  preReturn,
  postReturn,
  inflation,
  eventOutflows,
  horizonAge,
}) {
  const target = calcRequiredCorpusAtRetirement({
    retireAge,
    currentAge,
    horizonAge,
    retireMonthlyToday,
    postReturn,
    inflation,
    eventOutflows,
  });
  if (retireAge <= currentAge) {
    return currentSavings >= target ? 0 : Math.round(target - currentSavings);
  }

  const corpusAtRetire = (monthly) => {
    let c = Math.max(0, currentSavings);
    for (let age = currentAge; age < retireAge; age += 1) {
      const f = Math.pow(1 + inflation, age - currentAge);
      const outflow = (eventOutflows.get(age)?.amount || 0) * f;
      c = c * (1 + preReturn) + monthly * 12 * f - outflow;
    }
    return c;
  };

  if (corpusAtRetire(0) >= target) return 0;

  let lo = 0;
  let hi = Math.max(target / ((retireAge - currentAge) * 12), retireMonthlyToday * 4, 1000);
  while (corpusAtRetire(hi) < target && hi < target * 10) {
    hi *= 2;
  }
  for (let iter = 0; iter < 50; iter += 1) {
    const mid = (lo + hi) / 2;
    if (corpusAtRetire(mid) >= target) hi = mid;
    else lo = mid;
  }
  return Math.round(hi);
}

// Deterministic seeded PRNG (Mulberry32) so reports are reproducible for identical inputs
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

function hashSeed(input) {
  const str = JSON.stringify(input);
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return Math.round(sorted[idx]);
}

function runMonteCarlo({
  trials = 1000,
  seed,
  currentAge,
  retireAge,
  currentSavings,
  monthlySavings,
  retireMonthlyToday,
  baseScenario,
  preVol,
  postVol,
  eventOutflows,
}) {
  const rng = mulberry32(seed);
  const nextNormal = () => {
    const u1 = Math.max(1e-7, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };

  const numYears = 100 - currentAge + 1;
  const balancesByAge = Array.from({ length: numYears }, () => new Float64Array(trials));
  let survive90 = 0;
  let survive95 = 0;
  let survive100 = 0;

  for (let t = 0; t < trials; t += 1) {
    let corpus = Math.max(0, currentSavings);
    let depletedAt = null;
    for (let i = 0; i < numYears; i += 1) {
      const age = currentAge + i;
      balancesByAge[i][t] = Math.max(0, corpus);

      const f = Math.pow(1 + baseScenario.inflation, i);
      const outflow = (eventOutflows.get(age)?.amount || 0) * f;
      const mean = age < retireAge ? baseScenario.preReturn : baseScenario.postReturn;
      const vol = age < retireAge ? preVol : postVol;
      const annualReturn = Math.max(-0.52, Math.min(0.62, mean + nextNormal() * vol));

      if (age < retireAge) {
        const contrib = Math.max(0, monthlySavings) * 12 * f;
        corpus = corpus * (1 + annualReturn) + contrib - outflow;
      } else {
        const spend = retireMonthlyToday * 12 * f;
        corpus = corpus * (1 + annualReturn) - spend - outflow;
        if (corpus <= 0 && depletedAt === null) {
          depletedAt = age;
        }
      }
    }
    if (depletedAt === null || depletedAt > 90) survive90 += 1;
    if (depletedAt === null || depletedAt > 95) survive95 += 1;
    if (depletedAt === null || depletedAt > 100) survive100 += 1;
  }

  const bands = [];
  for (let i = 0; i < numYears; i += 1) {
    const sorted = Array.from(balancesByAge[i]).sort((a, b) => a - b);
    bands.push({
      age: currentAge + i,
      p10: percentile(sorted, 0.1),
      p25: percentile(sorted, 0.25),
      p50: percentile(sorted, 0.5),
      p75: percentile(sorted, 0.75),
      p90: percentile(sorted, 0.9),
    });
  }

  return {
    trials,
    probability90: Math.round((survive90 / trials) * 100),
    probability95: Math.round((survive95 / trials) * 100),
    probability100: Math.round((survive100 / trials) * 100),
    bands,
  };
}

function buildAdequacyChecks({ profile, events, monthlyIncome, monthlyExpenses, assumptions }) {
  const hasDependents = events.some((e) => e.event_type === 'family' && /child|kid|baby|parent|family|dependent|dependant|spouse/i.test(e.event || ''));
  const monthsTarget = assumptions.risk === 'low' || hasDependents ? 9 : 6;
  const emergencyTarget = Math.round(monthlyExpenses * monthsTarget);
  const statedEmergency = parseMoneyAmount(profile?.emergency_fund);

  let emergencyStatus = 'verify';
  if (statedEmergency !== null) {
    if (statedEmergency >= emergencyTarget) emergencyStatus = 'strong';
    else if (statedEmergency >= emergencyTarget * 0.5) emergencyStatus = 'partial';
    else emergencyStatus = 'gap';
  }

  const healthTarget = assumptions.india
    ? (hasDependents ? 2_000_000 : 1_000_000)
    : Math.round(Math.max(100_000, monthlyExpenses * 24));
  const statedHealth = parseMoneyAmount(profile?.health_cover);
  let healthStatus = 'verify';
  if (statedHealth !== null) {
    if (statedHealth >= healthTarget) healthStatus = 'strong';
    else if (statedHealth >= healthTarget * 0.5) healthStatus = 'partial';
    else healthStatus = 'gap';
  }

  const annualIncome = Math.max(0, monthlyIncome * 12);
  const lifeMultiplier = hasDependents ? 12 : 10;
  const lifeTarget = Math.round(annualIncome * lifeMultiplier);
  const statedLife = parseMoneyAmount(profile?.life_cover);
  let lifeStatus = 'verify';
  if (statedLife !== null) {
    if (statedLife >= lifeTarget) lifeStatus = 'strong';
    else if (statedLife >= lifeTarget * 0.5) lifeStatus = 'partial';
    else lifeStatus = 'gap';
  }

  return {
    emergency: {
      label: 'Emergency fund',
      target: emergencyTarget,
      stated: statedEmergency,
      monthsTarget,
      status: emergencyStatus,
      coveragePct: statedEmergency !== null && emergencyTarget > 0 ? Math.min(100, Math.round((statedEmergency / emergencyTarget) * 100)) : null,
      benchmarkNote: `${monthsTarget} months of essential spending kept in liquid cash or savings.`,
    },
    health: {
      label: 'Health insurance',
      target: healthTarget,
      stated: statedHealth,
      status: healthStatus,
      coveragePct: statedHealth !== null && healthTarget > 0 ? Math.min(100, Math.round((statedHealth / healthTarget) * 100)) : null,
      benchmarkNote: assumptions.india
        ? (hasDependents ? 'Family floater benchmark (₹20L) for medical inflation & dependents.' : 'Individual medical cover benchmark (₹10L) before major illness costs.')
        : 'Medical out-of-pocket protection benchmark (~24 months of expenses).',
    },
    life: {
      label: 'Life / term cover',
      target: lifeTarget,
      stated: statedLife,
      status: lifeStatus,
      coveragePct: statedLife !== null && lifeTarget > 0 ? Math.min(100, Math.round((statedLife / lifeTarget) * 100)) : null,
      benchmarkNote: `${lifeMultiplier}× annual income benchmark${hasDependents ? ' (sized for dependents & milestones)' : ' to protect family obligations'}.`,
    },
  };
}

export function findMissingReportFields(profile) {
  const missing = [];
  const p = profile || {};
  if (!Number.isFinite(Number(p.current_age)) || Number(p.current_age) <= 0) missing.push('current_age');
  if (!Number.isFinite(Number(p.target_retirement_age)) || Number(p.target_retirement_age) <= Number(p.current_age || 0)) {
    missing.push('target_retirement_age');
  }
  if (parseMonthlyAmount(p.income, 'month') === null) missing.push('income');
  if (parseMoneyAmount(p.savings) === null) missing.push('savings');
  if (parseMonthlyAmount(p.expenses, 'month') === null) missing.push('expenses');
  if (p.retirement_style !== 'scale_back' && p.retirement_style !== 'double_down') missing.push('retirement_style');
  if (!['low', 'medium', 'high'].includes(p.risk_appetite)) missing.push('risk_appetite');
  if (!String(p.place || '').trim()) missing.push('place');
  if (!String(p.currency || '').trim()) missing.push('currency');
  return missing;
}

export function computeRetirementReport({ profile, events }) {
  const currentYear = new Date().getFullYear();
  const currentAge = Math.max(18, Math.min(95, Math.round(Number(profile.current_age))));
  const retireAge = Math.max(currentAge + 1, Math.min(99, Math.round(Number(profile.target_retirement_age))));
  const monthlyIncome = Math.max(0, parseMonthlyAmount(profile.income, 'month') ?? 0);
  const currentSavings = Math.max(0, parseMoneyAmount(profile.savings) ?? 0);
  const monthlyExpenses = Math.max(1, parseMonthlyAmount(profile.expenses, 'month') ?? 1);
  const currentMonthlySavings = Math.max(0, monthlyIncome - monthlyExpenses);

  const assumptions = getAssumptions(profile);
  const retireMonthlyToday = monthlyExpenses * assumptions.styleMultiplier;
  const eventOutflows = buildEventOutflowsByAge(Array.isArray(events) ? events : [], currentAge, currentYear);

  const best = simulateScenario({
    currentAge,
    currentYear,
    retireAge,
    currentSavings,
    monthlySavings: currentMonthlySavings,
    retireMonthlyToday,
    ...assumptions.scenarios.best,
    eventOutflows,
  });

  const base = simulateScenario({
    currentAge,
    currentYear,
    retireAge,
    currentSavings,
    monthlySavings: currentMonthlySavings,
    retireMonthlyToday,
    ...assumptions.scenarios.base,
    eventOutflows,
  });

  const worst = simulateScenario({
    currentAge,
    currentYear,
    retireAge,
    currentSavings,
    monthlySavings: currentMonthlySavings,
    retireMonthlyToday,
    ...assumptions.scenarios.worst,
    eventOutflows,
  });

  const monthlySavingsNeeded95 = solveMonthlySavingsNeeded({
    currentAge,
    currentYear,
    retireAge,
    currentSavings,
    retireMonthlyToday,
    ...assumptions.scenarios.base,
    eventOutflows,
    horizonAge: 95,
  });

  const monthlySavingsNeeded100 = solveMonthlySavingsNeeded({
    currentAge,
    currentYear,
    retireAge,
    currentSavings,
    retireMonthlyToday,
    ...assumptions.scenarios.base,
    eventOutflows,
    horizonAge: 100,
  });

  const monteCarlo = runMonteCarlo({
    trials: 1000,
    seed: hashSeed({ profile, events }),
    currentAge,
    retireAge,
    currentSavings,
    monthlySavings: currentMonthlySavings,
    retireMonthlyToday,
    baseScenario: assumptions.scenarios.base,
    preVol: assumptions.preVol,
    postVol: assumptions.postVol,
    eventOutflows,
  });

  const glidePath = [];
  for (let age = currentAge; age <= 100; age += 1) {
    glidePath.push(getAllocationAtAge(age, currentAge, retireAge, assumptions.risk));
  }

  const milestones = [];
  for (const event of Array.isArray(events) ? events : []) {
    if (!event) continue;
    const age = Number.isFinite(event.year)
      ? currentAge + (Math.round(event.year) - currentYear)
      : (Number.isFinite(event.age) ? Math.round(event.age) : null);
    if (age === null || age < currentAge || age > 100) continue;
    const amt = typeof event.expense_amount === 'number' && Number.isFinite(event.expense_amount)
      ? event.expense_amount
      : parseMoneyAmount(event.estimated_expense);
    milestones.push({
      event: String(event.event || 'Milestone'),
      event_type: String(event.event_type || 'other'),
      age,
      year: currentYear + (age - currentAge),
      amountToday: amt || 0,
    });
  }

  const adequacy = buildAdequacyChecks({
    profile,
    events: Array.isArray(events) ? events : [],
    monthlyIncome,
    monthlyExpenses,
    assumptions,
  });

  const gapOverTime = base.series.map((pt) => {
    const requiredLine = pt.age <= retireAge
      ? Math.round(currentSavings + (base.requiredCorpus95 - currentSavings) * ((pt.age - currentAge) / Math.max(1, retireAge - currentAge)))
      : Math.round(Math.max(0, base.requiredCorpus95 * (1 - (pt.age - retireAge) / Math.max(1, 95 - retireAge))));
    return { age: pt.age, year: pt.year, required: Math.max(0, requiredLine), projected: pt.corpus, gap: pt.corpus - requiredLine };
  });

  return {
    generatedAt: new Date().toISOString(),
    inputs: {
      currentAge,
      retireAge,
      yearsToRetire: retireAge - currentAge,
      monthlyIncome: Math.round(monthlyIncome),
      monthlyExpenses: Math.round(monthlyExpenses),
      currentMonthlySavings: Math.round(currentMonthlySavings),
      currentSavings: Math.round(currentSavings),
      retirementStyle: profile.retirement_style,
      savingTypes: profile.saving_types || '',
      riskAppetite: assumptions.risk,
      place: profile.place || '',
      currency: assumptions.currency || profile.currency || '',
      retireMonthlyToday: Math.round(retireMonthlyToday),
    },
    assumptions: {
      currency: assumptions.currency || profile.currency || '',
      india: assumptions.india,
      preVolPct: Math.round(assumptions.preVol * 1000) / 10,
      postVolPct: Math.round(assumptions.postVol * 1000) / 10,
      styleMultiplier: assumptions.styleMultiplier,
      best: {
        preReturnPct: Math.round(assumptions.scenarios.best.preReturn * 1000) / 10,
        postReturnPct: Math.round(assumptions.scenarios.best.postReturn * 1000) / 10,
        inflationPct: Math.round(assumptions.scenarios.best.inflation * 1000) / 10,
      },
      base: {
        preReturnPct: Math.round(assumptions.scenarios.base.preReturn * 1000) / 10,
        postReturnPct: Math.round(assumptions.scenarios.base.postReturn * 1000) / 10,
        inflationPct: Math.round(assumptions.scenarios.base.inflation * 1000) / 10,
      },
      worst: {
        preReturnPct: Math.round(assumptions.scenarios.worst.preReturn * 1000) / 10,
        postReturnPct: Math.round(assumptions.scenarios.worst.postReturn * 1000) / 10,
        inflationPct: Math.round(assumptions.scenarios.worst.inflation * 1000) / 10,
      },
    },
    metrics: {
      requiredCorpus: base.requiredCorpus95,
      requiredCorpus100: base.requiredCorpus100,
      projectedCorpus: base.projectedCorpus,
      fundingGap: base.fundingGap,
      readinessScore: base.readinessScore,
      monthlySavingsCurrent: Math.round(currentMonthlySavings),
      monthlySavingsNeeded: monthlySavingsNeeded95,
      monthlySavingsNeeded100: monthlySavingsNeeded100,
      monthlySavingsGap: monthlySavingsNeeded95 - Math.round(currentMonthlySavings),
      depletionAgeBase: base.depletionAge,
      depletionAgeBest: best.depletionAge,
      depletionAgeWorst: worst.depletionAge,
      inflationAdjustedMonthlyIncome: base.inflationAdjustedMonthlyIncome,
      todayMonthlyIncome: base.todayMonthlyIncome,
    },
    scenarios: { best, base, worst },
    longevity: {
      horizonAge: 100,
      bestSurvivesTo100: best.depletionAge === null,
      baseSurvivesTo100: base.depletionAge === null,
      worstSurvivesTo100: worst.depletionAge === null,
      extraMonthlyFor100: Math.max(0, monthlySavingsNeeded100 - monthlySavingsNeeded95),
      corpusGapAt100: Math.max(0, base.requiredCorpus100 - base.projectedCorpus),
    },
    monteCarlo,
    glidePath,
    adequacy,
    milestones,
    gapOverTime,
  };
}
