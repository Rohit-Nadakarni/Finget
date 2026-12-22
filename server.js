import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyToken } from '@clerk/backend';
import pg from 'pg';
import {
  computeRetirementReport,
  formatMoney,
  isRetirementMilestone,
  normalizeGoals,
  normalizeProfile,
  validatePlanInputs,
} from './finance.js';
import { renderReportPdf } from './pdf.js';
import { createReportStore } from './report-store.js';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)));
for (const envFile of [resolve(root, '.env.local'), resolve(root, '.env')]) {
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
}
const port = Number(process.env.PORT || 3000);
let activePort = port;
const maxAudioBytes = 15 * 1024 * 1024;
const database = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false } })
  : null;
const reportStore = database ? createReportStore(database) : null;

function getClerkPublishableKey() {
  return process.env.CLERK_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
    || process.env.VITE_CLERK_PUBLISHABLE_KEY
    || '';
}

function getAuthorizedParties() {
  const parties = new Set([
    `http://localhost:${activePort}`,
    `http://127.0.0.1:${activePort}`,
    process.env.APP_ORIGIN,
    process.env.RENDER_EXTERNAL_URL,
  ]);
  return [...parties].filter(Boolean).map((origin) => origin.replace(/\/$/, ''));
}

function getSessionToken(request) {
  const authorization = request.headers.authorization || '';
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];
  if (bearer) return bearer;

  for (const cookie of (request.headers.cookie || '').split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== '__session') continue;
    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return cookie.slice(separator + 1).trim();
    }
  }
  return '';
}

async function authenticateApiRequest(request, response) {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    sendJson(response, 503, { error: 'Clerk authentication is not configured on this server yet.' });
    return false;
  }

  const token = getSessionToken(request);
  if (!token) {
    sendJson(response, 401, { error: 'Please sign in to use Fin Get.' });
    return false;
  }

  try {
    const verifiedToken = await verifyToken(token, {
      secretKey,
      authorizedParties: getAuthorizedParties(),
    });
    if (!verifiedToken?.sub) throw new Error('Missing Clerk user ID');
    request.clerkUserId = verifiedToken.sub;
    return true;
  } catch {
    sendJson(response, 401, { error: 'Your session has expired. Please sign in again.' });
    return false;
  }
}

