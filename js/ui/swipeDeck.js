// Swipe deck: Tinder-style life-event cards. Right = "this will happen", left = "not for me".
// Dispatches `swipe:done` (bubbles) on rootEl when the user finishes or presses "Skip to my plan".
import { EVENT_CATALOG } from '../defaults.js';
import { el, fmtINR, clamp } from '../format.js';

// Roughly the order life tends to unfold in.
const ORDER = ['wedding', 'child', 'home', 'car', 'parents', 'education', 'lifestyle', 'travel', 'sabbatical', 'business', 'health'];
const THRESHOLD = 100;      // px of drag that counts as a decision
const FLING_MS = 260;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function costHint(cat) {
  const d = cat.defaults;
  const parts = [];
  if (d.oneTime > 0) parts.push(`${fmtINR(d.oneTime)} today`);
  if (d.monthlyDelta > 0) {
    parts.push(`${fmtINR(d.monthlyDelta)}/month ${d.years == null ? 'for life' : `for ${d.years} yrs`}${d.inflates === false ? ' (fixed EMI)' : ''}`);
  }
  if (d.pauseSavingsYears > 0) parts.push(`pause investing ${d.pauseSavingsYears} yr${d.pauseSavingsYears > 1 ? 's' : ''}`);
  if (!parts.length) return 'No big cost';
  return (d.oneTime > 0 ? '≈ ' : '') + parts.join(' · ');
}

