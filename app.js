const story = document.querySelector('#life-story');
const form = document.querySelector('#story-form');
const status = document.querySelector('#story-status');
const help = document.querySelector('#story-help');
const wordCount = document.querySelector('#word-count');
const micButton = document.querySelector('#mic-button');
const voiceOverlay = document.querySelector('#voice-overlay');
const voiceOverlayStatus = document.querySelector('#voice-overlay-status');
const voiceOverlayCopy = document.querySelector('#voice-overlay-copy');
const voiceOverlayTranscript = document.querySelector('#voice-overlay-transcript');
const voiceOverlayStop = document.querySelector('#voice-overlay-stop');
const voParticles = document.querySelector('#vo-particles');
const voEqualizer = document.querySelector('#vo-equalizer');
const voTimer = document.querySelector('#vo-timer');
const voSteps = document.querySelector('#vo-steps');
const voStepItems = Array.from(document.querySelectorAll('#vo-steps .vo-step'));
const lifeMap = document.querySelector('#life-map');
const lifeMapSummary = document.querySelector('#life-map-summary');
const profileSnapshot = document.querySelector('#profile-snapshot');
const viewBubblesBtn = document.querySelector('#view-bubbles-btn');
const viewListBtn = document.querySelector('#view-list-btn');
const bubbleStage = document.querySelector('#bubble-stage');
const bubbleViewport = document.querySelector('#bubble-viewport');
const bubbleCanvas = document.querySelector('#bubble-canvas');
const bubbleLinks = document.querySelector('#bubble-links');
const bubbleNodes = document.querySelector('#bubble-nodes');
const bubbleTotal = document.querySelector('#bubble-total');
const bubbleEmpty = document.querySelector('#bubble-empty');
const bubbleEditor = document.querySelector('#bubble-editor');
const timeline = document.querySelector('#event-timeline');
const transcriptView = document.querySelector('#story-transcript');
const exportButton = document.querySelector('#export-events');
const addEventButton = document.querySelector('#add-event');

const profileAgeInput = document.querySelector('#profile-age');
const profileRetireAgeInput = document.querySelector('#profile-retire-age');
const profileIncomeInput = document.querySelector('#profile-income');
const profileSavingsInput = document.querySelector('#profile-savings');
const profileExpensesInput = document.querySelector('#profile-expenses');
const profileSavingTypesInput = document.querySelector('#profile-saving-types');
const profilePlaceInput = document.querySelector('#profile-place');
const profileCurrencyInput = document.querySelector('#profile-currency');
const profileEmergencyInput = document.querySelector('#profile-emergency');
const profileHealthCoverInput = document.querySelector('#profile-health-cover');
const profileLifeCoverInput = document.querySelector('#profile-life-cover');
const styleButtons = Array.from(document.querySelectorAll('[data-style]'));
const riskButtons = Array.from(document.querySelectorAll('[data-risk]'));

const approveGenerateBtn = document.querySelector('#approve-generate-btn');
const approveHint = document.querySelector('#approve-hint');
const reportStatus = document.querySelector('#report-status');
const retirementReport = document.querySelector('#retirement-report');
const reportEditTimelineBtn = document.querySelector('#report-edit-timeline-btn');
const reportUpdateProtectionBtn = document.querySelector('#report-update-protection-btn');
const reportDownloadPdfBtn = document.querySelector('#report-download-pdf-btn');
const reportExportBtn = document.querySelector('#report-export-btn');
const pdfStatus = document.querySelector('#pdf-status');

const nudgeModal = document.querySelector('#nudge-modal');
const nudgeForm = document.querySelector('#nudge-form');
const nudgeFields = document.querySelector('#nudge-fields');
const nudgeStatus = document.querySelector('#nudge-status');
const nudgeCloseBtn = document.querySelector('#nudge-close-btn');
const nudgeTitle = document.querySelector('#nudge-title');
const nudgeCopy = document.querySelector('#nudge-copy');

let recorder;
let recordingStream;
let recordingTimer;
let requestController;
let captureGeneration = 0;
let currentEvents = [];
let currentProfile = {};
let currentSummary = '';
let lastReportPayload = null;
let selectedEventId = null;
let currentView = 'bubbles';
let nextEventId = 1;
let audioContext;
let analyser;
let frequencyData;
let visualizerRaf;
let elapsedTimer;
let elapsedSeconds = 0;
let simPhase = 0;

const EQ_BARS = 18;
const eqBars = [];
if (voEqualizer) {
  for (let i = 0; i < EQ_BARS; i += 1) {
    const bar = document.createElement('span');
    bar.className = 'vo-eq-bar';
    voEqualizer.append(bar);
    eqBars.push(bar);
  }
}

if (voParticles) {
  for (let i = 0; i < 22; i += 1) {
    const ember = document.createElement('span');
    ember.className = 'vo-ember';
    const size = (Math.random() * 4.5 + 2).toFixed(1);
    ember.style.width = `${size}px`;
    ember.style.height = `${size}px`;
    ember.style.left = `${(Math.random() * 96 + 2).toFixed(1)}%`;
    ember.style.setProperty('--dur', `${(Math.random() * 4.5 + 4.5).toFixed(2)}s`);
    ember.style.setProperty('--delay', `${(-Math.random() * 6).toFixed(2)}s`);
    ember.style.setProperty('--drift', `${((Math.random() - 0.5) * 90).toFixed(0)}px`);
    voParticles.append(ember);
  }
}

const formatTime = (sec) => {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
};

const alignCompassOrigin = () => {
  if (window.innerWidth < 768) {
    document.documentElement.style.setProperty('--origin-x', '50%');
    document.documentElement.style.setProperty('--origin-y', '44%');
    return;
  }
  const rect = micButton.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight) {
    document.documentElement.style.setProperty('--origin-x', `${rect.left + rect.width / 2}px`);
    document.documentElement.style.setProperty('--origin-y', `${rect.top + rect.height / 2}px`);
  } else {
    document.documentElement.style.setProperty('--origin-x', '50%');
    document.documentElement.style.setProperty('--origin-y', '46%');
  }
};

window.addEventListener('resize', () => {
  if (voiceOverlay.open) alignCompassOrigin();
});

const stopVisualizer = () => {
  if (visualizerRaf) {
    cancelAnimationFrame(visualizerRaf);
    visualizerRaf = undefined;
  }
  eqBars.forEach((bar) => { bar.style.height = '6px'; });
  document.documentElement.style.setProperty('--voice-level', '0.25');
};

const stopElapsedTimer = () => {
  clearInterval(elapsedTimer);
  elapsedTimer = undefined;
};

const startElapsedTimer = () => {
  stopElapsedTimer();
  elapsedSeconds = 0;
  if (voTimer) voTimer.textContent = '00:00';
  elapsedTimer = setInterval(() => {
    elapsedSeconds += 1;
    if (voTimer) voTimer.textContent = formatTime(elapsedSeconds);
  }, 1000);
};

const disconnectAudioAnalyser = () => {
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = undefined;
  }
  analyser = undefined;
  frequencyData = undefined;
};

const connectAudioAnalyser = (stream) => {
  disconnectAudioAnalyser();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    audioContext = new AudioCtx();
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 128;
    source.connect(analyser);
    frequencyData = new Uint8Array(analyser.frequencyBinCount);
  } catch {
    disconnectAudioAnalyser();
  }
};

const tickVisualizer = () => {
  if (!voiceOverlay.open) {
    stopVisualizer();
    return;
  }

  const state = voiceOverlay.dataset.state;
  if (state === 'error') {
    stopVisualizer();
    return;
  }

  let level = 0.2;
  if (analyser && frequencyData && state === 'recording') {
    analyser.getByteFrequencyData(frequencyData);
    let sum = 0;
    for (let i = 0; i < frequencyData.length; i += 1) sum += frequencyData[i];
    level = Math.min(1, Math.max(0.08, (sum / frequencyData.length / 95) * 1.15));
  } else {
    simPhase += state === 'processing' || state === 'transcribing' || state === 'analyzing' ? 0.055 : 0.04;
    const envelope = Math.max(0.16, Math.sin(simPhase * 0.45) * 0.4 + 0.5);
    const wave = Math.abs(Math.sin(simPhase * 1.3));
    level = Math.min(0.65, 0.14 + envelope * wave * 0.45);
  }

  document.documentElement.style.setProperty('--voice-level', level.toFixed(3));

  const now = performance.now() * 0.008;
  for (let i = 0; i < eqBars.length; i += 1) {
    const centerWeight = 1 - Math.abs(i - (eqBars.length - 1) / 2) / ((eqBars.length - 1) / 2);
    const wave = Math.sin(now + i * 0.65) * 0.5 + 0.5;
    const height = 5 + (0.25 + centerWeight * 0.75) * (wave * 0.55 + level * 0.85) * 24;
    eqBars[i].style.height = `${Math.min(28, Math.max(4, height)).toFixed(1)}px`;
  }

  visualizerRaf = requestAnimationFrame(tickVisualizer);
};

