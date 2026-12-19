// Turns free text ("I'm 29, I spend 55k a month ... shaadi at 31 ...") into model inputs.
// Pure and rule-based: no DOM, no network. English + Hinglish (+ a few Devanagari words from hi-IN speech).
// parseStory(text, profile) -> { profilePatch, events, assumptionsPatch, notes }
// We only ever return fields that exist in DEFAULT_PROFILE / EVENT_CATALOG, and amounts only when the user said them.
import { DEFAULT_PROFILE, EVENT_CATALOG, PROFILE_META, ASSUMPTION_META } from './defaults.js';
import { fmtINR } from './format.js';

/* ------------------------------------------------------------------ normalising */

const DEVA_WORDS = [
  ['रिटायरमेंट', ' retirement '], ['रिटायर', ' retire '], ['माता-पिता', ' parents '], ['शादी', ' shaadi '], ['विवाह', ' vivah '],
  ['बच्चों', ' bachcha '], ['बच्चे', ' bachcha '], ['बच्चा', ' bachcha '], ['बच्ची', ' bachcha '], ['फ्लैट', ' flat '], ['घर', ' ghar '],
  ['गाड़ी', ' gaadi '], ['गाडी', ' gaadi '], ['करोड़', ' crore '], ['करोड', ' crore '], ['लाख', ' lakh '], ['हज़ार', ' hazaar '], ['हजार', ' hazaar '],
  ['साल', ' saal '], ['वर्ष', ' saal '], ['उम्र', ' umar '], ['खर्चा', ' kharcha '], ['खर्च', ' kharcha '], ['महीना', ' mahina '], ['महीने', ' mahina '],
  ['बचत', ' bachat '], ['के बाद', ' baad '], ['बाद', ' baad '], ['तक', ' tak '], ['में', ' mein '], ['और', ' aur '], ['पेंशन', ' pension '],
  ['यात्रा', ' yatra '], ['घूमना', ' ghoomna '], ['देखभाल', ' dekhbhal '], ['माँ', ' maa '], ['पापा', ' papa '],
];
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HI_NUM = { ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11,
  barah: 12, pandrah: 15, bees: 20, pachees: 25, tees: 30, chalis: 40, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90 };

function normalize(raw) {
  let s = String(raw ?? '');
  s = s.replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
  for (const [dev, rom] of DEVA_WORDS) s = s.split(dev).join(rom);
  s = s.replace(/(^|\s)(का|की|के)(?=\s|$)/g, ' ka ').replace(/(^|\s)(है|हूँ|हूं|हैं)(?=\s|$)/g, ' hai ').replace(/(^|\s)(मैं|में)(?=\s|$)/g, m => (m.includes('ै') ? ' main ' : ' mein ')).replace(/(^|\s)(पर|पे)(?=\s|$)/g, ' pe ');
  s = s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/₹/g, ' rs ').replace(/\brs\.\s*/g, 'rs ');
  s = s.replace(/\b(?:one|1) and a half\b/g, '1.5').replace(/\bhalf (?:a )?(crore|cr|lakh|lac)\b/g, '0.5 $1')
    .replace(/\baadha\s+(crore|cr|lakh|lac)\b/g, '0.5 $1').replace(/\bdedh\b/g, '1.5').replace(/\bdhai\b/g, '2.5');
  s = s.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\s-]+(one|two|three|four|five|six|seven|eight|nine))?\b/g,
    (m, t, o) => String(TENS[t] + (o ? ONES[o] : 0)));
  s = s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g, m => String(ONES[m]));
  s = s.replace(/\b(ek|do|teen|chaar|char|paanch|panch|chhe|chhah|saat|aath|nau|das|gyarah|barah|pandrah|bees|pachees|tees|chalis|pachas|saath|sattar|assi|nabbe)\b(?=\s*(?:lakh|lakhs|lac|lacs|crore|crores|cr|hazaar|hajar|k\b|saal|sal\b|mahine|mahina|varsh|years?|thousand))/g, m => String(HI_NUM[m]));
  // 1,20,000 / 55,000 -> plain digits (only when the comma is clearly a thousands separator)
  for (let i = 0; i < 4; i++) s = s.replace(/(\d),(\d{2,3})(?!\d)/g, '$1$2');
  return s.replace(/[ \t]+/g, ' ').trim();
}

/* ------------------------------------------------------------------ amounts */

