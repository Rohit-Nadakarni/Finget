import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeRetirementReport, findMissingReportFields } from './finance.js';
import { renderReportPdf } from './pdf.js';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
const envFile = resolve(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const port = Number(process.env.PORT || 3000);
const maxAudioBytes = 15 * 1024 * 1024;

const EVENT_TYPES = ['home', 'family', 'health', 'career', 'education', 'travel', 'retirement', 'vehicle', 'other'];

const lifePlanSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    profile: {
      type: 'object',
      additionalProperties: false,
      properties: {
        current_age: { type: ['integer', 'null'] },
        target_retirement_age: { type: ['integer', 'null'] },
        income: { type: ['string', 'null'] },
        savings: { type: ['string', 'null'] },
        expenses: { type: ['string', 'null'] },
        retirement_style: { type: ['string', 'null'], enum: ['scale_back', 'double_down', null] },
        saving_types: { type: ['string', 'null'] },
        risk_appetite: { type: ['string', 'null'], enum: ['low', 'medium', 'high', null] },
        place: { type: ['string', 'null'] },
        currency: { type: ['string', 'null'] },
      },
      required: [
        'current_age',
        'target_retirement_age',
        'income',
        'savings',
        'expenses',
        'retirement_style',
        'saving_types',
        'risk_appetite',
        'place',
        'currency',
      ],
    },
    summary: { type: 'string' },
    events: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          event: { type: 'string' },
          event_type: { type: 'string', enum: EVENT_TYPES },
          year: { type: ['integer', 'null'] },
          age: { type: ['integer', 'null'] },
          event_timeline: { type: 'string' },
          estimated_expense: { type: ['string', 'null'] },
          expense_amount: { type: ['number', 'null'] },
          expense_basis: { type: 'string', enum: ['stated', 'estimated', 'unknown'] },
          notes: { type: 'string' },
        },
        required: [
          'event',
          'event_type',
          'year',
          'age',
          'event_timeline',
          'estimated_expense',
          'expense_amount',
          'expense_basis',
          'notes',
        ],
      },
    },
  },
  required: ['profile', 'summary', 'events'],
};

function sanitizeProfileInput(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cleanText = (val) => {
    const s = typeof val === 'string' ? val.replace(/^[\s,，、]+/, '').trim() : '';
    return s || null;
  };
  const cleanInt = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n > 0 && n < 130 ? Math.round(n) : null;
  };
  const style = raw.retirement_style === 'scale_back' || raw.retirement_style === 'double_down' ? raw.retirement_style : null;
  const risk = raw.risk_appetite === 'low' || raw.risk_appetite === 'medium' || raw.risk_appetite === 'high' ? raw.risk_appetite : null;
  const profile = {
    current_age: cleanInt(raw.current_age),
    target_retirement_age: cleanInt(raw.target_retirement_age),
    income: cleanText(raw.income),
    savings: cleanText(raw.savings),
    expenses: cleanText(raw.expenses),
    retirement_style: style,
    saving_types: cleanText(raw.saving_types),
    risk_appetite: risk,
    place: cleanText(raw.place),
    currency: cleanText(raw.currency),
    emergency_fund: cleanText(raw.emergency_fund),
    health_cover: cleanText(raw.health_cover),
    life_cover: cleanText(raw.life_cover),
  };
  return Object.values(profile).some((v) => v !== null) ? profile : null;
}

function formatProfileContext(profile) {
  if (!profile) return '';
  const labels = [
    ['Current age', profile.current_age],
    ['Target retirement age', profile.target_retirement_age],
    ['Income', profile.income],
    ['Savings', profile.savings],
    ['Expenses', profile.expenses],
    ['Retirement style', profile.retirement_style === 'scale_back' ? 'Scale back (simpler, lower-spend life)' : profile.retirement_style === 'double_down' ? 'Double down (more room for travel, hobbies, and activities)' : null],
    ['Saving types', profile.saving_types],
    ['Risk appetite', profile.risk_appetite],
    ['Planned retirement place', profile.place],
    ['Currency', profile.currency],
  ];
  return labels
    .filter(([, value]) => value !== null && value !== '')
    .map(([label, value]) => `- ${label}: ${value}`)
    .join('\n');
}

function sendJson(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(data));
}