const startVisualizer = () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!visualizerRaf) visualizerRaf = requestAnimationFrame(tickVisualizer);
};

const updateCount = () => {
  const words = story.value.trim().match(/\S+/g) || [];
  wordCount.textContent = `${words.length} ${words.length === 1 ? 'word' : 'words'}`;
  if (story.getAttribute('aria-invalid') === 'true' && story.value.trim().length >= 20) {
    story.removeAttribute('aria-invalid');
    help.textContent = 'A few sentences is a lovely place to begin.';
    status.textContent = '';
    status.removeAttribute('data-state');
  }
};

const STEP_ORDER = ['record', 'transcribe', 'analyze', 'next'];

const setVoicePipelineStep = (activeStep, { isError = false, visible = true } = {}) => {
  if (!voSteps) return;
  voSteps.hidden = !visible;
  const activeIndex = STEP_ORDER.indexOf(activeStep);
  voStepItems.forEach((item) => {
    const idx = STEP_ORDER.indexOf(item.dataset.step);
    item.classList.remove('is-active', 'is-done', 'is-error');
    if (activeIndex === -1) return;
    if (idx < activeIndex) {
      item.classList.add('is-done');
    } else if (idx === activeIndex) {
      item.classList.add(isError ? 'is-error' : 'is-active');
    }
  });
};

const openVoiceOverlay = () => {
  alignCompassOrigin();
  if (!voiceOverlay.open) {
    voiceOverlay.classList.remove('is-active');
    if (voTimer) voTimer.textContent = '00:00';
    voiceOverlayTranscript.textContent = '';
    voiceOverlayTranscript.hidden = true;
    voiceOverlay.showModal();
    requestAnimationFrame(() => voiceOverlay.classList.add('is-active'));
  } else {
    voiceOverlay.classList.add('is-active');
  }
  startVisualizer();
};

const setOverlay = (state, title, detail, action = 'Close') => {
  voiceOverlay.dataset.state = state;
  voiceOverlayStatus.textContent = title;
  voiceOverlayCopy.textContent = detail;
  voiceOverlayStop.disabled = false;
  voiceOverlayStop.textContent = action;
  if (state === 'error') {
    stopElapsedTimer();
    stopVisualizer();
  } else {
    startVisualizer();
  }
};

const stopStream = () => {
  clearTimeout(recordingTimer);
  stopElapsedTimer();
  disconnectAudioAnalyser();
  recordingStream?.getTracks().forEach((track) => track.stop());
  recordingStream = undefined;
  story.classList.remove('textarea-listening');
  micButton.setAttribute('aria-pressed', 'false');
  micButton.setAttribute('aria-label', 'Start audio recording');
};

story.addEventListener('input', updateCount);
story.addEventListener('blur', () => {
  if (story.value.trim() && story.value.trim().length < 20) {
    story.setAttribute('aria-invalid', 'true');
    help.textContent = 'Add a little more so we have enough to start with.';
  }
});

document.querySelectorAll('[data-prompt]').forEach((button) => {
  button.addEventListener('click', () => {
    const addition = button.dataset.prompt;
    const separator = story.value.trim() ? '\n\n' : '';
    story.value = `${story.value.trim()}${separator}${addition} `;
    story.focus();
    story.setSelectionRange(story.value.length, story.value.length);
    updateCount();
  });
});

const EVENT_TYPES = ['home', 'family', 'health', 'career', 'education', 'travel', 'retirement', 'vehicle', 'other'];

const EVENT_ICON_PATHS = {
  home: '<path d="m3.5 10 8.5-7 8.5 7v10.5h-17V10Z"/><path d="M9 20.5v-7h6v7"/>',
  family: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3.5 20c.2-4 2.1-6 5.5-6s5.3 2 5.5 6m.3-5.3c3.5-.8 5.7 1 5.7 4.8"/>',
  health: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"/>',
  career: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m-13 6h18"/>',
  education: '<path d="m2 9 10-5 10 5-10 5-10-5Z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/>',
  travel: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2Z"/>',
  retirement: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/>',
  vehicle: '<path d="M5 16h14l1.5-4.5L18 7H6l-2.5 4.5L5 16Z"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>',
  other: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8m-4-4h8"/>',
};

let selectedStyle = null;
let selectedRisk = null;

const syncToggleButtons = (buttons, value, attr) => {
  buttons.forEach((btn) => {
    const active = btn.dataset[attr] === value;
    btn.setAttribute('aria-pressed', String(active));
  });
};

styleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedStyle = selectedStyle === btn.dataset.style ? null : btn.dataset.style;
    syncToggleButtons(styleButtons, selectedStyle, 'style');
  });
});

riskButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedRisk = selectedRisk === btn.dataset.risk ? null : btn.dataset.risk;
    syncToggleButtons(riskButtons, selectedRisk, 'risk');
  });
});

function readProfileInputs() {
  const clean = (el) => {
    const value = el?.value?.trim() || '';
    return value || null;
  };
  const cleanInt = (el) => {
    const raw = el?.value?.trim() || '';
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 && n < 130 ? Math.round(n) : null;
  };
  const profile = {
    current_age: cleanInt(profileAgeInput),
    target_retirement_age: cleanInt(profileRetireAgeInput),
    income: clean(profileIncomeInput),
    savings: clean(profileSavingsInput),
    expenses: clean(profileExpensesInput),
    retirement_style: selectedStyle,
    saving_types: clean(profileSavingTypesInput),
    risk_appetite: selectedRisk,
    place: clean(profilePlaceInput),
    currency: clean(profileCurrencyInput),
    emergency_fund: clean(profileEmergencyInput),
    health_cover: clean(profileHealthCoverInput),
    life_cover: clean(profileLifeCoverInput),
  };
  return Object.values(profile).some((v) => v !== null) ? profile : null;
}

function applyProfileToInputs(profile) {
  if (!profile) return;
  if (profileAgeInput && profile.current_age != null && !profileAgeInput.value) profileAgeInput.value = profile.current_age;
  if (profileRetireAgeInput && profile.target_retirement_age != null && !profileRetireAgeInput.value) profileRetireAgeInput.value = profile.target_retirement_age;
  if (profileIncomeInput && profile.income && !profileIncomeInput.value) profileIncomeInput.value = profile.income;
  if (profileSavingsInput && profile.savings && !profileSavingsInput.value) profileSavingsInput.value = profile.savings;
  if (profileExpensesInput && profile.expenses && !profileExpensesInput.value) profileExpensesInput.value = profile.expenses;
  if (profileSavingTypesInput && profile.saving_types && !profileSavingTypesInput.value) profileSavingTypesInput.value = profile.saving_types;
  if (profilePlaceInput && profile.place && !profilePlaceInput.value) profilePlaceInput.value = profile.place;
  if (profileCurrencyInput && profile.currency && !profileCurrencyInput.value) profileCurrencyInput.value = profile.currency;
  if (profileEmergencyInput && profile.emergency_fund && !profileEmergencyInput.value) profileEmergencyInput.value = profile.emergency_fund;
  if (profileHealthCoverInput && profile.health_cover && !profileHealthCoverInput.value) profileHealthCoverInput.value = profile.health_cover;
  if (profileLifeCoverInput && profile.life_cover && !profileLifeCoverInput.value) profileLifeCoverInput.value = profile.life_cover;
  if (profile.retirement_style && !selectedStyle) {
    selectedStyle = profile.retirement_style;
    syncToggleButtons(styleButtons, selectedStyle, 'style');
  }
  if (profile.risk_appetite && !selectedRisk) {
    selectedRisk = profile.risk_appetite;
    syncToggleButtons(riskButtons, selectedRisk, 'risk');
  }
}