const EVENT_TYPES = ['home', 'family', 'health', 'career', 'education', 'travel', 'vehicle', 'other'];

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
        plan_end_age: { type: ['integer', 'null'] },
        monthly_income: { type: ['string', 'null'] },
        monthly_expenses: { type: ['string', 'null'] },
        monthly_investment: { type: ['string', 'null'] },
        annual_step_up_pct: { type: ['number', 'null'] },
        liquid_investments: { type: ['string', 'null'] },
        emergency_cash: { type: ['string', 'null'] },
        health_cover: { type: ['string', 'null'] },
        life_cover: { type: ['string', 'null'] },
        retirement_style: { type: ['string', 'null'], enum: ['scale_back', 'double_down', null] },
        saving_types: { type: ['string', 'null'] },
        risk_appetite: { type: ['string', 'null'], enum: ['low', 'medium', 'high', null] },
        place: { type: ['string', 'null'] },
        currency: { type: ['string', 'null'] },
        loans: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string' },
              monthly_emi: { type: ['string', 'null'] },
              end_year: { type: ['integer', 'null'] },
              outstanding_principal: { type: ['string', 'null'] },
            },
            required: ['name', 'monthly_emi', 'end_year', 'outstanding_principal'],
          },
        },
        lock_in_assets: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string' },
              type: { type: 'string' },
              balance: { type: ['string', 'null'] },
              rate_pct: { type: ['number', 'null'] },
              available_year: { type: ['integer', 'null'] },
              monthly_contribution: { type: ['string', 'null'] },
            },
            required: ['name', 'type', 'balance', 'rate_pct', 'available_year', 'monthly_contribution'],
          },
        },
        other_income: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string' },
              monthly_amount: { type: ['string', 'null'] },
              start_year: { type: ['integer', 'null'] },
              end_year: { type: ['integer', 'null'] },
              grows_with_inflation: { type: 'boolean' },
            },
            required: ['name', 'monthly_amount', 'start_year', 'end_year', 'grows_with_inflation'],
          },
        },
        dependents: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string' },
              age: { type: ['integer', 'null'] },
              independent_age: { type: ['integer', 'null'] },
              monthly_expense_today: { type: ['string', 'null'] },
            },
            required: ['name', 'age', 'independent_age', 'monthly_expense_today'],
          },
        },
      },
      required: [
        'current_age',
        'target_retirement_age',
        'plan_end_age',
        'monthly_income',
        'monthly_expenses',
        'monthly_investment',
        'annual_step_up_pct',
        'liquid_investments',
        'emergency_cash',
        'health_cover',
        'life_cover',
        'retirement_style',
        'saving_types',
        'risk_appetite',
        'place',
        'currency',
        'loans',
        'lock_in_assets',
        'other_income',
        'dependents',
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
          cost_today: { type: ['string', 'null'] },
          inflation_pct: { type: ['number', 'null'] },
          notes: { type: 'string' },
        },
        required: [
          'event',
          'event_type',
          'year',
          'age',
          'event_timeline',
          'cost_today',
          'inflation_pct',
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
    if (typeof val === 'number' && Number.isFinite(val)) return String(val);
    const s = typeof val === 'string' ? val.replace(/^[\s,，、]+/, '').trim() : '';
    return s || null;
  };
  const cleanInt = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 && n < 130 ? Math.round(n) : null;
  };
  const cleanNum = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };
  const style = raw.retirement_style === 'scale_back' || raw.retirement_style === 'double_down' ? raw.retirement_style : null;
  const risk = raw.risk_appetite === 'low' || raw.risk_appetite === 'medium' || raw.risk_appetite === 'high' ? raw.risk_appetite : null;

  const profile = {
    current_age: cleanInt(raw.current_age),
    target_retirement_age: cleanInt(raw.target_retirement_age),
    plan_end_age: cleanInt(raw.plan_end_age),
    monthly_income: cleanText(raw.monthly_income ?? raw.income),
    monthly_expenses: cleanText(raw.monthly_expenses ?? raw.expenses),
    monthly_investment: cleanText(raw.monthly_investment),
    annual_step_up_pct: cleanNum(raw.annual_step_up_pct),
    liquid_investments: cleanText(raw.liquid_investments ?? raw.savings),
    emergency_cash: cleanText(raw.emergency_cash ?? raw.emergency_fund),
    health_cover: cleanText(raw.health_cover),
    life_cover: cleanText(raw.life_cover),
    retirement_style: style,
    saving_types: cleanText(raw.saving_types),
    risk_appetite: risk,
    place: cleanText(raw.place),
    currency: cleanText(raw.currency),
    loans: Array.isArray(raw.loans)
      ? raw.loans.filter((l) => l && typeof l === 'object').map((l) => ({
        name: cleanText(l.name) || 'Loan',
        monthly_emi: cleanText(l.monthly_emi),
        end_year: cleanNum(l.end_year) !== null ? Math.round(Number(l.end_year)) : null,
        outstanding_principal: cleanText(l.outstanding_principal),
      }))
      : [],
    lock_in_assets: Array.isArray(raw.lock_in_assets)
      ? raw.lock_in_assets.filter((a) => a && typeof a === 'object').map((a) => ({
        name: cleanText(a.name) || cleanText(a.type) || 'Locked asset',
        type: cleanText(a.type) || 'EPF',
        balance: cleanText(a.balance),
        rate_pct: cleanNum(a.rate_pct),
        available_year: cleanNum(a.available_year) !== null ? Math.round(Number(a.available_year)) : null,
        monthly_contribution: cleanText(a.monthly_contribution),
      }))
      : [],
    other_income: Array.isArray(raw.other_income)
      ? raw.other_income.filter((o) => o && typeof o === 'object').map((o) => ({
        name: cleanText(o.name) || 'Other income',
        monthly_amount: cleanText(o.monthly_amount),
        start_year: cleanNum(o.start_year) !== null ? Math.round(Number(o.start_year)) : null,
        end_year: cleanNum(o.end_year) !== null ? Math.round(Number(o.end_year)) : null,
        grows_with_inflation: Boolean(o.grows_with_inflation),
      }))
      : [],
    dependents: Array.isArray(raw.dependents)
      ? raw.dependents.filter((d) => d && typeof d === 'object').map((d) => ({
        name: cleanText(d.name) || 'Dependent',
        age: cleanInt(d.age),
        independent_age: cleanInt(d.independent_age),
        monthly_expense_today: cleanText(d.monthly_expense_today),
      }))
      : [],
  };

  const hasValue = Object.entries(profile).some(([, v]) => (Array.isArray(v) ? v.length > 0 : v !== null));
  return hasValue ? profile : null;
}

