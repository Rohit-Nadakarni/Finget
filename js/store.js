// Tiny observable store. UI modules read state, call actions, and re-render in subscribe().
import { DEFAULT_PROFILE, DEFAULT_ASSUMPTIONS, normalizeEvent } from './defaults.js';
import { project } from './model.js';

const KEY = 'finget.v1';
const fresh = () => ({ profile: { ...DEFAULT_PROFILE }, assumptions: { ...DEFAULT_ASSUMPTIONS }, events: [], ui: { step: 'basics', swiped: [] } });

function load() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    const f = fresh();
    return { profile: { ...f.profile, ...s.profile }, assumptions: { ...f.assumptions, ...s.assumptions }, events: s.events || [], ui: { ...f.ui, ...s.ui } };
  } catch { return fresh(); }
}

let state = load();
let cache = null;
const subs = new Set();

function commit(next) {
  state = next;
  cache = null;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode etc. */ }
  subs.forEach(fn => fn(state));
}

export const getState = () => state;
export const subscribe = fn => { subs.add(fn); return () => subs.delete(fn); };
/** Memoised projection of the current state. See docs/SPEC.md for the shape. */
export const getProjection = () => (cache ??= project(state));

export const setProfile = patch => commit({ ...state, profile: { ...state.profile, ...patch } });
export const setAssumptions = patch => commit({ ...state, assumptions: { ...state.assumptions, ...patch } });
export const addEvents = (list, source) => {
  const added = list.map(e => normalizeEvent({ ...e, source: e.source || source }, state.profile));
  commit({ ...state, events: [...state.events, ...added] });
  return added;
};
export const updateEvent = (id, patch) => commit({ ...state, events: state.events.map(e => (e.id === id ? { ...e, ...patch } : e)) });
export const removeEvent = id => commit({ ...state, events: state.events.filter(e => e.id !== id) });
export const setUi = patch => commit({ ...state, ui: { ...state.ui, ...patch } });
export const markSwiped = type => commit({ ...state, ui: { ...state.ui, swiped: [...new Set([...(state.ui.swiped || []), type])] } });
export const reset = () => commit(fresh());