const UNIT_MULT = { k: 1e3, thousand: 1e3, hazaar: 1e3, hajar: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, lak: 1e5, l: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, karod: 1e7, karor: 1e7 };
const AMT_RE = /(?:(rs|inr)\s*)?(\d+(?:\.\d+)?)\s*(k|thousand|hazaar|hajar|lakhs?|lacs?|lak|l|cr|crores?|karod|karor)?(?![a-z0-9])/g;

function findAmounts(c) {
  const out = [];
  for (const m of c.matchAll(AMT_RE)) {
    const num = parseFloat(m[2]);
    const unit = m[3];
    const prefixed = !!m[1];
    const isYear = !unit && !prefixed && num >= 1900 && num <= 2100;
    if (!unit && !prefixed && (num < 1000 || isYear)) continue;
    const value = Math.round(num * (unit ? UNIT_MULT[unit] : 1));
    if (value <= 0) continue;
    out.push({ value, start: m.index, end: m.index + m[0].length, unit });
  }
  return out;
}
const overlaps = (i, j, amts) => amts.some(a => i < a.end && j > a.start);

const MONTH_RE = /\b(?:per month|a month|each month|every month|monthly|\/\s?mo(?:nth)?|pm|p\.m|mahine|mahina|mahinewar|mthly|per mth|month)\b/;
const YEAR_RE = /\b(?:per year|a year|yearly|annual|annually|p\.a|per annum|each year|every year|\/\s?yr|\/\s?year|saalana|salana|per yr)\b/;
/** 'm' | 'y' | null - is this amount per month or per year? */
function freq(c, a) {
  const after = c.slice(a.end, a.end + 20);
  const before = c.slice(Math.max(0, a.start - 16), a.start);
  if (MONTH_RE.test(after)) return 'm';
  if (YEAR_RE.test(after)) return 'y';
  if (/\b(?:monthly|per month|mahina|mahine)\b/.test(before)) return 'm';
  if (/\b(?:yearly|annual|annually|per year)\b/.test(before)) return 'y';
  return null;
}
const firstAmountAfter = (c, amts, re) => {
  const m = re.exec(c);
  if (!m) return amts[0] || null;
  return amts.find(a => a.start >= m.index) || amts[0] || null;
};

/* ------------------------------------------------------------------ ages */

