// Zero-dependency pure-JS vector PDF 1.4 generator for Fin Get retirement reports.
// Produces a crisp, multi-page A4 editorial PDF with vector charts in ~5–15ms on any OS.

const PAGE_W = 595.28; // A4 width in pt
const PAGE_H = 841.89; // A4 height in pt
const M = 34;          // margin in pt
const CW = PAGE_W - M * 2;

// Color palette (Fin Get Atelier — RGB 0..1)
const C = {
  paper:     [0.984, 0.969, 0.949], // #fbf7f2
  paper2:    [0.957, 0.925, 0.890], // #f4ece3
  card:      [1.000, 0.992, 0.980], // #fffcfa
  cardWarm:  [0.996, 0.969, 0.937], // #fef7ef
  goldSoft:  [0.984, 0.953, 0.871], // #fbf3de
  crimsonBg: [0.980, 0.933, 0.910], // #faeee8
  edge:      [0.875, 0.827, 0.769], // #dfd3c4
  rule:      [0.902, 0.867, 0.824], // #e6ddd2
  ink:       [0.137, 0.102, 0.078], // #231a14
  ink2:      [0.275, 0.224, 0.188], // #463930
  muted:     [0.392, 0.337, 0.298], // #64564c
  crimson:   [0.345, 0.067, 0.082], // #581115 deep oxblood
  ruby:      [0.463, 0.129, 0.149], // #762126 muted garnet
  gold:      [0.659, 0.514, 0.275], // #a88346 muted antique gold
  goldDark:  [0.431, 0.306, 0.094], // #6e4e18
  green:     [0.149, 0.349, 0.251], // #265940
  greenBg:   [0.910, 0.945, 0.925],
  amberBg:   [0.976, 0.941, 0.855],
  terra:     [0.612, 0.357, 0.204], // #9c5b34
  cash:      [0.812, 0.773, 0.722], // #cfc5b8
  white:     [1.000, 1.000, 1.000],
  // Pre-blended chart area tints (no transparency group issues)
  tintCrimson: [0.945, 0.902, 0.898],
  tintGold:    [0.953, 0.922, 0.847],
  tintBandIn:  [0.890, 0.812, 0.800],
};

function sanitizeText(value) {
  return String(value ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/−/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/×/g, 'x')
    .replace(/≈/g, '~')
    .replace(/σ/g, 'sd')
    .replace(/·/g, ' | ')
    .replace(/…/g, '...')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\u00A0]/g, ' ')
    .replace(/\bdouble_down\b/g, 'Double down')
    .replace(/\bscale_back\b/g, 'Scale back')
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '€') return 'EUR ';
      if (ch === '£') return 'GBP ';
      return '';
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function pdfStr(text) {
  const clean = sanitizeText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
  return `(${clean})`;
}