function parseNumericCost(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  const cleaned = String(value).replace(/,/g, '').trim();
  const match = /([\d]+(?:\.\d+)?)\s*(cr|crore|crores|lakh|lakhs|lac|l|k|m|b)?/i.exec(cleaned);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return null;
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'cr' || unit === 'crore' || unit === 'crores') return num * 10_000_000;
  if (unit === 'lakh' || unit === 'lakhs' || unit === 'lac' || unit === 'l') return num * 100_000;
  if (unit === 'b') return num * 1_000_000_000;
  if (unit === 'm') return num * 1_000_000;
  if (unit === 'k') return num * 1_000;
  return num;
}

function formatCompactAmount(amount, currency) {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  const code = String(currency || '').trim().toUpperCase();
  if (code === 'INR' || code === '₹' || code === 'RS') {
    if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(amount >= 100_000_000 ? 1 : 2).replace(/\.00$/, '')} Cr`;
    if (amount >= 100_000) return `₹${(amount / 100_000).toFixed(amount >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')} L`;
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
  }
  const symbol = code === 'USD' ? '$' : code === 'EUR' ? '€' : code === 'GBP' ? '£' : (code ? `${code} ` : '');
  if (amount >= 1_000_000) return `${symbol}${(amount / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (amount >= 1_000) return `${symbol}${(amount / 1_000).toFixed(amount >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${symbol}${Math.round(amount).toLocaleString()}`;
}

function sortEventsChronologically() {
  currentEvents.sort((a, b) => {
    const aYear = Number.isFinite(a.year) ? a.year : Number.POSITIVE_INFINITY;
    const bYear = Number.isFinite(b.year) ? b.year : Number.POSITIVE_INFINITY;
    if (aYear !== bYear) return aYear - bYear;
    const aAge = Number.isFinite(a.age) ? a.age : Number.POSITIVE_INFINITY;
    const bAge = Number.isFinite(b.age) ? b.age : Number.POSITIVE_INFINITY;
    if (aAge !== bAge) return aAge - bAge;
    return a._order - b._order;
  });
}

function renderProfileSnapshot() {
  if (!profileSnapshot) return;
  profileSnapshot.replaceChildren();
  const p = currentProfile || {};
  const entries = [];
  if (p.current_age != null && p.target_retirement_age != null) {
    const years = p.target_retirement_age - p.current_age;
    entries.push({ label: 'Age', value: `${p.current_age} → ${p.target_retirement_age}${years > 0 ? ` (${years} yrs)` : ''}` });
  } else if (p.current_age != null) {
    entries.push({ label: 'Age', value: String(p.current_age) });
  } else if (p.target_retirement_age != null) {
    entries.push({ label: 'Retire at', value: String(p.target_retirement_age) });
  }
  if (p.place || p.currency) {
    entries.push({ label: 'Place', value: [p.place, p.currency].filter(Boolean).join(' · ') });
  }
  if (p.income) entries.push({ label: 'Income', value: p.income });
  if (p.savings) entries.push({ label: 'Savings', value: p.savings });
  if (p.expenses) entries.push({ label: 'Expenses', value: p.expenses });
  if (p.saving_types) entries.push({ label: 'Saving types', value: p.saving_types });
  if (p.retirement_style) {
    entries.push({
      label: 'Style',
      value: p.retirement_style === 'double_down' ? 'Double down' : 'Scale back',
      modifier: 'snapshot-chip--style',
    });
  }
  if (p.risk_appetite) {
    const riskLabel = p.risk_appetite[0].toUpperCase() + p.risk_appetite.slice(1);
    entries.push({ label: 'Risk', value: riskLabel, modifier: 'snapshot-chip--risk' });
  }

  profileSnapshot.hidden = entries.length === 0;
  entries.forEach(({ label, value, modifier }) => {
    const chip = document.createElement('span');
    chip.className = `snapshot-chip${modifier ? ` ${modifier}` : ''}`;
    const cap = document.createElement('span');
    cap.className = 'snapshot-chip__label';
    cap.textContent = label;
    const val = document.createElement('strong');
    val.textContent = value;
    chip.append(cap, val);
    profileSnapshot.append(chip);
  });
}

function getBubblePositions(events) {
  const count = events.length;
  const viewportWidth = bubbleViewport?.clientWidth || 920;
  const canvasHeight = 368;
  if (!count) return { width: viewportWidth, height: canvasHeight, positions: [] };

  const amounts = events
    .map((e) => (Number.isFinite(e.expense_amount) && e.expense_amount > 0 ? Math.log10(e.expense_amount) : null))
    .filter((v) => v !== null);
  const minLog = amounts.length ? Math.min(...amounts) : 0;
  const maxLog = amounts.length ? Math.max(...amounts) : 0;
  const spanLog = maxLog - minLog;

  const padX = 118;
  const minStep = 216;
  const stepX = count === 1
    ? 0
    : Math.max(minStep, Math.min(276, (viewportWidth - padX * 2) / (count - 1)));
  const contentWidth = count === 1 ? viewportWidth : padX * 2 + stepX * (count - 1);
  const width = Math.max(viewportWidth, contentWidth);
  const startX = count === 1 ? width / 2 : (width - stepX * (count - 1)) / 2;

  const wavePattern = [0.34, 0.67, 0.28, 0.64, 0.37, 0.68];
  const positions = events.map((event, index) => {
    let size = 148;
    if (Number.isFinite(event.expense_amount) && event.expense_amount > 0 && spanLog > 0.15) {
      const ratio = (Math.log10(event.expense_amount) - minLog) / spanLog;
      size = Math.round(132 + ratio * 48);
    }
    if (event.event_type === 'retirement') {
      size = Math.min(188, size + 10);
    }
    const yRatio = count === 1 ? 0.5 : count === 2 ? (index === 0 ? 0.39 : 0.63) : wavePattern[index % wavePattern.length];
    return {
      x: startX + index * stepX,
      y: Math.round(canvasHeight * yRatio),
      size,
      radius: size / 2,
    };
  });

  return { width, height: canvasHeight, positions };
}

function updateBubbleTotals() {
  if (!bubbleTotal) return;
  let milestoneSum = 0;
  let retirementSum = 0;
  let pricedCount = 0;
  currentEvents.forEach((event) => {
    if (Number.isFinite(event.expense_amount) && event.expense_amount > 0) {
      pricedCount += 1;
      if (event.event_type === 'retirement') retirementSum += event.expense_amount;
      else milestoneSum += event.expense_amount;
    }
  });
  if (!pricedCount) {
    bubbleTotal.hidden = true;
    return;
  }
  const currency = currentProfile?.currency || '';
  const parts = [];
  if (milestoneSum > 0) parts.push(`Milestones: ${formatCompactAmount(milestoneSum, currency)}`);
  if (retirementSum > 0) parts.push(`Retirement target: ${formatCompactAmount(retirementSum, currency)}`);
  if (milestoneSum > 0 && retirementSum > 0) {
    parts.push(`Total: ${formatCompactAmount(milestoneSum + retirementSum, currency)}`);
  }
  bubbleTotal.textContent = parts.join(' · ');
  bubbleTotal.hidden = parts.length === 0;
}

function renderBubbleLinks(positions, width, height) {
  if (!bubbleLinks) return;
  bubbleLinks.setAttribute('viewBox', `0 0 ${width} ${height}`);
  bubbleLinks.setAttribute('width', String(width));
  bubbleLinks.setAttribute('height', String(height));
  bubbleLinks.replaceChildren();

  const svgNs = 'http://www.w3.org/2000/svg';
  const selectedIndex = currentEvents.findIndex((e) => e._id === selectedEventId);

  for (let i = 0; i < positions.length - 1; i += 1) {
    const a = positions[i];
    const b = positions[i + 1];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const sx = a.x + Math.cos(angle) * a.radius;
    const sy = a.y + Math.sin(angle) * a.radius;
    const ex = b.x - Math.cos(angle) * b.radius;
    const ey = b.y - Math.sin(angle) * b.radius;
    const dx = (ex - sx) * 0.46;

    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute(
      'd',
      `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${(sx + dx).toFixed(1)} ${sy.toFixed(1)}, ${(ex - dx).toFixed(1)} ${ey.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    );
    if (selectedIndex === i || selectedIndex === i + 1) {
      path.classList.add('is-active');
    }
    bubbleLinks.append(path);
  }
}

function renderBubbleTimeline({ rebuildEditor = true } = {}) {
  if (!bubbleCanvas || !bubbleNodes) return;
  bubbleNodes.replaceChildren();
  updateBubbleTotals();

  const isEmpty = currentEvents.length === 0;
  if (bubbleViewport) bubbleViewport.hidden = isEmpty;
  if (bubbleEmpty) bubbleEmpty.hidden = !isEmpty;

  if (isEmpty) {
    if (bubbleLinks) bubbleLinks.replaceChildren();
    if (rebuildEditor) renderBubbleEditor();
    return;
  }

  const { width, height, positions } = getBubblePositions(currentEvents);
  bubbleCanvas.style.width = `${width}px`;
  bubbleCanvas.style.height = `${height}px`;
  renderBubbleLinks(positions, width, height);

  currentEvents.forEach((event, index) => {
    const pos = positions[index];
    const li = document.createElement('li');
    li.className = 'bubble-item';
    li.style.left = `${pos.x}px`;
    li.style.top = `${pos.y}px`;

    const button = document.createElement('button');
    button.type = 'button';
    const isRetirement = event.event_type === 'retirement';
    const isSelected = event._id === selectedEventId;
    button.className = `bubble-node${isRetirement ? ' bubble-node--retirement' : ''}${isSelected ? ' is-selected' : ''}`;
    button.style.setProperty('--bubble-size', `${pos.size}px`);
    button.setAttribute('aria-pressed', String(isSelected));
    button.setAttribute('aria-label', `${event.event || 'Untitled event'}${event.year ? ` in ${event.year}` : ''}${event.estimated_expense ? `, ${event.estimated_expense}` : ''}. Click to edit.`);

    const yearMeta = [];
    if (Number.isFinite(event.year)) yearMeta.push(String(event.year));
    if (Number.isFinite(event.age)) yearMeta.push(`Age ${event.age}`);
    const yearEl = document.createElement('span');
    yearEl.className = 'bubble-node__year';
    yearEl.textContent = yearMeta.join(' · ') || event.event_timeline || 'TBD';

    const iconWrap = document.createElement('span');
    iconWrap.className = 'bubble-node__icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = `<svg viewBox="0 0 24 24">${EVENT_ICON_PATHS[event.event_type] || EVENT_ICON_PATHS.other}</svg>`;

    const titleEl = document.createElement('span');
    titleEl.className = 'bubble-node__title';
    titleEl.textContent = event.event || 'Untitled event';

    const costEl = document.createElement('span');
    costEl.className = 'bubble-node__cost';
    costEl.textContent = event.estimated_expense || (Number.isFinite(event.expense_amount) && event.expense_amount > 0 ? formatCompactAmount(event.expense_amount, currentProfile?.currency) : 'Add cost');

    const basisEl = document.createElement('span');
    const basis = event.expense_basis || (event.estimated_expense ? 'estimated' : 'unknown');
    basisEl.className = `bubble-node__basis bubble-node__basis--${basis}`;
    basisEl.textContent = basis === 'stated' ? 'Stated' : basis === 'estimated' ? 'Est.' : 'Unset';

    button.append(yearEl, iconWrap, titleEl, costEl, basisEl);
    button.addEventListener('click', () => {
      selectedEventId = selectedEventId === event._id ? null : event._id;
      renderBubbleTimeline();
      renderBubbleEditor();
      if (selectedEventId && bubbleEditor && !bubbleEditor.hidden) {
        bubbleEditor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    li.append(button);
    bubbleNodes.append(li);
  });

  if (rebuildEditor) renderBubbleEditor();
}

function renderBubbleEditor() {
  if (!bubbleEditor) return;
  const event = currentEvents.find((item) => item._id === selectedEventId);
  if (!event) {
    bubbleEditor.hidden = true;
    bubbleEditor.replaceChildren();
    return;
  }

  bubbleEditor.hidden = false;
  bubbleEditor.replaceChildren();

  const head = document.createElement('div');
  head.className = 'bubble-editor__head';
  const headingWrap = document.createElement('div');
  const eyebrow = document.createElement('p');
  eyebrow.className = 'bubble-editor__eyebrow';
  eyebrow.textContent = `Editing milestone${Number.isFinite(event.year) ? ` · ${event.year}` : ''}`;
  const titleHeading = document.createElement('h3');
  titleHeading.textContent = event.event || 'New life event';
  headingWrap.append(eyebrow, titleHeading);

  const actions = document.createElement('div');
  actions.className = 'bubble-editor__actions';
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'bubble-editor__delete';
  deleteBtn.textContent = 'Delete event';
  deleteBtn.addEventListener('click', () => {
    currentEvents = currentEvents.filter((item) => item._id !== event._id);
    selectedEventId = currentEvents[0]?._id || null;
    renderAllTimelineViews();
  });
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'bubble-editor__close';
  closeBtn.textContent = 'Done';
  closeBtn.addEventListener('click', () => {
    selectedEventId = null;
    renderBubbleTimeline();
  });
  actions.append(deleteBtn, closeBtn);
  head.append(headingWrap, actions);

  const grid = document.createElement('div');
  grid.className = 'bubble-editor__grid';

  const makeField = (labelText, control, extraClass = '') => {
    const label = document.createElement('label');
    label.className = `event-field${extraClass ? ` ${extraClass}` : ''}`;
    const span = document.createElement('span');
    span.textContent = labelText;
    label.append(span, control);
    grid.append(label);
  };

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.value = event.event || '';
  titleInput.placeholder = 'e.g. Marriage, Buy a car, First child';
  titleInput.addEventListener('input', () => {
    event.event = titleInput.value;
    titleHeading.textContent = event.event || 'New life event';
    updateBubbleNodeText(event);
    renderEvents();
  });
  makeField('Event name', titleInput, 'event-field--wide');

  const typeSelect = document.createElement('select');
  EVENT_TYPES.forEach((value) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = value[0].toUpperCase() + value.slice(1);
    opt.selected = (event.event_type || 'other') === value;
    typeSelect.append(opt);
  });
  typeSelect.addEventListener('change', () => {
    event.event_type = typeSelect.value;
    renderAllTimelineViews();
  });
  makeField('Event type', typeSelect);

  const yearInput = document.createElement('input');
  yearInput.type = 'number';
  yearInput.min = '1950';
  yearInput.max = '2150';
  yearInput.value = Number.isFinite(event.year) ? String(event.year) : '';
  yearInput.placeholder = 'e.g. 2029';
  yearInput.addEventListener('change', () => {
    const parsed = yearInput.value.trim() === '' ? null : Math.round(Number(yearInput.value));
    event.year = Number.isFinite(parsed) ? parsed : null;
    if (event.year && Number.isFinite(currentProfile?.current_age)) {
      const currentYear = new Date().getFullYear();
      event.age = currentProfile.current_age + (event.year - currentYear);
    }
    sortEventsChronologically();
    renderAllTimelineViews();
  });
  makeField('Year', yearInput);

  const ageInput = document.createElement('input');
  ageInput.type = 'number';
  ageInput.min = '0';
  ageInput.max = '125';
  ageInput.value = Number.isFinite(event.age) ? String(event.age) : '';
  ageInput.placeholder = 'e.g. 34';
  ageInput.addEventListener('input', () => {
    const parsed = ageInput.value.trim() === '' ? null : Math.round(Number(ageInput.value));
    event.age = Number.isFinite(parsed) ? parsed : null;
    updateBubbleNodeText(event);
  });
  makeField('Your age', ageInput);

  const timelineInput = document.createElement('input');
  timelineInput.type = 'text';
  timelineInput.value = event.event_timeline || '';
  timelineInput.placeholder = 'e.g. In 3 years';
  timelineInput.addEventListener('input', () => {
    event.event_timeline = timelineInput.value;
    updateBubbleNodeText(event);
    renderEvents();
  });
  makeField('Timing note', timelineInput);

  const costInput = document.createElement('input');
  costInput.type = 'text';
  costInput.value = event.estimated_expense || '';
  costInput.placeholder = 'e.g. ₹15L or $40,000';
  costInput.addEventListener('input', () => {
    event.estimated_expense = costInput.value;
    const numeric = parseNumericCost(costInput.value);
    event.expense_amount = numeric;
    event.expense_basis = costInput.value.trim() ? 'stated' : 'unknown';
    updateBubbleNodeText(event);
    updateBubbleTotals();
    renderEvents();
  });
  costInput.addEventListener('blur', () => {
    renderBubbleTimeline({ rebuildEditor: false });
  });
  makeField('Estimated cost', costInput);

  const basisSelect = document.createElement('select');
  [
    ['stated', 'Stated by you'],
    ['estimated', 'AI ballpark estimate'],
    ['unknown', 'Not set yet'],
  ].forEach(([val, text]) => {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = text;
    opt.selected = (event.expense_basis || 'unknown') === val;
    basisSelect.append(opt);
  });
  basisSelect.addEventListener('change', () => {
    event.expense_basis = basisSelect.value;
    updateBubbleNodeText(event);
  });
  makeField('Cost source', basisSelect);

  const amountInput = document.createElement('input');
  amountInput.type = 'number';
  amountInput.min = '0';
  amountInput.step = 'any';
  amountInput.value = Number.isFinite(event.expense_amount) ? String(event.expense_amount) : '';
  amountInput.placeholder = 'Optional number for totals';
  amountInput.addEventListener('change', () => {
    const n = amountInput.value.trim() === '' ? null : Number(amountInput.value);
    event.expense_amount = Number.isFinite(n) && n >= 0 ? n : null;
    if (event.expense_amount !== null && !event.estimated_expense) {
      event.estimated_expense = formatCompactAmount(event.expense_amount, currentProfile?.currency);
    }
    renderEvents();
    if (currentView === 'bubbles') renderBubbleTimeline({ rebuildEditor: false });
  });
  makeField('Numeric amount', amountInput);

  const notesInput = document.createElement('textarea');
  notesInput.value = event.notes || '';
  notesInput.placeholder = 'Notes or cost assumptions for this milestone…';
  notesInput.addEventListener('input', () => {
    event.notes = notesInput.value;
  });
  makeField('Notes & assumptions', notesInput, 'event-field--full');

  const hint = document.createElement('p');
  hint.className = 'bubble-editor__hint';
  hint.textContent = 'Changing the year re-sorts the bubble timeline automatically. Updating the numeric amount adjusts bubble size and totals.';

  bubbleEditor.append(head, grid, hint);
}

function updateBubbleNodeText(event) {
  const idx = currentEvents.findIndex((item) => item._id === event._id);
  if (idx === -1 || !bubbleNodes) return;
  const button = bubbleNodes.children[idx]?.querySelector('.bubble-node');
  if (!button) return;
  const yearMeta = [];
  if (Number.isFinite(event.year)) yearMeta.push(String(event.year));
  if (Number.isFinite(event.age)) yearMeta.push(`Age ${event.age}`);
  const yearEl = button.querySelector('.bubble-node__year');
  const titleEl = button.querySelector('.bubble-node__title');
  const costEl = button.querySelector('.bubble-node__cost');
  const basisEl = button.querySelector('.bubble-node__basis');
  if (yearEl) yearEl.textContent = yearMeta.join(' · ') || event.event_timeline || 'TBD';
  if (titleEl) titleEl.textContent = event.event || 'Untitled event';
  if (costEl) {
    costEl.textContent = event.estimated_expense
      || (Number.isFinite(event.expense_amount) && event.expense_amount > 0 ? formatCompactAmount(event.expense_amount, currentProfile?.currency) : 'Add cost');
  }
  if (basisEl) {
    const basis = event.expense_basis || 'unknown';
    basisEl.className = `bubble-node__basis bubble-node__basis--${basis}`;
    basisEl.textContent = basis === 'stated' ? 'Stated' : basis === 'estimated' ? 'Est.' : 'Unset';
  }
}

function setTimelineView(view) {
  currentView = view;
  const isBubbles = view === 'bubbles';
  if (bubbleStage) bubbleStage.hidden = !isBubbles;
  if (timeline) timeline.hidden = isBubbles;
  if (viewBubblesBtn) {
    viewBubblesBtn.classList.toggle('is-active', isBubbles);
    viewBubblesBtn.setAttribute('aria-pressed', String(isBubbles));
  }
  if (viewListBtn) {
    viewListBtn.classList.toggle('is-active', !isBubbles);
    viewListBtn.setAttribute('aria-pressed', String(!isBubbles));
  }
  if (isBubbles) renderBubbleTimeline();
}

viewBubblesBtn?.addEventListener('click', () => setTimelineView('bubbles'));
viewListBtn?.addEventListener('click', () => setTimelineView('list'));

window.addEventListener('resize', () => {
  if (!lifeMap.hidden && currentView === 'bubbles') renderBubbleTimeline();
});

function renderEvents() {
  timeline.replaceChildren();
  currentEvents.forEach((event, index) => {
    const item = document.createElement('li');
    item.className = 'event-item';

    const card = document.createElement('article');
    card.className = 'event-card';

    const heading = document.createElement('div');
    heading.className = 'event-card__heading';
    const title = document.createElement('span');
    title.className = 'event-card__index';
    title.textContent = `Life event ${String(index + 1).padStart(2, '0')}${Number.isFinite(event.year) ? ` · ${event.year}` : ''}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'event-card__remove';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete ${event.event || `life event ${index + 1}`}`);
    remove.addEventListener('click', () => {
      currentEvents = currentEvents.filter((entry) => entry._id !== event._id);
      if (selectedEventId === event._id) selectedEventId = currentEvents[0]?._id || null;
      renderAllTimelineViews();
    });
    heading.append(title, remove);

    const fields = document.createElement('div');
    fields.className = 'event-card__fields';
    const addField = (labelText, key, inputType = 'text') => {
      const label = document.createElement('label');
      label.className = 'event-field';
      const caption = document.createElement('span');
      caption.textContent = labelText;
      const input = document.createElement('input');
      input.type = inputType;
      input.value = event[key] ?? '';
      input.placeholder = key === 'estimated_expense' ? 'Not estimated' : 'Add details';
      input.dataset.field = key;
      input.addEventListener('input', () => {
        if (key === 'year') {
          const parsed = input.value.trim() === '' ? null : Math.round(Number(input.value));
          event.year = Number.isFinite(parsed) ? parsed : null;
        } else {
          event[key] = input.value;
          if (key === 'estimated_expense') {
            event.expense_amount = parseNumericCost(input.value);
            event.expense_basis = input.value.trim() ? 'stated' : 'unknown';
          }
        }
        if (key === 'event') remove.setAttribute('aria-label', `Delete ${input.value || `life event ${index + 1}`}`);
        updateBubbleNodeText(event);
        updateBubbleTotals();
      });
      if (key === 'year') {
        input.addEventListener('change', () => {
          sortEventsChronologically();
          renderAllTimelineViews();
        });
      }
      label.append(caption, input);
      fields.append(label);
    };

    addField('Event', 'event');
    const typeLabel = document.createElement('label');
    typeLabel.className = 'event-field';
    const typeCaption = document.createElement('span');
    typeCaption.textContent = 'Event type';
    const typeSelect = document.createElement('select');
    typeSelect.dataset.field = 'event_type';
    for (const value of EVENT_TYPES) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value[0].toUpperCase() + value.slice(1);
      option.selected = (event.event_type || 'other') === value;
      typeSelect.append(option);
    }
    typeSelect.addEventListener('change', () => {
      event.event_type = typeSelect.value;
      renderBubbleTimeline();
    });
    typeLabel.append(typeCaption, typeSelect);
    fields.append(typeLabel);
    addField('Year', 'year', 'number');
    addField('Estimated expense', 'estimated_expense');

    card.append(heading, fields);
    item.append(card);
    timeline.append(item);
  });
}

function renderAllTimelineViews() {
  renderProfileSnapshot();
  renderEvents();
  if (currentView === 'bubbles') renderBubbleTimeline();
}

function showLifeMap(result) {
  const transcript = String(result.transcript || '').trim();
  if (transcript) story.value = transcript;
  transcriptView.textContent = transcript || 'No transcript available (created from structured profile details).';

  currentProfile = result.profile && typeof result.profile === 'object' ? result.profile : {};
  applyProfileToInputs(currentProfile);

  currentSummary = String(result.summary || '').trim();
  if (lifeMapSummary) {
    lifeMapSummary.textContent = currentSummary || 'Review, edit, or delete any milestone bubble. Timing and costs are starting points.';
  }

  currentEvents = (Array.isArray(result.events) ? result.events : []).map((event) => {
    const rawYear = event.year === null || event.year === undefined || event.year === '' ? null : Math.round(Number(event.year));
    const rawAge = event.age === null || event.age === undefined || event.age === '' ? null : Math.round(Number(event.age));
    const estText = event.estimated_expense == null ? '' : String(event.estimated_expense).trim();
    const rawAmount = typeof event.expense_amount === 'number' && Number.isFinite(event.expense_amount)
      ? event.expense_amount
      : parseNumericCost(estText);
    const basis = ['stated', 'estimated', 'unknown'].includes(event.expense_basis)
      ? event.expense_basis
      : (estText ? 'estimated' : 'unknown');
    return {
      _id: `ev-${nextEventId++}`,
      _order: nextEventId,
      event: String(event.event || ''),
      event_type: EVENT_TYPES.includes(event.event_type) ? event.event_type : 'other',
      year: Number.isFinite(rawYear) ? rawYear : null,
      age: Number.isFinite(rawAge) ? rawAge : null,
      event_timeline: String(event.event_timeline || ''),
      estimated_expense: estText,
      expense_amount: rawAmount,
      expense_basis: basis,
      notes: String(event.notes || ''),
    };
  });

  sortEventsChronologically();
  selectedEventId = currentEvents[0]?._id || null;
  updateCount();
  lifeMap.hidden = false;
  setTimelineView(currentView);
  renderAllTimelineViews();
  lifeMap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  status.textContent = `Your life map is ready with ${currentEvents.length} ${currentEvents.length === 1 ? 'event' : 'events'}. Click any bubble to edit or delete it.`;
  status.removeAttribute('data-state');
}

async function readApiError(response, fallback, endpoint) {
  const payload = await response.json().catch(() => null);
  if (payload?.error) return payload.error;
  if (response.status === 404 || response.status === 405) {
    return `${endpoint} is not available on this server (HTTP ${response.status}). Open Fin Get from the running node server.js URL (npm start), not a static preview server, and restart any older server.js instance.`;
  }
  return `${fallback} (HTTP ${response.status})`;
}

async function runVoicePipeline(audioBlob, extension) {
  openVoiceOverlay();
  voiceOverlay.setAttribute('aria-busy', 'true');
  requestController = new AbortController();
  let failedStep = 'transcribe';

  try {
    // Phase 2: Send recorded audio to ElevenLabs API for speech-to-text
    setVoicePipelineStep('transcribe');
    setOverlay(
      'transcribing',
      'Transcribing with ElevenLabs',
      'Converting your recorded audio into text…',
      'Working…',
    );
    voiceOverlayStop.disabled = true;

    const audioForm = new FormData();
    audioForm.set('audio', audioBlob, `fin-get-story.${extension}`);

    const transcribeResponse = await fetch('/api/transcribe', {
      method: 'POST',
      body: audioForm,
      signal: requestController.signal,
    });
    if (!transcribeResponse.ok) {
      throw new Error(await readApiError(transcribeResponse, 'ElevenLabs could not transcribe this recording.', '/api/transcribe'));
    }
    const transcribeResult = await transcribeResponse.json().catch(() => ({}));

    const transcript = String(transcribeResult.transcript || '').trim();
    if (!transcript) {
      throw new Error('No speech was detected in that recording. Please try again.');
    }

    // Show transcript immediately before sending it to Gemma 4
    story.value = transcript;
    updateCount();
    voiceOverlayTranscript.textContent = transcript;
    voiceOverlayTranscript.hidden = false;

    // Phase 3: Send transcribed text to Gemma 4 (Sarvam AI)
    failedStep = 'analyze';
    setVoicePipelineStep('analyze');
    setOverlay(
      'analyzing',
      'Sending transcript to Gemma 4',
      'Organizing your words into editable life events…',
      'Working…',
    );
    voiceOverlayStop.disabled = true;

    const analyzeResponse = await fetch('/api/life-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: transcript, profile: readProfileInputs() }),
      signal: requestController.signal,
    });
    if (!analyzeResponse.ok) {
      throw new Error(await readApiError(analyzeResponse, 'Gemma 4 could not organize the transcript.', '/api/life-events'));
    }
    const result = await analyzeResponse.json().catch(() => ({}));

    // Phase 4: Continue to the next phase (editable life timeline)
    setVoicePipelineStep('next');
    setOverlay(
      'complete',
      'Continuing to your life map',
      'Your story is organized and ready to review.',
      'Opening…',
    );
    voiceOverlayStop.disabled = true;
    await new Promise((resolve) => setTimeout(resolve, 450));

    if (!voiceOverlay.open) return;
    voiceOverlay.close();
    showLifeMap({ ...result, transcript: result.transcript || transcript });
  } catch (error) {
    if (error.name === 'AbortError') return;
    setVoicePipelineStep(failedStep, { isError: true });
    setOverlay(
      'error',
      failedStep === 'transcribe' ? 'Transcription failed' : 'Gemma 4 analysis failed',
      error.message || 'Please try again.',
      'Close',
    );
    status.textContent = error.message || 'The voice workflow could not complete. Please try again.';
    status.dataset.state = 'error';
  } finally {
    requestController = undefined;
    voiceOverlay.removeAttribute('aria-busy');
    voiceOverlayStop.disabled = false;
  }
}

async function analyzeStory(payload, isAudio = false) {
  openVoiceOverlay();
  setVoicePipelineStep('analyze', { visible: isAudio });
  setOverlay(
    'analyzing',
    isAudio ? 'Transcribing with ElevenLabs' : 'Sending story to Gemma 4',
    isAudio
      ? 'ElevenLabs is turning your audio into text. Gemma 4 will then find the life events.'
      : 'Gemma 4 is organizing your story into editable life events.',
    'Working…',
  );
  voiceOverlayStop.disabled = true;
  voiceOverlay.setAttribute('aria-busy', 'true');
  requestController = new AbortController();

  try {
    const response = await fetch('/api/life-events', {
      method: 'POST',
      body: payload,
      headers: isAudio ? undefined : { 'Content-Type': 'application/json' },
      signal: requestController.signal,
    });
    if (!response.ok) {
      throw new Error(await readApiError(response, 'The story could not be analyzed.', '/api/life-events'));
    }
    const result = await response.json().catch(() => ({}));
    voiceOverlayTranscript.textContent = result.transcript || '';
    voiceOverlayTranscript.hidden = !result.transcript;
    voiceOverlay.close();
    showLifeMap(result);
  } catch (error) {
    if (error.name === 'AbortError') return;
    setVoicePipelineStep('analyze', { isError: true, visible: isAudio });
    setOverlay('error', 'We could not build the timeline', error.message || 'Please try again.', 'Close');
    status.textContent = error.message || 'The story could not be analyzed. Please try again.';
    status.dataset.state = 'error';
  } finally {
    requestController = undefined;
    voiceOverlay.removeAttribute('aria-busy');
    voiceOverlayStop.disabled = false;
  }
}

async function startRecording() {
  if (recorder?.state === 'recording') {
    setOverlay('stopping', 'Finishing your recording', 'Your audio will be transcribed and organized next.', 'Finishing…');
    voiceOverlayStop.disabled = true;
    recorder.stop();
    return;
  }

  if (window.location.protocol === 'file:') {
    openVoiceOverlay();
    setVoicePipelineStep('record', { isError: true });
    setOverlay('error', 'Open via local server', 'Start Fin Get with npm start and open the printed localhost URL so microphone recording and API calls work.', 'Close');
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    openVoiceOverlay();
    setVoicePipelineStep('record', { isError: true });
    setOverlay('error', 'Audio recording is not available', 'Try a supported browser (Chrome, Edge, or Safari) over localhost, or type your story instead.', 'Close');
    return;
  }

  const generation = ++captureGeneration;
  openVoiceOverlay();
  setVoicePipelineStep('record');
  setOverlay('connecting', 'Requesting microphone access', 'Allow microphone access to record your story.', 'Cancel');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (generation !== captureGeneration || !voiceOverlay.open) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    recordingStream = stream;
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate));
    const activeRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const activeChunks = [];
    recorder = activeRecorder;

    activeRecorder.addEventListener('dataavailable', (event) => {
      if (event.data.size) activeChunks.push(event.data);
    });
    activeRecorder.addEventListener('error', () => {
      if (generation !== captureGeneration) return;
      stopStream();
      recorder = undefined;
      setVoicePipelineStep('record', { isError: true });
      setOverlay('error', 'Recording interrupted', 'Your microphone stream hit an error. Please try recording again.', 'Close');
      status.textContent = 'Recording hit an error. Please try again.';
      status.dataset.state = 'error';
    });
    activeRecorder.addEventListener('start', () => {
      if (generation !== captureGeneration || !voiceOverlay.open) {
        if (activeRecorder.state === 'recording') activeRecorder.stop();
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      connectAudioAnalyser(stream);
      story.classList.add('textarea-listening');
      micButton.setAttribute('aria-pressed', 'true');
      micButton.setAttribute('aria-label', 'Stop audio recording');
      setVoicePipelineStep('record');
      setOverlay('recording', 'Listening now', 'Speak naturally. Stop whenever you are ready.', 'Stop & continue');
      startElapsedTimer();
      status.textContent = 'Recording your story…';
      status.removeAttribute('data-state');
      recordingTimer = setTimeout(() => {
        if (generation === captureGeneration && activeRecorder.state === 'recording') activeRecorder.stop();
      }, 120_000);
    });
    activeRecorder.addEventListener('stop', async () => {
      if (recorder === activeRecorder) recorder = undefined;
      stream.getTracks().forEach((track) => track.stop());
      if (generation !== captureGeneration) return;

      stopStream();
      const rawType = activeRecorder.mimeType || mimeType || 'audio/webm';
      const baseType = rawType.split(';')[0].trim() || 'audio/webm';
      const recording = new Blob(activeChunks, { type: baseType });
      if (!recording.size) {
        setVoicePipelineStep('record', { isError: true });
        setOverlay('error', 'No audio was captured', 'Try recording again, or type your story.', 'Close');
        return;
      }
      const extension = baseType.includes('mp4') ? 'm4a' : 'webm';
      await runVoicePipeline(recording, extension);
    }, { once: true });
    activeRecorder.start(500);
  } catch (error) {
    if (generation !== captureGeneration) return;
    stopStream();
    recorder = undefined;
    const permissionDenied = error.name === 'NotAllowedError' || error.name === 'SecurityError';
    setVoicePipelineStep('record', { isError: true });
    setOverlay('error', permissionDenied ? 'Microphone access was blocked' : 'Could not start recording', permissionDenied
      ? 'Allow microphone access in your browser settings, or type your story instead.'
      : 'Check your microphone and try again.', 'Close');
    status.textContent = permissionDenied ? 'Microphone access was blocked.' : 'Could not start recording.';
    status.dataset.state = 'error';
  }
}