async function readRequestBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxAudioBytes) throw Object.assign(new Error('Audio must be under 15 MB.'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function transcribeAudio(request, response) {
  let body;
  try {
    body = await readRequestBody(request);
  } catch (error) {
    sendJson(response, error.status || 400, { error: error.message || 'Could not read the audio.' });
    return;
  }

  const contentType = request.headers['content-type'] || '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    sendJson(response, 400, { error: 'Send a recorded audio file using multipart/form-data.' });
    return;
  }

  const result = await runElevenLabsTranscription(body, contentType);
  if (result.error) {
    sendJson(response, result.status, { error: result.error });
    return;
  }
  sendJson(response, 200, { transcript: result.transcript });
}

async function runElevenLabsTranscription(body, contentType) {
  if (!process.env.ELEVENLABS_API_KEY) {
    return { status: 503, error: 'Add ELEVENLABS_API_KEY to the server environment to enable voice transcription.' };
  }
  let audio;
  try {
    const parsedRequest = new Request('http://localhost/upload', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
    });
    audio = (await parsedRequest.formData()).get('audio');
  } catch {
    return { status: 400, error: 'Send a recorded audio file using the audio form field.' };
  }
  if (!(audio instanceof File) || !audio.size) {
    return { status: 400, error: 'The recording was empty. Record a little longer and try again.' };
  }

  try {
    const transcriptionForm = new FormData();
    transcriptionForm.set('file', audio, audio.name || 'fin-get-story.webm');
    transcriptionForm.set('model_id', process.env.ELEVENLABS_MODEL_ID || 'scribe_v2');
    transcriptionForm.set('tag_audio_events', 'false');

    const transcriptionResponse = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
      body: transcriptionForm,
      signal: AbortSignal.timeout(120_000),
    });
    const transcriptionPayload = await transcriptionResponse.json().catch(() => ({}));
    if (!transcriptionResponse.ok) {
      return { status: 502, error: transcriptionPayload.detail?.message || transcriptionPayload.message || 'ElevenLabs could not transcribe this recording.' };
    }
    const transcript = String(transcriptionPayload.text || '').trim();
    if (!transcript) {
      return { status: 422, error: 'No speech was detected in that recording. Try speaking a little closer to your microphone.' };
    }
    return { transcript };
  } catch (error) {
    return { status: 502, error: error.name === 'TimeoutError' ? 'Transcription took too long. Try a shorter recording.' : 'Could not reach ElevenLabs. Please try again.' };
  }
}

function parseModelJson(rawContent) {
  const text = String(rawContent || '').trim();
  try {
    return JSON.parse(text);
  } catch {
    const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    return JSON.parse(unfenced);
  }
}