function fmtMoney(amount, currency) {
  if (!Number.isFinite(amount)) return '-';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const code = String(currency || '').trim().toUpperCase();
  if (code === 'INR' || code === '₹' || code === 'RS') {
    if (abs >= 10_000_000) return `${sign}Rs.${(abs / 10_000_000).toFixed(2)} Cr`;
    if (abs >= 100_000) return `${sign}Rs.${(abs / 100_000).toFixed(2).replace(/\.00$/, '')} L`;
    return `${sign}Rs.${Math.round(abs).toLocaleString('en-IN')}`;
  }
  const symbol = code === 'USD' ? '$' : code === 'EUR' ? 'EUR ' : code === 'GBP' ? 'GBP ' : (code ? `${code} ` : '');
  if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${sign}${symbol}${Math.round(abs).toLocaleString()}`;
}

function approxWidth(text, size, fontKey) {
  const clean = sanitizeText(text);
  const base = fontKey.startsWith('T') ? 0.47 : 0.50;
  const boldBoost = fontKey.endsWith('B') ? 1.07 : 1.0;
  let w = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if ('ilI.,:;\'!|'.includes(ch)) w += 0.27;
    else if ('mwMW'.includes(ch)) w += 0.78;
    else if (ch === ' ') w += 0.28;
    else if (ch >= 'A' && ch <= 'Z') w += base * 1.18;
    else w += base;
  }
  return w * size * boldBoost;
}

function wrapText(text, maxWidth, size, fontKey = 'H', maxLines = 99) {
  const words = sanitizeText(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (approxWidth(next, size, fontKey) <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && approxWidth(`${trimmed}...`, size, fontKey) > maxWidth) {
          trimmed = trimmed.slice(0, -1).trim();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function rgb(arr) {
  return `${arr[0].toFixed(3)} ${arr[1].toFixed(3)} ${arr[2].toFixed(3)}`;
}

// Drawing canvas (top-down y coordinates converted to PDF bottom-up internally)
class PageCanvas {
  constructor() {
    this.ops = [];
  }

  y(topY) {
    return PAGE_H - topY;
  }

  fillRect(x, topY, w, h, color) {
    this.ops.push(`q ${rgb(color)} rg ${x.toFixed(2)} ${(this.y(topY) - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`);
  }

  strokeRect(x, topY, w, h, color, lw = 0.8) {
    this.ops.push(`q ${rgb(color)} RG ${lw.toFixed(2)} w ${x.toFixed(2)} ${(this.y(topY) - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`);
  }

  roundRectPath(x, topY, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    const yb = this.y(topY) - h;
    const yt = this.y(topY);
    const k = 0.5523 * rr;
    return [
      `${(x + rr).toFixed(2)} ${yb.toFixed(2)} m`,
      `${(x + w - rr).toFixed(2)} ${yb.toFixed(2)} l`,
      `${(x + w - rr + k).toFixed(2)} ${yb.toFixed(2)} ${(x + w).toFixed(2)} ${(yb + rr - k).toFixed(2)} ${(x + w).toFixed(2)} ${(yb + rr).toFixed(2)} c`,
      `${(x + w).toFixed(2)} ${(yt - rr).toFixed(2)} l`,
      `${(x + w).toFixed(2)} ${(yt - rr + k).toFixed(2)} ${(x + w - rr + k).toFixed(2)} ${yt.toFixed(2)} ${(x + w - rr).toFixed(2)} ${yt.toFixed(2)} c`,
      `${(x + rr).toFixed(2)} ${yt.toFixed(2)} l`,
      `${(x + rr - k).toFixed(2)} ${yt.toFixed(2)} ${x.toFixed(2)} ${(yt - rr + k).toFixed(2)} ${x.toFixed(2)} ${(yt - rr).toFixed(2)} c`,
      `${x.toFixed(2)} ${(yb + rr).toFixed(2)} l`,
      `${x.toFixed(2)} ${(yb + rr - k).toFixed(2)} ${(x + rr - k).toFixed(2)} ${yb.toFixed(2)} ${(x + rr).toFixed(2)} ${yb.toFixed(2)} c`,
    ].join(' ');
  }

  roundRect(x, topY, w, h, r, { fill, stroke, lw = 0.8 } = {}) {
    const p = this.roundRectPath(x, topY, w, h, r);
    const style = fill && stroke ? 'B' : fill ? 'f' : 'S';
    const cmds = ['q'];
    if (fill) cmds.push(`${rgb(fill)} rg`);
    if (stroke) cmds.push(`${rgb(stroke)} RG ${lw.toFixed(2)} w`);
    cmds.push(`${p} ${style} Q`);
    this.ops.push(cmds.join(' '));
  }

  line(x1, ty1, x2, ty2, color, lw = 1, dash = null) {
    const d = dash ? `[${dash.join(' ')}] 0 d` : '[] 0 d';
    this.ops.push(`q ${rgb(color)} RG ${lw.toFixed(2)} w ${d} ${x1.toFixed(2)} ${this.y(ty1).toFixed(2)} m ${x2.toFixed(2)} ${this.y(ty2).toFixed(2)} l S Q`);
  }

  polyline(pts, color, lw = 1.6, dash = null) {
    if (pts.length < 2) return;
    const d = dash ? `[${dash.join(' ')}] 0 d` : '[] 0 d';
    const cmds = pts.map(([px, py], i) => `${px.toFixed(2)} ${this.y(py).toFixed(2)} ${i === 0 ? 'm' : 'l'}`).join(' ');
    this.ops.push(`q 1 J 1 j ${rgb(color)} RG ${lw.toFixed(2)} w ${d} ${cmds} S Q`);
  }

  polygon(pts, fill) {
    if (pts.length < 3) return;
    const cmds = pts.map(([px, py], i) => `${px.toFixed(2)} ${this.y(py).toFixed(2)} ${i === 0 ? 'm' : 'l'}`).join(' ');
    this.ops.push(`q ${rgb(fill)} rg ${cmds} h f Q`);
  }

  cubic(x1, ty1, cx1, cty1, cx2, cty2, x2, ty2, color, lw = 1.4) {
    this.ops.push(`q 1 J ${rgb(color)} RG ${lw.toFixed(2)} w ${x1.toFixed(2)} ${this.y(ty1).toFixed(2)} m ${cx1.toFixed(2)} ${this.y(cty1).toFixed(2)} ${cx2.toFixed(2)} ${this.y(cty2).toFixed(2)} ${x2.toFixed(2)} ${this.y(ty2).toFixed(2)} c S Q`);
  }

  circle(cx, cty, r, { fill, stroke, lw = 1.2, dash = null } = {}) {
    const cy = this.y(cty);
    const k = 0.5523 * r;
    const p = [
      `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m`,
      `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c`,
      `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c`,
      `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c`,
      `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c`,
    ].join(' ');
    const style = fill && stroke ? 'B' : fill ? 'f' : 'S';
    const d = dash ? `[${dash.join(' ')}] 0 d` : '[] 0 d';
    const cmds = ['q'];
    if (fill) cmds.push(`${rgb(fill)} rg`);
    if (stroke) cmds.push(`${rgb(stroke)} RG ${lw.toFixed(2)} w ${d}`);
    cmds.push(`${p} ${style} Q`);
    this.ops.push(cmds.join(' '));
  }

  arc(cx, cty, r, startDeg, endDeg, color, lw = 10) {
    // Segmented polyline arc (bulletproof in every PDF renderer, smooth cap)
    const steps = 64;
    const pts = [];
    for (let i = 0; i <= steps; i += 1) {
      const a = ((startDeg + (endDeg - startDeg) * (i / steps)) * Math.PI) / 180;
      pts.push([cx + Math.cos(a) * r, cty - Math.sin(a) * r]);
    }
    this.polyline(pts, color, lw);
  }

  text(str, x, topY, { size = 10, font = 'H', color = C.ink, align = 'left' } = {}) {
    const clean = sanitizeText(str);
    if (!clean) return;
    let drawX = x;
    if (align === 'center') drawX = x - approxWidth(clean, size, font) / 2;
    else if (align === 'right') drawX = x - approxWidth(clean, size, font);
    const baselineY = this.y(topY + size * 0.8);
    this.ops.push(`BT /${font} ${size.toFixed(1)} Tf ${rgb(color)} rg 1 0 0 1 ${drawX.toFixed(2)} ${baselineY.toFixed(2)} Tm ${pdfStr(clean)} Tj ET`);
  }

  paragraph(str, x, topY, maxWidth, { size = 9, leading = 13, font = 'H', color = C.ink2, maxLines = 10 } = {}) {
    const lines = wrapText(str, maxWidth, size, font, maxLines);
    lines.forEach((line, idx) => {
      this.text(line, x, topY + idx * leading, { size, font, color });
    });
    return lines.length * leading;
  }

  badge(label, x, topY, bgColor, textColor, { size = 6.8, padX = 6, h = 13 } = {}) {
    const w = approxWidth(label, size, 'HB') + padX * 2;
    this.roundRect(x, topY, w, h, h / 2, { fill: bgColor });
    this.text(label.toUpperCase(), x + w / 2, topY + (h - size) / 2 - 0.5, { size, font: 'HB', color: textColor, align: 'center' });
    return w;
  }

  stream() {
    return this.ops.join('\n');
  }
}

function drawFooter(p, pageNum, totalPages) {
  p.line(M, PAGE_H - 28, PAGE_W - M, PAGE_H - 28, C.rule, 0.7);
  p.text('Fin Get | Retirement Planning Briefing', M, PAGE_H - 22, { size: 7.2, color: C.muted });
  p.text(`Page ${pageNum} of ${totalPages}`, PAGE_W - M, PAGE_H - 22, { size: 7.2, color: C.muted, align: 'right' });
}

function drawMiniHeader(p, place, currency, dateStr) {
  p.fillRect(0, 0, PAGE_W, PAGE_H, C.paper);
  p.text('Fin Get', M, 20, { size: 15, font: 'T', color: C.ink });
  p.text(`${sanitizeText(place || 'Personal Plan')} | ${sanitizeText(currency)} | ${dateStr}`, PAGE_W - M, 25, { size: 7.5, color: C.muted, align: 'right' });
  p.line(M, 42, PAGE_W - M, 42, C.ink, 1);
}

function statusPalette(status) {
  if (status === 'strong') return [C.greenBg, C.green, 'Adequate'];
  if (status === 'partial') return [C.amberBg, C.goldDark, 'Partial'];
  if (status === 'gap') return [C.crimsonBg, C.crimson, 'Gap'];
  return [C.paper2, C.ink2, 'Verify'];
}

function assemblePdfDocument(pageStreams) {
  // Objects:
  // 1: Catalog
  // 2: Pages
  // 3..6: Fonts (/H, /HB, /T, /TB)
  // Then pairs of (Page, ContentStream)
  const objs = [];
  const addObj = (body) => {
    objs.push(body);
    return objs.length;
  };

  addObj(''); // placeholder 1: Catalog
  addObj(''); // placeholder 2: Pages
  const fH  = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fHB = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const fT  = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>');
  const fTB = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const content of pageStreams) {
    const streamBuf = Buffer.from(content, 'latin1');
    const cId = addObj(`<< /Length ${streamBuf.length} >>\nstream\n${content}\nendstream`);
    const pId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] ` +
      `/Resources << /Font << /H ${fH} 0 R /HB ${fHB} 0 R /T ${fT} 0 R /TB ${fTB} 0 R >> >> ` +
      `/Contents ${cId} 0 R >>`
    );
    pageIds.push(pId);
  }

  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  for (let i = 0; i < objs.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objs.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

function drawCorpusChart(p, x, y, w, h, report) {
  const c = report.assumptions.currency;
  const baseS = report.scenarios.base.series;
  const bestS = report.scenarios.best.series;
  const worstS = report.scenarios.worst.series;
  const padL = 54;
  const padR = 14;
  const padT = 18;
  const padB = 22;
  const iw = w - padL - padR;
  const ih = h - padT - padB;
  const minAge = baseS[0].age;
  const maxAge = baseS[baseS.length - 1].age;
  const reqVal = report.metrics.requiredCorpus;
  const baseMax = Math.max(reqVal * 1.12, ...baseS.map((s) => s.corpus), 1);
  const rawBestMax = Math.max(...bestS.map((s) => s.corpus), 1);
  const bestClipped = rawBestMax > baseMax * 2.2;
  const maxY = (bestClipped ? baseMax * 1.35 : Math.max(baseMax, rawBestMax)) * 1.05;
  const xOf = (a) => x + padL + ((a - minAge) / Math.max(1, maxAge - minAge)) * iw;
  const yOf = (v) => y + padT + ih - (Math.min(maxY, Math.max(0, v)) / maxY) * ih;

  for (let t = 0; t <= 4; t += 1) {
    const val = (maxY * t) / 4;
    const gy = yOf(val);
    p.line(x + padL, gy, x + w - padR, gy, C.rule, 0.6);
    p.text(fmtMoney(val, c), x + padL - 6, gy - 4, { size: 7, color: C.muted, align: 'right' });
  }

  // Base area fill
  const areaPts = [
    ...baseS.map((s) => [xOf(s.age), yOf(s.corpus)]),
    [xOf(maxAge), yOf(0)],
    [xOf(minAge), yOf(0)],
  ];
  p.polygon(areaPts, C.tintCrimson);

  // Curves
  p.polyline(worstS.map((s) => [xOf(s.age), yOf(s.corpus)]), C.terra, 1.4, [4, 3]);
  p.polyline(bestS.map((s) => [xOf(s.age), yOf(s.corpus)]), C.green, 1.6, [4, 3]);
  p.polyline(baseS.map((s) => [xOf(s.age), yOf(s.corpus)]), C.crimson, 2.0);
  if (bestClipped) {
    p.text(`Best peaks at ${fmtMoney(rawBestMax, c)} (scale capped for detail)`, x + w - padR, y + 4, { size: 6.2, color: C.green, align: 'right' });
  }

  // Retire marker & required vs projected dots
  const rx = xOf(report.inputs.retireAge);
  p.line(rx, y + padT, rx, y + padT + ih, C.gold, 1.1, [3, 3]);
  p.text(`Retire ${report.inputs.retireAge}`, rx, y + 4, { size: 7, font: 'HB', color: C.goldDark, align: 'center' });
  if (report.metrics.fundingGap > 0) {
    p.line(rx, yOf(reqVal), rx, yOf(report.metrics.projectedCorpus), C.crimson, 3.0);
  }
  p.circle(rx, yOf(reqVal), 3.6, { fill: C.card, stroke: C.gold, lw: 1.8 });
  p.circle(rx, yOf(report.metrics.projectedCorpus), 3.2, { fill: C.crimson, stroke: C.white, lw: 1 });

  // Milestone pins
  report.milestones.filter((m) => m.event_type !== 'retirement').forEach((m) => {
    p.circle(xOf(m.age), y + padT + ih, 2.6, { fill: C.ruby });
  });

  // X ticks
  const step = maxAge - minAge > 45 ? 10 : 5;
  for (let a = Math.ceil(minAge / step) * step; a <= maxAge; a += step) {
    p.text(String(a), xOf(a), y + padT + ih + 5, { size: 7, color: C.muted, align: 'center' });
  }
}

function drawBubbleStrip(p, x, y, w, h, events, currency) {
  const list = Array.isArray(events) ? events.slice(0, 10) : [];
  if (!list.length) {
    p.text('No milestone events recorded.', x + w / 2, y + h / 2 - 4, { size: 9, color: C.muted, align: 'center' });
    return;
  }
  const n = list.length;
  const padX = n <= 5 ? 50 : 34;
  const stepX = n === 1 ? 0 : (w - padX * 2) / (n - 1);
  const wave = [0.30, 0.70, 0.28, 0.68, 0.34, 0.68];
  const rBase = n <= 4 ? 36 : n <= 6 ? 30 : n <= 8 ? 25 : 23;

  const pts = list.map((ev, i) => ({
    ev,
    cx: n === 1 ? x + w / 2 : x + padX + i * stepX,
    cy: y + h * (n === 1 ? 0.5 : n === 2 ? (i === 0 ? 0.38 : 0.64) : wave[i % wave.length]),
    r: ev.event_type === 'retirement' ? rBase + 3 : rBase,
  }));

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const ang = Math.atan2(b.cy - a.cy, b.cx - a.cx);
    const sx = a.cx + Math.cos(ang) * a.r;
    const sy = a.cy + Math.sin(ang) * a.r;
    const ex = b.cx - Math.cos(ang) * b.r;
    const ey = b.cy - Math.sin(ang) * b.r;
    const dx = (ex - sx) * 0.46;
    p.cubic(sx, sy, sx + dx, sy, ex - dx, ey, ex, ey, C.ruby, 1.2);
  }

  pts.forEach(({ ev, cx, cy, r }) => {
    const isRet = ev.event_type === 'retirement';
    const isAssumed = ev.origin === 'assumed';
    p.circle(cx, cy, r, {
      fill: isRet ? C.goldSoft : isAssumed ? C.cardWarm : C.card,
      stroke: isRet || isAssumed ? C.goldDark : C.ruby,
      lw: 1.5,
      dash: isAssumed && !isRet ? [3, 2] : null,
    });
    const yr = ev.year ? `${ev.year}` : (ev.event_timeline || '').slice(0, 8);
    const cost = Number.isFinite(ev.expense_amount) && ev.expense_amount > 0
      ? fmtMoney(ev.expense_amount, currency)
      : sanitizeText(ev.estimated_expense || '').slice(0, 10);
    const fYr = n <= 6 ? 6.2 : 5.4;
    const fTi = n <= 6 ? 7.2 : 5.6;
    const fCo = n <= 6 ? 6.2 : 5.3;
    const titleLines = wrapText(ev.event || 'Milestone', r * 1.72, fTi, 'T', 2);
    p.text(yr, cx, cy - (titleLines.length === 2 ? 15 : 12), { size: fYr, font: 'HB', color: C.crimson, align: 'center' });
    titleLines.forEach((line, li) => {
      p.text(line, cx, cy - (titleLines.length === 2 ? 6 : 2) + li * (fTi + 1), { size: fTi, font: 'T', color: C.ink, align: 'center' });
    });
    p.text(cost, cx, cy + (titleLines.length === 2 ? 9 : 8), { size: fCo, color: C.muted, align: 'center' });
  });
}

function drawMonteCarloFan(p, x, y, w, h, report) {
  const c = report.assumptions.currency;
  const bands = report.monteCarlo.bands;
  const padL = 44;
  const padR = 8;
  const padT = 12;
  const padB = 18;
  const iw = w - padL - padR;
  const ih = h - padT - padB;
  const minAge = bands[0].age;
  const maxAge = bands[bands.length - 1].age;
  const p50Max = Math.max(...bands.map((b) => b.p50), report.metrics.requiredCorpus, 1);
  const rawP90Max = Math.max(...bands.map((b) => b.p90), 1);
  const mcClipped = rawP90Max > p50Max * 2.4;
  const maxY = (mcClipped ? p50Max * 1.65 : rawP90Max) * 1.05;
  const xOf = (a) => x + padL + ((a - minAge) / Math.max(1, maxAge - minAge)) * iw;
  const yOf = (v) => y + padT + ih - (Math.min(maxY, Math.max(0, v)) / maxY) * ih;

  [0, 0.5, 1].forEach((t) => {
    const val = maxY * t;
    const gy = yOf(val);
    p.line(x + padL, gy, x + w - padR, gy, C.rule, 0.5);
    p.text(fmtMoney(val, c), x + padL - 5, gy - 3, { size: 6.3, color: C.muted, align: 'right' });
  });

  p.polygon([
    ...bands.map((b) => [xOf(b.age), yOf(b.p90)]),
    ...[...bands].reverse().map((b) => [xOf(b.age), yOf(b.p10)]),
  ], C.tintGold);
  p.polygon([
    ...bands.map((b) => [xOf(b.age), yOf(b.p75)]),
    ...[...bands].reverse().map((b) => [xOf(b.age), yOf(b.p25)]),
  ], C.tintBandIn);
  p.polyline(bands.map((b) => [xOf(b.age), yOf(b.p50)]), C.crimson, 1.6);

  const step = maxAge - minAge > 40 ? 15 : 10;
  for (let a = Math.ceil(minAge / step) * step; a <= maxAge; a += step) {
    p.text(String(a), xOf(a), y + padT + ih + 4, { size: 6.5, color: C.muted, align: 'center' });
  }
  p.text('p10-p90 outer | p25-p75 inner | p50 median', x + w - padR, y + 2, { size: 5.8, color: C.muted, align: 'right' });
}

function drawGlideArea(p, x, y, w, h, report) {
  const gp = report.glidePath;
  const padL = 32;
  const padR = 12;
  const padT = 14;
  const padB = 20;
  const iw = w - padL - padR;
  const ih = h - padT - padB;
  const minAge = gp[0].age;
  const maxAge = gp[gp.length - 1].age;
  const xOf = (a) => x + padL + ((a - minAge) / Math.max(1, maxAge - minAge)) * iw;
  const yOf = (pct) => y + padT + ih - (pct / 100) * ih;

  p.polygon([
    ...gp.map((g) => [xOf(g.age), yOf(100)]),
    ...[...gp].reverse().map((g) => [xOf(g.age), yOf(g.equity + g.debt)]),
  ], C.cash);
  p.polygon([
    ...gp.map((g) => [xOf(g.age), yOf(g.equity + g.debt)]),
    ...[...gp].reverse().map((g) => [xOf(g.age), yOf(g.equity)]),
  ], C.gold);
  p.polygon([
    ...gp.map((g) => [xOf(g.age), yOf(g.equity)]),
    [xOf(maxAge), yOf(0)],
    [xOf(minAge), yOf(0)],
  ], C.crimson);

  [0, 50, 100].forEach((pct) => {
    p.text(`${pct}%`, x + padL - 5, yOf(pct) - 3, { size: 6.8, color: C.muted, align: 'right' });
  });
  const step = maxAge - minAge > 45 ? 10 : 5;
  for (let a = Math.ceil(minAge / step) * step; a <= maxAge; a += step) {
    p.text(String(a), xOf(a), y + padT + ih + 5, { size: 6.8, color: C.muted, align: 'center' });
  }
  const rx = xOf(report.inputs.retireAge);
  p.line(rx, y + padT, rx, y + padT + ih, C.paper, 1.5, [4, 3]);
  p.text(`Retire ${report.inputs.retireAge}`, rx, y + 2, { size: 6.8, font: 'HB', color: C.ink, align: 'center' });
}

export function renderReportPdfBuffer({ profile = {}, events = [], report, narrative = {}, narrativeSource = 'deterministic' }) {
  const c = report.assumptions.currency;
  const m = report.metrics;
  const dateStr = new Date(report.generatedAt || Date.now()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const styleLabel = report.inputs.retirementStyle === 'double_down' ? 'Double down' : 'Scale back';
  const riskLabel = report.inputs.riskAppetite ? report.inputs.riskAppetite[0].toUpperCase() + report.inputs.riskAppetite.slice(1) : '-';

  // ==================== PAGE 1 ====================
  const p1 = new PageCanvas();
  p1.fillRect(0, 0, PAGE_W, PAGE_H, C.paper);

  // Masthead
  p1.text('Fin Get', M, 24, { size: 22, font: 'T', color: C.ink });
  p1.text(`RETIREMENT BRIEFING | ${sanitizeText(report.inputs.place || 'Personal Plan').toUpperCase()} | ${dateStr.toUpperCase()}`, PAGE_W - M, 32, { size: 7.2, font: 'HB', color: C.muted, align: 'right' });
  p1.line(M, 52, PAGE_W - M, 52, C.ink, 1.4);

  // Hero + Freedom Age Headline + Readiness Gauge
  const heroLeftW = CW - 168;
  p1.text(`APPROVED LIFE PLAN | ${narrativeSource === 'gemma4' ? 'GEMMA 4 BRIEFING' : 'PLANNING BRIEFING'}`, M, 64, { size: 7.2, font: 'HB', color: C.crimson });
  const headlineH = p1.paragraph(report.freedom?.headline || narrative?.executive_headline || 'Your Retirement Report', M, 76, heroLeftW, { size: 20, leading: 23, font: 'T', color: C.ink, maxLines: 2 });
  const deltaStr = report.freedom?.deltaYears
    ? `Freedom Age moved ${report.freedom.deltaYears > 0 ? `+${report.freedom.deltaYears}` : report.freedom.deltaYears} yrs (${report.freedom.deltaReason || 'updated inputs'}). `
    : '';
  const safeLine = report.freedom
    ? `${deltaStr}Safe monthly spend (k=1): ${fmtMoney(report.freedom.safeMonthlySpend, c)}/mo (today's money) | Liquid runway: ${report.freedom.runwayMonths ?? '-'} months.`
    : '';
  p1.text(safeLine, M, 80 + headlineH, { size: 7.5, font: 'HB', color: C.goldDark });
  p1.paragraph(narrative?.executive_summary || '', M, 94 + headlineH, heroLeftW, { size: 8.6, leading: 11.6, color: C.ink2, maxLines: 5 });

  // Gauge card
  const gx = PAGE_W - M - 152;
  p1.roundRect(gx, 66, 152, 114, 12, { fill: C.goldSoft, stroke: C.gold, lw: 0.9 });
  const fundedPctVal = Number(m.fundedPct ?? m.readinessScore);
  const gColor = fundedPctVal >= 95 ? C.green : fundedPctVal >= 70 ? C.gold : C.crimson;
  const gPct = Math.max(0, Math.min(100, fundedPctVal));
  p1.arc(gx + 76, 134, 48, 180, 0, C.rule, 10);
  if (gPct > 0) p1.arc(gx + 76, 134, 48, 180, 180 - (gPct / 100) * 180, gColor, 10);
  p1.text(`${fundedPctVal.toFixed(1)}%`, gx + 76, 109, { size: 22, font: 'T', color: C.ink, align: 'center' });
  p1.text(`FUNDED (AGE ${report.inputs.planEndAge || 95})`, gx + 76, 141, { size: 6.4, font: 'HB', color: C.muted, align: 'center' });
  const gTier = fundedPctVal >= 100 ? [C.greenBg, C.green, 'On track'] : fundedPctVal >= 70 ? [C.amberBg, C.goldDark, 'Nearly there'] : [C.crimsonBg, C.crimson, 'Funding gap'];
  const gw = approxWidth(gTier[2], 6.8, 'HB') + 14;
  p1.badge(gTier[2], gx + (152 - gw) / 2, 156, gTier[0], gTier[1]);

  // Financial Profile Strip
  const stripY = 204;
  p1.roundRect(M, stripY, CW, 46, 10, { fill: C.card, stroke: C.edge, lw: 0.7 });
  const pCols = [
    ['AGE -> R -> L', `${report.inputs.currentAge} -> ${report.inputs.retireAge} -> ${report.inputs.planEndAge || 95}`],
    ['INCOME (TODAY)', `${fmtMoney(report.inputs.monthlyIncome, c)}/mo`],
    ['LIQUID B0 (TODAY)', fmtMoney(report.inputs.liquidInvestments ?? report.inputs.currentSavings, c)],
    ['EXP | INVEST S', `${fmtMoney(report.inputs.monthlyExpenses, c)} | ${fmtMoney(report.inputs.monthlyInvestment ?? report.inputs.currentMonthlySavings, c)}/mo`],
    ['STYLE | RISK', `${styleLabel} | ${riskLabel}`],
  ];
  const colW = CW / pCols.length;
  pCols.forEach(([lbl, val], i) => {
    const cx = M + i * colW + 10;
    if (i > 0) p1.line(M + i * colW, stripY + 9, M + i * colW, stripY + 37, C.rule, 0.6);
    p1.text(lbl, cx, stripY + 10, { size: 5.9, font: 'HB', color: C.muted });
    p1.paragraph(val, cx, stripY + 21, colW - 14, { size: 7.7, leading: 9.5, font: 'HB', color: C.ink, maxLines: 2 });
  });

  // 5 Key Output Metric Cards
  const kpiY = 260;
  const kpiGap = 8;
  const kpiW = (CW - kpiGap * 4) / 5;
  const todayLbl = String(c).toUpperCase() === 'INR' ? "today's Rs" : `today's ${c}`;
  const futureLbl = String(c).toUpperCase() === 'INR' ? 'future Rs' : `future ${c}`;
  const gapText = m.fundingGap > 0 ? `Gap: ${fmtMoney(m.fundingGap, c)}` : `Surplus: ${fmtMoney(Math.abs(m.fundingGap), c)}`;
  const kpis = [
    ['PROJECTED / REQUIRED', `${fmtMoney(m.projectedCorpus, c)}`, `of ${fmtMoney(m.requiredCorpus, c)} (${futureLbl}; ${gapText})`, m.fundingGap > 0],
    ['EXTRA SAVING (BASE)', `${fmtMoney(m.extraMonthlySavingBase ?? Math.max(0, m.monthlySavingsGap), c)}/mo`, `Worst: ${fmtMoney(m.extraMonthlySavingWorst ?? 0, c)}/mo (${todayLbl})`, (m.extraMonthlySavingBase || 0) > 0],
    ['FUNDED SCORE', `${fundedPctVal.toFixed(1)}%`, `Base to age ${report.inputs.planEndAge || 95}`, false],
    ['DEPLETION AGE', m.depletionAgeBase === null ? '100+' : `Age ${m.depletionAgeBase}`, `Best ${m.depletionAgeBest ?? '100+'} | Worst ${m.depletionAgeWorst ?? '100+'}`, false],
    ['RETIREMENT INCOME', `${fmtMoney(m.inflationAdjustedMonthlyIncome, c)}/mo`, `${futureLbl} (${fmtMoney(m.todayMonthlyIncome, c)} ${todayLbl})`, false],
  ];
  kpis.forEach(([lbl, val, sub, accent], i) => {
    const kx = M + i * (kpiW + kpiGap);
    p1.roundRect(kx, kpiY, kpiW, 74, 10, { fill: accent ? C.crimsonBg : C.card, stroke: accent ? C.ruby : C.edge, lw: accent ? 1.0 : 0.7 });
    p1.text(lbl, kx + 9, kpiY + 10, { size: 5.7, font: 'HB', color: C.muted });
    p1.text(val, kx + 9, kpiY + 26, { size: 12.8, font: 'T', color: C.ink });
    p1.paragraph(sub, kx + 9, kpiY + 46, kpiW - 18, { size: 6.4, leading: 8.6, color: C.ink2, maxLines: 2 });
  });

  // 01 · Trajectory & Best/Base/Worst Scenarios Card
  const sCardY = 352;
  p1.roundRect(M, sCardY, CW, 434, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p1.text('01 | TRAJECTORY & SCENARIOS', M + 16, sCardY + 16, { size: 7.2, font: 'HB', color: C.crimson });
  p1.text('Corpus growth, drawdown & gap over time', M + 16, sCardY + 28, { size: 16, font: 'T', color: C.ink });

  // Legend
  const lx = PAGE_W - M - 196;
  [[C.green, 'Best'], [C.crimson, 'Base'], [C.terra, 'Worst'], [C.gold, 'Target']].forEach(([col, name], i) => {
    p1.line(lx + i * 48, sCardY + 37, lx + i * 48 + 11, sCardY + 37, col, 2.2);
    p1.text(name, lx + i * 48 + 14, sCardY + 33, { size: 7, color: C.ink2 });
  });

  // 3 Scenario Boxes
  const scGap = 9;
  const scW = (CW - 32 - scGap * 2) / 3;
  const scTop = sCardY + 58;
  [
    ['BEST CASE', report.scenarios.best, report.assumptions.best, C.green, C.cardWarm],
    ['BASE CASE', report.scenarios.base, report.assumptions.base, C.crimson, C.crimsonBg],
    ['WORST CASE', report.scenarios.worst, report.assumptions.worst, C.terra, C.cardWarm],
  ].forEach(([name, sc, asm, strokeC, fillC], i) => {
    const sx = M + 16 + i * (scW + scGap);
    p1.roundRect(sx, scTop, scW, 56, 8, { fill: fillC, stroke: strokeC, lw: 0.8 });
    p1.text(name, sx + 10, scTop + 9, { size: 6.8, font: 'HB', color: strokeC });
    p1.text(`${Number(sc.fundedPct ?? sc.readinessScore).toFixed(1)}%`, sx + scW - 10, scTop + 9, { size: 7.2, font: 'HB', color: strokeC, align: 'right' });
    p1.text(`${fmtMoney(sc.projectedCorpus, c)} / ${fmtMoney(sc.requiredCorpus, c)}`, sx + 10, scTop + 21, { size: 11.2, font: 'T', color: C.ink });
    const dep = sc.depletionAge === null ? 'Lasts past 100' : `Depletes age ${sc.depletionAge}`;
    p1.text(`${asm.preReturnPct}%/${asm.postReturnPct}% ret | ${asm.inflationPct}% infl | ${dep}`, sx + 10, scTop + 41, { size: 6.0, color: C.muted });
  });

  // Worst-case affordability strip + Corpus Chart
  const wa = report.scenarios.worst?.affordability;
  if (wa) {
    const affTxt = wa.affordable
      ? `Affordability check: Worst-case extra saving (${fmtMoney(wa.extraMonthlySaving, c)}/mo, ${todayLbl}) fits your ${fmtMoney(wa.surplus, c)}/mo surplus.`
      : `Affordability check (Worst): extra saving ${fmtMoney(wa.extraMonthlySaving, c)}/mo exceeds ${fmtMoney(wa.surplus, c)}/mo surplus - saving alone cannot fix this plan.${wa.laterRetirementAge ? ` Retire at age ${wa.laterRetirementAge}` : ''}${wa.lowerMonthlySpend !== null ? ` or lower monthly spend to ${fmtMoney(wa.lowerMonthlySpend, c)}/mo (${todayLbl})` : ''}.`;
    p1.roundRect(M + 16, sCardY + 120, CW - 32, 24, 5, { fill: wa.affordable ? C.greenBg : C.crimsonBg });
    p1.paragraph(affTxt, M + 22, sCardY + 124, CW - 44, { size: 6.2, leading: 8.2, font: 'HB', color: wa.affordable ? C.green : C.crimson, maxLines: 2 });
  }
  drawCorpusChart(p1, M + 12, sCardY + 148, CW - 24, 222, report);

  // Commentary
  p1.line(M + 16, sCardY + 378, PAGE_W - M - 16, sCardY + 378, C.rule, 0.7);
  p1.paragraph(narrative?.scenario_commentary || '', M + 16, sCardY + 388, CW - 32, { size: 8.6, leading: 12.2, color: C.ink2, maxLines: 3 });

  drawFooter(p1, 1, 3);

  // ==================== PAGE 2 ====================
  const p2 = new PageCanvas();
  drawMiniHeader(p2, report.inputs.place, c, dateStr);

  // Approved Life Goals Bubble Strip + Funding Table (retirement excluded as output date)
  const tlY = 54;
  const goalList = Array.isArray(report.goalPlans) ? report.goalPlans : [];
  const evForBubbles = goalList.map((g) => ({
    event: g.event,
    event_type: g.event_type,
    year: g.year,
    expense_amount: g.costToday,
    estimated_expense: `${fmtMoney(g.costToday, c)}`,
    origin: g.origin || 'mentioned',
  }));
  const tableRows = Math.min(10, goalList.length);
  const rowStep = tableRows > 6 ? 15 : 17.5;
  const bubbleH = 136;
  const tlH = 208 + Math.max(0, tableRows) * rowStep;
  p2.roundRect(M, tlY, CW, tlH, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p2.text('APPROVED GOALS & FUNDING SCHEDULE', M + 16, tlY + 14, { size: 7.2, font: 'HB', color: C.crimson });
  p2.text("Goals (today's vs future cost & monthly saving)", M + 16, tlY + 25, { size: 15, font: 'T', color: C.ink });
  p2.text('Retirement date is an output, not a goal', PAGE_W - M - 16, tlY + 29, { size: 6.6, color: C.muted, align: 'right' });
  drawBubbleStrip(p2, M + 10, tlY + 46, CW - 20, bubbleH, evForBubbles, c);

  if (tableRows > 0) {
    const ty = tlY + 188;
    const cols = [
      ['YEAR', M + 18],
      ['GOAL', M + 58],
      ['TODAY', M + 220],
      ['INFL', M + 292],
      ['FUTURE COST', M + 338],
      ['MONTHLY SAVING', M + 426],
    ];
    cols.forEach(([hText, cx]) => p2.text(hText, cx, ty, { size: 6.2, font: 'HB', color: C.muted }));
    p2.line(M + 16, ty + 10, PAGE_W - M - 16, ty + 10, C.ink, 0.8);
    goalList.slice(0, 10).forEach((g, idx) => {
      const ry = ty + 15 + idx * rowStep;
      if (idx > 0) p2.line(M + 16, ry - 3.5, PAGE_W - M - 16, ry - 3.5, C.rule, 0.45);
      p2.text(g.year ?? '-', cols[0][1], ry, { size: 7.5, color: C.ink2 });
      p2.text(sanitizeText(g.event || 'Goal').slice(0, 28), cols[1][1], ry, { size: 7.5, font: 'HB', color: C.ink });
      p2.text(fmtMoney(g.costToday, c), cols[2][1], ry, { size: 7.3, color: C.ink2 });
      p2.text(`${g.inflationPct}%`, cols[3][1], ry, { size: 7.3, color: C.ink2 });
      p2.text(fmtMoney(g.futureCost, c), cols[4][1], ry, { size: 7.4, color: C.ink });
      p2.text(`${fmtMoney(g.monthlySavingNeeded, c)}/mo`, cols[5][1], ry, { size: 7.4, font: 'HB', color: C.crimson });
    });
  }

  // Row 2: Monte Carlo & Longevity side-by-side
  const midY = tlY + tlH + 16;
  const halfW = (CW - 14) / 2;
  const midH = Math.min(340, PAGE_H - midY - 46);

  // Monte Carlo card
  p2.roundRect(M, midY, halfW, midH, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p2.text('02 | UNCERTAINTY STRESS TEST', M + 14, midY + 14, { size: 6.8, font: 'HB', color: C.crimson });
  p2.text(`Monte Carlo (${Number(report.monteCarlo.trials).toLocaleString()} trials)`, M + 14, midY + 25, { size: 13.5, font: 'T', color: C.ink });

  const mc = report.monteCarlo;
  const ringCol = mc.probability95 >= 80 ? C.green : mc.probability95 >= 55 ? C.gold : C.crimson;
  p2.arc(M + 46, midY + 76, 26, 90, -270, C.rule, 7);
  if (mc.probability95 > 0) p2.arc(M + 46, midY + 76, 26, 90, 90 - (mc.probability95 / 100) * 360, ringCol, 7);
  p2.text(`${mc.probability95}%`, M + 46, midY + 67, { size: 13, font: 'T', color: C.ink, align: 'center' });
  p2.text('TO 95', M + 46, midY + 81, { size: 5.5, font: 'HB', color: C.muted, align: 'center' });

  const mpW = (halfW - 102) / 3;
  [['TO 90', `${mc.probability90}%`], ['TO 95', `${mc.probability95}%`], ['TO 100', `${mc.probability100}%`]].forEach(([lbl, val], i) => {
    const mx = M + 84 + i * (mpW + 4);
    p2.roundRect(mx, midY + 58, mpW, 38, 7, { fill: C.cardWarm, stroke: C.edge, lw: 0.6 });
    p2.text(lbl, mx + 6, midY + 64, { size: 5.5, font: 'HB', color: C.muted });
    p2.text(val, mx + 6, midY + 74, { size: 12.5, font: 'T', color: C.ink });
  });

  drawMonteCarloFan(p2, M + 10, midY + 112, halfW - 20, Math.max(120, midH - 188), report);
  p2.line(M + 14, midY + midH - 66, M + halfW - 14, midY + midH - 66, C.rule, 0.6);
  p2.paragraph(narrative?.monte_carlo_commentary || '', M + 14, midY + midH - 58, halfW - 28, { size: 7.7, leading: 10.6, color: C.ink2, maxLines: 5 });

  // Longevity card
  const lx2 = M + halfW + 14;
  p2.roundRect(lx2, midY, halfW, midH, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p2.text('03 | AGE 100 CHECK', lx2 + 14, midY + 14, { size: 6.8, font: 'HB', color: C.crimson });
  p2.text('Longevity risk (living to 100)', lx2 + 14, midY + 25, { size: 13.5, font: 'T', color: C.ink });

  const retire = report.inputs.retireAge;
  const span = Math.max(1, 100 - retire);
  const trackW = halfW - 28;
  [
    ['Best case', report.scenarios.best.depletionAge, C.green],
    ['Base case', report.scenarios.base.depletionAge, C.crimson],
    ['Worst case', report.scenarios.worst.depletionAge, C.terra],
  ].forEach(([lbl, dep, col], i) => {
    const ry = midY + 62 + i * 38;
    p2.text(lbl, lx2 + 14, ry, { size: 8.2, font: 'HB', color: C.ink });
    p2.text(dep === null ? 'Funded past age 100' : `Depletes at age ${dep}`, lx2 + halfW - 14, ry, { size: 7.8, color: C.ink2, align: 'right' });
    const lastsTo = dep === null ? 100 : Math.min(100, Math.max(retire, dep));
    const fillW = Math.max(8, ((lastsTo - retire) / span) * trackW);
    p2.roundRect(lx2 + 14, ry + 14, trackW, 11, 5.5, { fill: C.rule });
    p2.roundRect(lx2 + 14, ry + 14, fillW, 11, 5.5, { fill: col });
  });

  const scY = midY + 178;
  [retire, Math.round(retire + span * 0.33), Math.round(retire + span * 0.67), 100].forEach((age, i) => {
    const ax = lx2 + 14 + (trackW * i) / 3;
    const align = i === 0 ? 'left' : i === 3 ? 'right' : 'center';
    p2.text(`Age ${age}`, ax, scY, { size: 6.5, color: C.muted, align });
  });

  const callY = midY + 196;
  p2.roundRect(lx2 + 14, callY, trackW, 46, 8, { fill: C.goldSoft, stroke: C.gold, lw: 0.7 });
  const callTxt = report.longevity.baseSurvivesTo100
    ? `Base case stays funded past age 100 (${mc.probability100}% chance your money lasts to age 100).`
    : `Base case depletes at age ${m.depletionAgeBase}. Stretching to age 100 adds ${fmtMoney(m.requiredCorpus100 - m.requiredCorpus, c)} (${futureLbl}) to target corpus.`;
  p2.paragraph(callTxt, lx2 + 22, callY + 10, trackW - 16, { size: 7.7, leading: 10.6, color: C.ink, maxLines: 3 });

  p2.line(lx2 + 14, midY + midH - 66, lx2 + halfW - 14, midY + midH - 66, C.rule, 0.6);
  p2.paragraph(narrative?.longevity_commentary || '', lx2 + 14, midY + midH - 58, halfW - 28, { size: 7.7, leading: 10.6, color: C.ink2, maxLines: 5 });

  drawFooter(p2, 2, 3);

  // ==================== PAGE 3 ====================
  const p3 = new PageCanvas();
  drawMiniHeader(p3, report.inputs.place, c, dateStr);

  // 04 · Emergency Fund & Insurance Adequacy
  const adY = 56;
  p3.roundRect(M, adY, CW, 192, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p3.text('04 | PROTECTION FOUNDATION', M + 16, adY + 14, { size: 7.2, font: 'HB', color: C.crimson });
  p3.text('Emergency fund & insurance adequacy', M + 16, adY + 26, { size: 15.5, font: 'T', color: C.ink });

  const acGap = 10;
  const acW = (CW - 32 - acGap * 2) / 3;
  [
    [report.adequacy.emergency, narrative?.emergency_note],
    [report.adequacy.health, narrative?.health_note],
    [report.adequacy.life, narrative?.life_note],
  ].forEach(([item, note], i) => {
    const ax = M + 16 + i * (acW + acGap);
    const ay = adY + 50;
    p3.roundRect(ax, ay, acW, 126, 9, { fill: C.cardWarm, stroke: C.edge, lw: 0.7 });
    p3.text(item.label, ax + 10, ay + 10, { size: 11, font: 'T', color: C.ink });
    const [tBg, tCol, tLbl] = statusPalette(item.status);
    const tw = approxWidth(tLbl, 6, 'HB') + 12;
    p3.badge(tLbl, ax + acW - tw - 10, ay + 9, tBg, tCol, { size: 5.8, padX: 6, h: 12 });

    const statedTxt = item.stated !== null ? fmtMoney(item.stated, c) : 'Not set';
    p3.text(statedTxt, ax + 10, ay + 29, { size: 12.5, font: 'T', color: C.ink });
    p3.text(`/ ${fmtMoney(item.target, c)} target`, ax + 10 + approxWidth(statedTxt, 12.5, 'T') + 4, ay + 34, { size: 7.2, color: C.muted });

    const pct = item.coveragePct !== null ? Math.max(4, item.coveragePct) : 18;
    p3.roundRect(ax + 10, ay + 50, acW - 20, 6, 3, { fill: C.rule });
    p3.roundRect(ax + 10, ay + 50, ((acW - 20) * pct) / 100, 6, 3, { fill: item.status === 'strong' ? C.green : item.coveragePct === null ? C.cash : C.crimson });
    p3.paragraph(note || item.benchmarkNote, ax + 10, ay + 63, acW - 20, { size: 7.0, leading: 9.4, color: C.ink2, maxLines: 6 });
  });

  // 05 · Asset Allocation Glide Path
  const gpY = adY + 206;
  p3.roundRect(M, gpY, CW, 236, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p3.text('05 | ALLOCATION GLIDE PATH', M + 16, gpY + 15, { size: 7.2, font: 'HB', color: C.crimson });
  p3.text('Asset allocation by age (equity -> debt -> cash)', M + 16, gpY + 27, { size: 15.5, font: 'T', color: C.ink });

  const glx = PAGE_W - M - 150;
  [[C.crimson, 'Equity'], [C.gold, 'Debt'], [C.cash, 'Cash']].forEach(([col, name], i) => {
    p3.fillRect(glx + i * 48, gpY + 32, 9, 9, col);
    p3.text(name, glx + i * 48 + 12, gpY + 33, { size: 7, color: C.ink2 });
  });

  const gpArr = report.glidePath;
  const snaps = [
    [`TODAY (AGE ${gpArr[0].age})`, gpArr[0]],
    [`AT RETIREMENT (AGE ${retire})`, gpArr.find((g) => g.age === retire) || gpArr[Math.floor(gpArr.length / 2)]],
    ['LATER LIFE (AGE 85)', gpArr.find((g) => g.age === 85) || gpArr[gpArr.length - 1]],
  ];
  snaps.forEach(([lbl, s], i) => {
    const sx = M + 16 + i * (acW + acGap);
    const sy = gpY + 52;
    p3.roundRect(sx, sy, acW, 40, 8, { fill: C.cardWarm, stroke: C.edge, lw: 0.6 });
    p3.text(lbl, sx + 9, sy + 7, { size: 6, font: 'HB', color: C.muted });
    const bw = acW - 18;
    const ew = (bw * s.equity) / 100;
    const dw = (bw * s.debt) / 100;
    p3.fillRect(sx + 9, sy + 18, ew, 7, C.crimson);
    p3.fillRect(sx + 9 + ew, sy + 18, dw, 7, C.gold);
    p3.fillRect(sx + 9 + ew + dw, sy + 18, Math.max(0, bw - ew - dw), 7, C.cash);
    p3.text(`Eq ${s.equity}% | Dt ${s.debt}% | Ca ${s.cash}%`, sx + 9, sy + 29, { size: 6.8, color: C.ink2 });
  });

  drawGlideArea(p3, M + 12, gpY + 100, CW - 24, 96, report);
  p3.line(M + 16, gpY + 202, PAGE_W - M - 16, gpY + 202, C.rule, 0.6);
  p3.paragraph(narrative?.allocation_commentary || '', M + 16, gpY + 210, CW - 32, { size: 7.7, leading: 10.4, color: C.ink2, maxLines: 2 });

  // 06 · Prioritized Action Plan
  const apY = gpY + 250;
  const actions = (Array.isArray(narrative?.action_plan) ? narrative.action_plan : []).slice(0, 5);
  const apH = Math.min(234, 58 + actions.length * 39);
  p3.roundRect(M, apY, CW, apH, 12, { fill: C.card, stroke: C.edge, lw: 0.8 });
  p3.text('06 | NEXT MOVES', M + 16, apY + 15, { size: 7.2, font: 'HB', color: C.crimson });
  p3.text('Prioritized action plan', M + 16, apY + 27, { size: 15.5, font: 'T', color: C.ink });

  actions.forEach((act, idx) => {
    const ry = apY + 50 + idx * 38;
    p3.roundRect(M + 16, ry, CW - 32, 33, 8, { fill: C.cardWarm, stroke: C.edge, lw: 0.6 });
    p3.circle(M + 32, ry + 16.5, 9.5, { fill: C.crimson });
    p3.text(String(idx + 1).padStart(2, '0'), M + 32, ry + 13, { size: 7, font: 'HB', color: C.white, align: 'center' });
    p3.text(sanitizeText(act.title), M + 48, ry + 6, { size: 8.5, font: 'HB', color: C.ink });
    p3.paragraph(act.detail, M + 48, ry + 17, CW - 144, { size: 7.2, leading: 8.6, color: C.ink2, maxLines: 2 });
    const [pBg, pCol] = statusPalette(act.priority === 'high' ? 'gap' : act.priority === 'low' ? 'strong' : 'partial');
    const pw = approxWidth(act.priority || 'medium', 5.8, 'HB') + 12;
    p3.badge(act.priority || 'medium', PAGE_W - M - 26 - pw, ry + 10.5, pBg, pCol, { size: 5.8, padX: 6, h: 12 });
  });

  // Assumptions & Disclaimer
  const asY = apY + apH + 14;
  const a = report.assumptions;
  const asH = 42;
  p3.roundRect(M, asY, CW, asH, 8, { fill: C.paper2, stroke: C.rule, lw: 0.6 });
  p3.paragraph(
    `Assumptions: ${c} | Plan end L=${a.planEndAge || 95} | Base ${a.base.preReturnPct}% pre / ${a.base.postReturnPct}% post / ${a.base.inflationPct}% infl | Worst ${a.worst.preReturnPct}% pre / ${a.worst.postReturnPct}% post / ${a.worst.inflationPct}% infl | Vol sd ${a.preVolPct}%/${a.postVolPct}% | Lifestyle k=${a.styleMultiplier}x (double ${a.doubleDownMultiplier}x / scale ${a.scaleBackMultiplier}x) | Withdrawal tax ${a.withdrawalTaxPct ?? 0}% | Monte Carlo ${(a.monteCarloTrials || 10000).toLocaleString()} trials, seed ${a.monteCarloSeed || 20260401}`,
    M + 10,
    asY + 7,
    CW - 20,
    { size: 6.4, leading: 8.8, color: C.ink2, maxLines: 4 },
  );
  p3.paragraph(
    'Educational planning estimate based on the confirmed values and goal timeline you approved. Actual outcomes vary with returns, taxes, inflation, and life events; this document is not personal financial, investment, tax, or insurance advice.',
    M,
    asY + asH + 8,
    CW,
    { size: 6.6, leading: 9.0, color: C.muted, maxLines: 2 },
  );

  drawFooter(p3, 3, 3);

  return assemblePdfDocument([p1.stream(), p2.stream(), p3.stream()]);
}

export async function renderReportPdf(payload) {
  return renderReportPdfBuffer(payload);
}
