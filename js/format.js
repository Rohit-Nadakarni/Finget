// Shared formatting helpers (Indian numbering).
export function fmtINR(n, opts = {}) {
  if (n == null || Number.isNaN(n)) return '—';
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  let s;
  if (a >= 1e7) s = `${trim(a / 1e7)} Cr`;
  else if (a >= 1e5) s = `${trim(a / 1e5)} L`;
  else if (a >= 1e3 && opts.compactK !== false) s = `${trim(a / 1e3)}k`;
  else s = String(Math.round(a));
  return `${sign}₹${s}`;
}
function trim(x) { const s = x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2); return s.includes('.') ? s.replace(/\.?0+$/, '') : s; }
export function fmtFull(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
export function fmtPct(n, d = 1) { return `${Number(n).toFixed(d).replace(/\.0+$/, '')}%`; }
export function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return n;
}