micButton.addEventListener('click', startRecording);
voiceOverlayStop.addEventListener('click', () => {
  if (recorder?.state === 'recording') {
    setOverlay('stopping', 'Finishing your recording', 'Your audio will be transcribed and organized next.', 'Finishing…');
    voiceOverlayStop.disabled = true;
    recorder.stop();
  } else {
    voiceOverlay.close();
  }
});
voiceOverlay.addEventListener('close', () => {
  captureGeneration += 1;
  if (recorder?.state === 'recording') {
    recorder.stop();
  }
  recorder = undefined;
  stopStream();
  if (requestController) requestController.abort();
  stopVisualizer();
  voiceOverlay.classList.remove('is-active');
  voiceOverlay.removeAttribute('aria-busy');
  voiceOverlayStop.disabled = false;
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = story.value.trim();
  const profile = readProfileInputs();
  if (text.length < 20 && !profile) {
    story.setAttribute('aria-invalid', 'true');
    help.textContent = 'Add a little more about your plans, or fill in a few financial details below.';
    status.textContent = 'Share a few sentences or open the optional financial details drawer to begin.';
    status.dataset.state = 'error';
    story.focus();
    return;
  }
  story.removeAttribute('aria-invalid');
  help.textContent = 'Rough amounts are fine. Include your currency and whether each is monthly or yearly.';
  analyzeStory(JSON.stringify({ text, profile }), false);
});

