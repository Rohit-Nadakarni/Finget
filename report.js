// Fin Get Report & SVG Infographic Renderer (zero external chart dependencies)
(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function formatMoney(amount, currency) {
    if (!Number.isFinite(amount)) return '—';
    const sign = amount < 0 ? '−' : '';
    const abs = Math.abs(amount);
    const code = String(currency || '').trim().toUpperCase();
    if (code === 'INR' || code === '₹' || code === 'RS' || !code) {
      if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
      if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(2).replace(/\.00$/, '')} L`;
      return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
    }
    const symbol = code === 'USD' ? '$' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : `${code} `;
    if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
    return `${sign}${symbol}${Math.round(abs).toLocaleString()}`;
  }

  function unitLabel(currency, tense) {
    const isInr = String(currency || '').toUpperCase() === 'INR';
    const unit = isInr ? 'rupees' : String(currency || 'money');
    return tense === 'future' ? `future ${unit}` : `today’s ${unit}`;
  }

  function parseNumeric(input) {
    if (input === null || input === undefined || input === '') return null;
    if (typeof input === 'number' && Number.isFinite(input)) return input;
    const cleaned = String(input).replace(/,/g, '').trim();
    const match = /(-?[\d]+(?:\.\d+)?)\s*(cr|crore|crores|lakh|lakhs|lac|lacs|l\b|b\b|billion|m\b|million|k\b|thousand)?/i.exec(cleaned);
    if (!match) return null;
    const v = Number(match[1]);
    if (!Number.isFinite(v)) return null;
    const unit = (match[2] || '').toLowerCase();
    if (unit === 'cr' || unit === 'crore' || unit === 'crores') return v * 10_000_000;
    if (unit === 'lakh' || unit === 'lakhs' || unit === 'lac' || unit === 'lacs' || unit === 'l') return v * 100_000;
    if (unit === 'b' || unit === 'billion') return v * 1_000_000_000;
    if (unit === 'm' || unit === 'million') return v * 1_000_000;
    if (unit === 'k' || unit === 'thousand') return v * 1_000;
    return v;
  }

  function findMissingFields(profile) {
    const missing = [];
    const p = profile || {};
    if (!Number.isFinite(Number(p.current_age)) || Number(p.current_age) <= 0) missing.push('current_age');
    if (!Number.isFinite(Number(p.target_retirement_age)) || Number(p.target_retirement_age) <= 0) missing.push('target_retirement_age');
    if (parseNumeric(p.monthly_income ?? p.income) === null) missing.push('monthly_income');
    if (parseNumeric(p.monthly_expenses ?? p.expenses) === null) missing.push('monthly_expenses');
    if (parseNumeric(p.monthly_investment) === null) missing.push('monthly_investment');
    if (parseNumeric(p.liquid_investments ?? p.savings) === null) missing.push('liquid_investments');
    if (p.retirement_style !== 'scale_back' && p.retirement_style !== 'double_down') missing.push('retirement_style');
    if (!['low', 'medium', 'high'].includes(p.risk_appetite)) missing.push('risk_appetite');
    if (!String(p.place || '').trim()) missing.push('place');
    if (!String(p.currency || '').trim()) missing.push('currency');
    return missing;
  }

  function renderReadinessGauge(score, container, planEndAge = 95) {
    if (!container) return;
    container.replaceChildren();
    const clamped = Math.max(0, Math.min(100, score));
    const r = 74;
    const cx = 95;
    const cy = 96;
    const startAngle = Math.PI;
    const arcLen = Math.PI;
    const dashOffset = arcLen * r * (1 - clamped / 100);
    const totalLen = arcLen * r;

    const svg = svgEl('svg', { viewBox: '0 0 190 112', class: 'gauge-svg', role: 'img', 'aria-label': `Retirement readiness score ${score}%` });
    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', { id: 'fgGaugeGrad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
    grad.append(
      svgEl('stop', { offset: '0%', 'stop-color': score >= 95 ? '#265940' : '#581115' }),
      svgEl('stop', { offset: '100%', 'stop-color': score >= 95 ? '#4d8a6a' : '#9c7a3d' }),
    );
    defs.append(grad);
    svg.append(defs);

    const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
    svg.append(svgEl('path', { d, fill: 'none', stroke: '#e6dace', 'stroke-width': 15, 'stroke-linecap': 'round' }));
    svg.append(svgEl('path', {
      d,
      fill: 'none',
      stroke: 'url(#fgGaugeGrad)',
      'stroke-width': 15,
      'stroke-linecap': 'round',
      'stroke-dasharray': `${totalLen.toFixed(1)}`,
      'stroke-dashoffset': `${dashOffset.toFixed(1)}`,
    }));

    // Subtle ticks at 0%, 50%, 100%
    [0, 0.5, 1].forEach((t) => {
      const ang = startAngle - t * Math.PI;
      const x1 = cx + Math.cos(ang) * (r - 12);
      const y1 = cy - Math.sin(ang) * (r - 12);
      const x2 = cx + Math.cos(ang) * (r + 12);
      const y2 = cy - Math.sin(ang) * (r + 12);
      svg.append(svgEl('line', { x1, y1, x2, y2, stroke: '#fdfaf5', 'stroke-width': 1.5, opacity: 0.7 }));
    });

    const num = document.createElement('div');
    num.className = 'gauge-score';
    num.textContent = `${Number(score).toFixed(1)}%`;

    const label = document.createElement('div');
    label.className = 'gauge-label';
    label.textContent = `Funded (age ${planEndAge} target)`;

    const badge = document.createElement('span');
    const tier = score >= 100 ? 'strong' : score >= 70 ? 'partial' : 'gap';
    badge.className = `gauge-badge gauge-badge--${tier}`;
    badge.textContent = score >= 100 ? 'On track' : score >= 70 ? 'Nearly there' : 'Funding gap';

    container.append(svg, num, label, badge);
  }

  function renderFreedomBanner(report) {
    const banner = document.querySelector('#freedom-banner');
    if (!banner || !report.freedom) return;
    const c = report.assumptions.currency;
    const f = report.freedom;
    document.querySelector('#freedom-headline').textContent = f.headline;
    const deltaEl = document.querySelector('#freedom-delta');
    if (f.deltaYears !== null && f.deltaYears !== 0) {
      const dir = f.deltaYears > 0 ? `later by ${f.deltaYears}` : `earlier by ${Math.abs(f.deltaYears)}`;
      deltaEl.textContent = `Freedom Age moved ${dir} ${Math.abs(f.deltaYears) === 1 ? 'year' : 'years'}: ${f.deltaReason || 'updated inputs'}.`;
    } else if (f.freedomSuccessPct !== null) {
      deltaEl.textContent = `${f.freedomSuccessPct}% chance your money lasts to age 95 if you retire at ${f.freedomAge}.`;
    } else {
      deltaEl.textContent = `Lower spending, save more, or retire later to improve the chance your money lasts to age 95.`;
    }
    document.querySelector('#safe-monthly-spend').textContent = `${formatMoney(f.safeMonthlySpend, c)}/mo`;
    document.querySelector('#liquid-runway').textContent = f.runwayMonths !== null ? `${f.runwayMonths} mo` : '—';
    banner.hidden = false;
  }

  function renderKpis(report, container) {
    if (!container) return;
    container.replaceChildren();
    const m = report.metrics;
    const c = report.assumptions.currency;
    const todayLbl = unitLabel(c, 'today');
    const futureLbl = unitLabel(c, 'future');
    const funded = Number(m.fundedPct ?? m.readinessScore).toFixed(1);
    const gapText = m.fundingGap > 0
      ? `Shortfall of ${formatMoney(m.fundingGap, c)} (${futureLbl})`
      : `Surplus of ${formatMoney(Math.abs(m.fundingGap), c)} (${futureLbl})`;

    const items = [
      {
        label: 'Projected vs. Required',
        value: `${formatMoney(m.projectedCorpus, c)} / ${formatMoney(m.requiredCorpus, c)}`,
        sub: `${gapText}`,
        accent: m.fundingGap > 0,
      },
      {
        label: 'Extra saving needed',
        value: `${formatMoney(m.extraMonthlySavingBase ?? Math.max(0, m.monthlySavingsGap), c)}/mo`,
        sub: `Base (${todayLbl}) · Worst: ${formatMoney(m.extraMonthlySavingWorst ?? 0, c)}/mo`,
        accent: (m.extraMonthlySavingBase || 0) > 0,
      },
      {
        label: 'Plan funded',
        value: `${funded}%`,
        sub: `Through age ${report.inputs.planEndAge || 95} (${report.inputs.retireAge - report.inputs.currentAge} yrs until retirement)`,
      },
      {
        label: 'Age your money runs out',
        value: m.depletionAgeBase === null ? '100+' : `Age ${m.depletionAgeBase}`,
        sub: `Best: ${m.depletionAgeBest === null ? '100+' : m.depletionAgeBest} · Worst: ${m.depletionAgeWorst === null ? '100+' : m.depletionAgeWorst}`,
      },
      {
        label: 'Monthly income when you retire',
        value: `${formatMoney(m.inflationAdjustedMonthlyIncome, c)}/mo`,
        sub: `${futureLbl} · ${formatMoney(m.todayMonthlyIncome, c)}/mo (${todayLbl})`,
      },
    ];

    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = `kpi-card${item.accent ? ' kpi-card--accent' : ''}`;
      const lbl = document.createElement('span');
      lbl.className = 'kpi-card__label';
      lbl.textContent = item.label;
      const val = document.createElement('strong');
      val.className = 'kpi-card__value';
      val.textContent = item.value;
      const sub = document.createElement('span');
      sub.className = 'kpi-card__sub';
      sub.textContent = item.sub;
      card.append(lbl, val, sub);
      container.append(card);
    });
  }

  function renderScenarioStrip(report, container) {
    if (!container) return;
    container.replaceChildren();
    const c = report.assumptions.currency;
    const futureLbl = unitLabel(c, 'future');
    const todayLbl = unitLabel(c, 'today');
    [
      ['best', 'Best case', report.scenarios.best, report.assumptions.best],
      ['base', 'Base case', report.scenarios.base, report.assumptions.base],
      ['worst', 'Worst case', report.scenarios.worst, report.assumptions.worst],
    ].forEach(([key, label, sc, asm]) => {
      const box = document.createElement('div');
      box.className = `scenario-box scenario-box--${key}`;
      const top = document.createElement('div');
      top.className = 'scenario-box__top';
      const title = document.createElement('span');
      title.textContent = label;
      const pct = document.createElement('span');
      pct.textContent = `${Number(sc.fundedPct ?? sc.readinessScore).toFixed(1)}%`;
      top.append(title, pct);

      const corpus = document.createElement('div');
      corpus.className = 'scenario-box__corpus';
      corpus.textContent = `${formatMoney(sc.projectedCorpus, c)} / ${formatMoney(sc.requiredCorpus, c)}`;

      const meta = document.createElement('div');
      meta.className = 'scenario-box__meta';
      const dep = sc.depletionAge === null ? 'Lasts past 100' : `Depletes age ${sc.depletionAge}`;
      meta.textContent = `${futureLbl} · ${asm.preReturnPct}% / ${asm.postReturnPct}% return · ${asm.inflationPct}% infl · ${dep}`;
      box.append(top, corpus, meta);
      container.append(box);
    });

    const affBanner = document.querySelector('#affordability-banner');
    if (affBanner && report.scenarios.worst?.affordability) {
      const wa = report.scenarios.worst.affordability;
      affBanner.hidden = false;
      affBanner.className = `affordability-banner${wa.affordable ? ' affordability-banner--ok' : ''}`;
      if (wa.affordable) {
        affBanner.textContent = `Affordability check: monthly surplus is ${formatMoney(wa.surplus, c)} (${todayLbl}). Worst-case extra saving (${formatMoney(wa.extraMonthlySaving, c)}/mo, ${todayLbl}) fits inside your surplus.`;
      } else {
        const alts = [];
        if (wa.laterRetirementAge) alts.push(`retiring at age ${wa.laterRetirementAge}`);
        if (wa.lowerMonthlySpend !== null) alts.push(`lowering monthly spend to ${formatMoney(wa.lowerMonthlySpend, c)} (${todayLbl})`);
        affBanner.textContent = `Affordability check (Worst case): extra saving of ${formatMoney(wa.extraMonthlySaving, c)}/mo (${todayLbl}) exceeds your ${formatMoney(wa.surplus, c)}/mo surplus. Saving alone cannot fix this plan.${alts.length ? ` Alternatives: ${alts.join(' or ')}.` : ''}`;
      }
    }
  }

  function renderGoalsTable(report) {
    const card = document.querySelector('#goals-plan-card');
    const wrap = document.querySelector('#goals-table-wrap');
    if (!card || !wrap) return;
    const list = Array.isArray(report.goalPlans) ? report.goalPlans : [];
    if (!list.length) {
      card.hidden = true;
      return;
    }
    const c = report.assumptions.currency;
    const todayLbl = unitLabel(c, 'today');
    const futureLbl = unitLabel(c, 'future');
    wrap.replaceChildren();
    const table = document.createElement('table');
    table.className = 'goals-table';
    table.innerHTML = `<thead><tr><th>Year</th><th>Goal</th><th>Cost (${todayLbl})</th><th>Inflation</th><th>Future cost (${futureLbl})</th><th>Monthly saving (${todayLbl})</th></tr></thead>`;
    const tbody = document.createElement('tbody');
    list.forEach((g) => {
      const tr = document.createElement('tr');
      [
        g.year ?? '—',
        g.event,
        formatMoney(g.costToday, c),
        `${g.inflationPct}%`,
        formatMoney(g.futureCost, c),
        `${formatMoney(g.monthlySavingNeeded, c)}/mo`,
      ].forEach((val, idx) => {
        const td = document.createElement('td');
        if (idx === 1 || idx === 5) {
          const st = document.createElement('strong');
          st.textContent = String(val);
          td.append(st);
        } else {
          td.textContent = String(val);
        }
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(tbody);
    wrap.append(table);
    card.hidden = false;
  }

  function renderCorpusChart(report, container) {
    if (!container) return;
    container.replaceChildren();
    const c = report.assumptions.currency;
    const baseS = report.scenarios.base.series;
    const bestS = report.scenarios.best.series;
    const worstS = report.scenarios.worst.series;
    const n = baseS.length;
    if (!n) return;

    const W = 820;
    const H = 310;
    const pad = { top: 24, right: 24, bottom: 38, left: 74 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const minAge = baseS[0].age;
    const maxAge = baseS[n - 1].age;
    const reqVal = report.metrics.requiredCorpus;
    const baseMax = Math.max(reqVal * 1.12, ...baseS.map((p) => p.corpus), 1);
    const rawBestMax = Math.max(...bestS.map((p) => p.corpus), 1);
    const bestClipped = rawBestMax > baseMax * 2.2;
    const maxY = (bestClipped ? baseMax * 1.35 : Math.max(baseMax, rawBestMax)) * 1.05;

    const xOf = (age) => pad.left + ((age - minAge) / Math.max(1, maxAge - minAge)) * iw;
    const yOf = (val) => pad.top + ih - (Math.min(maxY, Math.max(0, val)) / maxY) * ih;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'infographic-svg', role: 'img', 'aria-label': 'Corpus growth, drawdown, and gap chart across best, base, and worst scenarios' });

    // Horizontal grid lines + Y ticks
    for (let t = 0; t <= 4; t += 1) {
      const val = (maxY * t) / 4;
      const y = yOf(val);
      svg.append(svgEl('line', { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: '#e6ddd2', 'stroke-width': 1 }));
      const txt = svgEl('text', { x: pad.left - 10, y: y + 4, 'text-anchor': 'end', fill: '#64564c', 'font-size': 12 });
      txt.textContent = formatMoney(val, c);
      svg.append(txt);
    }

    // X-axis labels
    const tickStep = (maxAge - minAge) > 45 ? 10 : 5;
    for (let age = Math.ceil(minAge / tickStep) * tickStep; age <= maxAge; age += tickStep) {
      const x = xOf(age);
      const txt = svgEl('text', { x, y: H - 14, 'text-anchor': 'middle', fill: '#64564c', 'font-size': 12 });
      txt.textContent = `${age}`;
      svg.append(txt);
    }
    const axisLbl = svgEl('text', { x: pad.left + iw / 2, y: H - 1, 'text-anchor': 'middle', fill: '#64564c', 'font-size': 12 });
    axisLbl.textContent = 'Age (years)';
    svg.append(axisLbl);

    // Shaded shortfall gap between Base and Required at retirement (if Base < Required)
    const rx = xOf(report.inputs.retireAge);
    svg.append(svgEl('line', { x1: rx, y1: pad.top, x2: rx, y2: pad.top + ih, stroke: '#c89b4f', 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }));
    const retLbl = svgEl('text', { x: rx, y: pad.top - 8, 'text-anchor': 'middle', fill: '#8b6220', 'font-size': 12, 'font-weight': 600 });
    retLbl.textContent = `Retire ${report.inputs.retireAge}`;
    svg.append(retLbl);

    // Milestone event pins along baseline
    report.milestones.filter((ms) => ms.event_type !== 'retirement').forEach((ms) => {
      const mx = xOf(ms.age);
      svg.append(svgEl('circle', { cx: mx, cy: pad.top + ih, r: 4, fill: '#762126', opacity: 0.78 }));
    });

    // Base area fill
    const pathOf = (series) => series.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(p.age).toFixed(1)} ${yOf(p.corpus).toFixed(1)}`).join(' ');
    const baseArea = `${pathOf(baseS)} L ${xOf(maxAge).toFixed(1)} ${yOf(0).toFixed(1)} L ${xOf(minAge).toFixed(1)} ${yOf(0).toFixed(1)} Z`;
    svg.append(svgEl('path', { d: baseArea, fill: 'rgba(88, 17, 21, 0.09)' }));

    // Best, Base, Worst curves
    svg.append(svgEl('path', { d: pathOf(worstS), fill: 'none', stroke: '#9c5b34', 'stroke-width': 2, 'stroke-dasharray': '6 4' }));
    svg.append(svgEl('path', { d: pathOf(bestS), fill: 'none', stroke: '#265940', 'stroke-width': 2.2, 'stroke-dasharray': '6 4' }));
    svg.append(svgEl('path', { d: pathOf(baseS), fill: 'none', stroke: '#581115', 'stroke-width': 2.8, 'stroke-linecap': 'round' }));
    if (bestClipped) {
      const clipNote = svgEl('text', { x: W - pad.right, y: pad.top - 8, 'text-anchor': 'end', fill: '#1e4f36', 'font-size': 12 });
      clipNote.textContent = `Best peaks at ${formatMoney(rawBestMax, c)} (scale capped for detail)`;
      svg.append(clipNote);
    }

    // Required corpus marker dot & dashed gap bar at retirement
    const reqY = yOf(reqVal);
    const projY = yOf(report.metrics.projectedCorpus);
    if (report.metrics.fundingGap > 0) {
      svg.append(svgEl('line', { x1: rx, y1: reqY, x2: rx, y2: projY, stroke: '#581115', 'stroke-width': 4, opacity: 0.7 }));
    }
    svg.append(svgEl('circle', { cx: rx, cy: reqY, r: 5.5, fill: '#fbf7f2', stroke: '#9c7a3d', 'stroke-width': 2.5 }));
    svg.append(svgEl('circle', { cx: rx, cy: projY, r: 5, fill: '#581115', stroke: '#fbf7f2', 'stroke-width': 1.5 }));

    // Interactive hover guide
    const guide = svgEl('line', { x1: rx, y1: pad.top, x2: rx, y2: pad.top + ih, stroke: '#231a14', 'stroke-width': 1, opacity: 0 });
    svg.append(guide);
    const tooltip = document.createElement('div');
    tooltip.className = 'chart-tooltip';
    tooltip.hidden = true;

    const hitRect = svgEl('rect', { x: pad.left, y: pad.top, width: iw, height: ih, fill: 'transparent' });
    hitRect.addEventListener('pointermove', (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const ratio = Math.max(0, Math.min(1, (relX - pad.left) / iw));
      const idx = Math.round(ratio * (n - 1));
      const pt = baseS[idx];
      const gx = xOf(pt.age);
      guide.setAttribute('x1', gx);
      guide.setAttribute('x2', gx);
      guide.setAttribute('opacity', '0.38');
      const msLabels = report.milestones.filter((m) => m.age === pt.age).map((m) => m.event);
      tooltip.hidden = false;
      tooltip.replaceChildren();
      const head = document.createElement('strong');
      head.textContent = `Age ${pt.age} · ${pt.year}`;
      const line1 = document.createElement('div');
      line1.textContent = `Best: ${formatMoney(bestS[idx].corpus, c)}`;
      const line2 = document.createElement('div');
      line2.textContent = `Base: ${formatMoney(pt.corpus, c)}`;
      const line3 = document.createElement('div');
      line3.textContent = `Worst: ${formatMoney(worstS[idx].corpus, c)}`;
      tooltip.append(head, line1, line2, line3);
      if (msLabels.length) {
        const msLine = document.createElement('div');
        msLine.style.color = '#f7df9c';
        msLine.style.marginTop = '3px';
        msLine.textContent = `Milestone: ${msLabels.join(', ')}`;
        tooltip.append(msLine);
      }
    });
    hitRect.addEventListener('pointerleave', () => {
      guide.setAttribute('opacity', '0');
      tooltip.hidden = true;
    });
    svg.append(hitRect);

    // Accessible text summary + collapsible data table for trajectory chart
    const corpusSummaryEl = document.querySelector('#corpus-chart-summary');
    if (corpusSummaryEl) {
      const baseP = report.scenarios.base.projectedCorpus;
      const baseC = report.scenarios.base.requiredCorpus;
      const depTxt = report.scenarios.base.depletionAge === null ? 'lasts past age 100' : `runs out around age ${report.scenarios.base.depletionAge}`;
      corpusSummaryEl.textContent = `Summary: At age ${report.inputs.retireAge}, the typical path projects ${formatMoney(baseP, c)} against ${formatMoney(baseC, c)} needed (${unitLabel(c, 'future')}), and ${depTxt}.`;
    }
    const corpusTableEl = document.querySelector('#corpus-chart-table');
    if (corpusTableEl) {
      const rows = baseS.filter((pt, idx) => idx === 0 || pt.age === report.inputs.retireAge || pt.age % 10 === 0 || idx === baseS.length - 1);
      const tbl = document.createElement('table');
      tbl.className = 'goals-table';
      tbl.innerHTML = '<thead><tr><th>Age</th><th>Best</th><th>Base</th><th>Worst</th></tr></thead>';
      const tbody = document.createElement('tbody');
      rows.forEach((pt) => {
        const i = baseS.indexOf(pt);
        const tr = document.createElement('tr');
        [pt.age, formatMoney(bestS[i].corpus, c), formatMoney(pt.corpus, c), formatMoney(worstS[i].corpus, c)].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = String(val);
          tr.append(td);
        });
        tbody.append(tr);
      });
      tbl.append(tbody);
      corpusTableEl.replaceChildren(tbl);
    }

    container.append(svg, tooltip);
  }

  function renderMonteCarlo(report, summaryEl, chartEl) {
    if (!summaryEl || !chartEl) return;
    summaryEl.replaceChildren();
    chartEl.replaceChildren();

    const mc = report.monteCarlo;
    const c = report.assumptions.currency;
    const pct = mc.probability95;
    const r = 44;
    const circ = 2 * Math.PI * r;
    const ringColor = pct >= 80 ? '#265940' : pct >= 55 ? '#9c7a3d' : '#581115';

    const ring = svgEl('svg', { viewBox: '0 0 112 112', class: 'mc-ring', role: 'img', 'aria-label': `${pct}% probability of success to age 95` });
    ring.append(svgEl('circle', { cx: 56, cy: 56, r, fill: 'none', stroke: '#e6ddd2', 'stroke-width': 12 }));
    ring.append(svgEl('circle', {
      cx: 56, cy: 56, r, fill: 'none', stroke: ringColor, 'stroke-width': 12,
      'stroke-linecap': 'round', transform: 'rotate(-90 56 56)',
      'stroke-dasharray': circ.toFixed(1),
      'stroke-dashoffset': (circ * (1 - pct / 100)).toFixed(1),
    }));
    const tVal = svgEl('text', { x: 56, y: 54, 'text-anchor': 'middle', fill: '#231a14', 'font-size': 22, 'font-family': 'Newsreader, Georgia, serif' });
    tVal.textContent = `${pct}%`;
    const tSub = svgEl('text', { x: 56, y: 70, 'text-anchor': 'middle', fill: '#64564c', 'font-size': 12, 'letter-spacing': '0.03em' });
    tSub.textContent = 'AGE 95';
    ring.append(tVal, tSub);

    const pills = document.createElement('div');
    pills.className = 'mc-pills';
    [
      ['Chance lasts to 90', `${mc.probability90}%`],
      ['Chance lasts to 95', `${mc.probability95}%`],
      ['Chance lasts to 100', `${mc.probability100}%`],
    ].forEach(([lbl, val]) => {
      const pill = document.createElement('div');
      pill.className = 'mc-pill';
      const s = document.createElement('span');
      s.textContent = lbl;
      const st = document.createElement('strong');
      st.textContent = val;
      pill.append(s, st);
      pills.append(pill);
    });
    summaryEl.append(ring, pills);

    // Fan band SVG
    const bands = mc.bands;
    const W = 500;
    const H = 220;
    const pad = { top: 18, right: 16, bottom: 32, left: 62 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const minAge = bands[0].age;
    const maxAge = bands[bands.length - 1].age;
    const maxY = Math.max(...bands.map((b) => b.p90), 1) * 1.05;
    const xOf = (age) => pad.left + ((age - minAge) / Math.max(1, maxAge - minAge)) * iw;
    const yOf = (val) => pad.top + ih - (Math.max(0, val) / maxY) * ih;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'infographic-svg', role: 'img', 'aria-label': 'Range of possible savings outcomes over time' });
    for (let t = 0; t <= 3; t += 1) {
      const val = (maxY * t) / 3;
      const y = yOf(val);
      svg.append(svgEl('line', { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: '#e6ddd2', 'stroke-width': 1 }));
      const txt = svgEl('text', { x: pad.left - 8, y: y + 4, 'text-anchor': 'end', fill: '#64564c', 'font-size': 12 });
      txt.textContent = formatMoney(val, c);
      svg.append(txt);
    }

    const areaBetween = (highKey, lowKey) => {
      const top = bands.map((b, i) => `${i === 0 ? 'M' : 'L'} ${xOf(b.age).toFixed(1)} ${yOf(b[highKey]).toFixed(1)}`).join(' ');
      const bot = [...bands].reverse().map((b) => `L ${xOf(b.age).toFixed(1)} ${yOf(b[lowKey]).toFixed(1)}`).join(' ');
      return `${top} ${bot} Z`;
    };

    svg.append(svgEl('path', { d: areaBetween('p90', 'p10'), fill: 'rgba(156, 122, 61, 0.2)' }));
    svg.append(svgEl('path', { d: areaBetween('p75', 'p25'), fill: 'rgba(88, 17, 21, 0.16)' }));
    svg.append(svgEl('path', {
      d: bands.map((b, i) => `${i === 0 ? 'M' : 'L'} ${xOf(b.age).toFixed(1)} ${yOf(b.p50).toFixed(1)}`).join(' '),
      fill: 'none', stroke: '#581115', 'stroke-width': 2.2,
    }));

    const step = (maxAge - minAge) > 40 ? 15 : 10;
    for (let age = Math.ceil(minAge / step) * step; age <= maxAge; age += step) {
      const txt = svgEl('text', { x: xOf(age), y: H - 10, 'text-anchor': 'middle', fill: '#64564c', 'font-size': 12 });
      txt.textContent = String(age);
      svg.append(txt);
    }
    const cap = svgEl('text', { x: W - pad.right, y: pad.top + 10, 'text-anchor': 'end', fill: '#64564c', 'font-size': 12 });
    cap.textContent = 'Wide range, likely range, and typical path';
    svg.append(cap);
    chartEl.append(svg);

    const mcSumEl = document.querySelector('#mc-chart-summary');
    if (mcSumEl) {
      mcSumEl.textContent = `Summary: You have a ${mc.probability90}% chance your money lasts to age 90, ${mc.probability95}% to age 95, and ${mc.probability100}% to age 100.`;
    }
    const mcTblEl = document.querySelector('#mc-chart-table');
    if (mcTblEl) {
      const rows = bands.filter((b, idx) => idx === 0 || b.age === report.inputs.retireAge || b.age % 10 === 0 || idx === bands.length - 1);
      const tbl = document.createElement('table');
      tbl.className = 'goals-table';
      tbl.innerHTML = '<thead><tr><th>Age</th><th>Low range</th><th>Typical path</th><th>High range</th></tr></thead>';
      const tbody = document.createElement('tbody');
      rows.forEach((b) => {
        const tr = document.createElement('tr');
        [b.age, formatMoney(b.p10, c), formatMoney(b.p50, c), formatMoney(b.p90, c)].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = String(val);
          tr.append(td);
        });
        tbody.append(tr);
      });
      tbl.append(tbody);
      mcTblEl.replaceChildren(tbl);
    }
  }

  function renderLongevity(report, container) {
    if (!container) return;
    container.replaceChildren();
    const retire = report.inputs.retireAge;
    const span = Math.max(1, 100 - retire);
    const c = report.assumptions.currency;

    [
      ['best', 'Best case', report.scenarios.best.depletionAge],
      ['base', 'Base case', report.scenarios.base.depletionAge],
      ['worst', 'Worst case', report.scenarios.worst.depletionAge],
    ].forEach(([key, label, dep]) => {
      const lastsTo = dep === null ? 100 : Math.min(100, Math.max(retire, dep));
      const pct = Math.max(4, Math.min(100, ((lastsTo - retire) / span) * 100));

      const row = document.createElement('div');
      row.className = 'longevity-row';
      const head = document.createElement('div');
      head.className = 'longevity-row__head';
      const lEl = document.createElement('strong');
      lEl.textContent = label;
      const vEl = document.createElement('span');
      vEl.textContent = dep === null ? 'Funded past age 100' : `Depletes at age ${dep}`;
      head.append(lEl, vEl);

      const track = document.createElement('div');
      track.className = 'longevity-track';
      const fill = document.createElement('div');
      fill.className = `longevity-fill longevity-fill--${key}`;
      fill.style.width = `${pct.toFixed(1)}%`;
      track.append(fill);

      row.append(head, track);
      container.append(row);
    });

    const scale = document.createElement('div');
    scale.className = 'longevity-scale';
    [retire, Math.round(retire + span * 0.33), Math.round(retire + span * 0.67), 100].forEach((a) => {
      const s = document.createElement('span');
      s.textContent = `Age ${a}`;
      scale.append(s);
    });
    container.append(scale);

    const callout = document.createElement('div');
    callout.className = 'longevity-callout';
    if (report.longevity.baseSurvivesTo100) {
      callout.textContent = `Your savings last beyond age 100 in this estimate. There is a ${report.monteCarlo.probability100}% chance they last that long.`;
    } else {
      callout.textContent = `Your savings may run out around age ${report.metrics.depletionAgeBase}. Planning through age 100 would need about ${formatMoney(report.metrics.requiredCorpus100 - report.metrics.requiredCorpus, c)} more.`;
    }
    container.append(callout);
  }

  function renderAdequacy(report, narrative, container) {
    if (!container) return;
    container.replaceChildren();
    const c = report.assumptions.currency;
    const statusLabels = { strong: 'Adequate', partial: 'Partial', gap: 'Gap', verify: 'Verify' };

    [
      ['emergency', report.adequacy.emergency, narrative?.emergency_note],
      ['health', report.adequacy.health, narrative?.health_note],
      ['life', report.adequacy.life, narrative?.life_note],
    ].forEach(([, item, note]) => {
      const card = document.createElement('div');
      card.className = `adequacy-card adequacy-card--${item.status}`;

      const head = document.createElement('div');
      head.className = 'adequacy-card__head';
      const h4 = document.createElement('h4');
      h4.textContent = item.label;
      const tag = document.createElement('span');
      tag.className = `status-tag status-tag--${item.status}`;
      tag.textContent = statusLabels[item.status] || 'Verify';
      head.append(h4, tag);

      const nums = document.createElement('div');
      nums.className = 'adequacy-nums';
      const st = document.createElement('strong');
      st.textContent = item.stated !== null ? formatMoney(item.stated, c) : 'Not set';
      nums.append(st, document.createTextNode(` / ${formatMoney(item.target, c)} target`));

      const bar = document.createElement('div');
      bar.className = 'adequacy-bar';
      const fill = document.createElement('span');
      fill.style.width = `${item.coveragePct !== null ? item.coveragePct : 18}%`;
      if (item.coveragePct === null) fill.style.opacity = '0.35';
      bar.append(fill);

      const bench = document.createElement('p');
      bench.textContent = note || item.benchmarkNote;

      card.append(head, nums, bar, bench);
      container.append(card);
    });
  }

  function renderGlidePath(report, snapsEl, chartEl) {
    if (!snapsEl || !chartEl) return;
    snapsEl.replaceChildren();
    chartEl.replaceChildren();

    const gp = report.glidePath;
    if (!gp.length) return;

    const today = gp[0];
    const atRetire = gp.find((g) => g.age === report.inputs.retireAge) || gp[Math.floor(gp.length / 2)];
    const late = gp.find((g) => g.age === 85) || gp[gp.length - 1];

    [
      [`Today (Age ${today.age})`, today],
      [`At Retirement (Age ${atRetire.age})`, atRetire],
      [`Later Life (Age ${late.age})`, late],
    ].forEach(([label, snap]) => {
      const box = document.createElement('div');
      box.className = 'glide-snap';
      const lbl = document.createElement('div');
      lbl.className = 'glide-snap__label';
      lbl.textContent = label;
      const bar = document.createElement('div');
      bar.className = 'glide-snap__bar';
      const eq = document.createElement('span'); eq.className = 'glide-snap__eq'; eq.style.width = `${snap.equity}%`;
      const dt = document.createElement('span'); dt.className = 'glide-snap__dt'; dt.style.width = `${snap.debt}%`;
      const ca = document.createElement('span'); ca.className = 'glide-snap__ca'; ca.style.width = `${snap.cash}%`;
      bar.append(eq, dt, ca);
      const nums = document.createElement('div');
      nums.className = 'glide-snap__nums';
      nums.textContent = `Equity ${snap.equity}% · Debt ${snap.debt}% · Cash ${snap.cash}%`;
      box.append(lbl, bar, nums);
      snapsEl.append(box);
    });

    const W = 820;
    const H = 220;
    const pad = { top: 20, right: 20, bottom: 32, left: 48 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const minAge = gp[0].age;
    const maxAge = gp[gp.length - 1].age;
    const xOf = (age) => pad.left + ((age - minAge) / Math.max(1, maxAge - minAge)) * iw;
    const yOf = (pct) => pad.top + ih - (pct / 100) * ih;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'infographic-svg', role: 'img', 'aria-label': 'Asset allocation glide path stacked area chart from current age to 100' });

    const eqPath = `${gp.map((g, i) => `${i === 0 ? 'M' : 'L'} ${xOf(g.age).toFixed(1)} ${yOf(g.equity).toFixed(1)}`).join(' ')} L ${xOf(maxAge).toFixed(1)} ${yOf(0).toFixed(1)} L ${xOf(minAge).toFixed(1)} ${yOf(0).toFixed(1)} Z`;
    const dtPath = `${gp.map((g, i) => `${i === 0 ? 'M' : 'L'} ${xOf(g.age).toFixed(1)} ${yOf(g.equity + g.debt).toFixed(1)}`).join(' ')} ${[...gp].reverse().map((g) => `L ${xOf(g.age).toFixed(1)} ${yOf(g.equity).toFixed(1)}`).join(' ')} Z`;
    const caPath = `${gp.map((g, i) => `${i === 0 ? 'M' : 'L'} ${xOf(g.age).toFixed(1)} ${yOf(100).toFixed(1)}`).join(' ')} ${[...gp].reverse().map((g) => `L ${xOf(g.age).toFixed(1)} ${yOf(g.equity + g.debt).toFixed(1)}`).join(' ')} Z`;

    svg.append(svgEl('path', { d: caPath, fill: '#cfc5b8' }));
    svg.append(svgEl('path', { d: dtPath, fill: '#a88346' }));
    svg.append(svgEl('path', { d: eqPath, fill: '#5e1317' }));

    [0, 50, 100].forEach((p) => {
      const txt = svgEl('text', { x: pad.left - 8, y: yOf(p) + 4, 'text-anchor': 'end', fill: '#64564c', 'font-size': 12 });
      txt.textContent = `${p}%`;
      svg.append(txt);
    });

    const step = (maxAge - minAge) > 45 ? 10 : 5;
    for (let age = Math.ceil(minAge / step) * step; age <= maxAge; age += step) {
      const txt = svgEl('text', { x: xOf(age), y: H - 10, 'text-anchor': 'middle', fill: '#64564c', 'font-size': 12 });
      txt.textContent = String(age);
      svg.append(txt);
    }

    const rx = xOf(report.inputs.retireAge);
    svg.append(svgEl('line', { x1: rx, y1: pad.top, x2: rx, y2: pad.top + ih, stroke: '#fbf7f2', 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
    const rl = svgEl('text', { x: rx, y: pad.top - 6, 'text-anchor': 'middle', fill: '#231a14', 'font-size': 12, 'font-weight': 600 });
    rl.textContent = `Retire ${report.inputs.retireAge}`;
    svg.append(rl);

    chartEl.append(svg);

    const glideSumEl = document.querySelector('#glide-chart-summary');
    if (glideSumEl) {
      glideSumEl.textContent = `Summary: Equity tapers from ${today.equity}% at age ${today.age} to ${atRetire.equity}% at age ${atRetire.age} and ${late.equity}% by age ${late.age}.`;
    }
    const glideTblEl = document.querySelector('#glide-chart-table');
    if (glideTblEl) {
      const rows = gp.filter((g, idx) => idx === 0 || g.age === report.inputs.retireAge || g.age % 10 === 0 || idx === gp.length - 1);
      const tbl = document.createElement('table');
      tbl.className = 'goals-table';
      tbl.innerHTML = '<thead><tr><th>Age</th><th>Equity</th><th>Debt</th><th>Cash</th></tr></thead>';
      const tbody = document.createElement('tbody');
      rows.forEach((g) => {
        const tr = document.createElement('tr');
        [g.age, `${g.equity}%`, `${g.debt}%`, `${g.cash}%`].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = String(val);
          tr.append(td);
        });
        tbody.append(tr);
      });
      tbl.append(tbody);
      glideTblEl.replaceChildren(tbl);
    }
  }

  function renderAnswerFirst(report, narrative, actionListEl) {
    const c = report.assumptions.currency;
    const todayLbl = unitLabel(c, 'today');
    const futureLbl = unitLabel(c, 'future');
    const m = report.metrics;
    const f = report.freedom;
    const trackEl = document.querySelector('#answer-track');
    if (trackEl) {
      if (f?.freedomAge !== null && f?.freedomAge !== undefined) {
        trackEl.textContent = f.freedomAge <= f.targetRetirementAge
          ? `Yes — you can retire at ${f.freedomAge}. You wanted ${f.targetRetirementAge}.`
          : `Not quite yet — you can retire at ${f.freedomAge}. You wanted ${f.targetRetirementAge}.`;
      } else {
        trackEl.textContent = f?.headline || 'Not yet funded through age 95 with these numbers.';
      }
    }

    const reasonsEl = document.querySelector('#answer-reasons');
    if (reasonsEl) {
      const candidates = [];
      const wa = report.scenarios.worst?.affordability;
      if (m.fundingGap > 0) {
        candidates.push({ score: 100, text: `Shortfall of ${formatMoney(m.fundingGap, c)} (${futureLbl}) by age ${report.inputs.retireAge}.` });
      }
      if (wa && !wa.affordable) {
        candidates.push({ score: 95, text: `In tougher markets, saving an extra ${formatMoney(wa.extraMonthlySaving, c)}/mo exceeds your ${formatMoney(wa.surplus, c)}/mo surplus.` });
      }
      if (report.inputs.goalsTotalToday > 0) {
        candidates.push({ score: 85, text: `Planned goals total ${formatMoney(report.inputs.goalsTotalToday, c)} (${todayLbl}) before growth.` });
      }
      if (report.adequacy.emergency.months !== null && report.adequacy.emergency.months < 6) {
        candidates.push({ score: 75, text: `Emergency cash covers ${report.adequacy.emergency.months} months of bills (aim for 6 to 12).` });
      }
      if (m.fundingGap <= 0) {
        candidates.push({ score: 70, text: `Typical path projects ${formatMoney(Math.abs(m.fundingGap), c)} above your ${formatMoney(m.requiredCorpus, c)} target (${futureLbl}).` });
      }
      if (f?.safeMonthlySpend !== undefined) {
        candidates.push({ score: 65, text: `At age ${report.inputs.retireAge}, safe spending is about ${formatMoney(f.safeMonthlySpend, c)}/mo (${todayLbl}).` });
      }
      candidates.sort((a, b) => b.score - a.score);
      reasonsEl.replaceChildren();
      candidates.slice(0, 2).forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item.text;
        reasonsEl.append(li);
      });
    }

    if (actionListEl) {
      actionListEl.replaceChildren();
      const rawActions = Array.isArray(narrative?.action_plan) ? narrative.action_plan.slice(0, 3) : [];
      const fallbackActions = rawActions.length ? rawActions : [
        { title: 'Test changing retirement age or investing', detail: 'Use What if? below to compare outcomes side by side.', target: 'whatif', button: 'Try What if?' },
        { title: 'Review planned goals', detail: 'Check dates and costs on your life map.', target: 'map', button: 'Edit goals' },
        { title: 'Check safety net and cover', detail: 'Confirm emergency cash and insurance cover.', target: 'protection', button: 'Open Protection' },
      ];
      fallbackActions.forEach((act, idx) => {
        const li = document.createElement('li');
        const body = document.createElement('div');
        const st = document.createElement('strong');
        st.textContent = act.title;
        const p = document.createElement('p');
        p.textContent = act.detail;
        body.append(st, p);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'action-jump-btn';
        const txt = `${act.title} ${act.detail}`.toLowerCase();
        if (act.target === 'protection' || /emergency|insurance|cover|health|life/.test(txt)) {
          btn.textContent = act.button || 'Update cover';
          btn.dataset.actionJump = 'protection';
        } else if (act.target === 'map' || /goal|milestone|timeline/.test(txt)) {
          btn.textContent = act.button || 'Edit goals';
          btn.dataset.actionJump = 'map';
        } else {
          btn.textContent = act.button || (idx === 0 ? 'Try What if?' : 'Adjust details');
          btn.dataset.actionJump = idx === 0 ? 'whatif' : 'check';
        }

        li.append(body, btn);
        actionListEl.append(li);
      });
    }
  }

  function renderActionPlan(narrative, listEl, badgeEl) {
    if (badgeEl) {
      badgeEl.textContent = 'Planning summary';
    }
  }

  function renderAssumptions(report, container) {
    if (!container) return;
    container.replaceChildren();
    const a = report.assumptions;
    const items = [
      `Currency: ${a.currency || '—'}`,
      `Plan through age ${a.planEndAge || 95}`,
      `Base outlook: ${a.base.preReturnPct}% return before retirement, ${a.base.postReturnPct}% after, and ${a.base.inflationPct}% yearly cost increases`,
      `Lower return outlook: ${a.worst.preReturnPct}% before retirement, ${a.worst.postReturnPct}% after, and ${a.worst.inflationPct}% yearly cost increases`,
      `Expected ups and downs: ${a.preVolPct}% before retirement and ${a.postVolPct}% after`,
      `Tax on withdrawals: ${a.withdrawalTaxPct ?? 0}%`,
      'Your retirement age is estimated from your savings and spending',
    ];
    items.forEach((text) => {
      const span = document.createElement('span');
      span.textContent = text;
      container.append(span);
    });
  }

  function renderFullReport({ report, narrative, narrativeSource }) {
    const section = document.querySelector('#retirement-report');
    if (!section) return;
    document.querySelector('#report-eyebrow').textContent = `Approved Life Plan · ${report.inputs.place || 'Retirement'} · ${report.assumptions.currency}`;
    document.querySelector('#report-title').textContent = narrative?.executive_headline || 'Your Retirement Report';
    document.querySelector('#report-summary').textContent = narrative?.executive_summary || '';
    document.querySelector('#scenario-commentary').textContent = narrative?.scenario_commentary || '';
    document.querySelector('#mc-commentary').textContent = narrative?.monte_carlo_commentary || '';
    document.querySelector('#longevity-commentary').textContent = narrative?.longevity_commentary || '';
    document.querySelector('#allocation-commentary').textContent = narrative?.allocation_commentary || '';

    renderAnswerFirst(report, narrative, document.querySelector('#action-plan'));
    renderFreedomBanner(report);
    renderReadinessGauge(report.metrics.fundedPct ?? report.metrics.readinessScore, document.querySelector('#report-gauge-card'), report.inputs.planEndAge || 95);
    renderKpis(report, document.querySelector('#report-kpis'));
    renderScenarioStrip(report, document.querySelector('#scenario-strip'));
    renderGoalsTable(report);
    const goalsEmpty = document.querySelector('#goals-empty');
    if (goalsEmpty) goalsEmpty.hidden = Array.isArray(report.goalPlans) && report.goalPlans.length > 0;
    renderCorpusChart(report, document.querySelector('#corpus-chart-wrap'));
    renderMonteCarlo(report, document.querySelector('#mc-summary'), document.querySelector('#mc-chart-wrap'));
    renderLongevity(report, document.querySelector('#longevity-panel'));
    renderAdequacy(report, narrative, document.querySelector('#adequacy-grid'));
    renderGlidePath(report, document.querySelector('#glide-snapshots'), document.querySelector('#glide-chart-wrap'));
    renderActionPlan({ ...narrative, _source: narrativeSource }, document.querySelector('#action-plan'), document.querySelector('#narrative-source-badge'));
    renderAssumptions(report, document.querySelector('#report-assumptions'));

    section.hidden = false;
  }

  window.FinGetReport = {
    findMissingFields,
    renderFullReport,
    formatMoney,
  };
})();
