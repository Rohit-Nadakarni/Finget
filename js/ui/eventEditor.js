// Editable list of life events. mount(rootEl, store) -> { destroy }
// Inputs commit on `change` (blur / Enter / slider release) so typing never loses focus.
// Listens for `lifemap:select` on the document: opens, scrolls to and highlights that event's card.
import { EVENT_CATALOG } from '../defaults.js';
import { el, fmtINR, clamp } from '../format.js';
import { project } from '../model.js';

const RATE = { general: 'inflation', health: 'healthInflation', education: 'educationInflation' };
const CLASS_LABEL = { general: 'General prices', health: 'Medical costs', education: 'Education costs' };
const emojiOf = e => EVENT_CATALOG[e.type]?.emoji || '📌';
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Local cost helper (kept independent of the engine): nominal + today's total of one event. */
export function eventCost(ev, profile, assumptions) {
  const rate = assumptions[RATE[ev.inflationClass] || 'inflation'] ?? 6;
  const a0 = profile.age, a1 = profile.lifeExpectancy;
  const t0 = Math.max(0, ev.age - a0);
  const g = k => Math.pow(1 + rate / 100, k);
  let nominal = (ev.oneTime || 0) * g(t0), today = ev.oneTime || 0;
  const yrs = ev.years == null ? Math.max(0, a1 - ev.age) : Math.min(ev.years || 0, Math.max(0, a1 - ev.age));
  const m = (ev.monthlyDelta || 0) * 12;
  for (let k = 0; k < yrs; k++) { nominal += m * (ev.inflates === false ? 1 : g(t0 + k)); today += m; }
  const paused = (ev.pauseSavingsYears || 0) > 0 ? (profile.monthlySaving || 0) * 12 * Math.min(ev.pauseSavingsYears, Math.max(0, a1 - ev.age)) : 0;
  return { nominal, today, yrs, paused };
}