addEventButton.addEventListener('click', () => {
  const lastYear = currentEvents.reduce((max, item) => (Number.isFinite(item.year) && item.year > max ? item.year : max), new Date().getFullYear());
  const nextYear = lastYear + 2;
  const age = Number.isFinite(currentProfile?.current_age)
    ? currentProfile.current_age + (nextYear - new Date().getFullYear())
    : null;
  const newEvent = {
    _id: `ev-${nextEventId++}`,
    _order: nextEventId,
    event: 'New milestone',
    event_type: 'other',
    year: nextYear,
    age,
    event_timeline: String(nextYear),
    estimated_expense: '',
    expense_amount: null,
    expense_basis: 'unknown',
    notes: '',
  };
  currentEvents.push(newEvent);
  sortEventsChronologically();
  selectedEventId = newEvent._id;
  lifeMap.hidden = false;
  renderAllTimelineViews();
  if (currentView === 'bubbles') {
    bubbleEditor?.querySelector('input')?.focus();
  } else {
    timeline.lastElementChild?.querySelector('input')?.focus();
  }
});

function serializeEvents() {
  return currentEvents.map((event) => ({
    event: event.event.trim(),
    event_type: event.event_type,
    year: Number.isFinite(event.year) ? event.year : null,
    age: Number.isFinite(event.age) ? event.age : null,
    event_timeline: event.event_timeline.trim(),
    estimated_expense: event.estimated_expense.trim() || null,
    expense_amount: Number.isFinite(event.expense_amount) ? event.expense_amount : null,
    expense_basis: event.expense_basis || 'unknown',
    notes: event.notes.trim(),
  }));
}

