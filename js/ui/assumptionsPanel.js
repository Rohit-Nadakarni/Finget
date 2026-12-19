// "What we're assuming": editable assumptions with sliders, defaults markers and reset.
import { DEFAULT_ASSUMPTIONS, ASSUMPTION_META } from '../defaults.js';
import { el, fmtINR, clamp } from '../format.js';

const GROUPS = [
  { title: 'Prices', keys: ['inflation', 'healthInflation', 'educationInflation'] },
  { title: 'Returns', keys: ['preReturn', 'postReturn'] },
  { title: 'Rules of thumb', keys: ['withdrawalRate', 'savingsStepUp'] },
];

const round = (v, step) => { const d = step < 1 ? 2 : 0; return Number(Number(v).toFixed(d)); };

export function mount(rootEl, store) {
  const rows = {}; // key -> { num, range, badge, reset, row, def }

  const summary = el('p', { class: 'as-summary' });
  const resetAll = el('button', { class: 'btn btn-ghost as-reset-all', type: 'button', onclick: () => {
    store.setAssumptions({ ...DEFAULT_ASSUMPTIONS });
  } }, 'Reset all to defaults');

  function makeRow(key) {
    const m = ASSUMPTION_META[key];
    const def = DEFAULT_ASSUMPTIONS[key];
    const id = `as-${key}`;
    const set = v => store.setAssumptions({ [key]: v });
    const num = el('input', { type: 'number', id, class: 'as-num', min: m.min, max: m.max, step: m.step, inputmode: 'decimal',
      'aria-describedby': `${id}-meta`,
      oninput: e => {
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v) && v >= m.min && v <= m.max) set(v);
      },
      onchange: e => {
        const v = parseFloat(e.target.value);
        const c = Number.isFinite(v) ? round(clamp(v, m.min, m.max), m.step) : store.getState().assumptions[key];
        e.target.value = c; set(c);
      } });
    const range = el('input', { type: 'range', class: 'as-range', min: m.min, max: m.max, step: m.step,
      'aria-label': m.label, oninput: e => set(parseFloat(e.target.value)) });
    const badge = el('span', { class: 'as-badge', id: `${id}-meta` });
    const reset = el('button', { class: 'as-reset', type: 'button', 'aria-label': `Reset ${m.label} to ${def}${m.unit}`, onclick: () => set(def) }, 'reset');
    const details = m.help ? el('details', { class: 'as-details' }, el('summary', {}, 'Why this?'), el('p', { class: 'as-help muted small' }, m.help)) : null;
    const row = el('div', { class: 'as-row' },
      el('div', { class: 'as-head' },
        el('label', { class: 'as-label', for: id }, m.label),
        el('span', { class: 'as-input' }, num, el('span', { class: 'as-unit' }, m.unit))),
      range,
      el('div', { class: 'as-meta' }, badge, reset),
      details);
    rows[key] = { num, range, badge, reset, row, def, m };
    return row;
  }

  const body = el('div', { class: 'as-body' },
    GROUPS.map(g => el('section', { class: 'as-group' },
      el('h3', { class: 'as-group-title' }, g.title),
      g.keys.map(makeRow))));

  const card = el('section', { class: 'as card', 'aria-labelledby': 'as-title' },
    el('div', { class: 'as-top' },
      el('h2', { id: 'as-title' }, "What we're assuming"),
      resetAll),
    summary, body,
    el('p', { class: 'as-note muted small' }, 'Nobody can predict the future. These are modest, India-flavoured guesses. Change any of them and your plan updates straight away.'));
  rootEl.replaceChildren(card);

  function patch() {
    const a = store.getState().assumptions;
    let changed = 0;
    for (const [key, r] of Object.entries(rows)) {
      const v = a[key] ?? r.def;
      const isDef = Math.abs(v - r.def) < 1e-9;
      if (!isDef) changed++;
      const sv = String(round(v, r.m.step));
      if (document.activeElement !== r.num && r.num.value !== sv) r.num.value = sv;
      if (document.activeElement !== r.range || Number(r.range.value) !== v) r.range.value = v;
      r.row.classList.toggle('as-changed', !isDef);
      r.badge.textContent = isDef ? 'default' : `edited · default ${r.def}${r.m.unit}`;
      r.reset.hidden = isDef;
    }
    resetAll.disabled = changed === 0;
    const s = store.getProjection()?.summary;
    summary.textContent = s && s.corpusNeeded > 0
      ? `At these assumptions you need about ${fmtINR(s.corpusNeeded)} at retirement.`
      : 'Change any number and your plan updates instantly.';
  }

  const unsub = store.subscribe(patch);
  patch();
  return { destroy() { unsub(); rootEl.replaceChildren(); } };
}
