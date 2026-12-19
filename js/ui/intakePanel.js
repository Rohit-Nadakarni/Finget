// "Just talk" intake card: voice or typed free text -> live preview -> events + profile in the plan.
// mount(rootEl, store) -> { destroy }. Fires `intake:done` / `intake:skip` (bubbling CustomEvents) on rootEl.
import { el, fmtINR } from '../format.js';
import { PROFILE_META, ASSUMPTION_META, EVENT_CATALOG, normalizeEvent } from '../defaults.js';
import { parseStory, SAMPLE_STORIES, mergeIntoPlan } from '../intake.js';

const FIELD_LABEL = {
  age: 'Your age', retireAge: 'Stop working at', lifeExpectancy: 'Plan until', monthlyExpense: 'Spending a month',
  currentSavings: 'Saved so far', monthlySaving: 'You invest a month', retirementExpenseRatio: 'Retirement spending', retirementIncomeMonthly: 'Pension / rent a month',
};
const FIELD_ORDER = ['age', 'retireAge', 'lifeExpectancy', 'monthlyExpense', 'currentSavings', 'monthlySaving', 'retirementExpenseRatio', 'retirementIncomeMonthly'];
const fmtField = (k, v) => (PROFILE_META[k]?.unit === 'yrs' ? `${v}` : k === 'retirementExpenseRatio' ? `${v}× today` : fmtINR(v));
const LANGS = [{ code: 'en-IN', label: 'English' }, { code: 'hi-IN', label: 'हिन्दी' }];