const ABS_AGE = [
  /\b(?:at|by|age|aged|around|near|from|before|when (?:i'?m|i am|im|i turn|i reach|i hit))\s*(?:the\s+)?(?:age\s+(?:of\s+)?)?(\d{2,3})(?![\d.])/g,
  /\b(\d{2,3})\s*(?:saal\s*)?(?:ki|ke|ka)?\s*(?:umar|umr|age)\b/g,
  /\b(\d{2,3})\s*(?:tak|pe|par)\b/g,
];
const REL_AGE = [
  /\b(?:after|in|within|about|around|another|next|just)\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?|yr|saal|sal|varsh)\b(?!\s*(?:of|old))/g,
  /\b(\d+(?:\.\d+)?)\s*(?:years?|yrs?|saal|sal|varsh)\s*(?:from now|later|baad|ke baad|mein|me|tak)\b/g,
];
const REF_RE = /(\d+(?:\.\d+)?)\s*(?:years?|yrs?|saal|sal)\s*(?:after|ke baad)\s*(?:the |my |our |his |her )?(wedding|marriage|marry|shaadi|vivah|kid|child|baby|bachcha|home|flat|house|ghar)/;
const REF_TYPE = { wedding: 'wedding', marriage: 'wedding', marry: 'wedding', shaadi: 'wedding', vivah: 'wedding', kid: 'child', child: 'child', baby: 'child', bachcha: 'child', home: 'home', flat: 'home', house: 'home', ghar: 'home' };

/** { age, rel } or null. base = age to count relative phrases from; refs = ages of events already parsed. */
function extractAge(c, base, refs, amts) {
  const ref = REF_RE.exec(c);
  if (ref && refs[REF_TYPE[ref[2]]] != null) return { age: Math.round(refs[REF_TYPE[ref[2]]] + parseFloat(ref[1])), rel: true };
  const cands = [];
  for (const re of ABS_AGE) for (const m of c.matchAll(re)) {
    const n = parseInt(m[1], 10);
    if (n < 16 || n > 100 || overlaps(m.index, m.index + m[0].length, amts)) continue;
    cands.push({ i: m.index, age: n, rel: false });
  }
  for (const re of REL_AGE) for (const m of c.matchAll(re)) {
    const n = parseFloat(m[1]);
    const hindiMein = /\b(?:mein|me)$/.test(m[0].trim()) && n >= 18; // "31 saal mein" = at 31, not in 31 years
    if (hindiMein) { cands.push({ i: m.index, age: Math.round(n), rel: false }); continue; }
    if (n > 60 || overlaps(m.index, m.index + m[0].length, amts)) continue;
    cands.push({ i: m.index, age: Math.round(base + n), rel: true });
  }
  const ny = /\bnext year\b/.exec(c); if (ny) cands.push({ i: ny.index, age: Math.round(base + 1), rel: true });
  const cp = /\bin (?:a )?couple of years\b/.exec(c); if (cp) cands.push({ i: cp.index, age: Math.round(base + 2), rel: true });
  cands.sort((a, b) => a.i - b.i);
  return cands[0] ? { age: cands[0].age, rel: cands[0].rel } : null;
}

/* ------------------------------------------------------------------ keyword rules */

const RETIRE_RE = /\bretir\w*|\bstop(?:ping)? (?:working|work)\b|\bquit(?:ting)? (?:work|working|my job|job|the job)\b|financially (?:free|independent)|work optional|\bleave (?:my )?job\b|\bwork(?:ing)? (?:till|until|upto|up to)\s*\d|\britayar\w*/;
const POST_RETIRE_RE = /\b(?:after|post|in|during|once|when|while)\s*(?:i\s*)?(?:retire\w*|retirement|retired)\b|\bretired life\b|\bafter that\b|\bpost[- ]?retirement\b/;
const EXPLICIT_RETIRE_AT = /\bretir\w*\s*(?:early\s*)?(?:at|by|in|around|age|after)\s*(?:age\s*)?\d/;
const SPEND_RE = /\b(?:spend\w*|spent|expenses?|kharch\w*|cost of living|monthly budget|my budget|living costs?|run(?:ning)? (?:my|the) (?:house|home|life|household)|household)\b/;
const SAVING_STOCK_RE = /\b(?:saved|savings?|corpus|invested|investments?|mutual funds?|portfolio|net worth|epf|ppf|nps|fds?|fixed deposits?|stocks?|jama|bachat|bank balance|in the bank|in bank)\b/;
const SAVE_FLOW_RE = /\b(?:sips?|sav(?:e|ing)|invest(?:ing)?|put(?:ting)? aside|set(?:ting)? aside|bachata|bachaunga)\b/;
const PENSION_RE = /\b(?:pension|annuity|rental income|rent income|rent from|rental|income from rent|rent coming|kiraya aayega)\b/;
const NO_SAVINGS_RE = /\b(?:no|zero|nil) (?:savings|saved|corpus|investments)\b|\bnothing (?:saved|invested)\b|\bsavings (?:nahi|nil|zero)\b|\bstarting (?:from )?(?:zero|scratch)\b/;
const LIFE_RES = [
  /\b(?:live|living|alive|survive|plan(?:ning)?(?: for)?|last)\s*(?:to|till|until|upto|up to|tak)\s*(?:the age of\s*|age\s*)?(\d{2,3})\b/,
  /\blife expectancy(?: of| is|:)?\s*(\d{2,3})\b/,
  /\b(\d{2,3})\s*(?:saal\s*)?(?:tak)\s*(?:jeena|jeeunga|jiunga|zinda|jinda|jeevit)/,
];
const AGE_STMT = [
  /(?:\b(?:i'?m|i am|im|main|mai|aged|my age(?: is)?)|(?<!\b(?:at|by|from|till|until|the|around|near|of|retirement|retire|retiring|retired|stop|work|working) )\bage(?: is)?)\s*(\d{2})(?!\d|\.\d|\s*(?:pe\b|par\b|tak\b|k\b|l\b|lakh|lac|cr|crore|%|thousand|hazaar))(?!\s*(?:years?|saal|yrs?)\s*(?:from|later|baad|ago))/,
  /\b(\d{2})[\s-]*(?:years?|yrs?|saal|sal)[\s-]*(?:old|ka|ki)\b/,
];

const EVENT_RULES = [
  ['wedding', c => /\b(?:marri(?:age|ed|es|y)|get(?:ting)? married|wedding|shaadi|shadi|vivah|byah|nikah|biye)\b/.test(c)
    && !/\b(?:already|i'?m|i am|we'?re|we are|am)\s+(?:happily\s+)?married\b|married (?:for|since)\b/.test(c)],
  ['education', c => /\b(?:college|higher education|university|padhai|school fees?|tuition|education fund|study abroad|studies abroad|education)\b/.test(c) && !/\b(?:my own|myself)\b/.test(c)],
  ['child', (c, o) => /\b(?:kids?|child(?:ren)?|babys?|baby|bachch\w*|bacch\w*|bachh\w*|beta|beti|son|daughter|pregnan\w*|expecting|newborn)\b/.test(c)
    && /\b(?:want|plan\w*|expect\w*|try\w*|another|second|third|first|new|welcome|chahiye|chahta|chahti|chahte|hoga|hogi|honge|karenge|will|thinking|bachch\w*|bacch\w*|bachh\w*)\b|\b(?:at|by|in|after|age)\s*\d|\d\s*(?:years?|saal)\s+after/.test(o)
    && !/\balready\b|\b(?:mera|meri|mere|hamara|hamari)\b|\bi have \d+ (?:kids?|child|children|sons?|daughters?)\b|\bi have (?:a|an) (?:kid|child|son|daughter)\b|\bmy (?:kids?|children|son|daughter|child)\b/.test(c)],
  ['home', c => (/\b(?:flat|apartment|villa|plot|bhk|property|makaan|home loan)\b/.test(c)
      && /\b(?:buy\w*|purchase|bought|khareed\w*|lena|loan|emi|down ?payment|book\w*|build\w*|construct\w*|bana\w*|own|want|plan\w*|dream|chahiye|chahta|chahti|get|new|take|upgrade|shift)\b/.test(c))
    || (/\b(?:house|home|ghar)\b/.test(c) && /\b(?:buy\w*|purchase|bought|khareed\w*|lena|loan|emi|down ?payment|build\w*|construct\w*|bana\w*|own|book\w*)\b/.test(c))],
  ['car', c => /\b(?:car|gaadi|gadi|suv|sedan|vehicle|hatchback)\b/.test(c) && /\b(?:buy\w*|purchase|khareed\w*|lena|get|new|upgrade|loan|own|want|plan\w*|chahiye|chahta|dream|take)\b/.test(c)],
  ['parents', c => /\b(?:parents?|in-?laws?|mom|dad|mother|father|mummy|papa|maa|ma-?baap)\b/.test(c)
    && /\b(?:care|support|look(?:ing)? after|dekhbhal|dekh bhal|sambhal\w*|need\w*|help|medical|health|bimar\w*|nursing|sahara|treatment|hospital|expenses?|cost|old age|assisted)\b/.test(c)],
  ['health', c => /\b(?:surgery|operation|illness|cancer|heart attack|hospital|medical emergency|health emergency|health scare|bimari|critical illness|accident)\b/.test(c)],
  ['lifestyle', c => /\blifestyle (?:upgrade|inflation)\b|\bupgrad\w* (?:my )?(?:life|lifestyle)\b|\bluxur\w+|\bcomfortable life\b/.test(c)],
  ['travel', c => /\b(?:travel\w*|trips?|world tour|roam\w*|backpack\w*|vacations?|holidays?|ghoom\w*|ghum\w*|yatra|see the world|explore the world|honeymoon)\b/.test(c.replace(/\btravel\w*\s+(?:by|to work|for work)\b/g, ''))],
  ['sabbatical', c => /\b(?:sabbatical|career break|year off|gap year|take a break|long break|break from (?:work|job|career)|time off)\b/.test(c)],
  ['business', c => /\b(?:startups?|start(?:ing)? (?:a |my |an |our )?(?:own )?(?:business|company|venture|startup|shop|firm|cafe|restaurant|agency)|own business|open(?:ing)? (?:a |my )?(?:shop|cafe|restaurant|store|business)|launch (?:a |my )?(?:business|startup)|business shuru|dhanda|dukaan|set ?up (?:a |my )?(?:own )?business)\b/.test(c)],
];
function detectEvents(c) {
  const orig = c;
  c = c.replace(/(?:years?|yrs?)\s+after\s+(?:the |my |our )?(?:wedding|marriage|shaadi|vivah|kid|child|baby|bachcha|home|flat|house|ghar)\b/g, ' ');
  const types = EVENT_RULES.filter(([, f]) => f(c, orig)).map(([t]) => t);
  const drop = t => { const i = types.indexOf(t); if (i >= 0) types.splice(i, 1); };
  if (types.includes('education')) drop('child');
  if (types.includes('parents')) { drop('health'); drop('child'); }
  return types;
}
const AT_RETIRE_RE = /\b(?:after|post|once|when)\s*(?:i\s*)?(?:retire\w*|retirement|retired)\b|\bafter that\b|\bretired life\b|\bin retirement\b|\bafter (?:i )?stop\w* work\w*/;
const RECURRING = new Set(['child', 'home', 'car', 'parents', 'lifestyle']);

/* ------------------------------------------------------------------ helpers */

const clampN = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function homeEmi(loan) { // 8.5% for 20 years, rounded to ₹500
  const r = 0.085 / 12, n = 240;
  return Math.round((loan * r) / (1 - Math.pow(1 + r, -n)) / 500) * 500;
}

function splitClauses(s) {
  const parts = [];
  s.split(/[\n\r;!?•]+|\.(?!\d)/).forEach((sent, si) => {
    sent.split(',').forEach((chunk, ci) => {
      chunk.split(/\s+(?:and then|and|aur|then|phir|fir|but|also|plus|&)\s+/).forEach(p => {
        const text = p.trim();
        if (text) parts.push({ text, sent: si, chunk: `${si}.${ci}` });
      });
    });
  });
  return parts;
}
function isSignal(c) {
  return detectEvents(c).length > 0 || RETIRE_RE.test(c) || LIFE_RES.some(r => r.test(c)) || SPEND_RE.test(c) || PENSION_RE.test(c)
    || SAVING_STOCK_RE.test(c) || SAVE_FLOW_RE.test(c) || AGE_STMT.some(r => r.test(c)) || /%/.test(c) || NO_SAVINGS_RE.test(c);
}

/* ------------------------------------------------------------------ main */

export function parseStory(text, profile) {
  const result = { profilePatch: {}, events: [], assumptionsPatch: {}, notes: [] };
  try {
    return parseInner(text, profile && typeof profile === 'object' ? { ...DEFAULT_PROFILE, ...profile } : { ...DEFAULT_PROFILE }, result);
  } catch {
    return { profilePatch: {}, events: [], assumptionsPatch: {}, notes: ["Sorry, we couldn't read that. Try shorter sentences."] };
  }
}

function parseInner(text, prof, result) {
  const { profilePatch, events, assumptionsPatch, notes } = result;
  const note = s => { if (!notes.includes(s)) notes.push(s); };
  let s = normalize(text);
  if (!s) return result;

  // 1. who are you
  let statedAge = null;
  for (const re of AGE_STMT) {
    const m = re.exec(s);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= PROFILE_META.age.min && n <= PROFILE_META.age.max) { statedAge = n; profilePatch.age = n; }
      s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
      break;
    }
  }
  const base = statedAge ?? prof.age;

  // 2. clauses
  const raw = splitClauses(s);
  const clauses = [];
  for (const p of raw) {
    const prev = clauses[clauses.length - 1];
    if (prev && prev.sent === p.sent && !isSignal(p.text)) prev.text += ' , ' + p.text;
    else clauses.push({ ...p });
  }

  let retireFromClause = null, lifeExp = null, expense = null, retireRatioAmt = null;
  const refs = {}, pendingNoAge = []; let pendingChunk = null;
  const seen = new Set();
  const atRetireEvents = [];
  let sawRetireWord = false;
  let usedDefaultBudgets = false;

  for (const cl of clauses) {
    const c = cl.text;
    const amts = findAmounts(c);
    let understood = false;
    const types = detectEvents(c);
    const isRetire = RETIRE_RE.test(c);
    if (isRetire) sawRetireWord = true;

    // assumptions (explicit % only)
    const pctRe = /(\d+(?:\.\d+)?)\s*%/;
    if (pctRe.test(c)) {
      const g = k => { const v = parseFloat(pctRe.exec(c)[1]); const mt = ASSUMPTION_META[k]; return clampN(v, mt.min, mt.max); };
      if (/\b(?:medical|health(?:care)?)\s*inflation\b/.test(c)) { assumptionsPatch.healthInflation = g('healthInflation'); understood = true; }
      else if (/\beducation\s*inflation\b/.test(c)) { assumptionsPatch.educationInflation = g('educationInflation'); understood = true; }
      else if (/\binflation\b/.test(c)) { assumptionsPatch.inflation = g('inflation'); understood = true; }
      else if (/\b(?:returns?|growth|roi)\b/.test(c)) {
        if (POST_RETIRE_RE.test(c)) assumptionsPatch.postReturn = g('postReturn'); else assumptionsPatch.preReturn = g('preReturn');
        understood = true;
      }
    }

    // life expectancy
    for (const re of LIFE_RES) {
      const m = re.exec(c);
      if (m) { const n = parseInt(m[1], 10); if (n >= PROFILE_META.lifeExpectancy.min && n <= PROFILE_META.lifeExpectancy.max) { lifeExp = n; understood = true; } break; }
    }

    // retirement age
    const tillWork = /\bwork(?:ing)?\s*(?:till|until|upto|up to)\s*(\d{2})\b/.exec(c);
    const onlyTravelish = types.every(t => t === 'travel' || t === 'sabbatical');
    if (isRetire && onlyTravelish) {
      const postOnly = POST_RETIRE_RE.test(c) && !EXPLICIT_RETIRE_AT.test(c);
      if (!postOnly) {
        const a = tillWork ? { age: parseInt(tillWork[1], 10) } : extractAge(c, base, refs, amts);
        if (a) { retireFromClause = a.age; understood = true; }
      }
    }

    // money facts about today
    if (!types.length) {
      if (NO_SAVINGS_RE.test(c)) { profilePatch.currentSavings = 0; understood = true; }
      else if (PENSION_RE.test(c) && amts.length) {
        const a = firstAmountAfter(c, amts, PENSION_RE);
        profilePatch.retirementIncomeMonthly = freq(c, a) === 'y' ? Math.round(a.value / 12) : a.value;
        if (!freq(c, a)) note(`Read your pension/rent of ${fmtINR(a.value)} as per month.`);
        understood = true;
      } else if (amts.length && SPEND_RE.test(c) && !isRetire) {
        const a = firstAmountAfter(c, amts, SPEND_RE);
        const f = freq(c, a);
        const after = POST_RETIRE_RE.test(c);
        const monthly = f === 'y' ? Math.round(a.value / 12) : a.value;
        if (after) retireRatioAmt = monthly; else { expense = monthly; if (!f) note(`Read your spending of ${fmtINR(a.value)} as per month.`); }
        understood = true;
      } else if (amts.length && isRetire && SPEND_RE.test(c)) {
        const a = firstAmountAfter(c, amts, SPEND_RE);
        retireRatioAmt = freq(c, a) === 'y' ? Math.round(a.value / 12) : a.value;
        understood = true;
      } else if (amts.length && (SAVE_FLOW_RE.test(c) || SAVING_STOCK_RE.test(c))) {
        const a = firstAmountAfter(c, amts, /sav|invest|sip|bachat|corpus|have|jama|worth|portfolio/);
        const f = freq(c, a);
        const stockWord = /\b(?:saved|savings?|corpus|invested|investments?|mutual funds?|portfolio|net worth|epf|ppf|nps|fds?|fixed deposits?|stocks?|jama|bachat|bank balance|in the bank|in bank)\b/.test(c)
          && !/\b(?:i|we) (?:save|invest|put aside|set aside)\b/.test(c);
        if (f === 'm' || (f === 'y')) {
          profilePatch.monthlySaving = f === 'y' ? Math.round(a.value / 12) : a.value; understood = true;
        } else if (stockWord || /\b(?:saved|invested)\b/.test(c)) {
          profilePatch.currentSavings = a.value; understood = true;
        } else if (SAVE_FLOW_RE.test(c)) {
          if (a.value <= 2e5) { profilePatch.monthlySaving = a.value; note(`Read your saving of ${fmtINR(a.value)} as per month.`); understood = true; }
          else note(`Not sure whether ${fmtINR(a.value)} is a monthly amount or your total savings - please check below.`);
        }
      }
    }

    // life events
    if (types.length) {
      const aResolved = extractAge(c, base, refs, amts);
      const retireRef = types.some(t => t === 'travel' || t === 'sabbatical') && AT_RETIRE_RE.test(c) && !aResolved;
      const madeNow = [];
      for (const type of types) {
        const ev = { type };
        if (type === 'travel' && /\b(?:roam\w*|world tour|see the world|explore the world|backpack\w*)\b/.test(c)) ev.label = 'Roam the world';
        if (type === 'travel' && /\bhoneymoon\b/.test(c)) ev.label = 'Honeymoon';
        if (aResolved) {
          if (aResolved.age <= base && !aResolved.rel) { note(`Ignored age ${aResolved.age} for "${EVENT_CATALOG[type].label}" because you are already ${base}.`); }
          else ev.age = aResolved.age;
        } else if (retireRef || (type === 'travel' && isRetire && onlyTravelish)) {
          atRetireEvents.push(ev);
        }

        // money
        const money = {};
        const win = a => c.slice(Math.max(0, a.start - 14), a.end + 14);
        for (const a of amts) {
          const f = freq(c, a);
          const emi = /\b(?:emi|installments?|kist)\b/.test(win(a));
          const down = /\b(?:down ?payment|advance)\b/.test(win(a));
          if (f === 'm' || emi) { if (money.monthlyDelta == null) money.monthlyDelta = a.value; }
          else if (f === 'y') { if (money.monthlyDelta == null && type !== 'wedding') { money.monthlyDelta = Math.round(a.value / 12); money.yearlyGiven = a.value; } }
          else if (type === 'home' && !down) { if (money.price == null && money.oneTime == null) money.price = a.value; }
          else if ((type === 'parents' || type === 'lifestyle') && !down) { if (money.monthlyDelta == null) { money.monthlyDelta = a.value; money.assumedMonthly = true; } }
          else if (money.oneTime == null) money.oneTime = a.value;
        }
        const forYears = /\bfor\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?|saal)\b/.exec(c);
        const untilM = /\b(?:till|until|upto|up to)\s*(\d{2,3})\b/.exec(c);
        let years = forYears ? parseFloat(forYears[1]) : null;
        const evAge = ev.age ?? null;
        if (years == null && untilM && evAge != null && parseInt(untilM[1], 10) > evAge) years = parseInt(untilM[1], 10) - evAge;
        const defaults = EVENT_CATALOG[type].defaults;
        if (money.price != null) {
          ev.oneTime = Math.round(money.price * 0.2 / 1000) * 1000;
          note(`Treated ${fmtINR(money.price)} as the home price: assumed a 20% down payment (${fmtINR(ev.oneTime)}). The EMI stays at a typical amount - edit it on the card.`);
        }
        if (money.oneTime != null) ev.oneTime = money.oneTime;
        if (money.monthlyDelta != null) {
          if (money.assumedMonthly) note(`Read ${fmtINR(money.monthlyDelta)} for ${EVENT_CATALOG[type].label.toLowerCase()} as per month.`);
          if (RECURRING.has(type) || years != null) {
            if (years == null && !RECURRING.has(type)) {
              note(`We couldn't tell how long ${fmtINR(money.monthlyDelta)}/month lasts for "${EVENT_CATALOG[type].label}".`);
            } else {
              ev.monthlyDelta = money.monthlyDelta;
              if (years != null) ev.years = years;
              if (type === 'education' || (money.yearlyGiven && !RECURRING.has(type))) ev.oneTime = money.oneTime ?? 0;
            }
          } else {
            note(`We couldn't tell how long ${fmtINR(money.monthlyDelta)}/month lasts for "${EVENT_CATALOG[type].label}".`);
          }
        } else if (years != null && RECURRING.has(type) && defaults.monthlyDelta > 0) {
          ev.years = years;
        }
        if (type === 'sabbatical' || type === 'business') {
          const mo = /\b(\d+(?:\.\d+)?)\s*(?:months?|mahine|mahina)\b/.exec(c);
          if (forYears) ev.pauseSavingsYears = parseFloat(forYears[1]);
          else if (mo) ev.pauseSavingsYears = Math.max(1, Math.ceil(parseFloat(mo[1]) / 12));
        }
        if (type === 'travel' && years != null && money.monthlyDelta == null) {
          note(`Travel for ${years} years: add a monthly travel budget to that card so it counts.`);
        }
        if (ev.oneTime == null && ev.monthlyDelta == null) usedDefaultBudgets = true;

        const key = `${type}@${ev.age ?? ''}`;
        if (seen.has(key) && ev.age != null) continue;
        seen.add(key);
        events.push(ev); madeNow.push(ev);
        if (ev.age != null && refs[type] == null) refs[type] = ev.age;
      }
      understood = true;
      // "get married and have a kid at 33": earlier age-less events in the same comma chunk share the age
      if (pendingChunk !== cl.chunk) { pendingNoAge.length = 0; pendingChunk = cl.chunk; }
      const withAge = madeNow.find(e => e.age != null && !aResolved?.rel);
      if (withAge && pendingNoAge.length) {
        for (const p of pendingNoAge) { p.age = withAge.age; note(`Put "${EVENT_CATALOG[p.type].label}" at ${withAge.age} too since you listed them together - change it if needed.`); }
        pendingNoAge.length = 0;
      }
      for (const e of madeNow) if (e.age == null && !atRetireEvents.includes(e)) pendingNoAge.push(e);
    }

    if (!understood && /\d/.test(c) && c.length > 3) note(`Couldn't place: "${c.length > 48 ? c.slice(0, 45) + '...' : c}"`);
  }

  // 3. retirement / expense bits that need the whole picture
  const retireAgeFinal = retireFromClause;
  if (retireAgeFinal != null) {
    const meta = PROFILE_META.retireAge;
    if (retireAgeFinal <= base) note(`Retiring at ${retireAgeFinal} is not after your age (${base}), so we ignored it.`);
    else if (retireAgeFinal < meta.min || retireAgeFinal > meta.max) note(`Retirement age ${retireAgeFinal} is outside 25-80, so we ignored it.`);
    else profilePatch.retireAge = retireAgeFinal;
  } else if (sawRetireWord) {
    note("You mentioned retiring but not when - say something like \"retire at 48\" or \"stop working in 15 years\".");
  }
  if (lifeExp != null) {
    if (lifeExp > (profilePatch.retireAge ?? prof.retireAge)) profilePatch.lifeExpectancy = lifeExp;
  }
  for (const ev of atRetireEvents) {
    if (profilePatch.retireAge != null) ev.age = profilePatch.retireAge;
    else note(`When does "${EVENT_CATALOG[ev.type].label}" start? Say it after "retire at ..." or give an age.`);
  }
  const money = (key, v) => {
    const mt = PROFILE_META[key];
    const cl = clampN(v, mt.min, mt.max);
    if (cl !== v) note(`${mt.label}: adjusted ${fmtINR(v)} to ${fmtINR(cl)} (allowed range).`);
    profilePatch[key] = cl;
  };
  if (expense != null) money('monthlyExpense', expense);
  for (const k of ['currentSavings', 'monthlySaving', 'retirementIncomeMonthly']) if (profilePatch[k] != null) { const v = profilePatch[k]; delete profilePatch[k]; money(k, v); }
  if (retireRatioAmt != null) {
    const baseExp = profilePatch.monthlyExpense ?? prof.monthlyExpense;
    const r = Math.round(clampN(retireRatioAmt / baseExp, 0.4, 2) * 20) / 20;
    profilePatch.retirementExpenseRatio = r;
    note(`Retirement spending of ${fmtINR(retireRatioAmt)} a month = ${r}x your spending today.`);
  }

  // drop events that fall after the plan end or before today
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.age != null && e.age > (profilePatch.lifeExpectancy ?? prof.lifeExpectancy)) { note(`Dropped "${EVENT_CATALOG[e.type].label}" at ${e.age}: after the plan ends.`); events.splice(i, 1); }
  }
  if (events.length && usedDefaultBudgets) note("Amounts you didn't mention use typical Indian budgets. Tap an event later to edit them.");
  if (!Object.keys(profilePatch).length && !events.length && !Object.keys(assumptionsPatch).length && !notes.length) {
    note('We could not pick out any ages, amounts or life events yet. Try: "I\'m 30, I spend 50k a month, I want to retire at 50."');
  }
  return result;
}