function getMergedProfile() {
  const fromInputs = readProfileInputs() || {};
  const merged = { ...(currentProfile || {}) };
  for (const [key, value] of Object.entries(fromInputs)) {
    if (value !== null && value !== undefined && value !== '') {
      merged[key] = value;
    }
  }
  return merged;
}

const NUDGE_META = {
  current_age: { label: 'Current age', type: 'number', placeholder: 'e.g. 30', min: 18, max: 95 },
  target_retirement_age: { label: 'Target retirement age', type: 'number', placeholder: 'e.g. 60', min: 19, max: 99 },
  income: { label: 'Income (amount & period)', type: 'text', placeholder: 'e.g. ₹1.2L / month' },
  savings: { label: 'Current savings total', type: 'text', placeholder: 'e.g. ₹15L' },
  expenses: { label: 'Usual expenses (amount & period)', type: 'text', placeholder: 'e.g. ₹50,000 / month' },
  retirement_style: {
    label: 'Retirement style',
    type: 'select',
    options: [
      ['', 'Choose style…'],
      ['scale_back', 'Scale back (simpler, lower-spend)'],
      ['double_down', 'Double down (travel, hobbies, activities)'],
    ],
  },
  risk_appetite: {
    label: 'Risk appetite',
    type: 'select',
    options: [
      ['', 'Choose risk level…'],
      ['low', 'Low (steadier savings)'],
      ['medium', 'Medium (balanced)'],
      ['high', 'High (growth & larger swings)'],
    ],
  },
  place: { label: 'Planned retirement place', type: 'text', placeholder: 'e.g. Pune, India' },
  currency: { label: 'Currency', type: 'text', placeholder: 'e.g. INR, USD, GBP' },
};