export function mount(rootEl, store) {
  rootEl.classList.add('ev-root');
  const open = new Set();
  let sig = '';
  let addType = 'wedding';

  const head = el('div', { class: 'ev-head' });
  const list = el('div', { class: 'ev-list' });
  rootEl.replaceChildren(el('div', { class: 'card ev-card-wrap' }, head, list));

  /* ---------- helpers ---------- */
  const withoutNeeded = ev => {
    try {
      const st = store.getState();
      const b = store.getProjection().summary, a = project({ ...st, events: st.events.filter(x => x.id !== ev.id) }).summary;
      return b && a && Number.isFinite(b.gap) && Number.isFinite(a.gap) && (b.corpusNeeded > 0) ? b.gap - a.gap : null;
    } catch { return null; }
  };
  function impactText(ev) {
    const st = store.getState();
    if (ev.enabled === false) return 'Switched off \u2013 not counted in your plan.';
    if (ev.age >= st.profile.lifeExpectancy) return 'This is after your plan ends, so it is not counted.';
    const c = eventCost(ev, st.profile, st.assumptions);
    const bits = [];
    if (c.today > 0) bits.push(`Costs about ${fmtINR(c.today)} in today\u2019s money \u2013 around ${fmtINR(c.nominal)} in future rupees by the time you pay it.`);
    else bits.push('No cost entered yet.');
    const d = withoutNeeded(ev);
    if (d != null && Math.abs(d) > 1000) bits.push(`Together with its knock-on effects, it ${d > 0 ? 'widens your retirement shortfall' : 'improves your retirement position'} by about ${fmtINR(Math.abs(d))} (future money).`);
    if (c.paused > 0) bits.push(`You stop investing for ${ev.pauseSavingsYears} yr (about ${fmtINR(c.paused)} not saved).`);
    return bits.join(' ');
  }
  function summaryText(ev) {
    const parts = [`Age ${ev.age}`];
    if (ev.oneTime > 0) parts.push(`${fmtINR(ev.oneTime)} once`);
    if (ev.monthlyDelta > 0 && ev.years !== 0) parts.push(`${fmtINR(ev.monthlyDelta)}/mo ${ev.years == null ? 'for life' : 'for ' + ev.years + ' yr'}`);
    if (ev.pauseSavingsYears > 0) parts.push(`saving paused ${ev.pauseSavingsYears} yr`);
    return parts.join(' \u00b7 ');
  }

  /* ---------- field builders ---------- */
  const commit = (id, patch) => store.updateEvent(id, patch);

  function numField({ ev, field, label, min, max, step = 1, prefix, help, range, parse, disabled }) {
    const id = `ev-${ev.id}-${field}`;
    const input = el('input', { type: 'number', id, 'data-field': field, min, max, step, inputmode: 'decimal', disabled: disabled || null });
    input.value = ev[field] ?? '';
    input.addEventListener('change', () => {
      let v = input.value === '' ? 0 : num(input.value);
      if (min != null) v = Math.max(min, v);
      if (max != null) v = Math.min(max, v);
      commit(ev.id, { [field]: parse ? parse(v) : v });
    });
    let slider = null;
    if (range) {
      slider = el('input', { type: 'range', min, max, step, 'aria-label': label, 'data-field': field + '-range', tabindex: -1 });
      slider.value = ev[field];
      slider.addEventListener('input', () => { input.value = slider.value; });
      slider.addEventListener('change', () => commit(ev.id, { [field]: num(slider.value) }));
    }
    return el('div', { class: 'field ev-f' },
      el('label', { for: id }, label),
      el('div', { class: 'ev-inp' }, prefix ? el('span', { class: 'ev-pre' }, prefix) : null, input),
      slider, help ? el('span', { class: 'help' }, help) : null);
  }

  function durationField(ev) {
    const id = `ev-${ev.id}-years`;
    const forever = ev.years == null;
    const input = el('input', { type: 'number', id, 'data-field': 'years', min: 0, max: 80, step: 1, disabled: forever || null });
    input.value = forever ? '' : ev.years;
    input.addEventListener('change', () => commit(ev.id, { years: clamp(Math.round(num(input.value)), 0, 80) }));
    const cb = el('input', { type: 'checkbox', 'data-field': 'forever', id: id + '-forever' });
    cb.checked = forever;
    cb.addEventListener('change', () => commit(ev.id, { years: cb.checked ? null : Math.max(1, num(input.value) || 10) }));
    return el('div', { class: 'field ev-f' },
      el('label', { for: id }, 'Monthly cost lasts (years)'),
      el('div', { class: 'ev-inp' }, input, el('span', { class: 'ev-suf' }, 'yrs')),
      el('label', { class: 'ev-check', for: id + '-forever' }, cb, ' until the end of the plan'));
  }

  function card(ev, st) {
    const a0 = st.profile.age, maxAge = st.profile.lifeExpectancy - 1;
    const isOpen = open.has(ev.id);
    const bodyId = `ev-body-${ev.id}`;

    const sw = el('input', { type: 'checkbox', class: 'ev-switch', 'data-field': 'enabled', 'aria-label': `Include "${ev.label}" in my plan` });
    sw.checked = ev.enabled !== false;
    sw.addEventListener('change', () => commit(ev.id, { enabled: sw.checked }));

    const toggle = el('button', { type: 'button', class: 'ev-toggle', 'aria-expanded': String(isOpen), 'aria-controls': bodyId, 'data-field': 'toggle' },
      el('span', { class: 'ev-emoji', 'aria-hidden': 'true' }, emojiOf(ev)),
      el('span', { class: 'ev-titles' }, el('span', { class: 'ev-name', 'data-bind': 'label' }, ev.label || 'Untitled'), el('span', { class: 'ev-sum muted small', 'data-bind': 'summary' }, summaryText(ev))),
      el('span', { class: 'ev-chev', 'aria-hidden': 'true' }, '\u203a'));
    toggle.addEventListener('click', () => {
      const c = toggle.closest('.ev-item');
      const now = !open.has(ev.id);
      now ? open.add(ev.id) : open.delete(ev.id);
      c.classList.toggle('is-open', now);
      toggle.setAttribute('aria-expanded', String(now));
      body.hidden = !now;
    });

    const del = el('button', { type: 'button', class: 'btn btn-ghost ev-del', 'aria-label': `Delete ${ev.label}`, title: 'Delete', 'data-field': 'delete' }, '\u2715');
    del.addEventListener('click', () => { open.delete(ev.id); store.removeEvent(ev.id); });

    // label
    const labelId = `ev-${ev.id}-label`;
    const labelIn = el('input', { type: 'text', id: labelId, 'data-field': 'label', maxlength: 60 });
    labelIn.value = ev.label || '';
    labelIn.addEventListener('change', () => commit(ev.id, { label: labelIn.value.trim() || EVENT_CATALOG[ev.type]?.label || 'Event' }));

    const infl = el('select', { id: `ev-${ev.id}-class`, 'data-field': 'inflationClass' },
      Object.entries(CLASS_LABEL).map(([v, t]) => el('option', { value: v, selected: ev.inflationClass === v || null }, t)));
    infl.value = ev.inflationClass || 'general';
    infl.addEventListener('change', () => commit(ev.id, { inflationClass: infl.value }));
    const fixed = el('input', { type: 'checkbox', id: `ev-${ev.id}-fixed`, 'data-field': 'fixed' });
    fixed.checked = ev.inflates === false;
    fixed.addEventListener('change', () => commit(ev.id, { inflates: !fixed.checked }));

    const body = el('div', { class: 'ev-body', id: bodyId, hidden: !isOpen },
      el('div', { class: 'ev-grid' },
        el('div', { class: 'field ev-f ev-wide' }, el('label', { for: labelId }, 'Name'), labelIn),
        numField({ ev, field: 'age', label: 'Happens at age', min: a0, max: maxAge, range: true, parse: Math.round }),
        numField({ ev, field: 'oneTime', label: 'One-time cost (today\u2019s \u20b9)', min: 0, step: 10000, prefix: '\u20b9' }),
        numField({ ev, field: 'monthlyDelta', label: 'Extra cost per month (today\u2019s \u20b9)', min: 0, step: 1000, prefix: '\u20b9' }),
        durationField(ev),
        el('div', { class: 'field ev-f' }, el('label', { for: `ev-${ev.id}-class` }, 'Prices rise like\u2026'), infl),
        el('div', { class: 'field ev-f ev-check-f' },
          el('label', { class: 'ev-check', for: `ev-${ev.id}-fixed` }, fixed, ' Fixed amount (like an EMI)'),
          el('span', { class: 'help' }, 'Fixed amounts do not grow with inflation.')),
        numField({ ev, field: 'pauseSavingsYears', label: 'Stop investing for (years)', min: 0, max: 20, step: 1, help: 'e.g. a career break. 0 = keep saving.' })),
      el('p', { class: 'ev-impact', 'data-bind': 'impact' }, impactText(ev)));

    const item = el('article', { class: 'ev-item' + (isOpen ? ' is-open' : '') + (ev.enabled === false ? ' is-off' : ''), 'data-id': ev.id },
      el('div', { class: 'ev-top' }, sw, toggle, del), body);
    return item;
  }

  /* ---------- render ---------- */
  const signature = st => st.events.map(e => `${e.id}:${e.age < st.profile.retireAge ? 'b' : 'd'}:${e.enabled !== false ? 1 : 0}:${e.age}`).join('|') + `#${st.profile.retireAge}#${st.profile.age}#${st.profile.lifeExpectancy}`;

  function renderHead(st) {
    const sel = el('select', { id: 'ev-add-type', 'aria-label': 'Type of event to add' },
      Object.entries(EVENT_CATALOG).map(([k, c]) => el('option', { value: k, selected: k === addType || null }, `${c.emoji} ${c.label}`)));
    sel.value = addType;
    sel.addEventListener('change', () => { addType = sel.value; });
    const btn = el('button', { type: 'button', class: 'btn btn-primary', 'data-field': 'add' }, '+ Add event');
    btn.addEventListener('click', () => {
      const [added] = store.addEvents([{ type: addType }], 'user');
      if (added) { open.add(added.id); requestAnimationFrame(() => focusCard(added.id)); }
    });
    const n = st.events.length;
    head.replaceChildren(
      el('div', {}, el('h2', { class: 'ev-title' }, 'Your life events'),
        el('p', { class: 'muted small ev-sub' }, n ? `${n} event${n === 1 ? '' : 's'}. Tap one to edit it \u2013 everything here is yours to change.` : 'Nothing yet. Add the big moments you expect and see what they cost.')),
      el('div', { class: 'ev-add' }, sel, btn));
  }

  function fullRender(st) {
    // remember focus
    const a = document.activeElement;
    let focusSpec = null;
    if (a && rootEl.contains(a)) {
      const card = a.closest('.ev-item');
      focusSpec = { id: card?.dataset.id, field: a.dataset.field, sel: a.selectionStart, add: a.id === 'ev-add-type' };
    }
    renderHead(st);
    const sorted = [...st.events].sort((p, q) => p.age - q.age);
    const before = sorted.filter(e => e.age < st.profile.retireAge), during = sorted.filter(e => e.age >= st.profile.retireAge);
    const groups = [];
    const mk = (title, sub, items) => el('section', { class: 'ev-group' }, el('h3', { class: 'ev-gtitle' }, title, el('span', { class: 'muted small' }, ' ' + sub)),
      items.length ? el('div', { class: 'ev-cards' }, items.map(e => card(e, st))) : el('p', { class: 'muted small ev-none' }, 'Nothing planned here.'));
    if (!st.events.length) groups.push(el('div', { class: 'ev-empty' }, el('span', { class: 'ev-empty-ic', 'aria-hidden': 'true' }, '🗺️'), el('p', {}, 'No life events yet. Pick a type above and press \u201cAdd event\u201d, or go back and swipe through the cards.')));
    else groups.push(mk('Before retirement', `(until age ${st.profile.retireAge})`, before), mk('During retirement', `(from age ${st.profile.retireAge})`, during));
    list.replaceChildren(...groups);
    if (focusSpec) {
      let t = null;
      if (focusSpec.add) t = head.querySelector('#ev-add-type');
      else if (focusSpec.id) t = list.querySelector(`.ev-item[data-id="${CSS.escape(focusSpec.id)}"] [data-field="${focusSpec.field}"]`);
      else if (focusSpec.field === 'add') t = head.querySelector('[data-field="add"]');
      if (t) { t.focus({ preventScroll: true }); try { if (focusSpec.sel != null) t.setSelectionRange(focusSpec.sel, focusSpec.sel); } catch { /* not text */ } }
    }
  }

  function patch(st) {
    const active = document.activeElement;
    for (const item of list.querySelectorAll('.ev-item')) {
      const ev = st.events.find(e => e.id === item.dataset.id);
      if (!ev) continue;
      item.classList.toggle('is-off', ev.enabled === false);
      for (const inp of item.querySelectorAll('input[data-field],select[data-field]')) {
        if (inp === active) continue;
        const f = inp.dataset.field;
        if (f === 'enabled') inp.checked = ev.enabled !== false;
        else if (f === 'forever') inp.checked = ev.years == null;
        else if (f === 'fixed') inp.checked = ev.inflates === false;
        else if (f.endsWith('-range')) inp.value = ev[f.slice(0, -6)];
        else if (f === 'years') { inp.value = ev.years == null ? '' : ev.years; inp.disabled = ev.years == null; }
        else inp.value = ev[f] ?? '';
      }
      item.querySelector('[data-bind="label"]').textContent = ev.label || 'Untitled';
      item.querySelector('[data-bind="summary"]').textContent = summaryText(ev);
      item.querySelector('[data-bind="impact"]').textContent = impactText(ev);
    }
  }

  function render() {
    const st = store.getState();
    const next = signature(st);
    if (next !== sig || !list.firstChild) { sig = next; fullRender(st); } else patch(st);
  }

  function focusCard(id, flash) {
    const item = list.querySelector(`.ev-item[data-id="${CSS.escape(id)}"]`);
    if (!item) return;
    if (!open.has(id)) { open.add(id); item.classList.add('is-open'); item.querySelector('.ev-body').hidden = false; item.querySelector('.ev-toggle').setAttribute('aria-expanded', 'true'); }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    item.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    item.classList.remove('is-flash'); void item.offsetWidth; item.classList.add('is-flash');
    clearTimeout(item._t); item._t = setTimeout(() => item.classList.remove('is-flash'), 1800);
    if (!flash) item.querySelector('.ev-toggle')?.focus({ preventScroll: true });
  }

  const onSelect = e => { const id = e.detail?.id; if (id) { if (!list.querySelector(`.ev-item[data-id="${CSS.escape(id)}"]`)) render(); focusCard(id, true); } };
  document.addEventListener('lifemap:select', onSelect);
  const unsub = store.subscribe(render);
  render();
  return { destroy() { unsub(); document.removeEventListener('lifemap:select', onSelect); rootEl.replaceChildren(); } };
}