async function transcribeAndExtract(request, response) {
  let body;
  try {
    body = await readRequestBody(request);
  } catch (error) {
    sendJson(response, error.status || 400, { error: error.message || 'Could not read the audio.' });
    return;
  }

  let transcript = '';
  let inputProfile = null;
  const contentType = request.headers['content-type'] || '';
  if (contentType.toLowerCase().includes('multipart/form-data')) {
    const result = await runElevenLabsTranscription(body, contentType);
    if (result.error) {
      sendJson(response, result.status, { error: result.error });
      return;
    }
    transcript = result.transcript;
  } else {
    try {
      const parsed = JSON.parse(body.toString('utf8'));
      transcript = String(parsed.text || '').trim();
      inputProfile = sanitizeProfileInput(parsed.profile);
    } catch {
      sendJson(response, 400, { error: 'Send a story as text or record a voice note.' });
      return;
    }
  }
  if (!process.env.SARVAM_API_KEY) {
    sendJson(response, 503, { error: 'Add SARVAM_API_KEY to the server environment to organize life events.' });
    return;
  }
  const profileContext = formatProfileContext(inputProfile);
  if (!transcript && !profileContext) {
    sendJson(response, 422, { error: 'No story text was provided. Write, record, or add a few financial details and try again.' });
    return;
  }

  const currentYear = new Date().getFullYear();
  const userMessageParts = [`Current year: ${currentYear}`];
  if (profileContext) {
    userMessageParts.push(`Financial profile details provided by the user:\n${profileContext}`);
  }
  if (transcript) {
    userMessageParts.push(`User's story / transcript:\n${transcript}`);
  }

  try {
    const sarvamResponse = await fetch('https://api.sarvam.ai/v2/chat/completions', {
      method: 'POST',
      headers: {
        'api-subscription-key': process.env.SARVAM_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.SARVAM_MODEL_ID || 'gemma4',
        temperature: 0.25,
        max_tokens: 2600,
        messages: [
          {
            role: 'system',
            content: [
              `You are Fin Get, a warm, careful financial life-timeline planner. Today's year is ${currentYear}.`,
              'Interpret the user’s story and any structured financial details to extract:',
              '1. profile: current_age, target_retirement_age, income (include source, currency, and monthly/yearly period in plain text, e.g. "INR 1.2L/month from software engineering"), savings (amount with currency), expenses (amount with currency and period), retirement_style ("scale_back" for simpler/lower-spend life or "double_down" for more room for travel, hobbies, and activities, else null), saving_types (cash savings, pension, investments, etc.), risk_appetite ("low", "medium", or "high", else null), place (use the planned RETIREMENT location if different from current city), and currency (e.g. "INR", "USD", "GBP"). Use only what the user provided; use null for anything missing. Never invent personal facts.',
              '2. events: a chronological array of the life events mentioned or directly implied by the user (e.g., marriage, children, buying a car, home, education, career move, health, travel, retirement). Include a Retirement event whenever target_retirement_age or retirement timing is provided.',
              `For each event, resolve "year" (integer calendar year using ${currentYear} as now, e.g., if age is 30 and an event is at age 35, year is ${currentYear + 5}; or null if impossible to place) and "age" (integer age if current_age is known, else null).`,
              'Sort events chronologically by year (events with null year at the end).',
              'Cost estimation rules:',
              '- If the user gives an explicit amount for an event, keep it, set expense_basis to "stated", fill estimated_expense (formatted with currency symbol/code) and expense_amount (numeric value in that currency).',
              '- If the user does NOT give an amount for an event AND a currency or place is known (from the prompt or profile), give a realistic, modest planning ballpark cost in that currency adjusted for their place and retirement_style ("scale_back" vs "double_down"). Set expense_basis to "estimated", fill estimated_expense, expense_amount (numeric value in that currency), and briefly explain the rough assumption in notes (e.g., "Rough estimate for Pune; edit to match your plans").',
              '- For the Retirement event, if usual expenses are known, you may estimate a target retirement corpus as a rough planning ballpark (e.g., ~25x annual spend, nudged slightly lower for scale_back or higher for double_down) and double-check unit arithmetic (for INR: 1 crore = 100 lakh = 10,000,000; e.g., 25 × ₹6 lakh/year = ₹1.5 crore, not 15 lakh). State that rough formula clearly in notes.',
              '- If neither a cost nor a currency/place is provided, set estimated_expense and expense_amount to null and expense_basis to "unknown", with a short note inviting the user to add a currency or amount.',
              '- Use "vehicle" for cars/bikes, "family" for marriage/children/dependants, "home" for house/rent/relocation, "education" for studies/kids college, "health" for medical/care, "travel" for trips/sabbatical, "career" for job/business, "retirement" for retiring, else "other".',
              '3. summary: 1–2 concise sentences reflecting their timeline, retirement style, and risk/savings context. Remind them briefly that estimates are editable starting points, not financial advice.',
              'Return the required JSON schema exactly.',
            ].join(' '),
          },
          { role: 'user', content: userMessageParts.join('\n\n') },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'life_plan',
            strict: true,
            schema: lifePlanSchema,
          },
        },
      }),
      signal: AbortSignal.timeout(120_000),
    });
    const modelPayload = await sarvamResponse.json().catch(() => ({}));
    if (!sarvamResponse.ok) {
      sendJson(response, 502, { error: modelPayload.error?.message || 'Sarvam could not organize the story. Please try again.' });
      return;
    }

    let result;
    try {
      result = parseModelJson(modelPayload.choices?.[0]?.message?.content);
    } catch {
      sendJson(response, 502, { error: 'The model returned an unreadable event list. Please try again.' });
      return;
    }
    if (!result || !Array.isArray(result.events)) {
      sendJson(response, 502, { error: 'The model returned an invalid event list. Please try again.' });
      return;
    }

    const mergedProfile = {
      ...(result.profile && typeof result.profile === 'object' ? result.profile : {}),
    };
    if (inputProfile) {
      for (const [key, value] of Object.entries(inputProfile)) {
        if (value !== null && (mergedProfile[key] === null || mergedProfile[key] === undefined || mergedProfile[key] === '')) {
          mergedProfile[key] = value;
        }
      }
    }

    sendJson(response, 200, {
      transcript,
      profile: sanitizeProfileInput(mergedProfile) || {},
      summary: String(result.summary || '').trim(),
      events: result.events,
    });
  } catch (error) {
    sendJson(response, 502, { error: error.name === 'TimeoutError' ? 'Audio analysis took too long. Please try a shorter recording.' : 'Could not reach the audio and planning services. Please try again.' });
  }
}

const reportNarrativeSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    executive_headline: { type: 'string' },
    executive_summary: { type: 'string' },
    scenario_commentary: { type: 'string' },
    longevity_commentary: { type: 'string' },
    monte_carlo_commentary: { type: 'string' },
    emergency_note: { type: 'string' },
    health_note: { type: 'string' },
    life_note: { type: 'string' },
    allocation_commentary: { type: 'string' },
    action_plan: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string' },
          detail: { type: 'string' },
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['title', 'detail', 'priority'],
      },
    },
  },
  required: [
    'executive_headline',
    'executive_summary',
    'scenario_commentary',
    'longevity_commentary',
    'monte_carlo_commentary',
    'emergency_note',
    'health_note',
    'life_note',
    'allocation_commentary',
    'action_plan',
  ],
};

function buildFallbackNarrative(report) {
  const m = report.metrics;
  const c = report.assumptions.currency;
  const gapText = m.fundingGap > 0
    ? `a projected shortfall of ${m.fundingGap.toLocaleString()} ${c}`
    : `a projected surplus of ${Math.abs(m.fundingGap).toLocaleString()} ${c}`;
  return {
    executive_headline: `${m.readinessScore}% funded toward your ${report.inputs.retireAge} retirement target`,
    executive_summary: `Based on your approved profile and timeline, your base case shows ${gapText} against a target of ${m.requiredCorpus.toLocaleString()} ${c} through age 95. Adjust assumptions or monthly savings to explore different paths. This report is for planning education, not financial advice.`,
    scenario_commentary: `Best, base, and worst scenarios shift investment returns and inflation around your ${report.inputs.riskAppetite} risk profile to illustrate a realistic range of outcomes.`,
    longevity_commentary: report.longevity.baseSurvivesTo100
      ? `In the base case, your projected corpus remains funded through age 100.`
      : `In the base case, your corpus depletes around age ${m.depletionAgeBase ?? 'before 100'}. Extra monthly savings of ${report.longevity.extraMonthlyFor100.toLocaleString()} ${c} would help bridge age 95 to 100.`,
    monte_carlo_commentary: `Across ${report.monteCarlo.trials} randomized return paths, your plan stays funded past age 95 in ${report.monteCarlo.probability95}% of simulations and past age 100 in ${report.monteCarlo.probability100}%.`,
    emergency_note: `Aim for ${report.adequacy.emergency.monthsTarget} months of essential expenses in liquid savings (${report.adequacy.emergency.target.toLocaleString()} ${c}).`,
    health_note: `Benchmark medical protection at roughly ${report.adequacy.health.target.toLocaleString()} ${c} to shield your corpus from unexpected care costs.`,
    life_note: `Benchmark term life cover around ${report.adequacy.life.target.toLocaleString()} ${c} if others rely on your income.`,
    allocation_commentary: `Your glide path gradually tapers equity exposure from ${report.glidePath[0]?.equity}% today to ${report.glidePath.find((g) => g.age === report.inputs.retireAge)?.equity ?? 45}% at retirement to reduce sequence-of-returns risk.`,
    action_plan: [
      {
        title: m.monthlySavingsGap > 0 ? 'Close the monthly savings gap' : 'Maintain your savings pace',
        detail: m.monthlySavingsGap > 0
          ? `Target saving an extra ${m.monthlySavingsGap.toLocaleString()} ${c}/month to reach 100% funded by age 95 in the base case.`
          : `Your current monthly savings pace already meets the base-case target through age 95.`,
        priority: m.monthlySavingsGap > 0 ? 'high' : 'low',
      },
      {
        title: 'Confirm emergency fund & insurance cover',
        detail: 'Verify your liquid cash buffer, health insurance, and term cover against the benchmarks above before taking extra market risk.',
        priority: 'high',
      },
      {
        title: 'Rebalance along your glide path',
        detail: 'Review equity, debt, and cash weights annually as you move closer to retirement.',
        priority: 'medium',
      },
    ],
  };
}

