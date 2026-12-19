// Single source of truth for defaults, field metadata and the life-event catalog.
// All money is in today's rupees unless a field says "nominal".

export const DEFAULT_PROFILE = {
  age: 28,                       // current age
  retireAge: 50,                 // age you stop working
  lifeExpectancy: 90,            // plan until this age
  monthlyExpense: 60000,         // total monthly living expense today (₹, incl. rent/EMI)
  currentSavings: 500000,        // investable savings today (₹) - EPF/PPF/MF/stocks, not your home
  monthlySaving: 30000,          // what you invest every month today (₹)
  retirementExpenseRatio: 0.8,   // retirement spending as a fraction of today's spending
  retirementIncomeMonthly: 0,    // pension / rent you expect after retiring (₹/month, today's money)
};

// Percent values are plain numbers: 6 means 6%.
export const DEFAULT_ASSUMPTIONS = {
  inflation: 6,            // general inflation
  healthInflation: 10,     // medical costs
  educationInflation: 10,  // school / college costs
  preReturn: 8,            // yearly return on investments while you are saving
  postReturn: 7,           // yearly return after retirement (usually more conservative)
  withdrawalRate: 3.5,     // safe withdrawal rate (rule-of-thumb corpus check)
  savingsStepUp: 5,        // you raise your monthly saving by this % every year
};

export const PROFILE_META = {
  age:                    { label: 'Your age today', unit: 'yrs', min: 18, max: 70, step: 1 },
  retireAge:              { label: 'Stop working at', unit: 'yrs', min: 25, max: 80, step: 1, help: 'The age you want work to become optional.' },
  lifeExpectancy:         { label: 'Plan until age', unit: 'yrs', min: 60, max: 105, step: 1, help: 'Plan to 85-90, not 70. Running out is worse than leaving some behind.' },
  monthlyExpense:         { label: 'Monthly spending today', unit: '₹', min: 10000, max: 1000000, step: 1000, help: 'Everything you spend per month, including rent or EMI.' },
  currentSavings:         { label: 'Savings & investments today', unit: '₹', min: 0, max: 100000000, step: 10000, help: 'EPF, PPF, NPS, mutual funds, stocks, FDs. Not your house.' },
  monthlySaving:          { label: 'You invest per month', unit: '₹', min: 0, max: 1000000, step: 1000 },
  retirementExpenseRatio: { label: 'Retirement spending vs today', unit: '×', min: 0.4, max: 2, step: 0.05, help: '0.8 = you spend 20% less (no commute, no EMI). Travel-heavy? Try 1.2+.' },
  retirementIncomeMonthly:{ label: 'Pension / rent after retiring', unit: '₹', min: 0, max: 500000, step: 1000, help: "Monthly, in today's money." },
};

export const ASSUMPTION_META = {
  inflation:          { label: 'General inflation', unit: '%', min: 3, max: 10, step: 0.1, help: 'India long-run CPI is roughly 5-7%.' },
  healthInflation:    { label: 'Medical inflation', unit: '%', min: 4, max: 15, step: 0.1, help: 'Healthcare costs usually rise faster than general prices.' },
  educationInflation: { label: 'Education inflation', unit: '%', min: 4, max: 15, step: 0.1 },
  preReturn:          { label: 'Return while saving', unit: '%', min: 4, max: 14, step: 0.1, help: 'Equity-heavy mixes: 9-11%. Debt-heavy: 6-7%. Be modest.' },
  postReturn:         { label: 'Return after retiring', unit: '%', min: 3, max: 12, step: 0.1, help: 'Lower, because you will hold more safe assets.' },
  withdrawalRate:     { label: 'Safe withdrawal rate', unit: '%', min: 2, max: 6, step: 0.1, help: 'India: 3-3.5% is safer than the US 4% rule.' },
  savingsStepUp:      { label: 'Yearly raise in saving', unit: '%', min: 0, max: 15, step: 0.5, help: 'Your income grows, so your SIP can too.' },
};