/* ------------------------------------------------------------------ samples */

export const SAMPLE_STORIES = [
  { title: 'Family first',
    text: "I'm 29, I spend about 55k a month and have 8 lakh saved. I want to get married at 31, have a kid at 33, buy a flat at 35 and stop working at 48. My parents will need care from 58." },
  { title: 'Live fully, retire early, roam the world',
    text: "I'm 27, I spend about 45k a month and have 6 lakh saved. I invest 30k a month. I want to live fully, so I'll take a career break for a year at 32, retire at 42 and roam the world after that. Plan till 90." },
  { title: 'Hinglish',
    text: 'Main 26 saal ka hoon. Mera kharcha 40k mahina hai aur 3 lakh ki bachat hai. Shaadi 29 ki umar mein, ghar 33 tak khareedna hai, 5 saal baad bachcha. Main 50 pe retire hona chahta hoon.' },
  { title: 'Mid-career, kid and parents',
    text: "I'm 38. I spend 90,000 a month and have 45 lakh saved. I save 60k a month. My kid's college in 12 years will cost 40 lakh. I want to retire at 55 and my parents need care from 60 for 15 years." },
];

/* ------------------------------------------------------------------ apply to the store */

/** Writes a parse result into the store. Old 'voice' events are replaced, not duplicated. Returns the added events. */
export function mergeIntoPlan(parsed, store) {
  if (parsed.profilePatch && Object.keys(parsed.profilePatch).length) store.setProfile(parsed.profilePatch);
  if (parsed.assumptionsPatch && Object.keys(parsed.assumptionsPatch).length) store.setAssumptions(parsed.assumptionsPatch);
  for (const e of store.getState().events.filter(e => e.source === 'voice')) store.removeEvent(e.id);
  return parsed.events && parsed.events.length ? store.addEvents(parsed.events, 'voice') : [];
}