const PROTECTION_META = [
  ['emergency_fund', { label: 'Emergency fund held (optional)', type: 'text', placeholder: 'e.g. ₹3L cash' }],
  ['health_cover', { label: 'Health insurance cover (optional)', type: 'text', placeholder: 'e.g. ₹10L family floater' }],
  ['life_cover', { label: 'Term / life cover (optional)', type: 'text', placeholder: 'e.g. ₹1 Cr term cover' }],
];

let activeNudgeKeys = [];

function openNudgeModal(missingKeys, { includeProtectionOnly = false } = {}) {
  if (!nudgeModal || !nudgeFields) return;
  nudgeFields.replaceChildren();
  if (nudgeStatus) nudgeStatus.textContent = '';

  const merged = getMergedProfile();
  activeNudgeKeys = includeProtectionOnly ? [] : missingKeys;

  if (nudgeTitle) {
    nudgeTitle.textContent = includeProtectionOnly ? 'Emergency & insurance cover' : 'Just a few details needed';
  }
  if (nudgeCopy) {
    nudgeCopy.textContent = includeProtectionOnly
      ? 'Add your actual cash buffer and insurance cover so the adequacy cards measure real coverage against your targets.'
      : 'Fill in these missing values so your Best/Base/Worst scenarios, Monte Carlo simulation, and Gemma 4 report stay grounded in your real numbers.';
  }

  const addControl = (key, meta) => {
    const label = document.createElement('label');
    label.className = 'profile-field';
    const caption = document.createElement('span');
    caption.textContent = meta.label;
    let control;
    if (meta.type === 'select') {
      control = document.createElement('select');
      meta.options.forEach(([val, txt]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = txt;
        opt.selected = String(merged[key] || '') === val;
        control.append(opt);
      });
    } else {
      control = document.createElement('input');
      control.type = meta.type;
      control.placeholder = meta.placeholder || '';
      if (meta.min !== undefined) control.min = String(meta.min);
      if (meta.max !== undefined) control.max = String(meta.max);
      if (merged[key] != null) control.value = String(merged[key]);
    }
    control.dataset.nudgeKey = key;
    label.append(caption, control);
    nudgeFields.append(label);
  };

  if (!includeProtectionOnly) {
    missingKeys.forEach((key) => {
      if (NUDGE_META[key]) addControl(key, NUDGE_META[key]);
    });
    const divider = document.createElement('div');
    divider.className = 'nudge-divider';
    divider.textContent = 'Optional — for stronger adequacy checks';
    nudgeFields.append(divider);
  }

  PROTECTION_META.forEach(([key, meta]) => addControl(key, meta));

  if (!nudgeModal.open) nudgeModal.showModal();
  nudgeFields.querySelector('input, select')?.focus();
}