// inflationClass: 'general' | 'health' | 'education' -> picks which assumption inflates the event.
// inflates:false -> the recurring amount is fixed in nominal ₹ (like a home-loan EMI).
// years: how long monthlyDelta lasts (null = until life expectancy).
// pauseSavingsYears: you stop investing this many years from the event age (e.g. sabbatical).
export const EVENT_CATALOG = {
  wedding:   { emoji: '💍', label: 'Wedding',            blurb: 'Your wedding, ceremonies and setting up the new home.',
               defaults: { oneTime: 1500000, monthlyDelta: 0, years: 0, inflationClass: 'general' }, suggestAge: p => Math.max(p.age + 1, 28), swipe: 'Getting married?' },
  child:     { emoji: '👶', label: 'Child is born',      blurb: 'Delivery, first-year costs, then school and daily upbringing.',
               defaults: { oneTime: 300000, monthlyDelta: 20000, years: 18, inflationClass: 'general' }, suggestAge: p => Math.max(p.age + 2, 31), swipe: 'Planning a child?' },
  education: { emoji: '🎓', label: "Child's higher education", blurb: 'College or abroad. Education inflation is steep.',
               defaults: { oneTime: 3000000, monthlyDelta: 0, years: 0, inflationClass: 'education' }, suggestAge: p => Math.max(p.age + 3, 31) + 18, swipe: "Funding your child's college?" },
  home:      { emoji: '🏠', label: 'Buy a home',         blurb: 'Down payment now, then an EMI that stays fixed while prices rise.',
               defaults: { oneTime: 3000000, monthlyDelta: 40000, years: 20, inflationClass: 'general', inflates: false }, suggestAge: p => Math.max(p.age + 2, 33), swipe: 'Buying a home?' },
  car:       { emoji: '🚗', label: 'Buy a car',          blurb: 'A car and the running costs that come with it.',
               defaults: { oneTime: 1200000, monthlyDelta: 8000, years: 10, inflationClass: 'general' }, suggestAge: p => p.age + 2, swipe: 'Buying a car?' },
  parents:   { emoji: '🧓', label: "Parents' care",      blurb: 'Supporting or caring for your parents as they age.',
               defaults: { oneTime: 0, monthlyDelta: 25000, years: 15, inflationClass: 'health' }, suggestAge: p => Math.max(p.age + 8, 50), swipe: "Supporting your parents' care?" },
  health:    { emoji: '🏥', label: 'Health emergency',   blurb: 'A serious illness or surgery not fully covered by insurance.',
               defaults: { oneTime: 1000000, monthlyDelta: 0, years: 0, inflationClass: 'health' }, suggestAge: p => Math.max(p.age + 15, 45), swipe: 'Set aside money for a health scare?' },
  lifestyle: { emoji: '✨', label: 'Lifestyle upgrade',  blurb: 'Bigger house, better food, more comfort - permanently.',
               defaults: { oneTime: 0, monthlyDelta: 20000, years: null, inflationClass: 'general' }, suggestAge: p => p.age + 5, swipe: 'Upgrading your lifestyle?' },
  travel:    { emoji: '✈️', label: 'Big trip',            blurb: 'The trip of a lifetime, or a few years of roaming the world.',
               defaults: { oneTime: 500000, monthlyDelta: 0, years: 0, inflationClass: 'general' }, suggestAge: p => p.age + 3, swipe: 'A big trip planned?' },
  sabbatical:{ emoji: '🌴', label: 'Career break',        blurb: 'A year off. Spending continues, investing pauses.',
               defaults: { oneTime: 0, monthlyDelta: 0, years: 0, inflationClass: 'general', pauseSavingsYears: 1 }, suggestAge: p => p.age + 6, swipe: 'Taking a career break?' },
  business:  { emoji: '🚀', label: 'Start a business',   blurb: 'Seed capital, and a few lean years of lower saving.',
               defaults: { oneTime: 2000000, monthlyDelta: 0, years: 0, inflationClass: 'general', pauseSavingsYears: 2 }, suggestAge: p => p.age + 4, swipe: 'Starting a business?' },
  custom:    { emoji: '📌', label: 'Something else',     blurb: 'Any other one-off or recurring cost.',
               defaults: { oneTime: 0, monthlyDelta: 0, years: 0, inflationClass: 'general' }, suggestAge: p => p.age + 5, swipe: 'Something else?' },
};

let _n = 0;
export function uid() { return 'e' + Date.now().toString(36) + (_n++).toString(36) + Math.random().toString(36).slice(2, 5); }

// Turn a partial event (e.g. from the voice parser or a swipe) into a complete event.
// source: 'user' | 'swipe' | 'voice' | 'suggested'
export function normalizeEvent(partial = {}, profile = DEFAULT_PROFILE) {
  const type = EVENT_CATALOG[partial.type] ? partial.type : 'custom';
  const cat = EVENT_CATALOG[type];
  const d = cat.defaults;
  return {
    id: partial.id || uid(),
    type,
    label: partial.label || cat.label,
    age: Math.round(partial.age ?? cat.suggestAge(profile)),
    oneTime: partial.oneTime ?? d.oneTime ?? 0,
    monthlyDelta: partial.monthlyDelta ?? d.monthlyDelta ?? 0,
    years: partial.years === undefined ? (d.years ?? 0) : partial.years,
    inflationClass: partial.inflationClass || d.inflationClass || 'general',
    inflates: partial.inflates ?? d.inflates ?? true,
    pauseSavingsYears: partial.pauseSavingsYears ?? d.pauseSavingsYears ?? 0,
    enabled: partial.enabled ?? true,
    source: partial.source || 'user',
    note: partial.note || '',
  };
}
