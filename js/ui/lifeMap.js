// Life map: roadmap lane + spending chart + corpus chart on ONE shared age axis (hand-rolled SVG).
// mount(rootEl, store) -> { destroy }
// Emits `lifemap:select` ({detail:{id}}, bubbles) when an event marker is clicked / Enter-pressed.
// Interactions: drag the Work->Retire handle (store.setProfile({retireAge})), drag an event marker
// (store.updateEvent(id,{age})), hover/touch/arrow keys to inspect any age.
import { EVENT_CATALOG, PROFILE_META } from '../defaults.js';
import { el, fmtINR, clamp } from '../format.js';

const NS = 'http://www.w3.org/2000/svg';
let seq = 0;

function s(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid) n.append(kid);
  return n;
}
const clsOf = e => 'lm-c-' + (['general', 'health', 'education'].includes(e.inflationClass) ? e.inflationClass : 'general');
const emojiOf = e => EVENT_CATALOG[e.type]?.emoji || '📌';

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

export function mount(rootEl, store) {
  const uid = 'lm' + (++seq);
  rootEl.classList.add('lm-root');

  const svg = s('svg', { class: 'lm-svg', role: 'group', 'aria-label': 'Life map' });
  const wrap = el('div', { class: 'lm-wrap' }, svg);
  const empty = el('p', { class: 'lm-empty muted', hidden: true }, 'Your life map will appear here as soon as your numbers are in.');
  const readout = el('div', { class: 'lm-readout', 'aria-live': 'polite' });
  const legend = el('ul', { class: 'lm-legend small muted' });
  rootEl.replaceChildren(el('div', { class: 'card lm-card' },
    el('div', { class: 'lm-head' }, el('h2', { class: 'lm-title' }, 'Your life map'),
      el('p', { class: 'lm-sub muted small' }, 'Life events on top, what they cost in the middle, your money below - all on the same timeline. Drag the green handle to change when you stop working; drag a marker to move an event.')),
    wrap, readout, legend, empty));

  let W = 0, H = 0;
  let cursorAge = null;      // age being inspected (null = default to retire age)
  let selectedId = null;
  let drag = null;           // {kind,id,startX,moved}
  let geom = null;           // last computed geometry for pointer maths
  let raf = 0;
  let cursorLayer = null;

  const data = () => {
    const st = store.getState();
    const proj = store.getProjection() || {};
    return { st, rows: proj.rows || [], sum: proj.summary || {} };
  };

  /* ---------- rendering ---------- */
  function render() {
    raf = 0;
    const { st, rows, sum } = data();
    const p = st.profile;
    const a0 = p.age, a1 = p.lifeExpectancy;
    W = Math.max(300, Math.floor(wrap.clientWidth || rootEl.clientWidth || 600));
    if (!rows.length || !(a1 > a0)) {
      svg.replaceChildren(); svg.setAttribute('height', 0); wrap.hidden = true; readout.hidden = true; legend.hidden = true; empty.hidden = false;
      geom = null; return;
    }
    wrap.hidden = false; readout.hidden = false; legend.hidden = false; empty.hidden = true;

    const fk = svg.contains(document.activeElement) ? document.activeElement.getAttribute('data-key') : null;

    const wide = W >= 620;
    const padL = 12, padR = 12, iw = W - padL - padR;
    const x = age => padL + (age - a0) / (a1 - a0) * iw;                 // left edge of that year
    const inv = px => a0 + (px - padL) / iw * (a1 - a0);
    const span = a1 - a0;

    // --- roadmap lane layout (stack markers so they never overlap)
    const evs = st.events.filter(e => e.enabled !== false && e.age < a1)
      .map(e => ({ e, age: clamp(Math.round(e.age), a0, a1 - 1) })).sort((m, n) => m.age - n.age);
    const rowH = 62, cr = 15;
    const lastRight = [];
    for (const it of evs) {
      it.cx = x(it.age + 0.5);
      const label = (it.e.label || '');
      const lw = wide ? Math.min(150, label.length * 6.3 + 8) : 0;
      it.side = it.cx + cr + 4 + lw > W - padR ? -1 : 1;
      it.lw = lw;
      const left = it.side === 1 ? it.cx - cr : it.cx - cr - lw - 4;
      const right = it.side === 1 ? it.cx + cr + (lw ? lw + 4 : 0) : it.cx + cr;
      let lv = 0;
      while (lastRight[lv] != null && lastRight[lv] + 6 > left) lv++;
      lastRight[lv] = right; it.lv = lv;
    }
    const levels = Math.max(1, lastRight.length);
    const laneTop = 44, laneH = levels * rowH + 8;
    const spendTitleY = laneTop + laneH + 20, spendTop = spendTitleY + 18, spendH = wide ? 130 : 104;
    const corpTitleY = spendTop + spendH + 30, corpTop = corpTitleY + 18, corpH = wide ? 170 : 140;
    const axisY = corpTop + corpH;
    H = axisY + 46;

    // --- scales
    const reals = rows.map(r => r.realExpense || 0);
    const sMax = niceMax(Math.max(...reals, 1) * 1.04);
    const sy = v => spendTop + spendH - (v / sMax) * spendH;
    const maxBal = Math.max(...rows.map(r => r.endBalance || 0), sum.corpusNeeded || 0, 1);
    const cMax = niceMax(maxBal * 1.06);
    const cy = v => corpTop + corpH - (v / cMax) * corpH;

    const retireAge = clamp(p.retireAge, a0, a1);
    const xr = x(retireAge);
    geom = { padL, iw, a0, a1, x, inv, laneTop, axisY, spendTop, corpTop, corpH, spendH, H, rows, retireAge };

    const byId = new Map(st.events.map(e => [e.id, e]));
    const kids = [];
    const defs = s('defs', {},
      s('pattern', { id: uid + '-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
        s('rect', { width: 6, height: 6, class: 'lm-hatch-bg' }), s('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'lm-hatch-line' })));
    kids.push(defs);

    // backgrounds: work vs retired tint
    kids.push(s('rect', { class: 'lm-bg-work', x: padL, y: laneTop - 6, width: Math.max(0, xr - padL), height: axisY - laneTop + 6 }));
    kids.push(s('rect', { class: 'lm-bg-ret', x: xr, y: laneTop - 6, width: Math.max(0, W - padR - xr), height: axisY - laneTop + 6 }));

    // section titles
    const title = (txt, y) => s('text', { class: 'lm-sect', x: padL + 2, y, text: txt });
    kids.push(title('LIFE EVENTS', laneTop + 2));
    kids.push(title('SPENDING PER YEAR · today\u2019s \u20b9', spendTitleY));
    kids.push(title('YOUR MONEY · corpus at year end', corpTitleY));

    // axis ticks / vertical gridlines
    const step = iw < 420 ? 10 : 5;
    const ticks = [];
    for (let a = Math.ceil((a0 + 0.001) / step) * step; a < a1; a += step) ticks.push(a);
    for (const a of ticks) {
      kids.push(s('line', { class: 'lm-grid-v', x1: x(a), x2: x(a), y1: laneTop + 8, y2: axisY }));
      if (x(a) - x(a0) > 120 && x(a1) - x(a) > 70) kids.push(s('text', { class: 'lm-tick', x: x(a), y: axisY + 15, 'text-anchor': 'middle', text: String(a) }));
    }
    kids.push(s('line', { class: 'lm-axis', x1: padL, x2: W - padR, y1: axisY, y2: axisY }));
    kids.push(s('text', { class: 'lm-tick', x: x(a1), y: axisY + 15, 'text-anchor': 'end', text: a1 + ' (plan end)' }));

    // --- roadmap lane
    const laneBars = s('g', { class: 'lm-bars' });
    const laneMarks = s('g', { class: 'lm-marks' });
    if (!evs.length) kids.push(s('text', { class: 'lm-hint', x: W / 2, y: laneTop + laneH / 2 + 4, 'text-anchor': 'middle', text: wide ? 'No life events yet \u2013 swipe cards or add one below and it will appear here.' : 'No life events yet \u2013 add one below.' }));
    for (const it of evs) {
      const e = it.e, top = laneTop + 10 + it.lv * rowH, mid = top + cr;
      const cls = clsOf(e);
      if ((e.monthlyDelta || 0) !== 0 && e.years !== 0) {
        const endAge = e.years == null ? a1 : Math.min(a1, it.age + e.years);
        laneBars.append(s('rect', { class: 'lm-bar ' + cls, x: x(it.age), y: top + 41, width: Math.max(4, x(endAge) - x(it.age)), height: 6, rx: 3 },
          s('title', { text: `${e.label}: ongoing cost for ${e.years == null ? 'the rest of life' : e.years + ' yrs'}` })));
      }
      if ((e.pauseSavingsYears || 0) > 0) {
        const endAge = Math.min(a1, it.age + e.pauseSavingsYears);
        laneBars.append(s('rect', { class: 'lm-pause', x: x(it.age), y: top + 50, width: Math.max(4, x(endAge) - x(it.age)), height: 7, rx: 3, fill: `url(#${uid}-hatch)` },
          s('title', { text: `${e.label}: saving paused for ${e.pauseSavingsYears} yr(s)` })));
      }
      const g = s('g', {
        class: `lm-ev ${cls}` + (selectedId === e.id ? ' is-selected' : ''), 'data-k': 'event', 'data-id': e.id, 'data-key': 'ev:' + e.id,
        tabindex: 0, role: 'button', 'aria-label': `${e.label}, age ${it.age}. Enter to edit, left and right arrows to move it.`,
      },
        s('circle', { class: 'lm-ev-hit', cx: it.cx, cy: mid, r: cr + 8 }),
        s('circle', { class: 'lm-ev-dot', cx: it.cx, cy: mid, r: cr }),
        s('text', { class: 'lm-ev-emoji', x: it.cx, y: mid + 5.5, 'text-anchor': 'middle', text: emojiOf(e) }),
        s('text', { class: 'lm-ev-age', x: it.cx, y: top + 37, 'text-anchor': 'middle', text: String(it.age) }));
      if (wide) g.append(s('text', { class: 'lm-ev-label', x: it.side === 1 ? it.cx + cr + 6 : it.cx - cr - 6, y: mid + 4, 'text-anchor': it.side === 1 ? 'start' : 'end', text: e.label }));
      laneMarks.append(g);
    }
    kids.push(laneBars);

    // --- spending stacked bars (today's rupees)
    for (const f of [0.5, 1]) {
      const v = sMax * f, y = sy(v);
      kids.push(s('line', { class: 'lm-grid-h', x1: padL, x2: W - padR, y1: y, y2: y }));
      kids.push(s('text', { class: 'lm-ylab', x: padL + 2, y: y - 3, text: fmtINR(v) }));
    }
    kids.push(s('line', { class: 'lm-axis', x1: padL, x2: W - padR, y1: sy(0), y2: sy(0) }));
    const bw = Math.max(1, iw / rows.length - (iw / rows.length > 6 ? 1.5 : 0.5));
    const spend = s('g', { class: 'lm-spend' });
    for (const r of rows) {
      const tot = r.totalExpense || 0;
      const k = tot > 0 ? (r.realExpense || 0) / tot : 0;
      const parts = [['lm-living', (r.livingExpense || 0) * k], ['lm-rec', (r.eventRecurring || 0) * k], ['lm-one', (r.eventOneTime || 0) * k]];
      const active = (r.activeEventIds || []).map(id => byId.get(id)).filter(Boolean);
      const recEv = active.find(e => (e.monthlyDelta || 0) !== 0), oneEv = active.find(e => (e.oneTime || 0) > 0 && Math.round(e.age) === r.age);
      let acc = 0;
      const bx = x(r.age) + (iw / rows.length - bw) / 2;
      for (const [c, v] of parts) {
        if (!(v > 0)) continue;
        const y1 = sy(acc + v), y0 = sy(acc);
        const ev = c === 'lm-rec' ? recEv : c === 'lm-one' ? oneEv : null;
        spend.append(s('rect', { class: `lm-seg ${c} ${ev ? clsOf(ev) : ''}`, x: bx, y: y1, width: bw, height: Math.max(0, y0 - y1) }));
        acc += v;
      }
    }
    kids.push(spend);

    // --- corpus chart
    for (const f of [0.5, 1]) {
      const v = cMax * f, y = cy(v);
      kids.push(s('line', { class: 'lm-grid-h', x1: padL, x2: W - padR, y1: y, y2: y }));
      kids.push(s('text', { class: 'lm-ylab', x: padL + 2, y: y - 3, text: fmtINR(v) }));
    }
    kids.push(s('line', { class: 'lm-axis', x1: padL, x2: W - padR, y1: cy(0), y2: cy(0) }));
    const pts = [[x(a0), rows[0].startBalance || 0], ...rows.map(r => [x(r.age + 1), r.endBalance || 0])];
    const dep = sum.depletionAge;
    if (dep != null && dep >= a0 && dep < a1) {
      kids.push(s('rect', { class: 'lm-unfunded', x: x(dep), y: corpTop, width: Math.max(0, W - padR - x(dep)), height: corpH }));
    }
    const line = pts.map(([px, v], i) => (i ? 'L' : 'M') + px.toFixed(1) + ' ' + cy(v).toFixed(1)).join(' ');
    kids.push(s('path', { class: 'lm-area', d: `${line} L${pts[pts.length - 1][0].toFixed(1)} ${cy(0)} L${pts[0][0].toFixed(1)} ${cy(0)} Z` }));
    kids.push(s('path', { class: 'lm-line', d: line }));
    if (sum.corpusNeeded > 0) {
      const yN = cy(Math.min(sum.corpusNeeded, cMax));
      kids.push(s('line', { class: 'lm-need', x1: padL, x2: W - padR, y1: yN, y2: yN }));
      const short = (sum.corpusProjected || 0) < sum.corpusNeeded;
      kids.push(s('text', { class: 'lm-need-lab', x: W - padR - 2, y: yN - 5, 'text-anchor': 'end', text: `Needed at ${retireAge}: ${fmtINR(sum.corpusNeeded)}` }));
      if (retireAge > a0 && retireAge < a1) {
        const yP = cy(Math.min(sum.corpusProjected || 0, cMax));
        kids.push(s('circle', { class: 'lm-proj-dot' + (short ? ' is-short' : ''), cx: xr, cy: yP, r: 5 },
          s('title', { text: `You\u2019d have ${fmtINR(sum.corpusProjected)} at ${retireAge}` })));
      }
    }
    if (dep != null && dep >= a0 && dep < a1) {
      const dx = x(dep);
      kids.push(s('line', { class: 'lm-dep-line', x1: dx, x2: dx, y1: corpTop, y2: corpTop + corpH }));
      const anchorEnd = dx > W * 0.55;
      kids.push(s('text', { class: 'lm-dep-lab', x: dx + (anchorEnd ? -5 : 5), y: corpTop + 15, 'text-anchor': anchorEnd ? 'end' : 'start', text: `Money runs out at ${dep}` }));
    }

    // you are here
    kids.push(s('line', { class: 'lm-here-line', x1: x(a0), x2: x(a0), y1: laneTop - 6, y2: axisY }));
    kids.push(s('text', { class: 'lm-here', x: x(a0) + 2, y: axisY + 15, text: `\u25b2 You are here (${a0})` }));

    // scrub target (keyboard + pointer inspection)
    const sc = cursorAge ?? retireAge;
    kids.push(s('rect', { class: 'lm-scrub', x: padL, y: spendTop - 14, width: iw, height: axisY - spendTop + 14, tabindex: 0, role: 'slider', 'data-key': 'scrub',
      'aria-label': 'Inspect an age on the life map. Use left and right arrows.', 'aria-valuemin': a0, 'aria-valuemax': a1 - 1, 'aria-valuenow': clamp(Math.round(sc), a0, a1 - 1) }));
    kids.push(laneMarks);

    // retirement divider + handle
    const lo = Math.max(PROFILE_META.retireAge.min, a0 + 1), hi = Math.min(PROFILE_META.retireAge.max, a1 - 1);
    kids.push(s('line', { class: 'lm-ret-line', x1: xr, x2: xr, y1: 28, y2: axisY }));
    const hw = 74, hx = clamp(xr - hw / 2, padL, W - padR - hw);
    const handle = s('g', { class: 'lm-handle', 'data-k': 'retire', 'data-key': 'retire', tabindex: 0, role: 'slider',
      'aria-label': 'Retirement age. Left and right arrows change it.', 'aria-valuemin': lo, 'aria-valuemax': hi, 'aria-valuenow': p.retireAge, 'aria-valuetext': `Stop working at ${p.retireAge}` },
      s('rect', { class: 'lm-handle-hit', x: hx - 6, y: 0, width: hw + 12, height: 40 }),
      s('rect', { class: 'lm-handle-pill', x: hx, y: 4, width: hw, height: 26, rx: 13 }),
      s('text', { class: 'lm-handle-txt', x: hx + hw / 2, y: 21, 'text-anchor': 'middle', text: `\u2039 Retire ${p.retireAge} \u203a` }));
    kids.push(handle);
    if (xr - x(a0) > 150) kids.push(s('text', { class: 'lm-phase', x: xr - hw / 2 - 10, y: 21, 'text-anchor': 'end', text: 'Work' }));
    if (W - padR - xr > 150) kids.push(s('text', { class: 'lm-phase', x: xr + hw / 2 + 10, y: 21, text: 'Retired' }));

    cursorLayer = s('g', { class: 'lm-cursor', 'pointer-events': 'none' });
    kids.push(cursorLayer);

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('aria-label', `Life map from age ${a0} to ${a1}. ${evs.length} life event${evs.length === 1 ? '' : 's'}. You stop working at ${p.retireAge}.` +
      (dep != null ? ` Money runs out at ${dep}.` : ' Your money lasts the whole plan.'));
    svg.replaceChildren(...kids);

    drawCursor();
    drawLegend(sum);
    if (fk) svg.querySelector(`[data-key="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  }

  function drawCursor() {
    if (!geom || !cursorLayer) return;
    const { rows, a0, a1, x, laneTop, axisY, corpTop, corpH, retireAge } = geom;
    const age = clamp(Math.round(cursorAge ?? retireAge), a0, a1 - 1);
    cursorLayer.replaceChildren();
    if (cursorAge != null) {
      const cx = x(age + 0.5);
      cursorLayer.append(s('line', { class: 'lm-cur-line', x1: cx, x2: cx, y1: laneTop - 4, y2: axisY }));
    }
    const row = rows.find(r => r.age === age);
    renderReadout(age, row);
  }

  function renderReadout(age, row) {
    const { st, sum } = data();
    const byId = new Map(st.events.map(e => [e.id, e]));
    if (!row) { readout.replaceChildren(el('p', { class: 'muted small' }, 'Hover, tap or use the arrow keys on the chart to inspect any age.')); return; }
    const evs = (row.activeEventIds || []).map(id => byId.get(id)).filter(Boolean);
    const dep = sum.depletionAge;
    readout.replaceChildren(
      el('div', { class: 'lm-ro-head' },
        el('strong', {}, `Age ${age}`),
        el('span', { class: 'chip lm-ro-phase' }, row.phase === 'retired' ? 'Retired' : 'Working'),
        cursorAge == null ? el('span', { class: 'muted small' }, '(at retirement - hover or tap the chart to look at other ages)') : null),
      el('dl', { class: 'lm-ro-grid' },
        el('div', {}, el('dt', {}, 'Spending this year'), el('dd', {}, fmtINR(row.realExpense), el('small', {}, ` in today\u2019s \u20b9 \u00b7 ${fmtINR(row.totalExpense)} actual`))),
        el('div', {}, el('dt', {}, 'Money at year end'), el('dd', { class: dep != null && age >= dep ? 'lm-bad' : '' }, fmtINR(row.endBalance), el('small', {}, dep != null && age >= dep ? ' \u00b7 money has run out' : ''))),
        el('div', {}, el('dt', {}, 'Life events active'),
          el('dd', {}, evs.length ? evs.map(e => el('span', { class: `lm-pill ${clsOf(e)}` }, `${emojiOf(e)} ${e.label}`)) : el('span', { class: 'muted' }, 'None')))));
  }

  function drawLegend(sum) {
    legend.replaceChildren(
      el('li', {}, el('i', { class: 'lm-key lm-k-living' }), 'Everyday living'),
      el('li', {}, el('i', { class: 'lm-key lm-k-rec' }), 'Ongoing event costs'),
      el('li', {}, el('i', { class: 'lm-key lm-k-one' }), 'One-off costs'),
      el('li', {}, el('i', { class: 'lm-key lm-k-pause' }), 'Saving paused'),
      el('li', {}, el('i', { class: 'lm-key lm-k-line' }), 'Your money (funded)'),
      sum.corpusNeeded > 0 ? el('li', {}, el('i', { class: 'lm-key lm-k-need' }), 'Needed at retirement') : null,
      sum.depletionAge != null ? el('li', {}, el('i', { class: 'lm-key lm-k-bad' }), 'Not funded') : null);
  }

  const schedule = () => { if (!raf) raf = requestAnimationFrame(render); };

  /* ---------- pointer interaction ---------- */
  function ptX(e) {
    const r = svg.getBoundingClientRect();
    return (e.clientX - r.left) * (W / (r.width || W));
  }
  function ageAt(e) { return geom ? geom.inv(ptX(e)) : 0; }

  function setRetire(age) {
    if (!geom) return;
    const { a0, a1 } = geom;
    const v = clamp(Math.round(age), Math.max(PROFILE_META.retireAge.min, a0 + 1), Math.min(PROFILE_META.retireAge.max, a1 - 1));
    if (v !== store.getState().profile.retireAge) store.setProfile({ retireAge: v });
  }
  function setEventAge(id, age) {
    if (!geom) return;
    const v = clamp(Math.round(age), geom.a0, geom.a1 - 1);
    const ev = store.getState().events.find(x => x.id === id);
    if (ev && ev.age !== v) store.updateEvent(id, { age: v });
  }
  function select(id) {
    selectedId = id;
    rootEl.dispatchEvent(new CustomEvent('lifemap:select', { bubbles: true, detail: { id } }));
    schedule();
  }

  svg.addEventListener('pointerdown', e => {
    if (!geom || (e.button != null && e.button > 0)) return;
    const t = e.target.closest?.('[data-k]');
    if (t) {
      drag = { kind: t.getAttribute('data-k'), id: t.getAttribute('data-id'), startX: e.clientX, moved: false };
      try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      svg.classList.add('is-dragging');
      if (drag.kind === 'retire') t.focus({ preventScroll: true });
      e.preventDefault();
    } else {
      cursorAge = Math.floor(ageAt(e));
      drawCursor();
    }
  });
  svg.addEventListener('pointermove', e => {
    if (!geom) return;
    if (drag) {
      if (!drag.moved && Math.abs(e.clientX - drag.startX) > 4) drag.moved = true;
      if (!drag.moved) return;
      if (drag.kind === 'retire') setRetire(ageAt(e));
      else if (drag.kind === 'event') setEventAge(drag.id, ageAt(e) - 0.5);
      return;
    }
    if (e.pointerType === 'touch' && e.buttons === 0) return;
    const a = Math.floor(ageAt(e));
    if (a !== cursorAge) { cursorAge = a; drawCursor(); }
  });
  const end = e => {
    if (!drag) return;
    const d = drag; drag = null;
    svg.classList.remove('is-dragging');
    try { svg.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (d.kind === 'event' && !d.moved && e.type === 'pointerup') select(d.id);
    schedule();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('pointerleave', e => { if (!drag && e.pointerType === 'mouse' && cursorAge != null) { cursorAge = null; drawCursor(); } });

  svg.addEventListener('keydown', e => {
    const t = e.target.closest?.('[data-key]');
    if (!t || !geom) return;
    const k = t.getAttribute('data-k');
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
    const stepN = e.shiftKey ? 5 : 1;
    if (t.getAttribute('data-key') === 'retire') {
      if (dir) { e.preventDefault(); setRetire(store.getState().profile.retireAge + dir * stepN); }
      else if (e.key === 'Home') { e.preventDefault(); setRetire(-1e9); }
      else if (e.key === 'End') { e.preventDefault(); setRetire(1e9); }
    } else if (k === 'event') {
      const id = t.getAttribute('data-id');
      if (dir) { e.preventDefault(); const ev = store.getState().events.find(x => x.id === id); if (ev) setEventAge(id, ev.age + dir * stepN); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); }
    } else if (t.getAttribute('data-key') === 'scrub' && dir) {
      e.preventDefault();
      const base = cursorAge ?? geom.retireAge;
      cursorAge = clamp(Math.round(base + dir * stepN), geom.a0, geom.a1 - 1);
      drawCursor();
      t.setAttribute('aria-valuenow', cursorAge);
    }
  });

  /* ---------- lifecycle ---------- */
  const unsub = store.subscribe(() => schedule());
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { const w = Math.floor(wrap.clientWidth); if (w && w !== W) schedule(); });
    ro.observe(wrap);
  }
  render();
  return { destroy() { unsub(); ro?.disconnect(); if (raf) cancelAnimationFrame(raf); rootEl.replaceChildren(); } };
}