function setApproveBusy(busy, message = '') {
  if (approveGenerateBtn) {
    approveGenerateBtn.disabled = busy;
    approveGenerateBtn.querySelector('span').textContent = busy
      ? 'Running simulations & Gemma 4…'
      : 'Approve & generate report';
  }
  if (reportStatus) {
    reportStatus.textContent = message;
    if (!message) reportStatus.removeAttribute('data-state');
  }
}

async function generateRetirementReport() {
  const profile = getMergedProfile();
  currentProfile = profile;
  applyProfileToInputs(profile);
  renderProfileSnapshot();

  setApproveBusy(true, 'Running 1,000 Monte Carlo trials, scenarios, glide path, and sending approved timeline to Gemma 4…');
  try {
    const response = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile,
        events: serializeEvents(),
        transcript: story.value.trim(),
      }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      if (payload?.missingFields?.length) {
        setApproveBusy(false, '');
        openNudgeModal(payload.missingFields);
        return;
      }
      throw new Error(payload?.error || await readApiError(response, 'Could not generate report.', '/api/report'));
    }

    const result = await response.json();
    lastReportPayload = result;
    currentProfile = result.profile || currentProfile;
    renderProfileSnapshot();
    window.FinGetReport?.renderFullReport(result);
    if (approveHint) {
      approveHint.textContent = 'Report generated from your approved timeline. Edit any milestone above and click Approve to refresh.';
    }
    setApproveBusy(false, 'Report ready below.');
  } catch (error) {
    setApproveBusy(false, error.message || 'Could not generate the report. Please try again.');
    if (reportStatus) reportStatus.dataset.state = 'error';
  }
}

approveGenerateBtn?.addEventListener('click', () => {
  const merged = getMergedProfile();
  const missing = window.FinGetReport ? window.FinGetReport.findMissingFields(merged) : [];
  if (missing.length > 0) {
    openNudgeModal(missing);
    return;
  }
  generateRetirementReport();
});

nudgeCloseBtn?.addEventListener('click', () => nudgeModal?.close());

nudgeForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const updated = getMergedProfile();
  nudgeFields?.querySelectorAll('[data-nudge-key]').forEach((control) => {
    const key = control.dataset.nudgeKey;
    const raw = control.value.trim();
    if (!raw) return;
    if (key === 'current_age' || key === 'target_retirement_age') {
      updated[key] = Math.round(Number(raw));
    } else {
      updated[key] = raw;
    }
  });

  const missing = window.FinGetReport ? window.FinGetReport.findMissingFields(updated) : [];
  if (missing.length > 0 && activeNudgeKeys.length > 0) {
    if (nudgeStatus) {
      nudgeStatus.textContent = 'Please complete the required fields (and make sure retirement age is greater than current age).';
    }
    return;
  }

  currentProfile = updated;
  if (profileAgeInput && updated.current_age != null) profileAgeInput.value = updated.current_age;
  if (profileRetireAgeInput && updated.target_retirement_age != null) profileRetireAgeInput.value = updated.target_retirement_age;
  if (profileIncomeInput && updated.income) profileIncomeInput.value = updated.income;
  if (profileSavingsInput && updated.savings) profileSavingsInput.value = updated.savings;
  if (profileExpensesInput && updated.expenses) profileExpensesInput.value = updated.expenses;
  if (profilePlaceInput && updated.place) profilePlaceInput.value = updated.place;
  if (profileCurrencyInput && updated.currency) profileCurrencyInput.value = updated.currency;
  if (profileEmergencyInput && updated.emergency_fund) profileEmergencyInput.value = updated.emergency_fund;
  if (profileHealthCoverInput && updated.health_cover) profileHealthCoverInput.value = updated.health_cover;
  if (profileLifeCoverInput && updated.life_cover) profileLifeCoverInput.value = updated.life_cover;
  if (updated.retirement_style) {
    selectedStyle = updated.retirement_style;
    syncToggleButtons(styleButtons, selectedStyle, 'style');
  }
  if (updated.risk_appetite) {
    selectedRisk = updated.risk_appetite;
    syncToggleButtons(riskButtons, selectedRisk, 'risk');
  }

  nudgeModal?.close();
  generateRetirementReport();
});

reportEditTimelineBtn?.addEventListener('click', () => {
  lifeMap.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

reportUpdateProtectionBtn?.addEventListener('click', () => {
  openNudgeModal([], { includeProtectionOnly: true });
});

reportDownloadPdfBtn?.addEventListener('click', async () => {
  if (!lastReportPayload) return;
  const origHtml = reportDownloadPdfBtn.innerHTML;
  reportDownloadPdfBtn.disabled = true;
  reportDownloadPdfBtn.textContent = 'Preparing PDF…';
  if (pdfStatus) {
    pdfStatus.textContent = 'Rendering vector PDF with all charts and milestones…';
    pdfStatus.removeAttribute('data-state');
  }
  try {
    const response = await fetch('/api/report/pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(lastReportPayload),
    });
    if (!response.ok) {
      throw new Error(await readApiError(response, 'Could not generate PDF.', '/api/report/pdf'));
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fin-get-retirement-report.pdf';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (pdfStatus) pdfStatus.textContent = 'Downloaded fin-get-retirement-report.pdf.';
  } catch (error) {
    if (pdfStatus) {
      pdfStatus.textContent = error.message || 'Could not download PDF. Please try again.';
      pdfStatus.dataset.state = 'error';
    }
  } finally {
    reportDownloadPdfBtn.disabled = false;
    reportDownloadPdfBtn.innerHTML = origHtml;
  }
});

reportExportBtn?.addEventListener('click', () => {
  if (!lastReportPayload) return;
  const file = new Blob([JSON.stringify(lastReportPayload, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'fin-get-retirement-report.json';
  link.click();
  URL.revokeObjectURL(link.href);
});

exportButton.addEventListener('click', () => {
  const file = new Blob([JSON.stringify({ profile: currentProfile, summary: currentSummary, events: serializeEvents() }, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'fin-get-life-timeline.json';
  link.click();
  URL.revokeObjectURL(link.href);
});

updateCount();