export function mount(rootEl, store) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  let lang = 'en-IN';
  let rec = null, listening = false, baseText = '';
  let parsed = null, parseTimer = null;
  const removedEvents = new Set(), removedFields = new Set(), ageOverride = new Map();
  let focusKey = null;

  /* ---------- static shell ---------- */
  const ta = el('textarea', {
    class: 'in-text', id: 'in-text', rows: 5, 'aria-describedby': 'in-hint',
    placeholder: "e.g. I'm 29, I spend about 55k a month and have 8 lakh saved. I want to get married at 31, buy a flat at 35 and stop working at 48...",
  });
  const micLabel = el('span', { class: 'in-mic-label', text: 'Tap to talk' });
  const mic = el('button', { type: 'button', class: 'in-mic', 'aria-pressed': 'false', 'aria-label': 'Start talking' }, el('span', { class: 'in-mic-icon', 'aria-hidden': 'true', text: '🎙️' }), micLabel);
  const status = el('p', { class: 'in-status small muted', role: 'status', 'aria-live': 'polite' });
  const langBtns = LANGS.map(l => el('button', { type: 'button', class: 'in-lang-btn', 'data-lang': l.code, 'aria-pressed': String(l.code === lang), text: l.label }));
  const langRow = el('div', { class: 'in-lang', role: 'group', 'aria-label': 'Speaking language' }, langBtns);
  const sampleRow = el('div', { class: 'in-samples' }, el('span', { class: 'small muted', text: 'Or try an example:' }),
    SAMPLE_STORIES.map((s, i) => el('button', { type: 'button', class: 'chip in-sample', 'data-i': i, text: s.title })));
  const preview = el('div', { class: 'in-preview', 'aria-live': 'polite' });
  const replaceNote = el('p', { class: 'in-replace small muted' });
  const addBtn = el('button', { type: 'button', class: 'btn btn-primary in-add', text: 'Add to my plan' });
  const skipBtn = el('button', { type: 'button', class: 'btn btn-ghost in-skip', text: "Skip, I'll use cards instead" });
  const hint = el('p', { class: 'in-hint small muted', id: 'in-hint' });

  const card = el('section', { class: 'card in-card', 'aria-labelledby': 'in-title' },
    el('h2', { id: 'in-title', text: 'Tell us about the life you want' }),
    el('p', { class: 'muted in-lede', text: 'Just talk or type, in English or Hinglish. Ages, rupees, big moments: we turn it into a plan you can edit.' }),
    el('label', { class: 'sr-only', for: 'in-text', text: 'Describe your life and plans' }),
    el('div', { class: 'in-inputwrap' }, ta, SR ? mic : null),
    SR ? el('div', { class: 'in-voicebar' }, langRow, status) : el('p', { class: 'in-nosr small muted', text: "Voice isn't available in this browser. Typing works just as well." }),
    sampleRow,
    el('h3', { class: 'in-h3', text: 'Here is what we understood' }),
    preview, hint, replaceNote,
    el('div', { class: 'in-actions row' }, addBtn, skipBtn));
  rootEl.replaceChildren(card);

  const setStatus = (msg, kind = '') => { status.textContent = msg || ''; status.dataset.kind = kind; };

  /* ---------- parsing + preview ---------- */
  const profileNow = () => ({ ...store.getState().profile, ...(parsed?.profilePatch || {}) });
  const evKey = (list, i) => `${list[i].type}#${list.slice(0, i).filter(e => e.type === list[i].type).length}`;

  function schedule(delay = 250) { clearTimeout(parseTimer); parseTimer = setTimeout(reparse, delay); }
  function reparse() {
    const text = ta.value.trim();
    parsed = text ? parseStory(text, store.getState().profile) : null;
    // keep edits only for events that still exist
    const keys = new Set((parsed?.events || []).map((e, i, l) => evKey(l, i)));
    for (const k of [...removedEvents]) if (!keys.has(k)) removedEvents.delete(k);
    for (const k of [...ageOverride.keys()]) if (!keys.has(k)) ageOverride.delete(k);
    renderPreview();
  }

  function visible() {
    const p = parsed || { profilePatch: {}, assumptionsPatch: {}, events: [] };
    const profilePatch = {};
    for (const k of Object.keys(p.profilePatch)) if (!removedFields.has(k)) profilePatch[k] = p.profilePatch[k];
    const events = [];
    p.events.forEach((e, i) => {
      const key = evKey(p.events, i);
      if (removedEvents.has(key)) return;
      events.push({ ...e, ...(ageOverride.has(key) ? { age: ageOverride.get(key) } : {}) });
    });
    return { profilePatch, assumptionsPatch: p.assumptionsPatch, events };
  }

  function amountText(e, full) {
    const bits = [];
    if (e.oneTime != null && full.oneTime > 0) bits.push(`${fmtINR(full.oneTime)} one-time`);
    if (e.monthlyDelta != null && full.monthlyDelta > 0) bits.push(`${fmtINR(full.monthlyDelta)}/month${full.years ? ` for ${full.years} yrs` : ''}`);
    if (!bits.length) bits.push(e.oneTime == null && e.monthlyDelta == null ? 'typical budget (editable later)' : '');
    return bits.filter(Boolean).join(' + ');
  }

  function renderPreview() {
    const text = ta.value.trim();
    const p = parsed;
    const v = visible();
    const merged = { ...store.getState().profile, ...v.profilePatch };
    const children = [];

    const fieldKeys = FIELD_ORDER.filter(k => p && k in p.profilePatch);
    if (fieldKeys.length) {
      children.push(el('ul', { class: 'in-fields', 'aria-label': 'Details about you' }, fieldKeys.map(k => {
        const off = removedFields.has(k);
        return el('li', { class: 'in-field' + (off ? ' in-off' : '') },
          el('span', { class: 'in-field-k', text: FIELD_LABEL[k] }), el('strong', { class: 'in-field-v', text: fmtField(k, p.profilePatch[k]) }),
          el('button', { type: 'button', class: 'in-x', 'data-act': 'field', 'data-k': k, 'data-fk': 'f:' + k, 'aria-label': off ? `Use ${FIELD_LABEL[k]} again` : `Don't use ${FIELD_LABEL[k]}`, text: off ? '↺' : '✕' }));
      })));
    }
    const aKeys = p ? Object.keys(p.assumptionsPatch) : [];
    if (aKeys.length) {
      children.push(el('p', { class: 'in-assume small' }, 'Assumptions you set: ', aKeys.map(k => el('span', { class: 'chip', text: `${ASSUMPTION_META[k].label} ${p.assumptionsPatch[k]}%` }))));
    }
    if (p && p.events.length) {
      children.push(el('ul', { class: 'in-events', 'aria-label': 'Life events' }, p.events.map((e, i) => {
        const key = evKey(p.events, i);
        const off = removedEvents.has(key);
        const cat = EVENT_CATALOG[e.type];
        const full = normalizeEvent({ ...e, age: ageOverride.get(key) ?? e.age }, merged);
        const guessed = e.age == null && !ageOverride.has(key);
        const min = merged.age, max = (merged.lifeExpectancy || 90) - 1;
        const setAge = n => { ageOverride.set(key, Math.min(max, Math.max(min, Math.round(n || min)))); focusKey = 'a:' + key; renderPreview(); };
        const input = el('input', { type: 'number', class: 'in-age-input', min, max, step: 1, value: full.age, 'aria-label': `Age for ${full.label}`, 'data-fk': 'a:' + key });
        input.addEventListener('change', () => setAge(parseInt(input.value, 10)));
        return el('li', { class: 'in-ev' + (off ? ' in-off' : ''), 'data-key': key },
          el('span', { class: 'in-ev-emoji', 'aria-hidden': 'true', text: cat.emoji }),
          el('div', { class: 'in-ev-main' },
            el('strong', { class: 'in-ev-label', text: full.label }),
            el('span', { class: 'in-ev-amt small muted', text: amountText(e, full) }),
            guessed ? el('span', { class: 'in-ev-guess small', text: 'No age said, we suggest this one' }) : null),
          el('div', { class: 'in-age' },
            el('button', { type: 'button', class: 'in-step', 'aria-label': `One year earlier for ${full.label}`, 'data-fk': 'm:' + key, onclick: () => { focusKey = 'm:' + key; setAge(full.age - 1); }, text: '−' }),
            el('label', { class: 'in-age-lbl' }, el('span', { class: 'small muted', text: 'Age' }), input),
            el('button', { type: 'button', class: 'in-step', 'aria-label': `One year later for ${full.label}`, 'data-fk': 'p:' + key, onclick: () => { focusKey = 'p:' + key; setAge(full.age + 1); }, text: '+' })),
          el('button', { type: 'button', class: 'in-x', 'data-act': 'event', 'data-key': key, 'data-fk': 'x:' + key, 'aria-label': off ? `Add ${full.label} back` : `Remove ${full.label}`, text: off ? '↺' : '✕' }));
      })));
    }
    if (p && p.notes.length) {
      children.push(el('ul', { class: 'in-notes small muted' }, p.notes.map(n => el('li', { text: n }))));
    }

    const hasAny = fieldKeys.length || aKeys.length || (p && p.events.length);
    if (!children.length || (!hasAny && !text)) {
      children.unshift(el('p', { class: 'in-empty muted', text: text ? "We haven't found anything we can use yet." : "Nothing yet. Start talking or typing, and we'll show what we understood right here." }));
    }
    preview.replaceChildren(...children);

    const usable = Object.keys(v.profilePatch).length || Object.keys(v.assumptionsPatch).length || v.events.length;
    addBtn.disabled = !usable;
    hint.textContent = !text ? 'Tell us something first - even one sentence helps.'
      : !hasAny ? 'Try including your age, what you spend, or something like "get married at 31".'
      : !usable ? 'Everything is switched off. Bring something back, or add more details.' : '';
    const nVoice = store.getState().events.filter(e => e.source === 'voice').length;
    addBtn.textContent = nVoice ? 'Update my plan' : 'Add to my plan';
    replaceNote.textContent = nVoice && v.events.length ? `This replaces the ${nVoice} event${nVoice > 1 ? 's' : ''} from your last description. Events you added by hand stay.` : '';

    if (focusKey) { const t = preview.querySelector(`[data-fk="${CSS.escape(focusKey)}"]`); if (t) t.focus(); focusKey = null; }
  }

  /* ---------- voice ---------- */
  function setListening(on) {
    listening = on;
    mic.classList.toggle('in-listening', on);
    mic.setAttribute('aria-pressed', String(on));
    mic.setAttribute('aria-label', on ? 'Stop listening' : 'Start talking');
    micLabel.textContent = on ? 'Listening... tap to stop' : 'Tap to talk';
    ta.classList.toggle('in-text-live', on);
  }
  function stopVoice() { if (rec) { try { rec.stop(); } catch { /* already stopped */ } } }
  function startVoice() {
    if (!SR) return;
    try { rec = new SR(); } catch { setStatus('Voice could not start here. Please type instead.', 'warn'); return; }
    rec.lang = lang; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    baseText = ta.value.trim();
    let heard = false;
    rec.onstart = () => { setListening(true); setStatus(lang === 'hi-IN' ? 'सुन रहे हैं... अपनी ज़िंदगी के बारे में बोलिए' : 'Listening... talk about your age, spending, and what you want from life.'); };
    rec.onresult = e => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript + ' ';
      heard = true;
      ta.value = (baseText ? baseText + ' ' : '') + said.trim();
      schedule(300);
    };
    rec.onerror = e => {
      const code = e.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') setStatus("Microphone access is blocked. Allow it in your browser's site settings, or just type below.", 'warn');
      else if (code === 'no-speech') setStatus("We didn't hear anything. Tap the mic and try again, or type.", 'warn');
      else if (code === 'audio-capture') setStatus("We can't find a microphone. Typing works just as well.", 'warn');
      else if (code === 'network') setStatus('Voice needs an internet connection in this browser. You can type instead.', 'warn');
      else if (code !== 'aborted') setStatus('Voice stopped unexpectedly. You can try again or type.', 'warn');
    };
    rec.onend = () => {
      setListening(false);
      if (heard && !status.dataset.kind) setStatus('Done. Check the text below and fix anything we got wrong.');
      rec = null;
      reparse();
    };
    try { rec.start(); } catch { setStatus('Voice could not start. Please try again.', 'warn'); setListening(false); }
  }
  mic.addEventListener('click', () => { if (listening) stopVoice(); else { setStatus(''); startVoice(); } });
  langRow.addEventListener('click', e => {
    const b = e.target.closest('.in-lang-btn'); if (!b) return;
    lang = b.dataset.lang;
    langBtns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (listening) { stopVoice(); setTimeout(startVoice, 350); }
  });

  /* ---------- wiring ---------- */
  ta.addEventListener('input', () => { if (listening) stopVoice(); setStatus(''); schedule(); });
  sampleRow.addEventListener('click', e => {
    const b = e.target.closest('.in-sample'); if (!b) return;
    if (listening) stopVoice();
    ta.value = SAMPLE_STORIES[+b.dataset.i].text;
    removedEvents.clear(); removedFields.clear(); ageOverride.clear();
    reparse(); ta.focus();
  });
  preview.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const set = b.dataset.act === 'field' ? removedFields : removedEvents;
    const k = b.dataset.act === 'field' ? b.dataset.k : b.dataset.key;
    if (set.has(k)) set.delete(k); else set.add(k);
    focusKey = b.dataset.fk;
    renderPreview();
  });
  addBtn.addEventListener('click', () => {
    clearTimeout(parseTimer);
    if (ta.value.trim() && !parsed) reparse();
    const v = visible();
    mergeIntoPlan(v, store);
    try { store.setUi({ intakeText: ta.value }); } catch { /* ui is optional */ }
    removedEvents.clear(); removedFields.clear(); ageOverride.clear();
    renderPreview();
    rootEl.dispatchEvent(new CustomEvent('intake:done', { bubbles: true }));
  });
  skipBtn.addEventListener('click', () => rootEl.dispatchEvent(new CustomEvent('intake:skip', { bubbles: true })));

  // Only the button label / replace note depend on the store; never touch the textarea here.
  const unsub = store.subscribe(() => renderPreviewSoft());
  function renderPreviewSoft() {
    const nVoice = store.getState().events.filter(e => e.source === 'voice').length;
    addBtn.textContent = nVoice ? 'Update my plan' : 'Add to my plan';
  }

  const prior = store.getState().ui?.intakeText;
  if (prior && store.getState().events.some(e => e.source === 'voice')) ta.value = prior;
  reparse();

  return {
    destroy() {
      clearTimeout(parseTimer); unsub();
      if (rec) { try { rec.abort(); } catch { /* ignore */ } rec = null; }
      rootEl.replaceChildren();
    },
  };
}