export function mount(rootEl, store) {
  let queue = [];
  let idx = 0;
  let history = [];        // { type, dir, id|null }
  let ages = {};           // type -> chosen age
  let busy = false;        // ignore our own store notifications
  const cards = new Map(); // type -> element (cards currently in the stack)

  const ageBounds = () => {
    const p = store.getState().profile;
    return [p.age, Math.max(p.age, p.lifeExpectancy - 1)];
  };
  const ageFor = type => {
    if (ages[type] == null) ages[type] = Math.round(EVENT_CATALOG[type].suggestAge(store.getState().profile));
    const [lo, hi] = ageBounds();
    ages[type] = clamp(ages[type], lo, hi);
    return ages[type];
  };

  function buildQueue() {
    const s = store.getState();
    const seen = new Set([...(s.ui.swiped || []), ...s.events.map(e => e.type)]);
    queue = ORDER.filter(t => EVENT_CATALOG[t] && t !== 'custom' && !seen.has(t));
    for (const t of Object.keys(EVENT_CATALOG)) if (t !== 'custom' && !ORDER.includes(t) && !seen.has(t)) queue.push(t);
    idx = 0; history = []; ages = {};
  }

  // ---------- static shell ----------
  const progressText = el('span', { class: 'sw-progress-text' });
  const progressFill = el('span', { class: 'sw-progress-fill' });
  const stage = el('div', { class: 'sw-stage', tabindex: '0', role: 'group',
    'aria-label': 'Life event cards. Press the right arrow for yes, the left arrow for not for me.' });
  const live = el('div', { class: 'sr-only', 'aria-live': 'polite' });
  const noBtn = el('button', { class: 'sw-btn sw-btn-no', type: 'button', 'aria-label': 'Not for me', onclick: () => decide('left') }, '✕');
  const yesBtn = el('button', { class: 'sw-btn sw-btn-yes', type: 'button', 'aria-label': 'Yes, this will happen', onclick: () => decide('right') }, '✓');
  const undoBtn = el('button', { class: 'sw-undo', type: 'button', onclick: undo }, '↶ Undo');
  const skipBtn = el('button', { class: 'btn btn-ghost sw-skip', type: 'button', onclick: done }, 'Skip to my plan');
  const hint = el('p', { class: 'sw-hint muted small' }, '← not for me · yes →');
  const deckView = el('div', { class: 'sw-deck' },
    el('div', { class: 'sw-progress' }, progressText, el('span', { class: 'sw-progress-bar' }, progressFill)),
    stage,
    el('div', { class: 'sw-actions' }, noBtn, undoBtn, yesBtn),
    hint,
    el('div', { class: 'sw-foot' }, skipBtn));
  const endView = el('div', { class: 'sw-end', hidden: true });
  const wrap = el('div', { class: 'sw' }, deckView, endView, live);
  rootEl.replaceChildren(wrap);

  function done() { rootEl.dispatchEvent(new CustomEvent('swipe:done', { bubbles: true })); }

  // ---------- cards ----------
  function makeCard(type) {
    const cat = EVENT_CATALOG[type];
    const ageVal = el('span', { class: 'sw-age-val' });
    const setAge = d => {
      const [lo, hi] = ageBounds();
      ages[type] = clamp(ageFor(type) + d, lo, hi);
      ageVal.textContent = ages[type];
      minus.disabled = ages[type] <= lo; plus.disabled = ages[type] >= hi;
    };
    const minus = el('button', { class: 'sw-step', type: 'button', 'aria-label': `Earlier: lower the age for ${cat.label}`, onclick: () => setAge(-1) }, '−');
    const plus = el('button', { class: 'sw-step', type: 'button', 'aria-label': `Later: raise the age for ${cat.label}`, onclick: () => setAge(1) }, '+');
    const card = el('article', { class: 'sw-card', 'data-type': type },
      el('div', { class: 'sw-stamp sw-stamp-yes', 'aria-hidden': 'true' }, 'YES'),
      el('div', { class: 'sw-stamp sw-stamp-no', 'aria-hidden': 'true' }, 'NOPE'),
      el('div', { class: 'sw-emoji', 'aria-hidden': 'true' }, cat.emoji),
      el('h3', { class: 'sw-q' }, cat.swipe),
      el('p', { class: 'sw-blurb muted' }, cat.blurb),
      el('p', { class: 'sw-cost' }, costHint(cat)),
      el('div', { class: 'sw-age' }, el('span', { class: 'sw-age-lbl' }, 'Around age'), minus, ageVal, plus));
    setAge(0);
    attachDrag(card);
    return card;
  }

  function syncStack(enter) {
    const visible = queue.slice(idx, idx + 3);
    for (const [t, node] of cards) if (!visible.includes(t)) { node.remove(); cards.delete(t); }
    visible.forEach((t, i) => {
      let node = cards.get(t);
      if (!node) { node = makeCard(t); cards.set(t, node); stage.append(node); if (enter && i === 0) node.classList.add(enter); }
      node.dataset.pos = i;
      node.setAttribute('aria-hidden', i ? 'true' : 'false');
      if (i) node.setAttribute('inert', ''); else node.removeAttribute('inert');
    });
  }

  function render(enter) {
    const total = queue.length;
    const finished = idx >= total;
    deckView.hidden = finished;
    endView.hidden = !finished;
    if (!finished) {
      progressText.textContent = `${idx + 1} of ${total}`;
      progressFill.style.width = `${(idx / total) * 100}%`;
      undoBtn.disabled = !history.length;
      syncStack(enter);
    } else {
      renderEnd();
      stage.replaceChildren(); cards.clear();
    }
  }

  function renderEnd() {
    const yes = history.filter(h => h.dir === 'right').length;
    const msg = !queue.length ? 'You have already been through every card.'
      : yes ? `You added ${yes} life event${yes > 1 ? 's' : ''}. You can change the age or cost of each on your map.`
        : 'You did not add any events. Your plan will cover everyday living only. You can add events any time.';
    endView.replaceChildren(
      el('div', { class: 'sw-emoji', 'aria-hidden': 'true' }, '🗺️'),
      el('h3', { class: 'sw-end-title' }, 'Your life map is ready'),
      el('p', { class: 'muted' }, msg),
      el('div', { class: 'row sw-end-actions' },
        el('button', { class: 'btn btn-primary', type: 'button', onclick: done }, 'See my life map'),
        history.length ? el('button', { class: 'btn', type: 'button', onclick: undo }, '↶ Undo last') : null));
  }

  // ---------- decisions ----------
  function commit(dir, node) {
    const type = queue[idx];
    if (type == null) return;
    const cat = EVENT_CATALOG[type];
    busy = true;
    let id = null;
    try {
      if (dir === 'right') {
        const added = store.addEvents([{ type, age: ageFor(type) }], 'swipe');
        id = added && added[0] ? added[0].id : null;
      }
      store.markSwiped(type);
    } finally { busy = false; }
    history.push({ type, dir, id });
    live.textContent = dir === 'right' ? `Added ${cat.label} at age ${ages[type]}.` : `Skipped ${cat.label}.`;
    idx++;
    // Detach the leaving card from the stack so syncStack leaves it alone while it animates.
    if (node) { cards.delete(type); leave(node, dir); }
    render();
    if (idx < queue.length) stage.focus({ preventScroll: true });
  }

  function leave(node, dir) {
    node.removeAttribute('data-pos');
    node.classList.add('sw-leaving');
    if (reduced()) { node.remove(); return; }
    const x = (dir === 'right' ? 1 : -1) * (stage.offsetWidth + 200);
    node.style.transition = `transform ${FLING_MS}ms ease-in, opacity ${FLING_MS}ms ease-in`;
    node.style.transform = `translate(${x}px, 30px) rotate(${dir === 'right' ? 22 : -22}deg)`;
    node.style.opacity = '0';
    setTimeout(() => node.remove(), FLING_MS + 60);
  }

  function decide(dir) {
    if (idx >= queue.length) return;
    const node = cards.get(queue[idx]);
    if (!reduced() && node) {
      // Show the stamp briefly, then fling.
      node.classList.add(dir === 'right' ? 'sw-show-yes' : 'sw-show-no');
    }
    commit(dir, node);
  }

  function undo() {
    const last = history.pop();
    if (!last) return;
    busy = true;
    try {
      if (last.id) store.removeEvent(last.id);
      const swiped = (store.getState().ui.swiped || []).filter(t => t !== last.type);
      store.setUi({ swiped });
    } finally { busy = false; }
    idx = Math.max(0, idx - 1);
    live.textContent = `Undid ${EVENT_CATALOG[last.type].label}.`;
    render(reduced() ? null : last.dir === 'right' ? 'sw-back-r' : 'sw-back-l');
    stage.focus({ preventScroll: true });
  }

  // ---------- drag ----------
  function attachDrag(card) {
    let sx = 0, sy = 0, dx = 0, id = null, moved = false;
    card.addEventListener('pointerdown', e => {
      if (card.dataset.pos !== '0' || id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest('button,input,a')) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; moved = false;
      card.setPointerCapture(id);
      card.classList.add('sw-drag');
    });
    card.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (!moved && Math.abs(dx) < 4) return;
      moved = true;
      card.style.transform = `translate(${dx}px, ${dy * 0.25}px) rotate(${dx / 18}deg)`;
      const p = clamp(Math.abs(dx) / THRESHOLD, 0, 1);
      card.style.setProperty('--sw-yes', dx > 0 ? p : 0);
      card.style.setProperty('--sw-no', dx < 0 ? p : 0);
    });
    const end = e => {
      if (e.pointerId !== id) return;
      try { card.releasePointerCapture(id); } catch { /* already released */ }
      id = null;
      card.classList.remove('sw-drag');
      const cancelled = e.type === 'pointercancel';
      if (!cancelled && Math.abs(dx) >= THRESHOLD) {
        // Continue from the current drag position for a natural fling.
        commit(dx > 0 ? 'right' : 'left', card);
      } else {
        card.style.transform = ''; card.style.removeProperty('--sw-yes'); card.style.removeProperty('--sw-no');
      }
      dx = 0;
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
    card.addEventListener('lostpointercapture', e => { if (id === e.pointerId) end({ pointerId: id, type: 'pointercancel' }); });
  }

  // ---------- keyboard ----------
  wrap.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); decide('right'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); decide('left'); }
    else if (e.key === 'Backspace' && e.target === stage) { e.preventDefault(); undo(); }
  });

  // If the store is reset from elsewhere, start over.
  const unsub = store.subscribe(s => {
    if (busy) return;
    if (idx > 0 && !(s.ui.swiped || []).length && !s.events.length) { buildQueue(); render(); }
  });

  buildQueue();
  render();
  return { destroy() { unsub(); rootEl.replaceChildren(); } };
}
