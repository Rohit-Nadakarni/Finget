// App shell: step flow, basics form, results summary, quick profile editor. Components are mounted from js/ui/*.
import * as store from './store.js';
import { PROFILE_META } from './defaults.js';
import { el, fmtINR, fmtFull } from './format.js';

const STEPS = [
  { id: 'basics', label: 'Basics' },
  { id: 'story', label: 'Your story' },
  { id: 'swipe', label: 'Life events' },
  { id: 'map', label: 'Your life map' },
];
const $ = id => document.getElementById(id);
const mounted = {};

async function mountModule(key, path, rootId) {
  const root = $(rootId);
  try {
    const mod = await import(path);
    mounted[key] = mod.mount(root, store);
  } catch (err) {
    console.error(`Failed to mount ${path}`, err);
    root.replaceChildren(el('div', { class: 'card muted' }, `This section could not load (${key}). Check the console.`));
  }
}

/* ---------- stepper ---------- */
function renderStepper() {
  const cur = store.getState().ui.step;
  const nav = $('stepper');
  nav.replaceChildren(...STEPS.map((s, i) => el('button', {
    type: 'button', class: 'step-pill' + (s.id === cur ? ' is-current' : ''), 'aria-current': s.id === cur ? 'step' : false,
    onclick: () => go(s.id),
  }, el('span', { class: 'step-num' }, String(i + 1)), el('span', { class: 'step-label' }, s.label))));
}
function go(id) {
  store.setUi({ step: id });
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function showStep() {
  const cur = store.getState().ui.step;
  for (const s of STEPS) $('step-' + s.id).hidden = s.id !== cur;
  renderStepper();
}

/* ---------- basics ---------- */
const BASIC_KEYS = ['age', 'retireAge', 'monthlyExpense', 'currentSavings', 'monthlySaving'];
function numberField(key, { onCommit } = {}) {
  const m = PROFILE_META[key];
  const id = 'f-' + key;
  const v = store.getState().profile[key];
  const input = el('input', { id, type: 'number', inputmode: 'decimal', min: m.min, max: m.max, step: m.step, value: v });
  input.addEventListener('change', () => {
    let n = Number(input.value);
    if (!Number.isFinite(n)) n = v;
    n = Math.min(m.max, Math.max(m.min, n));
    input.value = n;
    store.setProfile({ [key]: n });
    onCommit?.(n);
  });
  const hint = el('div', { class: 'help', id: id + '-h' });
  const showHint = () => { const val = Number(input.value); hint.textContent = (m.unit === '₹' ? fmtFull(val) + (m.help ? ' · ' : '') : '') + (m.help || ''); };
  input.addEventListener('input', showHint); showHint();
  input.setAttribute('aria-describedby', id + '-h');
  return { node: el('div', { class: 'field' }, el('label', { for: id }, m.label + (m.unit && m.unit !== '₹' && m.unit !== '×' ? ` (${m.unit})` : m.unit === '₹' ? ' (₹)' : '')), input, hint), input };
}
function renderBasics() {
  const root = $('step-basics');
  const fields = BASIC_KEYS.map(k => numberField(k));
  const warn = el('p', { class: 'form-warn', role: 'status' });
  const next = el('button', { class: 'btn btn-primary btn-lg', type: 'button' }, 'Next: tell us about your life →');
  next.addEventListener('click', () => {
    const p = store.getState().profile;
    if (p.retireAge <= p.age) { warn.textContent = 'Your stop-working age should be after your current age.'; return; }
    warn.textContent = ''; go('story');
  });
  root.replaceChildren(
    el('div', { class: 'hero' },
      el('h1', {}, 'Plan the life first. The retirement follows.'),
      el('p', { class: 'lead muted' }, 'Five numbers to start. Then just tell us how you want to live. We turn it into a plan you can edit, with assumptions you can see.')),
    el('div', { class: 'card basics-card' },
      el('div', { class: 'basics-grid' }, fields.map(f => f.node)),
      el('p', { class: 'muted small' }, 'No name, email or phone needed. Everything stays in your browser.'),
      warn, el('div', { class: 'row' }, next)));
}

/* ---------- summary ---------- */
function stat(label, value, sub, tone) {
  return el('div', { class: 'stat' + (tone ? ' tone-' + tone : '') }, el('div', { class: 'stat-k muted small' }, label), el('div', { class: 'stat-v' }, value), sub ? el('div', { class: 'stat-s muted small' }, sub) : null);
}
function renderSummary() {
  const { profile } = store.getState();
  const { summary: s } = store.getProjection();
  const root = $('summary');
  const short = s.gap > 0;
  const headline = !s.valid ? 'Check your inputs'
    : s.onTrack ? `You're on track to stop working at ${profile.retireAge}.`
      : s.depletionAge ? `At ${profile.retireAge}, the money runs out around age ${s.depletionAge}.`
        : `You're about ${fmtINR(s.gap)} short for stopping at ${profile.retireAge}.`;
  const advice = s.onTrack ? (s.earliestRetireAge && s.earliestRetireAge < profile.retireAge ? `You could stop as early as ${s.earliestRetireAge} on this plan.` : 'Nudge the roadmap or assumptions below to see what changes.')
    : [s.requiredMonthlySaving ? `Invest about ${fmtINR(s.requiredMonthlySaving)}/month (you invest ${fmtINR(profile.monthlySaving)})` : null,
       s.earliestRetireAge ? `or stop at ${s.earliestRetireAge} instead` : null].filter(Boolean).join(', ') + '.';
  root.replaceChildren(el('section', { class: 'card summary ' + (s.onTrack ? 'is-ok' : 'is-short') },
    el('div', { class: 'summary-head' }, el('h2', {}, headline), el('p', { class: 'muted' }, advice)),
    el('div', { class: 'stats' },
      stat('You will need', fmtINR(s.corpusNeeded), `at age ${profile.retireAge}, in future rupees`),
      stat('You are on course for', fmtINR(s.corpusProjected), short ? `${fmtINR(s.gap)} short` : `${fmtINR(Math.abs(s.gap))} spare`, short ? 'bad' : 'ok'),
      stat('Spending in retirement', `${fmtINR(s.firstYearRetirementExpenseToday / 12)}/mo`, `today's money · ${fmtINR(s.firstYearRetirementExpense / 12)}/mo then`),
      stat('Rule-of-thumb check', fmtINR(s.withdrawalRuleCorpus), `expenses ÷ ${store.getState().assumptions.withdrawalRate}% withdrawal`)),
    s.warnings?.length ? el('ul', { class: 'warns small' }, s.warnings.map(w => el('li', {}, w))) : null));
}

/* ---------- quick profile (editable on the map page) ---------- */
let qpSig = '';
function renderQuickProfile() {
  const { profile } = store.getState();
  const sig = JSON.stringify(profile);
  const root = $('quick-profile');
  if (root.contains(document.activeElement) && sig === qpSig) return;
  if (root.contains(document.activeElement)) return; // do not clobber typing
  qpSig = sig;
  root.replaceChildren(el('h3', {}, 'About you'), el('p', { class: 'muted small' }, 'Only what moves the numbers.'),
    ...Object.keys(PROFILE_META).map(k => numberField(k).node));
}

/* ---------- boot ---------- */
function onChange() {
  showStep();
  const step = store.getState().ui.step;
  if (step === 'map') { renderSummary(); renderQuickProfile(); }
}

async function boot() {
  renderBasics();
  $('reset-btn').addEventListener('click', () => {
    if (confirm('Clear your plan and start over?')) { store.reset(); renderBasics(); renderQuickProfile(); showStep(); }
  });
  store.subscribe(onChange);
  document.addEventListener('intake:done', () => go('swipe'));
  document.addEventListener('intake:skip', () => go('swipe'));
  document.addEventListener('swipe:done', () => go('map'));
  showStep();
  await Promise.all([
    mountModule('intake', './ui/intakePanel.js', 'step-story'),
    mountModule('swipe', './ui/swipeDeck.js', 'step-swipe'),
    mountModule('lifemap', './ui/lifeMap.js', 'lifemap'),
    mountModule('events', './ui/eventEditor.js', 'events'),
    mountModule('assumptions', './ui/assumptionsPanel.js', 'assumptions'),
  ]);
  onChange();
}
boot();