async function generateReport(request, response) {
  let body;
  try {
    body = await readRequestBody(request);
  } catch (error) {
    sendJson(response, error.status || 400, { error: error.message || 'Could not read request.' });
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(body.toString('utf8'));
  } catch {
    sendJson(response, 400, { error: 'Send approved profile and events as JSON.' });
    return;
  }

  const profile = sanitizeProfileInput(parsed.profile) || {};
  const events = Array.isArray(parsed.events) ? parsed.events : [];
  const missingFields = findMissingReportFields(profile);
  if (missingFields.length > 0) {
    sendJson(response, 422, {
      error: 'Please fill in the missing financial details before generating your report.',
      missingFields,
    });
    return;
  }

  const report = computeRetirementReport({ profile, events });
  let narrative = buildFallbackNarrative(report);
  let narrativeSource = 'deterministic';

  if (process.env.SARVAM_API_KEY) {
    const startAlloc = report.glidePath[0];
    const retireAlloc = report.glidePath.find((g) => g.age === report.inputs.retireAge) || startAlloc;
    const lateAlloc = report.glidePath.find((g) => g.age === 85) || report.glidePath[report.glidePath.length - 1];

    const summaryForGemma = {
      profile: report.inputs,
      approved_events: events.map((e) => ({
        event: e.event,
        type: e.event_type,
        year: e.year,
        age: e.age,
        estimated_expense: e.estimated_expense,
        expense_basis: e.expense_basis,
      })),
      assumptions: report.assumptions,
      metrics: report.metrics,
      scenarios: {
        best: {
          projectedCorpus: report.scenarios.best.projectedCorpus,
          readinessScore: report.scenarios.best.readinessScore,
          depletionAge: report.scenarios.best.depletionAge,
          inflationAdjustedMonthlyIncome: report.scenarios.best.inflationAdjustedMonthlyIncome,
        },
        base: {
          projectedCorpus: report.scenarios.base.projectedCorpus,
          readinessScore: report.scenarios.base.readinessScore,
          depletionAge: report.scenarios.base.depletionAge,
          inflationAdjustedMonthlyIncome: report.scenarios.base.inflationAdjustedMonthlyIncome,
        },
        worst: {
          projectedCorpus: report.scenarios.worst.projectedCorpus,
          readinessScore: report.scenarios.worst.readinessScore,
          depletionAge: report.scenarios.worst.depletionAge,
          inflationAdjustedMonthlyIncome: report.scenarios.worst.inflationAdjustedMonthlyIncome,
        },
      },
      longevity_to_100: report.longevity,
      monte_carlo: {
        trials: report.monteCarlo.trials,
        probability90: report.monteCarlo.probability90,
        probability95: report.monteCarlo.probability95,
        probability100: report.monteCarlo.probability100,
      },
      glide_path_snapshots: {
        today: startAlloc,
        at_retirement: retireAlloc,
        at_age_85: lateAlloc,
      },
      adequacy: {
        emergency: {
          target: report.adequacy.emergency.target,
          stated: report.adequacy.emergency.stated,
          status: report.adequacy.emergency.status,
          monthsTarget: report.adequacy.emergency.monthsTarget,
        },
        health: {
          target: report.adequacy.health.target,
          stated: report.adequacy.health.stated,
          status: report.adequacy.health.status,
        },
        life: {
          target: report.adequacy.life.target,
          stated: report.adequacy.life.stated,
          status: report.adequacy.life.status,
        },
      },
    };

    try {
      const sarvamResponse = await fetch('https://api.sarvam.ai/v2/chat/completions', {
        method: 'POST',
        headers: {
          'api-subscription-key': process.env.SARVAM_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.SARVAM_MODEL_ID || 'gemma4',
          temperature: 0.3,
          max_tokens: 2200,
          messages: [
            {
              role: 'system',
              content: [
                'You are Fin Get, writing a warm, clear, executive retirement briefing based on pre-computed deterministic financial projections and the user’s approved life-event timeline.',
                'CRITICAL: Never alter, recompute, or contradict any of the numbers supplied in the JSON. Reference the exact currency, ages, probabilities, scenarios, and approved milestone events provided.',
                'Keep every paragraph crisp (1–3 sentences), plain-spoken, and practical. Clearly frame everything as planning education, not personalized investment or tax advice.',
                'For action_plan, return 3 to 5 specific, prioritized actions grounded directly in the user’s milestones, monthly savings gap, emergency/insurance status, and glide path.',
                'Return the required JSON schema exactly.',
              ].join(' '),
            },
            {
              role: 'user',
              content: `Write the narrative report sections for this approved retirement plan:\n\n${JSON.stringify(summaryForGemma)}`,
            },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'retirement_report_narrative',
              strict: true,
              schema: reportNarrativeSchema,
            },
          },
        }),
        signal: AbortSignal.timeout(120_000),
      });

      const modelPayload = await sarvamResponse.json().catch(() => ({}));
      if (sarvamResponse.ok) {
        const parsedNarrative = parseModelJson(modelPayload.choices?.[0]?.message?.content);
        if (parsedNarrative && Array.isArray(parsedNarrative.action_plan)) {
          narrative = parsedNarrative;
          narrativeSource = 'gemma4';
        }
      }
    } catch {
      // Fall back cleanly to deterministic narrative so computed charts & metrics still render
    }
  }

  sendJson(response, 200, {
    profile,
    events,
    report,
    narrative,
    narrativeSource,
  });
}