function formatProfileContext(profile) {
  if (!profile) return '';
  const labels = [
    ['Current age', profile.current_age],
    ['Target retirement age', profile.target_retirement_age],
    ['Plan end age', profile.plan_end_age],
    ['Take-home monthly income', profile.monthly_income],
    ['Monthly expenses', profile.monthly_expenses],
    ['Actual monthly investment', profile.monthly_investment],
    ['Annual investment step-up (%)', profile.annual_step_up_pct],
    ['Liquid investments', profile.liquid_investments],
    ['Emergency cash', profile.emergency_cash],
    ['Health cover', profile.health_cover],
    ['Life cover', profile.life_cover],
    ['Retirement style', profile.retirement_style === 'scale_back' ? 'Scale back' : profile.retirement_style === 'double_down' ? 'Double down' : null],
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
        temperature: 0.3,
        max_tokens: 3400,
        messages: [
          {
            role: 'system',
            content: [
              `You are Fin Get's structured extraction assistant. Today's year is ${currentYear}.`,
              'STRICT GROUND RULES:',
              '- Turn ONLY what the user explicitly stated into JSON. NEVER calculate, estimate, convert units, round, or invent any number.',
              '- Any value not explicitly stated MUST stay null. NEVER guess ages, income, expenses, monthly investment, savings, retirement style, risk appetite, place, currency, or goal costs.',
              '- NEVER infer monthly_investment from income minus expenses. Only populate monthly_investment if the user explicitly says how much they invest/SIP/save per month.',
              '- Copy stated money strings verbatim (e.g. "₹1.2L/month", "₹40 lakh", "₹30L"). Do not multiply or divide them.',
              '- Copy stated loan EMIs, end years, outstanding principals, lock-in assets (EPF/PPF/NPS with rate and availability year), other income (pension/rent), and dependents (with ages and monthly expenses) ONLY when explicitly mentioned; otherwise leave arrays empty and sub-fields null.',
              '- For events (financial goals): include ONLY non-retirement goals the user explicitly mentioned (home, family, education, vehicle, health, travel, career, other). DO NOT add assumed events. DO NOT include a "Retirement" or "Retirement Corpus Milestone" event — retirement age is an output date, not a goal.',
              `- If a goal gives an explicit year, keep it; if it only says an age and current_age is explicitly stated, set age (and leave year null unless stated). Set cost_today verbatim if stated, else null. Set inflation_pct only if the user states a goal-specific inflation rate, else null.`,
              '- summary: 1 concise sentence summarizing only what was extracted and noting that missing details will be requested before calculating.',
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
        const hasInput = Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== '';
        const hasModel = Array.isArray(mergedProfile[key]) ? mergedProfile[key].length > 0 : mergedProfile[key] !== null && mergedProfile[key] !== undefined && mergedProfile[key] !== '';
        if (hasInput && !hasModel) {
          mergedProfile[key] = value;
        }
      }
    }

    const sanitizedRaw = sanitizeProfileInput(mergedProfile) || {};
    const normalizedEvents = result.events
      .filter((ev) => ev && !isRetirementMilestone(ev))
      .map((ev) => {
        const copy = {
          event: String(ev.event || '').trim() || 'Goal',
          event_type: EVENT_TYPES.includes(ev.event_type) ? ev.event_type : 'other',
          year: Number.isFinite(Number(ev.year)) ? Math.round(Number(ev.year)) : null,
          age: Number.isFinite(Number(ev.age)) ? Math.round(Number(ev.age)) : null,
          event_timeline: String(ev.event_timeline || ''),
          cost_today: ev.cost_today ?? null,
          estimated_expense: ev.cost_today ?? null,
          inflation_pct: Number.isFinite(Number(ev.inflation_pct)) ? Number(ev.inflation_pct) : null,
          expense_basis: ev.cost_today ? 'stated' : 'unknown',
          origin: 'mentioned',
          notes: String(ev.notes || ''),
        };
        if (copy.year === null && Number.isFinite(sanitizedRaw.current_age) && Number.isFinite(copy.age)) {
          copy.year = currentYear + (copy.age - sanitizedRaw.current_age);
        } else if (copy.age === null && Number.isFinite(sanitizedRaw.current_age) && Number.isFinite(copy.year)) {
          copy.age = sanitizedRaw.current_age + (copy.year - currentYear);
        }
        return copy;
      });
    normalizedEvents.sort((a, b) => (a.year ?? Number.POSITIVE_INFINITY) - (b.year ?? Number.POSITIVE_INFINITY));

    const check = validatePlanInputs(sanitizedRaw, normalizedEvents, {}, currentYear);

    sendJson(response, 200, {
      transcript,
      profile: sanitizedRaw,
      normalizedProfile: check.normalizedProfile,
      summary: String(result.summary || '').trim(),
      events: normalizedEvents,
      missingFields: check.missingFields,
      followUpQuestions: check.followUpQuestions,
      validationErrors: check.errors,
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

function moneyUnitLabel(currency, tense = 'today') {
  const isInr = String(currency || '').toUpperCase() === 'INR';
  const unit = isInr ? 'rupees' : String(currency || 'money');
  return tense === 'future' ? `future ${unit}` : `today’s ${unit}`;
}

function sanitizeNarrativeCopy(text, allDeterministicFunded) {
  let out = String(text || '');
  out = out.replace(/(\d+(?:\.\d+)?%)\s*(?:probability|chance)\s+(?:under|at|within)\s+(?:the\s+|a\s+)?\d+(?:\.\d+)?%\s*confidence\s*interval/gi, '$1 chance your money lasts to age 90');
  if (!allDeterministicFunded) {
    out = out.replace(/\ball scenarios\b/gi, 'the base scenario');
  }
  return out;
}

function buildFallbackNarrative(report) {
  const m = report.metrics;
  const c = report.assumptions.currency;
  const todayLbl = moneyUnitLabel(c, 'today');
  const futureLbl = moneyUnitLabel(c, 'future');
  const base = report.scenarios.base;
  const worst = report.scenarios.worst;
  const mc = report.monteCarlo;
  const fmt = (n) => formatMoney(n, c);

  const gapText = m.fundingGap > 0
    ? `a shortfall of ${fmt(m.fundingGap)} (${futureLbl})`
    : `a surplus of ${fmt(Math.abs(m.fundingGap))} (${futureLbl})`;

  const worstNote = worst.affordability.affordable
    ? `In the worst case (${report.assumptions.worst.preReturnPct}% / ${report.assumptions.worst.postReturnPct}% return, ${report.assumptions.worst.inflationPct}% inflation), extra saving of ${fmt(worst.extraMonthlySaving)}/month (${todayLbl}) fits your surplus.`
    : `In the worst case, extra saving of ${fmt(worst.extraMonthlySaving)}/month (${todayLbl}) exceeds your ${fmt(worst.affordability.surplus)}/month surplus (${todayLbl}): saving alone cannot fix this plan.${worst.affordability.laterRetirementAge ? ` Retiring at age ${worst.affordability.laterRetirementAge}` : ''}${worst.affordability.laterRetirementAge && worst.affordability.lowerMonthlySpend !== null ? ' or' : ''}${worst.affordability.lowerMonthlySpend !== null ? ` lowering monthly spending to ${fmt(worst.affordability.lowerMonthlySpend)} (${todayLbl})` : ''} balances the worst case.`;

  return {
    executive_headline: report.freedom.headline,
    executive_summary: `At your target retirement age of ${report.inputs.retireAge}, the base case projects ${fmt(m.projectedCorpus)} vs. ${fmt(m.requiredCorpus)} required (${futureLbl}; ${m.fundedPct.toFixed(1)}% funded, ${gapText}). With a safe monthly spend of ${fmt(report.freedom.safeMonthlySpend)} (${todayLbl}) at age ${report.inputs.retireAge} and ${report.freedom.runwayMonths ?? '—'} months of liquid runway, this report is planning education, not personal financial advice.`,
    scenario_commentary: `Base (${report.assumptions.base.preReturnPct}% pre / ${report.assumptions.base.postReturnPct}% post, ${report.assumptions.base.inflationPct}% inflation) reaches ${base.fundedPct.toFixed(1)}% funded. ${worstNote}`,
    longevity_commentary: report.longevity.baseSurvivesTo100
      ? `In the base case, your corpus lasts past age 100.`
      : `In the base case, your corpus depletes at age ${m.depletionAgeBase} (plan end age is ${report.inputs.planEndAge}).`,
    monte_carlo_commentary: `Across ${mc.trials.toLocaleString()} fixed-seed trials, you have a ${mc.probability90}% chance your money lasts to age 90, a ${mc.probability95}% chance your money lasts to age 95, and a ${mc.probability100}% chance your money lasts to age 100.`,
    emergency_note: report.adequacy.emergency.months !== null
      ? `You hold ${report.adequacy.emergency.months} months of essential spending + EMIs (${fmt(report.adequacy.emergency.stated)}, ${todayLbl}). Target 6 to 12 months (${fmt(report.adequacy.emergency.target)}–${fmt(report.adequacy.emergency.targetMax)}, ${todayLbl}).`
      : `Emergency cash is not provided yet. Target 6 to 12 months of essential spending + EMIs (${fmt(report.adequacy.emergency.target)}–${fmt(report.adequacy.emergency.targetMax)}, ${todayLbl}).`,
    health_note: report.adequacy.health.stated !== null
      ? `Health cover stated: ${fmt(report.adequacy.health.stated)} vs. ${fmt(report.adequacy.health.target)} benchmark (${todayLbl}).`
      : `Health cover is not provided yet. Benchmark: ${fmt(report.adequacy.health.target)} (${todayLbl}).`,
    life_note: report.adequacy.life.stated !== null
      ? `Life cover gap is ${fmt(report.adequacy.life.gap)} (${todayLbl}) after deducting liquid assets (${fmt(report.adequacy.life.liquidAssetsDeducted)}) and existing cover (${fmt(report.adequacy.life.stated)}).`
      : `Life cover is not provided yet. Net need before existing cover is ${fmt(report.adequacy.life.target)} (${todayLbl}).`,
    allocation_commentary: `Your illustrative glide path shifts equity from ${report.glidePath[0]?.equity}% today to ${report.glidePath.find((g) => g.age === report.inputs.retireAge)?.equity ?? 45}% at retirement.`,
    action_plan: [
      {
        title: m.extraMonthlySavingBase > 0 ? 'Address the base-case monthly gap' : (worst.affordability.affordable ? 'Review worst-case margin' : 'Adjust retirement age or spending for worst case'),
        detail: m.extraMonthlySavingBase > 0
          ? `Invest an extra ${fmt(m.extraMonthlySavingBase)}/month (${todayLbl}) to reach 100% funded in the base case through age ${report.inputs.planEndAge}.`
          : (worst.affordability.affordable
            ? `Your base case is ${m.fundedPct.toFixed(1)}% funded, and your surplus can absorb the worst-case saving target.`
            : worstNote),
        priority: m.extraMonthlySavingBase > 0 || !worst.affordability.affordable ? 'high' : 'medium',
      },
      {
        title: 'Build emergency cash to 6–12 months',
        detail: `Hold ${fmt(report.adequacy.emergency.target)}–${fmt(report.adequacy.emergency.targetMax)} (${todayLbl}) in liquid cash to protect against income or market shocks.`,
        priority: report.adequacy.emergency.status === 'strong' ? 'low' : 'high',
      },
      {
        title: 'Check health and term life cover',
        detail: `Verify health cover against ${fmt(report.adequacy.health.target)} and close any ${fmt(report.adequacy.life.gap)} life cover gap (${todayLbl}).`,
        priority: report.adequacy.life.gap > 0 || report.adequacy.health.status !== 'strong' ? 'high' : 'low',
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

  if (parsed.confirmed !== true) {
    sendJson(response, 422, { error: 'Please review and confirm your extracted values on the confirmation screen before calculating.' });
    return;
  }

  const rawProfile = sanitizeProfileInput(parsed.profile) || {};
  const events = Array.isArray(parsed.events) ? parsed.events.filter((e) => e && !isRetirementMilestone(e)) : [];
  const rawAssumptions = parsed.assumptions && typeof parsed.assumptions === 'object' ? parsed.assumptions : {};
  const planYear = Number.isFinite(Number(parsed.planYear)) ? Math.round(Number(parsed.planYear)) : new Date().getFullYear();

  const validation = validatePlanInputs(rawProfile, events, rawAssumptions, planYear);
  if (!validation.valid) {
    sendJson(response, 422, {
      error: validation.errors.length ? validation.errors.join(' ') : 'Some required values are still missing.',
      missingFields: validation.missingFields,
      followUpQuestions: validation.followUpQuestions,
      validationErrors: validation.errors,
    });
    return;
  }

  let previousFreedom = null;
  if (database && request.clerkUserId) {
    try {
      await ensureReportTable();
      const prevRow = await database.query(
        'SELECT report_payload FROM retirement_reports WHERE clerk_user_id = $1',
        [request.clerkUserId],
      );
      previousFreedom = prevRow.rows[0]?.report_payload?.report?.freedom?.snapshot || null;
    } catch {
      previousFreedom = null;
    }
  }

  let report;
  try {
    report = computeRetirementReport({
      profile: rawProfile,
      events,
      assumptions: rawAssumptions,
      planYear,
      previousFreedom,
    });
  } catch (error) {
    sendJson(response, error.status || 422, {
      error: error.message,
      missingFields: error.missingFields || [],
      followUpQuestions: error.followUpQuestions || [],
      validationErrors: error.validationErrors || [],
    });
    return;
  }

  const profile = report.confirmedProfile;
  const c = report.assumptions.currency;
  const fmt = (n) => formatMoney(n, c);
  let narrative = buildFallbackNarrative(report);
  let narrativeSource = 'deterministic';

  if (process.env.SARVAM_API_KEY) {
    const startAlloc = report.glidePath[0];
    const retireAlloc = report.glidePath.find((g) => g.age === report.inputs.retireAge) || startAlloc;
    const lateAlloc = report.glidePath.find((g) => g.age === 85) || report.glidePath[report.glidePath.length - 1];

    const summaryForGemma = {
      freedom_headline: report.freedom.headline,
      freedom_delta_years: report.freedom.deltaYears,
      freedom_delta_reason: report.freedom.deltaReason,
      safe_monthly_spend_today: fmt(report.freedom.safeMonthlySpend),
      runway_months: report.freedom.runwayMonths,
      currency: c,
      today_money_label: moneyUnitLabel(c, 'today'),
      future_money_label: moneyUnitLabel(c, 'future'),
      inputs: {
        currentAge: report.inputs.currentAge,
        retireAge: report.inputs.retireAge,
        planEndAge: report.inputs.planEndAge,
        monthlyIncomeToday: fmt(report.inputs.monthlyIncome),
        monthlyExpensesToday: fmt(report.inputs.monthlyExpenses),
        currentMonthlyEmiToday: fmt(report.inputs.currentMonthlyEmi),
        monthlyInvestmentToday: fmt(report.inputs.monthlyInvestment),
        surplusMonthlyToday: fmt(report.metrics.surplusMonthly),
        annualStepUpPct: report.inputs.annualStepUpPct,
        liquidInvestmentsToday: fmt(report.inputs.liquidInvestments),
        retirementStyle: report.inputs.retirementStyle,
        riskAppetite: report.inputs.riskAppetite,
        place: report.inputs.place,
      },
      assumptions: report.assumptions,
      base_case: {
        projectedCorpusFuture: fmt(report.scenarios.base.projectedCorpus),
        requiredCorpusFuture: fmt(report.scenarios.base.requiredCorpus),
        fundedPct: `${report.scenarios.base.fundedPct.toFixed(1)}%`,
        depletionAge: report.scenarios.base.depletionAge,
        extraMonthlySavingToday: fmt(report.scenarios.base.extraMonthlySaving),
        affordable: report.scenarios.base.affordability.affordable,
        retireMonthlyFuture: fmt(report.scenarios.base.inflationAdjustedMonthlyIncome),
        retireMonthlyToday: fmt(report.scenarios.base.todayMonthlyIncome),
      },
      worst_case: {
        projectedCorpusFuture: fmt(report.scenarios.worst.projectedCorpus),
        requiredCorpusFuture: fmt(report.scenarios.worst.requiredCorpus),
        fundedPct: `${report.scenarios.worst.fundedPct.toFixed(1)}%`,
        depletionAge: report.scenarios.worst.depletionAge,
        extraMonthlySavingToday: fmt(report.scenarios.worst.extraMonthlySaving),
        affordable: report.scenarios.worst.affordability.affordable,
        affordabilityMessage: report.scenarios.worst.affordability.message,
        laterRetirementAge: report.scenarios.worst.affordability.laterRetirementAge,
        lowerMonthlySpendToday: report.scenarios.worst.affordability.lowerMonthlySpend !== null ? fmt(report.scenarios.worst.affordability.lowerMonthlySpend) : null,
      },
      all_deterministic_scenarios_funded: report.metrics.allDeterministicFunded,
      monte_carlo: {
        trials: report.monteCarlo.trials,
        chance_lasts_to_90: `${report.monteCarlo.probability90}%`,
        chance_lasts_to_95: `${report.monteCarlo.probability95}%`,
        chance_lasts_to_100: `${report.monteCarlo.probability100}%`,
      },
      goals: report.goalPlans.map((g) => ({
        name: g.event,
        year: g.year,
        costToday: fmt(g.costToday),
        futureCost: fmt(g.futureCost),
        inflationPct: `${g.inflationPct}%`,
        monthlySavingToday: fmt(g.monthlySavingNeeded),
      })),
      adequacy: {
        emergency_months: report.adequacy.emergency.months,
        emergency_target_range_today: `${fmt(report.adequacy.emergency.target)}–${fmt(report.adequacy.emergency.targetMax)}`,
        health_status: report.adequacy.health.status,
        health_target_today: fmt(report.adequacy.health.target),
        life_cover_gap_today: fmt(report.adequacy.life.gap),
        life_status: report.adequacy.life.status,
      },
      glide_path_snapshots: {
        today: startAlloc,
        at_retirement: retireAlloc,
        at_age_85: lateAlloc,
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
          temperature: 0.2,
          max_tokens: 2200,
          messages: [
            {
              role: 'system',
              content: [
                'You are Fin Get, explaining pre-computed retirement projections using ONLY the exact formatted strings supplied in the JSON.',
                'CRITICAL RULES:',
                '- NEVER calculate, estimate, round, or alter any number. Copy supplied formatted strings verbatim.',
                '- Use the freedom_headline verbatim as executive_headline.',
                '- For Monte Carlo, say "X% chance your money lasts to age 90" (or 95, or 100). NEVER say "confidence interval".',
                `- NEVER claim a saving amount covers "all scenarios" unless all_deterministic_scenarios_funded is true.`,
                `- Label every monetary amount as ${moneyUnitLabel(c, 'today')} or ${moneyUnitLabel(c, 'future')}.`,
                '- List key assumptions and state clearly that this is planning education, not personal financial advice.',
                '- Keep every paragraph crisp (1–3 sentences). Return the required JSON schema exactly.',
              ].join(' '),
            },
            {
              role: 'user',
              content: `Explain these pre-computed retirement results:\n\n${JSON.stringify(summaryForGemma)}`,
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
          const clean = (s) => sanitizeNarrativeCopy(s, report.metrics.allDeterministicFunded);
          narrative = {
            executive_headline: report.freedom.headline,
            executive_summary: clean(parsedNarrative.executive_summary),
            scenario_commentary: clean(parsedNarrative.scenario_commentary),
            longevity_commentary: clean(parsedNarrative.longevity_commentary),
            monte_carlo_commentary: clean(parsedNarrative.monte_carlo_commentary),
            emergency_note: clean(parsedNarrative.emergency_note),
            health_note: clean(parsedNarrative.health_note),
            life_note: clean(parsedNarrative.life_note),
            allocation_commentary: clean(parsedNarrative.allocation_commentary),
            action_plan: parsedNarrative.action_plan.map((act) => ({
              title: clean(act.title),
              detail: clean(act.detail),
              priority: act.priority,
            })),
          };
          narrativeSource = 'gemma4';
        }
      }
    } catch {
      // Fall back cleanly to deterministic narrative so computed charts & metrics still render
    }
  }

  const payload = {
    profile,
    events: report.goalPlans,
    report,
    narrative,
    narrativeSource,
    savedToAccount: false,
  };
  if (reportStore && request.clerkUserId) {
    try {
      await reportStore.save(request.clerkUserId, payload);
      payload.savedToAccount = true;
    } catch {
      sendJson(response, 503, { error: 'Could not save your retirement report. Please try again.' });
      return;
    }
  }
  sendJson(response, 200, payload);
}

async function getSavedReport(request, response) {
  if (!reportStore || !request.clerkUserId) {
    sendJson(response, 200, { report: null });
    return;
  }
  try {
    const saved = await reportStore.get(request.clerkUserId);
    if (!saved) {
      sendJson(response, 200, { report: null });
      return;
    }
    sendJson(response, 200, { ...saved.reportPayload, updatedAt: saved.updatedAt });
  } catch {
    sendJson(response, 503, { error: 'Could not load your saved retirement report.' });
  }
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

  const rawProfile = sanitizeProfileInput(parsed.profile) || {};
  const events = Array.isArray(parsed.events) ? parsed.events.filter((e) => e && !isRetirementMilestone(e)) : [];
  let report = parsed.report && typeof parsed.report === 'object' ? parsed.report : null;
  let profile = report?.confirmedProfile || rawProfile;
  if (!report) {
    sendJson(response, 422, { error: 'Generate the retirement report first so the PDF uses the exact same shared result object.' });
    return;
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
  '.avif': 'image/avif',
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
  if (relative.split('/').some((part) => part.startsWith('.')) || relative === 'server.js' || relative === 'pdf.js') {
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

const handleRequest = async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (request.method === 'GET' && pathname === '/healthz') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }
  if (request.method === 'GET' && pathname === '/api/clerk-config') {
    const publishableKey = getClerkPublishableKey();
    if (!publishableKey) {
      sendJson(response, 503, { error: 'Clerk publishable key is missing from the server environment.' });
      return;
    }
    sendJson(response, 200, { publishableKey });
    return;
  }
  if (pathname.startsWith('/api/') && !(await authenticateApiRequest(request, response))) return;
  if (request.method === 'GET' && pathname === '/api/report') {
    await getSavedReport(request, response);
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
    activePort = candidatePort;
    console.log(`Fin Get is available at http://localhost:${candidatePort}`);
  });
}

listenAt(port);