async function downloadReportPdf(request, response) {
  let body;
  try {
    body = await readRequestBody(request);
  } catch (error) {
    sendJson(response, error.status || 400, { error: error.message || 'Could not read request.' });
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(body.toString('utf8'));
  } catch {
    sendJson(response, 400, { error: 'Send report data as JSON.' });
    return;
  }

  const profile = sanitizeProfileInput(parsed.profile) || {};
  const events = Array.isArray(parsed.events) ? parsed.events : [];
  let report = parsed.report && typeof parsed.report === 'object' ? parsed.report : null;
  if (!report) {
    const missingFields = findMissingReportFields(profile);
    if (missingFields.length > 0) {
      sendJson(response, 422, { error: 'Complete all required profile details before exporting PDF.', missingFields });
      return;
    }
    report = computeRetirementReport({ profile, events });
  }
  const narrative = parsed.narrative && typeof parsed.narrative === 'object'
    ? parsed.narrative
    : buildFallbackNarrative(report);
  const narrativeSource = parsed.narrativeSource === 'gemma4' ? 'gemma4' : 'deterministic';

  try {
    const pdfBytes = await renderReportPdf({ profile, events, report, narrative, narrativeSource });
    response.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="fin-get-retirement-report.pdf"',
      'Content-Length': String(pdfBytes.length),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(pdfBytes);
  } catch (error) {
    sendJson(response, error.status || 500, { error: error.message || 'Could not generate PDF.' });
  }
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

async function serveStatic(request, response) {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  let relative;
  try {
    relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request');
    return;
  }
  if (relative.split('/').some((part) => part.startsWith('.')) || relative === 'server.js' || relative === 'finance.js' || relative === 'pdf.js') {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  const file = resolve(root, relative);
  if (file !== root && !file.startsWith(`${root}${sep}`)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const details = await stat(file);
    if (!details.isFile()) throw new Error('Not a file');
    response.writeHead(200, {
      'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
}

const handleRequest = (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (request.method === 'GET' && pathname === '/healthz') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }
  if (request.method === 'POST' && pathname === '/api/transcribe') {
    transcribeAudio(request, response);
    return;
  }
  if (request.method === 'POST' && pathname === '/api/life-events') {
    transcribeAndExtract(request, response);
    return;
  }
  if (request.method === 'POST' && pathname === '/api/report') {
    generateReport(request, response);
    return;
  }
  if (request.method === 'POST' && pathname === '/api/report/pdf') {
    downloadReportPdf(request, response);
    return;
  }
  if (request.method === 'GET' || request.method === 'HEAD') {
    serveStatic(request, response);
    return;
  }
  response.writeHead(405, { Allow: 'GET, HEAD, POST' }).end();
};

function listenAt(candidatePort) {
  const server = createServer(handleRequest);
  server.once('error', (error) => {
    if (error.code === 'EADDRINUSE' && !process.env.PORT && candidatePort < port + 20) {
      console.log(`Port ${candidatePort} is busy; trying ${candidatePort + 1}.`);
      listenAt(candidatePort + 1);
      return;
    }
    console.error(`Could not start Fin Get on port ${candidatePort}: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(candidatePort, '0.0.0.0', () => {
    console.log(`Fin Get is available at http://localhost:${candidatePort}`);
  });
}

listenAt(port);
