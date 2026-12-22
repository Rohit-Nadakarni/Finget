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
const voiceTranscriptWrap = document.querySelector('#voice-transcript-wrap');
const voiceOverlayStop = document.querySelector('#voice-overlay-stop');
const voiceOverlayPause = document.querySelector('#voice-overlay-pause');
const voiceOverlayCancel = document.querySelector('#voice-overlay-cancel');
const voiceOverlayRetry = document.querySelector('#voice-overlay-retry');
const voiceOverlayContinue = document.querySelector('#voice-overlay-continue');
const voEqualizer = document.querySelector('#vo-equalizer');
const voTimer = document.querySelector('#vo-timer');
const voSteps = document.querySelector('#vo-steps');
const voStepItems = Array.from(document.querySelectorAll('#vo-steps .vo-step'));
const lifeMap = document.querySelector('#life-map');
const heroSection = document.querySelector('.hero');
const storySection = document.querySelector('.story-section');
const storySectionIntro = document.querySelector('.story-section__intro');
const storyWorkspace = document.querySelector('.story-workspace');
const lifeMapSummary = document.querySelector('#life-map-summary');
const lifeMapHeading = document.querySelector('.life-map__heading');
const lifeMapTitle = document.querySelector('#life-map-title');
const profileSnapshot = document.querySelector('#profile-snapshot');
const profileDrawer = document.querySelector('#profile-drawer');
const confirmationPanel = document.querySelector('#confirmation-panel');
const confirmationTitle = document.querySelector('#confirm-panel-title');
const approveBar = document.querySelector('#approve-bar');
const lifeMapActions = document.querySelector('.life-map__actions');
const transcriptDetails = document.querySelector('.life-map__transcript');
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
const profilePlanEndAgeInput = document.querySelector('#profile-plan-end-age');
const profileIncomeInput = document.querySelector('#profile-income');
const profileExpensesInput = document.querySelector('#profile-expenses');
const profileInvestmentInput = document.querySelector('#profile-investment');
const profileStepUpInput = document.querySelector('#profile-step-up');
const profileSavingsInput = document.querySelector('#profile-savings');
const profileSavingTypesInput = document.querySelector('#profile-saving-types');
const profilePlaceInput = document.querySelector('#profile-place');
const profileCurrencyInput = document.querySelector('#profile-currency');
const profileEmergencyInput = document.querySelector('#profile-emergency');
const profileHealthCoverInput = document.querySelector('#profile-health-cover');
const profileLifeCoverInput = document.querySelector('#profile-life-cover');
const styleButtons = Array.from(document.querySelectorAll('[data-style]'));
const riskButtons = Array.from(document.querySelectorAll('[data-risk]'));

const loansListEl = document.querySelector('#loans-list');
const addLoanBtn = document.querySelector('#add-loan-btn');
const lockinListEl = document.querySelector('#lockin-list');
const addLockinBtn = document.querySelector('#add-lockin-btn');
const otherIncomeListEl = document.querySelector('#other-income-list');
const addOtherIncomeBtn = document.querySelector('#add-other-income-btn');
const dependentsListEl = document.querySelector('#dependents-list');
const addDependentBtn = document.querySelector('#add-dependent-btn');

const confirmationGrid = document.querySelector('#confirmation-grid');
const confirmationFollowups = document.querySelector('#confirmation-followups');
const asmBaseR = document.querySelector('#asm-base-r');
const asmBaseRp = document.querySelector('#asm-base-rp');
const asmBaseF = document.querySelector('#asm-base-f');
const asmWorstR = document.querySelector('#asm-worst-r');
const asmWorstRp = document.querySelector('#asm-worst-rp');
const asmWorstF = document.querySelector('#asm-worst-f');
const asmTax = document.querySelector('#asm-tax');

const approveGenerateBtn = document.querySelector('#approve-generate-btn');
const approveHint = document.querySelector('#approve-hint');
const reportStatus = document.querySelector('#report-status');
const retirementReport = document.querySelector('#retirement-report');
const flowBackButton = document.querySelector('#flow-back');
const draftStatus = document.querySelector('#draft-status');
const clearDraftButton = document.querySelector('#clear-draft');
const undoClearDraftButton = document.querySelector('#undo-clear-draft');
const detailsContinueButton = document.querySelector('#details-continue');
const stepIndicators = Array.from(document.querySelectorAll('[data-flow-indicator]'));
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
let pendingVoiceAudio = null;
let pendingVoiceExtension = 'webm';
let pendingTranscript = '';
let voiceRetryMode = 'record';
let currentFlowStep = 'tell';
let draftSaveTimer;
let draftRestoreMode = false;
let undoDraftSnapshot = null;

const FLOW_STEPS = ['tell', 'check', 'map', 'plan'];
const FLOW_HASHES = {
  tell: '#tell-us',
  check: '#check-details',
  map: '#your-life-map',
  plan: '#your-plan',
};

const checkFlowPanel = document.createElement('section');
checkFlowPanel.className = 'flow-panel flow-panel--check';
checkFlowPanel.id = 'flow-step-check';
checkFlowPanel.setAttribute('aria-labelledby', 'flow-check-title');
checkFlowPanel.hidden = true;
const flowCheckTitle = document.createElement('h2');
flowCheckTitle.className = 'flow-panel__title';
flowCheckTitle.id = 'flow-check-title';
flowCheckTitle.textContent = 'Check your details';
checkFlowPanel.append(flowCheckTitle);

const timelineFlowPanel = document.createElement('section');
timelineFlowPanel.className = 'flow-panel flow-panel--timeline';
timelineFlowPanel.id = 'flow-step-map';
timelineFlowPanel.hidden = true;

function prepareFlowPanels() {
  if (!lifeMap || !bubbleStage || !confirmationPanel) return;
  lifeMap.insertBefore(checkFlowPanel, lifeMapHeading);
  checkFlowPanel.append(profileSnapshot, confirmationPanel);
  if (profileDrawer) {
    profileDrawer.open = true;
    const assumptionsDrawer = document.querySelector('#assumptions-drawer');
    confirmationPanel.insertBefore(profileDrawer, assumptionsDrawer);
  }
  lifeMap.append(timelineFlowPanel);
  timelineFlowPanel.append(lifeMapHeading, bubbleStage, timeline, transcriptDetails, approveBar, reportStatus, lifeMapActions);
  if (confirmationTitle) confirmationTitle.textContent = 'Your details at a glance';
}

prepareFlowPanels();

const EQ_BARS = 9;
const eqBars = [];
if (voEqualizer) {
  for (let i = 0; i < EQ_BARS; i += 1) {
    const bar = document.createElement('span');
    bar.className = 'vo-eq-bar';
    voEqualizer.append(bar);
    eqBars.push(bar);
  }
}

const formatTime = (sec) => {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
};

const stopVisualizer = () => {
  if (visualizerRaf) {
    cancelAnimationFrame(visualizerRaf);
    visualizerRaf = undefined;
  }
  eqBars.forEach((bar) => { bar.style.height = '6px'; });
  document.documentElement.style.setProperty('--voice-level', '0.18');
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
  if (!voiceOverlay.open) {
    voiceOverlay.classList.remove('is-active');
    if (voTimer) voTimer.textContent = '00:00';
    voiceOverlayTranscript.value = '';
    voiceTranscriptWrap.hidden = true;
    voiceOverlayRetry.hidden = true;
    voiceOverlayContinue.hidden = true;
    voiceOverlayPause.hidden = true;
    voiceOverlayStop.hidden = true;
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
  const recording = state === 'recording' || state === 'paused';
  voiceOverlayPause.hidden = !recording;
  voiceOverlayPause.textContent = state === 'paused' ? 'Resume' : 'Pause';
  voiceOverlayStop.hidden = !['recording', 'paused', 'stopping'].includes(state);
  voiceOverlayCancel.hidden = state === 'complete';
  voiceOverlayCancel.textContent = state === 'error' ? 'Close' : 'Cancel';
  voiceOverlayRetry.hidden = state !== 'error';
  voiceOverlayContinue.hidden = state !== 'review';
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

const EVENT_TYPES = ['home', 'family', 'health', 'career', 'education', 'travel', 'vehicle', 'other'];

function isRetirementGoal(ev) {
  if (!ev) return false;
  if (ev.event_type === 'retirement') return true;
  return /\bretirement\s+corpus\b/i.test(String(ev.event || ''));
}

let loansState = [];
let lockInState = [];
let otherIncomeState = [];
let dependentsState = [];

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

function organizeProfileFields() {
  const grid = profileDrawer?.querySelector('.profile-drawer__grid');
  if (!grid) return;
  const groupSpecs = [
    { title: 'About you', ids: ['profile-age', 'profile-retire-age', 'profile-plan-end-age', 'profile-place', 'profile-currency'] },
    { title: 'Money', ids: ['profile-income', 'profile-expenses', 'profile-investment', 'profile-step-up', 'profile-savings', 'profile-saving-types'] },
    { title: 'Goals', ids: ['add-loan-btn', 'add-lockin-btn', 'add-other-income-btn', 'add-dependent-btn'] },
    { title: 'Protection', ids: ['profile-emergency', 'profile-health-cover', 'profile-life-cover'] },
  ];
  const groups = groupSpecs.map((spec) => {
    const group = document.createElement('section');
    group.className = 'profile-group';
    const heading = document.createElement('h4');
    heading.textContent = spec.title;
    group.append(heading);
    return { ...spec, group };
  });
  const moved = new Set();
  groups.forEach(({ ids, group }) => {
    ids.forEach((id) => {
      const control = grid.querySelector(`#${id}`);
      const item = control?.closest('.profile-field, .profile-choice, .sublist-section');
      if (item && !moved.has(item)) {
        group.append(item);
        moved.add(item);
      }
    });
  });
  const goals = groups.find((entry) => entry.title === 'Goals');
  grid.querySelectorAll('.profile-choice, .sublist-section').forEach((item) => {
    if (moved.has(item)) return;
    goals.group.append(item);
    moved.add(item);
  });
  grid.replaceChildren(...groups.map(({ group }) => group));
}

organizeProfileFields();

function setFlowStep(step, { push = true, scroll = true } = {}) {
  const nextStep = FLOW_STEPS.includes(step) ? step : 'tell';
  currentFlowStep = nextStep;
  const isTell = nextStep === 'tell';
  const isCheck = nextStep === 'check';
  const isMap = nextStep === 'map';
  const isPlan = nextStep === 'plan';

  if (heroSection) heroSection.hidden = !isTell;
  if (storySectionIntro) storySectionIntro.hidden = !isTell;
  if (storyWorkspace) storyWorkspace.hidden = !isTell;
  if (lifeMap) lifeMap.hidden = !(isCheck || isMap);
  checkFlowPanel.hidden = !isCheck;
  timelineFlowPanel.hidden = !isMap;
  if (retirementReport) retirementReport.hidden = !isPlan;
  if (flowBackButton) flowBackButton.hidden = isTell;
  if (lifeMapTitle) lifeMapTitle.textContent = isMap ? 'Your life, in view.' : 'Check your details';
  stepIndicators.forEach((indicator) => {
    const index = FLOW_STEPS.indexOf(indicator.dataset.flowIndicator);
    const activeIndex = FLOW_STEPS.indexOf(nextStep);
    if (index === activeIndex) indicator.setAttribute('aria-current', 'step');
    else indicator.removeAttribute('aria-current');
    indicator.dataset.progress = index < activeIndex ? 'done' : index === activeIndex ? 'current' : 'next';
  });
  document.body.dataset.flowStep = nextStep;

  const hash = FLOW_HASHES[nextStep];
  if (window.location.hash !== hash) {
    if (push) history.pushState({ finGetStep: nextStep }, '', hash);
    else history.replaceState({ finGetStep: nextStep }, '', hash);
  }
  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  scheduleDraftSave();
}

function stepFromHash() {
  return FLOW_STEPS.find((step) => FLOW_HASHES[step] === window.location.hash) || null;
}

flowBackButton?.addEventListener('click', () => {
  const index = FLOW_STEPS.indexOf(currentFlowStep);
  if (index > 0) setFlowStep(FLOW_STEPS[index - 1]);
});

window.addEventListener('popstate', () => {
  const step = stepFromHash();
  if (step) setFlowStep(step, { push: false, scroll: true });
});
window.addEventListener('hashchange', () => {
  const step = stepFromHash();
  if (step && step !== currentFlowStep) setFlowStep(step, { push: false, scroll: true });
});

detailsContinueButton?.addEventListener('click', () => {
  const profile = getMergedProfile();
  const missing = window.FinGetReport?.findMissingFields(profile) || [];
  if (missing.length) {
    if (confirmationFollowups) confirmationFollowups.hidden = false;
    if (profileDrawer) profileDrawer.open = true;
    const firstFieldIds = {
      current_age: 'profile-age',
      target_retirement_age: 'profile-retire-age',
      monthly_income: 'profile-income',
      monthly_expenses: 'profile-expenses',
      monthly_investment: 'profile-investment',
      liquid_investments: 'profile-savings',
      place: 'profile-place',
      currency: 'profile-currency',
    };
    const focusTarget = firstFieldIds[missing[0]]
      ? document.querySelector(`#${firstFieldIds[missing[0]]}`)
      : missing[0] === 'retirement_style'
        ? styleButtons[0]
        : riskButtons[0];
    focusTarget?.focus();
    return;
  }
  setFlowStep('map');
});

const DRAFT_KEY = 'finget-retirement-draft-v1';
const PROFILE_FIELD_IDS = [
  'profile-age', 'profile-retire-age', 'profile-plan-end-age', 'profile-income', 'profile-expenses',
  'profile-investment', 'profile-step-up', 'profile-savings', 'profile-saving-types', 'profile-place',
  'profile-currency', 'profile-emergency', 'profile-health-cover', 'profile-life-cover',
];

function captureDraft() {
  const values = {};
  PROFILE_FIELD_IDS.forEach((id) => {
    const field = document.querySelector(`#${id}`);
    if (field) values[id] = field.value;
  });
  return {
    story: story?.value || '',
    values,
    currentProfile,
    currentEvents,
    currentSummary,
    currentView,
    selectedStyle,
    selectedRisk,
    loansState,
    lockInState,
    otherIncomeState,
    dependentsState,
    lastReportPayload,
    flowStep: currentFlowStep,
  };
}

function saveLocalDraft() {
  if (draftRestoreMode) return;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(captureDraft()));
    if (draftStatus) draftStatus.textContent = 'Draft saved on this device.';
  } catch {
    if (draftStatus) draftStatus.textContent = 'This browser could not save your draft on this device.';
  }
}

function scheduleDraftSave() {
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(saveLocalDraft, 180);
}

function restoreDraft(draft) {
  if (!draft || typeof draft !== 'object') return;
  draftRestoreMode = true;
  if (story) story.value = String(draft.story || '');
  Object.entries(draft.values || {}).forEach(([id, value]) => {
    const field = document.querySelector(`#${id}`);
    if (field && typeof value === 'string') field.value = value;
  });
  currentProfile = draft.currentProfile && typeof draft.currentProfile === 'object' ? draft.currentProfile : {};
  currentEvents = Array.isArray(draft.currentEvents) ? draft.currentEvents.map((event, index) => ({
    ...event,
    _id: event._id || `ev-${index + 1}`,
    _order: Number.isFinite(event._order) ? event._order : index + 1,
  })) : [];
  nextEventId = currentEvents.length + 1;
  currentSummary = String(draft.currentSummary || '');
  currentView = draft.currentView === 'list' ? 'list' : 'bubbles';
  selectedStyle = ['scale_back', 'double_down'].includes(draft.selectedStyle) ? draft.selectedStyle : null;
  selectedRisk = ['low', 'medium', 'high'].includes(draft.selectedRisk) ? draft.selectedRisk : null;
  loansState = Array.isArray(draft.loansState) ? draft.loansState : [];
  lockInState = Array.isArray(draft.lockInState) ? draft.lockInState : [];
  otherIncomeState = Array.isArray(draft.otherIncomeState) ? draft.otherIncomeState : [];
  dependentsState = Array.isArray(draft.dependentsState) ? draft.dependentsState : [];
  lastReportPayload = draft.lastReportPayload || null;
  syncToggleButtons(styleButtons, selectedStyle, 'style');
  syncToggleButtons(riskButtons, selectedRisk, 'risk');
  renderDynamicLists();
  updateCount();
  renderAllTimelineViews();
  if (currentEvents.length || lastReportPayload) lifeMap.hidden = false;
  if (lastReportPayload) {
    window.FinGetReport?.renderFullReport(lastReportPayload);
    initWhatIfPanel(lastReportPayload);
  }
  updateStoryChips(currentProfile);
  const restoredStep = FLOW_STEPS.includes(draft.flowStep) && (draft.flowStep !== 'plan' || lastReportPayload)
    ? draft.flowStep
    : currentEvents.length ? 'check' : 'tell';
  draftRestoreMode = false;
  setFlowStep(restoredStep, { push: false, scroll: false });
  if (draftStatus) draftStatus.textContent = 'Your draft was restored from this device.';
}

function clearLocalDraft() {
  undoDraftSnapshot = localStorage.getItem(DRAFT_KEY) || JSON.stringify(captureDraft());
  localStorage.removeItem(DRAFT_KEY);
  draftRestoreMode = true;
  if (story) story.value = '';
  PROFILE_FIELD_IDS.forEach((id) => {
    const field = document.querySelector(`#${id}`);
    if (field) field.value = id === 'profile-plan-end-age' ? '95' : id === 'profile-currency' ? 'INR' : '';
  });
  currentProfile = {};
  currentEvents = [];
  currentSummary = '';
  currentView = 'bubbles';
  selectedStyle = null;
  selectedRisk = null;
  loansState = [];
  lockInState = [];
  otherIncomeState = [];
  dependentsState = [];
  lastReportPayload = null;
  syncToggleButtons(styleButtons, selectedStyle, 'style');
  syncToggleButtons(riskButtons, selectedRisk, 'risk');
  renderDynamicLists();
  renderAllTimelineViews();
  updateCount();
  setFlowStep('tell');
  clearTimeout(draftSaveTimer);
  localStorage.removeItem(DRAFT_KEY);
  if (draftStatus) draftStatus.textContent = 'Your draft has been cleared from this device.';
  if (undoClearDraftButton) undoClearDraftButton.hidden = false;
  if (clearDraftButton) clearDraftButton.hidden = true;
  draftRestoreMode = false;
}

clearDraftButton?.addEventListener('click', clearLocalDraft);
undoClearDraftButton?.addEventListener('click', () => {
  if (!undoDraftSnapshot) return;
  restoreDraft(JSON.parse(undoDraftSnapshot));
  undoDraftSnapshot = null;
  localStorage.setItem(DRAFT_KEY, JSON.stringify(captureDraft()));
  undoClearDraftButton.hidden = true;
  clearDraftButton.hidden = false;
});

document.addEventListener('input', scheduleDraftSave);
document.addEventListener('change', scheduleDraftSave);
document.addEventListener('click', (event) => {
  if (event.target.closest('#clear-draft, #undo-clear-draft')) return;
  scheduleDraftSave();
});

const syncToggleButtons = (buttons, value, attr) => {
  buttons.forEach((btn) => {
    const active = btn.dataset[attr] === value;
    btn.setAttribute('aria-pressed', String(active));
  });
};

const STORY_CHIP_PROMPTS = {
  current_age: 'I’m __ years old',
  target_retirement_age: 'I hope to retire at __',
  monthly_income: 'I take home about __ each month',
  monthly_expenses: 'I spend about __ each month',
  liquid_investments: 'I have about __ in savings I can withdraw',
  monthly_investment: 'I invest about __ each month',
  place: 'I hope to retire in __',
};

function updateStoryChips(profile = {}) {
  const values = {
    current_age: profile.current_age,
    target_retirement_age: profile.target_retirement_age,
    monthly_income: profile.monthly_income ?? profile.income,
    monthly_expenses: profile.monthly_expenses ?? profile.expenses,
    liquid_investments: profile.liquid_investments ?? profile.savings,
    monthly_investment: profile.monthly_investment,
    place: profile.place,
  };
  document.querySelectorAll('[data-story-chip]').forEach((chip) => {
    const complete = values[chip.dataset.storyChip] !== null
      && values[chip.dataset.storyChip] !== undefined
      && String(values[chip.dataset.storyChip]).trim() !== '';
    chip.dataset.complete = String(complete);
    chip.setAttribute('aria-pressed', String(complete));
  });
}

document.querySelectorAll('[data-story-chip]').forEach((chip) => {
  chip.addEventListener('click', () => {
    const prompt = STORY_CHIP_PROMPTS[chip.dataset.storyChip];
    if (!prompt) return;
    const separator = story.value.trim() ? '\n' : '';
    story.value = `${story.value.trim()}${separator}${prompt} `;
    story.focus();
    story.setSelectionRange(story.value.length, story.value.length);
    updateCount();
    scheduleDraftSave();
  });
});

document.querySelector('#choose-type')?.addEventListener('click', () => story?.focus());
document.querySelector('#try-example')?.addEventListener('click', () => {
  story.value = 'I’m 42 and hope to retire at 60 in Pune. I take home ₹3 lakh a month, spend about ₹1 lakh, and invest ₹50,000 each month. I have ₹50 lakh in savings and prefer a balanced approach. I’d like to scale back a little and make time for travel and family.';
  story.focus();
  updateCount();
  updateStoryChips({});
  scheduleDraftSave();
});

styleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedStyle = selectedStyle === btn.dataset.style ? null : btn.dataset.style;
    syncToggleButtons(styleButtons, selectedStyle, 'style');
    renderConfirmationPanel();
  });
});

riskButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedRisk = selectedRisk === btn.dataset.risk ? null : btn.dataset.risk;
    syncToggleButtons(riskButtons, selectedRisk, 'risk');
    renderConfirmationPanel();
  });
});

const undoToast = document.querySelector('#undo-toast');
const undoToastText = document.querySelector('#undo-toast-text');
const undoToastBtn = document.querySelector('#undo-toast-btn');
let undoAction = null;
let undoTimer;

function showUndo(message, onUndo) {
  if (!undoToast || !undoToastText || !undoToastBtn) return;
  clearTimeout(undoTimer);
  undoAction = onUndo;
  undoToastText.textContent = message;
  undoToast.hidden = false;
  undoTimer = setTimeout(() => {
    undoToast.hidden = true;
    undoAction = null;
  }, 8000);
}

undoToastBtn?.addEventListener('click', () => {
  clearTimeout(undoTimer);
  undoToast.hidden = true;
  if (undoAction) {
    const fn = undoAction;
    undoAction = null;
    fn();
  }
});

// Close any open More menu when clicking outside or pressing Escape
document.addEventListener('click', (event) => {
  document.querySelectorAll('.more-menu[open]').forEach((menu) => {
    if (!menu.contains(event.target)) menu.open = false;
  });
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    document.querySelectorAll('.more-menu[open]').forEach((menu) => { menu.open = false; });
  }
});

function setFieldError(input, message) {
  if (!input) return;
  const host = input.closest('.profile-field');
  if (!host) return;
  let errEl = host.querySelector('.field-error');
  if (!errEl) {
    errEl = document.createElement('small');
    errEl.className = 'field-error';
    errEl.id = `${input.id || 'field'}-err`;
    errEl.setAttribute('role', 'alert');
    host.append(errEl);
  }
  errEl.textContent = message || '';
  const moneyWrap = input.closest('.money-input');
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', errEl.id);
    if (moneyWrap) moneyWrap.dataset.invalid = 'true';
  } else {
    input.removeAttribute('aria-invalid');
    if (moneyWrap) delete moneyWrap.dataset.invalid;
  }
}

function validateFieldOnBlur(input) {
  if (!input) return;
  const raw = input.value.trim();
  if (!raw) {
    setFieldError(input, '');
    return;
  }
  if (input === profileAgeInput) {
    const n = Number(raw);
    setFieldError(input, !Number.isInteger(n) || n < 1 || n > 119 ? 'Enter a whole age between 1 and 119.' : '');
  } else if (input === profileRetireAgeInput) {
    const n = Number(raw);
    const cur = Number(profileAgeInput?.value);
    if (!Number.isInteger(n) || n < 2 || n > 119) setFieldError(input, 'Enter a whole age between 2 and 119.');
    else if (Number.isFinite(cur) && cur > 0 && n <= cur) setFieldError(input, 'Retirement age needs to be later than your current age.');
    else setFieldError(input, '');
  } else if (input === profilePlanEndAgeInput) {
    const n = Number(raw);
    const ret = Number(profileRetireAgeInput?.value);
    if (!Number.isInteger(n) || n < 40 || n > 120) setFieldError(input, 'Enter an age between 40 and 120.');
    else if (Number.isFinite(ret) && ret > 0 && n <= ret) setFieldError(input, 'Plan-through age must be later than your retirement age.');
    else setFieldError(input, '');
  } else if (input === profileStepUpInput) {
    const n = Number(raw);
    setFieldError(input, !Number.isFinite(n) || n < 0 || n > 50 ? 'Enter a yearly percentage from 0 to 50.' : '');
  } else if (input.dataset.money) {
    const amount = parseNumericCost(raw);
    if (amount === null) setFieldError(input, 'We couldn’t read that amount — try 50,000 or 4 lakh.');
    else if (amount < 0) setFieldError(input, 'Please enter 0 or more.');
    else setFieldError(input, '');
  }
}

[
  profileAgeInput, profileRetireAgeInput, profilePlanEndAgeInput,
  profileIncomeInput, profileExpensesInput, profileInvestmentInput,
  profileStepUpInput, profileSavingsInput, profileSavingTypesInput,
  profilePlaceInput, profileCurrencyInput, profileEmergencyInput,
  profileHealthCoverInput, profileLifeCoverInput,
].forEach((input) => {
  input?.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') validateFieldOnBlur(input);
    renderConfirmationPanel();
  });
  input?.addEventListener('change', () => renderConfirmationPanel());
  input?.addEventListener('blur', () => validateFieldOnBlur(input));
});

function renderDynamicLists() {
  const mkInput = (type, placeholder, value, onChange, extra = {}) => {
    const el = document.createElement('input');
    el.type = type;
    el.placeholder = placeholder;
    el.setAttribute('aria-label', placeholder);
    el.value = value ?? '';
    Object.entries(extra).forEach(([k, v]) => el.setAttribute(k, String(v)));
    el.addEventListener('input', () => {
      onChange(el.value);
      renderConfirmationPanel();
    });
    return el;
  };
  const mkRemove = (onRemove) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sublist-remove-btn';
    btn.textContent = '×';
    btn.setAttribute('aria-label', 'Remove item');
    btn.addEventListener('click', () => {
      onRemove();
      renderDynamicLists();
      renderConfirmationPanel();
    });
    return btn;
  };

  if (loansListEl) {
    loansListEl.replaceChildren();
    loansState.forEach((loan, idx) => {
      const row = document.createElement('div');
      row.className = 'sublist-row';
      row.append(
        mkInput('text', 'Loan name', loan.name, (v) => { loan.name = v; }),
        mkInput('text', 'Monthly loan payment', loan.monthly_emi, (v) => { loan.monthly_emi = v; }),
        mkInput('number', 'End year', loan.end_year, (v) => { loan.end_year = v ? Math.round(Number(v)) : null; }),
        mkInput('text', 'Outstanding (opt)', loan.outstanding_principal, (v) => { loan.outstanding_principal = v; }),
        mkRemove(() => {
          const [removed] = loansState.splice(idx, 1);
          showUndo(`Removed loan "${removed.name || 'Loan'}".`, () => {
            loansState.splice(idx, 0, removed);
            renderDynamicLists();
            renderConfirmationPanel();
          });
        }),
      );
      loansListEl.append(row);
    });
  }

  if (lockinListEl) {
    lockinListEl.replaceChildren();
    lockInState.forEach((asset, idx) => {
      const row = document.createElement('div');
      row.className = 'sublist-row';
      row.append(
        mkInput('text', 'EPF / PPF / NPS', asset.type, (v) => { asset.type = v; asset.name = v; }),
        mkInput('text', 'Balance', asset.balance, (v) => { asset.balance = v; }),
        mkInput('number', 'Rate %', asset.rate_pct, (v) => { asset.rate_pct = v === '' ? null : Number(v); }, { step: '0.1' }),
        mkInput('number', 'Available year', asset.available_year, (v) => { asset.available_year = v ? Math.round(Number(v)) : null; }),
        mkInput('text', 'Monthly contrib', asset.monthly_contribution, (v) => { asset.monthly_contribution = v; }),
        mkRemove(() => {
          const [removed] = lockInState.splice(idx, 1);
          showUndo(`Removed "${removed.name || removed.type || 'Locked asset'}".`, () => {
            lockInState.splice(idx, 0, removed);
            renderDynamicLists();
            renderConfirmationPanel();
          });
        }),
      );
      lockinListEl.append(row);
    });
  }

  if (otherIncomeListEl) {
    otherIncomeListEl.replaceChildren();
    otherIncomeState.forEach((inc, idx) => {
      const row = document.createElement('div');
      row.className = 'sublist-row';
      const inflSelect = document.createElement('select');
      [['false', 'Flat'], ['true', 'Inflation-linked']].forEach(([val, txt]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = txt;
        opt.selected = String(Boolean(inc.grows_with_inflation)) === val;
        inflSelect.append(opt);
      });
      inflSelect.addEventListener('change', () => {
        inc.grows_with_inflation = inflSelect.value === 'true';
        renderConfirmationPanel();
      });
      row.append(
        mkInput('text', 'Pension / Rent', inc.name, (v) => { inc.name = v; }),
        mkInput('text', 'Monthly amount', inc.monthly_amount, (v) => { inc.monthly_amount = v; }),
        mkInput('number', 'Start year', inc.start_year, (v) => { inc.start_year = v ? Math.round(Number(v)) : null; }),
        mkInput('number', 'End year (opt)', inc.end_year, (v) => { inc.end_year = v ? Math.round(Number(v)) : null; }),
        inflSelect,
        mkRemove(() => {
          const [removed] = otherIncomeState.splice(idx, 1);
          showUndo(`Removed "${removed.name || 'Income stream'}".`, () => {
            otherIncomeState.splice(idx, 0, removed);
            renderDynamicLists();
            renderConfirmationPanel();
          });
        }),
      );
      otherIncomeListEl.append(row);
    });
  }

  if (dependentsListEl) {
    dependentsListEl.replaceChildren();
    dependentsState.forEach((dep, idx) => {
      const row = document.createElement('div');
      row.className = 'sublist-row';
      row.append(
        mkInput('text', 'Name', dep.name, (v) => { dep.name = v; }),
        mkInput('number', 'Age', dep.age, (v) => { dep.age = v === '' ? null : Math.round(Number(v)); }),
        mkInput('number', 'Indep. age', dep.independent_age, (v) => { dep.independent_age = v === '' ? null : Math.round(Number(v)); }),
        mkInput('text', 'Monthly exp (today)', dep.monthly_expense_today, (v) => { dep.monthly_expense_today = v; }),
        mkRemove(() => {
          const [removed] = dependentsState.splice(idx, 1);
          showUndo(`Removed dependent "${removed.name || 'Dependent'}".`, () => {
            dependentsState.splice(idx, 0, removed);
            renderDynamicLists();
            renderConfirmationPanel();
          });
        }),
      );
      dependentsListEl.append(row);
    });
  }
}

addLoanBtn?.addEventListener('click', () => {
  loansState.push({ name: 'Loan', monthly_emi: '', end_year: new Date().getFullYear() + 10, outstanding_principal: '' });
  renderDynamicLists();
});
addLockinBtn?.addEventListener('click', () => {
  lockInState.push({ type: 'EPF', name: 'EPF', balance: '', rate_pct: 8.1, available_year: new Date().getFullYear() + 15, monthly_contribution: '' });
  renderDynamicLists();
});
addOtherIncomeBtn?.addEventListener('click', () => {
  otherIncomeState.push({ name: 'Rent / Pension', monthly_amount: '', start_year: new Date().getFullYear() + 20, end_year: null, grows_with_inflation: false });
  renderDynamicLists();
});
addDependentBtn?.addEventListener('click', () => {
  dependentsState.push({ name: 'Dependent', age: '', independent_age: 22, monthly_expense_today: '' });
  renderDynamicLists();
});

function readAssumptions() {
  const num = (el, fallback) => {
    const raw = el?.value?.trim() || '';
    if (!raw) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    base: {
      preReturnPct: num(asmBaseR, 10.5),
      postReturnPct: num(asmBaseRp, 8.5),
      inflationPct: num(asmBaseF, 6),
    },
    worst: {
      preReturnPct: num(asmWorstR, 8),
      postReturnPct: num(asmWorstRp, 6.6),
      inflationPct: num(asmWorstF, 7.5),
    },
    doubleDownMultiplier: 1.25,
    scaleBackMultiplier: 0.8,
    withdrawalTaxPct: num(asmTax, 0),
  };
}

function readProfileInputs() {
  const clean = (el) => {
    const value = el?.value?.trim() || '';
    return value || null;
  };
  const cleanInt = (el) => {
    const raw = el?.value?.trim() || '';
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.round(n) : null;
  };
  const cleanNum = (el) => {
    const raw = el?.value?.trim() || '';
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };
  const profile = {
    current_age: cleanInt(profileAgeInput),
    target_retirement_age: cleanInt(profileRetireAgeInput),
    plan_end_age: cleanInt(profilePlanEndAgeInput),
    monthly_income: clean(profileIncomeInput),
    monthly_expenses: clean(profileExpensesInput),
    monthly_investment: clean(profileInvestmentInput),
    annual_step_up_pct: cleanNum(profileStepUpInput),
    liquid_investments: clean(profileSavingsInput),
    emergency_cash: clean(profileEmergencyInput),
    health_cover: clean(profileHealthCoverInput),
    life_cover: clean(profileLifeCoverInput),
    retirement_style: selectedStyle,
    saving_types: clean(profileSavingTypesInput),
    risk_appetite: selectedRisk,
    place: clean(profilePlaceInput),
    currency: clean(profileCurrencyInput),
    loans: loansState.filter((l) => l.monthly_emi || l.outstanding_principal),
    lock_in_assets: lockInState.filter((a) => a.balance),
    other_income: otherIncomeState.filter((o) => o.monthly_amount),
    dependents: dependentsState.filter((d) => d.name || d.age !== '' || d.monthly_expense_today),
  };
  const hasAny = Object.entries(profile).some(([k, v]) => (Array.isArray(v) ? v.length > 0 : (k === 'plan_end_age' ? false : v !== null)));
  return hasAny ? profile : null;
}

function applyProfileToInputs(profile) {
  if (!profile) return;
  const setIfEmpty = (el, val) => {
    if (el && val !== null && val !== undefined && val !== '' && !el.value) el.value = String(val);
  };
  setIfEmpty(profileAgeInput, profile.current_age);
  setIfEmpty(profileRetireAgeInput, profile.target_retirement_age);
  if (profilePlanEndAgeInput && profile.plan_end_age != null) profilePlanEndAgeInput.value = String(profile.plan_end_age);
  setIfEmpty(profileIncomeInput, profile.monthly_income ?? profile.income);
  setIfEmpty(profileExpensesInput, profile.monthly_expenses ?? profile.expenses);
  setIfEmpty(profileInvestmentInput, profile.monthly_investment);
  setIfEmpty(profileStepUpInput, profile.annual_step_up_pct);
  setIfEmpty(profileSavingsInput, profile.liquid_investments ?? profile.savings);
  setIfEmpty(profileSavingTypesInput, profile.saving_types);
  setIfEmpty(profilePlaceInput, profile.place);
  if (profileCurrencyInput && profile.currency) profileCurrencyInput.value = String(profile.currency).toUpperCase();
  setIfEmpty(profileEmergencyInput, profile.emergency_cash ?? profile.emergency_fund);
  setIfEmpty(profileHealthCoverInput, profile.health_cover);
  setIfEmpty(profileLifeCoverInput, profile.life_cover);
  if (profile.retirement_style && !selectedStyle) {
    selectedStyle = profile.retirement_style;
    syncToggleButtons(styleButtons, selectedStyle, 'style');
  }
  if (profile.risk_appetite && !selectedRisk) {
    selectedRisk = profile.risk_appetite;
    syncToggleButtons(riskButtons, selectedRisk, 'risk');
  }
  if (Array.isArray(profile.loans) && loansState.length === 0) loansState = profile.loans.map((l) => ({ ...l }));
  if (Array.isArray(profile.lock_in_assets) && lockInState.length === 0) lockInState = profile.lock_in_assets.map((a) => ({ ...a }));
  if (Array.isArray(profile.other_income) && otherIncomeState.length === 0) otherIncomeState = profile.other_income.map((o) => ({ ...o }));
  if (Array.isArray(profile.dependents) && dependentsState.length === 0) dependentsState = profile.dependents.map((d) => ({ ...d }));
  renderDynamicLists();
}

function renderConfirmationPanel(extraFollowUps = null) {
  if (!confirmationGrid) return;
  const p = getMergedProfile();
  const display = (v, suffix = '') => (v === null || v === undefined || v === '' ? 'Missing — required' : `${v}${suffix}`);
  const opt = (v) => (v === null || v === undefined || v === '' ? 'Not provided' : String(v));

  const fields = [
    ['Current age', display(p.current_age), p.current_age == null],
    ['Age you hope to retire', display(p.target_retirement_age), p.target_retirement_age == null],
    ['Plan through age', display(p.plan_end_age ?? 95), false],
    ['Take-home monthly income', display(p.monthly_income ?? p.income), !(p.monthly_income ?? p.income)],
    ['Usual monthly spending', display(p.monthly_expenses ?? p.expenses), !(p.monthly_expenses ?? p.expenses)],
    ['How much do you invest each month?', display(p.monthly_investment), p.monthly_investment == null || p.monthly_investment === ''],
    ['Yearly increase to monthly investing', `${p.annual_step_up_pct ?? 0}%`, false],
    ['Savings you can withdraw', display(p.liquid_investments ?? p.savings), !(p.liquid_investments ?? p.savings)],
    ['Retirement style', p.retirement_style === 'double_down' ? 'Double down' : p.retirement_style === 'scale_back' ? 'Scale back' : 'Missing — required', !p.retirement_style],
    ['Risk appetite', p.risk_appetite ? p.risk_appetite[0].toUpperCase() + p.risk_appetite.slice(1) : 'Missing — required', !p.risk_appetite],
    ['Place', display(p.place), !p.place],
    ['Currency', display(p.currency), !p.currency],
    ['Emergency cash', opt(p.emergency_cash ?? p.emergency_fund), false],
    ['Health cover', opt(p.health_cover), false],
    ['Life cover', opt(p.life_cover), false],
    ['Loans / Lock-in / Other / Deps', `${loansState.length} / ${lockInState.length} / ${otherIncomeState.length} / ${dependentsState.length}`, false],
  ];

  fields.sort((a, b) => Number(Boolean(b[2])) - Number(Boolean(a[2])));
  confirmationGrid.replaceChildren();
  fields.forEach(([label, val, missing]) => {
    const div = document.createElement('div');
    div.className = `confirm-item${missing ? ' confirm-item--missing' : ''}`;
    const l = document.createElement('span');
    l.className = 'confirm-item__label';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'confirm-item__val';
    v.textContent = val;
    div.append(l, v);
    confirmationGrid.append(div);
  });

  if (confirmationFollowups) {
    const missing = window.FinGetReport ? window.FinGetReport.findMissingFields(p) : [];
    if (missing.length > 0) {
      confirmationFollowups.hidden = false;
      confirmationFollowups.replaceChildren();
      const head = document.createElement('strong');
      head.textContent = `${missing.length} quick ${missing.length === 1 ? 'detail' : 'details'} left — fill ${missing.length === 1 ? 'it' : 'them'} right here:`;
      const grid = document.createElement('div');
      grid.className = 'missing-inline-grid';
      const fieldMap = {
        current_age: profileAgeInput,
        target_retirement_age: profileRetireAgeInput,
        monthly_income: profileIncomeInput,
        monthly_expenses: profileExpensesInput,
        monthly_investment: profileInvestmentInput,
        liquid_investments: profileSavingsInput,
        place: profilePlaceInput,
        currency: profileCurrencyInput,
      };
      missing.forEach((key) => {
        const meta = NUDGE_META[key];
        if (!meta) return;
        const lbl = document.createElement('label');
        lbl.className = 'profile-field';
        const cap = document.createElement('span');
        cap.textContent = meta.label;
        let ctrl;
        if (meta.type === 'select') {
          ctrl = document.createElement('select');
          meta.options.forEach(([val, txt]) => {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = txt;
            opt.selected = String(p[key] || '') === val;
            ctrl.append(opt);
          });
          ctrl.addEventListener('change', () => {
            if (key === 'retirement_style') {
              selectedStyle = ctrl.value || null;
              syncToggleButtons(styleButtons, selectedStyle, 'style');
            } else if (key === 'risk_appetite') {
              selectedRisk = ctrl.value || null;
              syncToggleButtons(riskButtons, selectedRisk, 'risk');
            } else if (fieldMap[key]) {
              fieldMap[key].value = ctrl.value;
            }
            updateAllMoneyFields();
            renderConfirmationPanel();
          });
        } else {
          ctrl = document.createElement('input');
          ctrl.type = meta.type;
          ctrl.placeholder = meta.placeholder || '';
          if (meta.money) ctrl.inputMode = 'decimal';
          else if (meta.type === 'number') ctrl.inputMode = 'numeric';
          ctrl.value = p[key] ?? '';
          ctrl.addEventListener('change', () => {
            if (fieldMap[key]) {
              fieldMap[key].value = ctrl.value;
              if (meta.money) updateMoneyField(fieldMap[key], { formatOnBlur: true });
            }
            renderConfirmationPanel();
          });
        }
        lbl.append(cap, ctrl);
        grid.append(lbl);
      });
      confirmationFollowups.append(head, grid);
    } else {
      confirmationFollowups.hidden = true;
    }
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

const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', GBP: '£', EUR: '€' };

function formatFriendlyMoney(amount, currency) {
  const code = String(currency || 'INR').toUpperCase();
  if (code === 'INR') {
    if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} crore`;
    if (amount >= 100_000) return `₹${(amount / 100_000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`;
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
  }
  const locale = code === 'GBP' ? 'en-GB' : code === 'EUR' ? 'de-DE' : 'en-US';
  const value = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(amount));
  return `${CURRENCY_SYMBOLS[code] || `${code} `}${value}`;
}

function updateMoneyField(input, { formatOnBlur = false } = {}) {
  if (!input) return;
  const currency = profileCurrencyInput?.value || 'INR';
  const raw = input.value.trim().replace(/,/g, '');
  if (formatOnBlur && /^\d+(?:\.\d+)?$/.test(raw)) {
    const amount = Number(raw);
    if (Number.isFinite(amount)) {
      const locale = currency === 'INR' ? 'en-IN' : currency === 'GBP' ? 'en-GB' : currency === 'EUR' ? 'de-DE' : 'en-US';
      input.value = amount.toLocaleString(locale, { maximumFractionDigits: 2 });
    }
  }
  const preview = document.querySelector(`[data-money-preview="${input.id}"]`);
  const amount = parseNumericCost(input.value);
  if (preview) {
    preview.textContent = amount === null
      ? ''
      : `${formatFriendlyMoney(amount, currency)}${input.dataset.money === 'monthly' ? ' a month' : ''}`;
  }
  input.closest('.profile-field, .profile-group')?.querySelectorAll('[data-money-prefix]').forEach((prefix) => {
    prefix.textContent = CURRENCY_SYMBOLS[currency] || currency;
  });
}

function updateAllMoneyFields({ formatOnBlur = false } = {}) {
  document.querySelectorAll('[data-money]').forEach((input) => updateMoneyField(input, { formatOnBlur }));
}

document.querySelectorAll('[data-money]').forEach((input) => {
  input.addEventListener('input', () => updateMoneyField(input));
  input.addEventListener('blur', () => updateMoneyField(input, { formatOnBlur: true }));
});

profileCurrencyInput?.addEventListener('change', () => updateAllMoneyFields());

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
  updateStoryChips(p);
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
  if (p.monthly_income || p.income) entries.push({ label: 'Income', value: String(p.monthly_income ?? p.income) });
  if (p.monthly_investment != null && p.monthly_investment !== '') entries.push({ label: 'Monthly investing', value: String(p.monthly_investment) });
  if (p.liquid_investments || p.savings) entries.push({ label: 'Withdrawable savings', value: String(p.liquid_investments ?? p.savings) });
  if (p.monthly_expenses || p.expenses) entries.push({ label: 'Expenses', value: String(p.monthly_expenses ?? p.expenses) });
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
    const isAssumed = event.origin === 'assumed';
    const isSelected = event._id === selectedEventId;
    button.className = `bubble-node${isRetirement ? ' bubble-node--retirement' : ''}${isAssumed ? ' bubble-node--assumed' : ''}${isSelected ? ' is-selected' : ''}`;
    button.style.setProperty('--bubble-size', `${pos.size}px`);
    button.setAttribute('aria-pressed', String(isSelected));
    button.setAttribute('aria-label', `${event.event || 'Untitled event'}${isAssumed ? ' (assumed by AI)' : ''}${event.year ? ` in ${event.year}` : ''}${event.estimated_expense ? `, ${event.estimated_expense}` : ''}. Click to edit.`);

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
    if (isAssumed) {
      basisEl.className = 'bubble-node__origin';
      basisEl.textContent = 'Assumed';
    } else {
      const basis = event.expense_basis || (event.estimated_expense ? 'estimated' : 'unknown');
      basisEl.className = `bubble-node__basis bubble-node__basis--${basis}`;
      basisEl.textContent = basis === 'stated' ? 'Stated' : basis === 'estimated' ? 'Est.' : 'Unset';
    }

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
  const originLabel = event.origin === 'assumed' ? 'Assumed by AI' : 'From your prompt';
  eyebrow.textContent = `${originLabel}${Number.isFinite(event.year) ? ` · ${event.year}` : ''}`;
  const titleHeading = document.createElement('h3');
  titleHeading.textContent = event.event || 'New life event';
  headingWrap.append(eyebrow, titleHeading);

  const actions = document.createElement('div');
  actions.className = 'bubble-editor__actions';
  if (event.origin === 'assumed') {
    const keepBtn = document.createElement('button');
    keepBtn.type = 'button';
    keepBtn.className = 'bubble-editor__keep';
    keepBtn.textContent = 'Keep as mine';
    keepBtn.addEventListener('click', () => {
      event.origin = 'mentioned';
      renderAllTimelineViews();
    });
    actions.append(keepBtn);
  }
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'bubble-editor__delete';
  deleteBtn.textContent = 'Delete event';
  deleteBtn.addEventListener('click', () => {
    const idx = currentEvents.findIndex((item) => item._id === event._id);
    const removed = currentEvents[idx];
    currentEvents = currentEvents.filter((item) => item._id !== event._id);
    selectedEventId = currentEvents[0]?._id || null;
    renderAllTimelineViews();
    if (removed) {
      showUndo(`Removed "${removed.event || 'life event'}".`, () => {
        currentEvents.splice(idx, 0, removed);
        selectedEventId = removed._id;
        sortEventsChronologically();
        renderAllTimelineViews();
      });
    }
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
    ['stated', 'Entered by you'],
    ['estimated', 'Rough estimate'],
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
  makeField('Amount (numbers only)', amountInput);

  const inflInput = document.createElement('input');
  inflInput.type = 'number';
  inflInput.min = '-10';
  inflInput.max = '40';
  inflInput.step = '0.5';
  inflInput.value = Number.isFinite(event.inflation_pct) ? String(event.inflation_pct) : '';
  inflInput.placeholder = 'Use the plan’s cost increase setting';
  inflInput.addEventListener('input', () => {
    const raw = inflInput.value.trim();
    event.inflation_pct = raw === '' ? null : Number(raw);
  });
  makeField('Goal cost increase (%) (optional)', inflInput);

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
    title.textContent = `Life event ${String(index + 1).padStart(2, '0')}${Number.isFinite(event.year) ? ` · ${event.year}` : ''}${event.origin === 'assumed' ? ' · Assumed by AI' : ''}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'event-card__remove';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete ${event.event || `life event ${index + 1}`}`);
    remove.addEventListener('click', () => {
      const removedIdx = currentEvents.findIndex((entry) => entry._id === event._id);
      const removed = currentEvents[removedIdx];
      currentEvents = currentEvents.filter((entry) => entry._id !== event._id);
      if (selectedEventId === event._id) selectedEventId = currentEvents[0]?._id || null;
      renderAllTimelineViews();
      if (removed) {
        showUndo(`Removed "${removed.event || 'life event'}".`, () => {
          currentEvents.splice(removedIdx, 0, removed);
          selectedEventId = removed._id;
          sortEventsChronologically();
          renderAllTimelineViews();
        });
      }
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
  renderConfirmationPanel();
}

function showLifeMap(result) {
  const transcript = String(result.transcript || '').trim();
  if (transcript) story.value = transcript;
  transcriptView.textContent = transcript || 'No transcript available (created from structured profile details).';

  currentProfile = result.profile && typeof result.profile === 'object' ? result.profile : {};
  applyProfileToInputs(currentProfile);

  currentSummary = String(result.summary || '').trim();
  if (lifeMapSummary) {
    lifeMapSummary.textContent = currentSummary || 'Review your extracted goals and missing values below before calculating.';
  }

  currentEvents = (Array.isArray(result.events) ? result.events : [])
    .filter((event) => event && !isRetirementGoal(event))
    .map((event) => {
      const rawYear = event.year === null || event.year === undefined || event.year === '' ? null : Math.round(Number(event.year));
      const rawAge = event.age === null || event.age === undefined || event.age === '' ? null : Math.round(Number(event.age));
      const estText = event.cost_today == null ? (event.estimated_expense == null ? '' : String(event.estimated_expense).trim()) : String(event.cost_today).trim();
      const rawAmount = typeof event.expense_amount === 'number' && Number.isFinite(event.expense_amount)
        ? event.expense_amount
        : parseNumericCost(estText);
      const rawInfl = event.inflation_pct !== undefined && event.inflation_pct !== null && event.inflation_pct !== '' ? Number(event.inflation_pct) : null;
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
        inflation_pct: Number.isFinite(rawInfl) ? rawInfl : null,
        expense_basis: estText ? 'stated' : 'unknown',
        origin: 'mentioned',
        notes: String(event.notes || ''),
      };
    });

  sortEventsChronologically();
  selectedEventId = currentEvents[0]?._id || null;
  updateCount();
  lifeMap.hidden = false;
  setTimelineView(currentView);
  renderAllTimelineViews();
  renderConfirmationPanel(result.followUpQuestions || null);
  setFlowStep('check');
  const missingCount = Array.isArray(result.missingFields) ? result.missingFields.length : 0;
  status.textContent = missingCount > 0
    ? `We found ${currentEvents.length} life event${currentEvents.length === 1 ? '' : 's'}. Add the ${missingCount} missing detail${missingCount === 1 ? '' : 's'} below before seeing your plan.`
    : `We found ${currentEvents.length} life event${currentEvents.length === 1 ? '' : 's'}. Review your details below, then show your plan.`;
  status.removeAttribute('data-state');
}

async function readApiError(response, fallback, endpoint) {
  const payload = await response.json().catch(() => null);
  if (response.status === 401) {
    window.FinGetAuth?.openSignIn?.().catch(() => {});
    return payload?.error || 'Please sign in again to continue.';
  }
  if (response.status === 404 || response.status === 405) {
    return endpoint === '/api/transcribe'
      ? 'Voice transcription is unavailable right now. Please try again or type your story.'
      : 'Story understanding is unavailable right now. Please try again in a moment.';
  }
  return fallback;
}

async function runVoicePipeline(audioBlob, extension) {
  pendingVoiceAudio = audioBlob;
  pendingVoiceExtension = extension;
  voiceRetryMode = 'transcribe';
  openVoiceOverlay();
  voiceOverlay.setAttribute('aria-busy', 'true');
  requestController = new AbortController();

  try {
    // Phase 2: Send recorded audio to ElevenLabs API for speech-to-text
    setVoicePipelineStep('transcribe');
    setOverlay(
      'transcribing',
      'Writing it down',
      'Turning your recording into words…',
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
      throw new Error(await readApiError(transcribeResponse, 'We could not write down that recording. Please try again.', '/api/transcribe'));
    }
    const transcribeResult = await transcribeResponse.json().catch(() => ({}));

    const transcript = String(transcribeResult.transcript || '').trim();
    if (!transcript) {
      throw new Error('No speech was detected in that recording. Please try again.');
    }

    // Keep the transcript editable before the story is analyzed.
    pendingTranscript = transcript;
    story.value = transcript;
    updateCount();
    voiceOverlayTranscript.value = transcript;
    voiceTranscriptWrap.hidden = false;
    setVoicePipelineStep('analyze');
    setOverlay(
      'review',
      'Your words, your way',
      'Edit anything you like, then we’ll find the life events together.',
      'Stop listening',
    );
  } catch (error) {
    if (error.name === 'AbortError') return;
    setVoicePipelineStep('transcribe', { isError: true });
    setOverlay('error', 'Could not write it down', error.message || 'Please try again.', 'Close');
    status.textContent = error.message || 'The voice workflow could not complete. Please try again.';
    status.dataset.state = 'error';
  } finally {
    requestController = undefined;
    voiceOverlay.removeAttribute('aria-busy');
    voiceOverlayStop.disabled = false;
  }
}

async function analyzeReviewedTranscript(transcript) {
  const text = String(transcript || '').trim();
  if (!text) {
    voiceTranscriptWrap.hidden = false;
    voiceOverlayTranscript.focus();
    setOverlay('review', 'Your words, your way', 'Add a few words, or record again when you’re ready.', 'Stop listening');
    return;
  }
  pendingTranscript = text;
  story.value = text;
  voiceOverlayTranscript.value = text;
  updateCount();
  voiceRetryMode = 'analyze';
  setVoicePipelineStep('analyze');
  setOverlay('analyzing', 'Understanding your story', 'Finding life events and details for you to review…', 'Working…');
  voiceOverlay.setAttribute('aria-busy', 'true');
  requestController = new AbortController();
  try {
    const response = await fetch('/api/life-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, profile: readProfileInputs() }),
      signal: requestController.signal,
    });
    if (!response.ok) {
      throw new Error(await readApiError(response, 'We could not understand your story. Please try again.', '/api/life-events'));
    }
    const result = await response.json().catch(() => ({}));
    setVoicePipelineStep('next');
    setOverlay('complete', 'Your life events are ready', 'You can review and edit them on the next screen.', 'Opening…');
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (!voiceOverlay.open) return;
    voiceOverlay.close();
    showLifeMap({ ...result, transcript: result.transcript || text });
  } catch (error) {
    if (error.name === 'AbortError') return;
    setVoicePipelineStep('analyze', { isError: true });
    setOverlay('error', 'Could not understand your story', error.message || 'Please try again.', 'Close');
    status.textContent = error.message || 'The story could not be understood. Please try again.';
    status.dataset.state = 'error';
  } finally {
    requestController = undefined;
    voiceOverlay.removeAttribute('aria-busy');
    voiceOverlayStop.disabled = false;
  }
}

async function analyzeStory(payload, isAudio = false) {
  pendingTranscript = story.value.trim();
  voiceRetryMode = 'analyze';
  openVoiceOverlay();
  setVoicePipelineStep('analyze', { visible: isAudio });
  setOverlay(
    'analyzing',
    isAudio ? 'Writing it down' : 'Understanding your story',
    isAudio
      ? 'Turning your recording into words, then finding life events to review.'
      : 'Finding life events and details for you to review.',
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
    voiceOverlayTranscript.value = result.transcript || '';
    voiceTranscriptWrap.hidden = !result.transcript;
    voiceOverlay.close();
    showLifeMap(result);
  } catch (error) {
    if (error.name === 'AbortError') return;
    pendingTranscript = story.value.trim();
    voiceRetryMode = 'analyze';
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
  const signedIn = await window.FinGetAuth?.ensureSignedIn?.();
  if (!signedIn) {
    status.textContent = 'Sign in when ready so we can record and save your story.';
    status.removeAttribute('data-state');
    return;
  }

  if (recorder?.state === 'recording') {
    setOverlay('stopping', 'Finishing your recording', 'Your audio will be transcribed and organized next.', 'Finishing…');
    voiceOverlayStop.disabled = true;
    recorder.stop();
    return;
  }

  if (window.location.protocol === 'file:') {
    openVoiceOverlay();
    voiceRetryMode = 'record';
    setVoicePipelineStep('record', { isError: true });
    setOverlay('error', 'Open via local server', 'Start Fin Get with npm start and open the printed localhost URL so microphone recording and API calls work.', 'Close');
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    openVoiceOverlay();
    voiceRetryMode = 'record';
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
    voiceRetryMode = 'record';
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
  if (recorder && ['recording', 'paused'].includes(recorder.state)) {
    setOverlay('stopping', 'Finishing your recording', 'Your audio will be transcribed and organized next.', 'Finishing…');
    voiceOverlayStop.disabled = true;
    recorder.stop();
  }
});
voiceOverlayPause?.addEventListener('click', () => {
  if (!recorder) return;
  if (recorder.state === 'recording') {
    recorder.pause();
    setOverlay('paused', 'Recording paused', 'Take your time. Resume whenever you’re ready.', 'Stop recording');
  } else if (recorder.state === 'paused') {
    recorder.resume();
    setOverlay('recording', 'Listening now', 'Speak naturally. Stop whenever you are ready.', 'Stop & continue');
  }
});
voiceOverlayCancel?.addEventListener('click', () => {
  captureGeneration += 1;
  requestController?.abort();
  requestController = undefined;
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recorder = undefined;
  stopStream();
  if (voiceOverlay.open) voiceOverlay.close();
});
voiceOverlayRetry?.addEventListener('click', () => {
  if (voiceRetryMode === 'transcribe' && pendingVoiceAudio) {
    runVoicePipeline(pendingVoiceAudio, pendingVoiceExtension);
  } else if (voiceRetryMode === 'record') {
    voiceOverlay.close();
    startRecording();
  } else {
    analyzeReviewedTranscript(voiceOverlayTranscript.value || pendingTranscript || story.value);
  }
});
voiceOverlayContinue?.addEventListener('click', () => analyzeReviewedTranscript(voiceOverlayTranscript.value));
voiceOverlayTranscript?.addEventListener('input', () => {
  pendingTranscript = voiceOverlayTranscript.value;
  story.value = pendingTranscript;
  updateCount();
  scheduleDraftSave();
});
voiceOverlay.addEventListener('close', () => {
  captureGeneration += 1;
  requestController?.abort();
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

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = story.value.trim();
  const profile = readProfileInputs();
  if (text.length < 3 && !profile) {
    story.setAttribute('aria-invalid', 'true');
    help.textContent = 'Share a short line about your life or plans — missing details stay blank and we’ll ask before calculating.';
    status.textContent = 'Write a brief note, speak your story, or enter any single detail to begin.';
    status.dataset.state = 'error';
    story.focus();
    return;
  }
  story.removeAttribute('aria-invalid');
  help.textContent = 'Missing values stay blank and we’ll ask before calculating.';
  const signedIn = await window.FinGetAuth?.ensureSignedIn?.();
  if (!signedIn) {
    status.textContent = 'Sign in when ready so we can record and save your story.';
    status.removeAttribute('data-state');
    return;
  }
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
    origin: 'mentioned',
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
  return currentEvents
    .filter((event) => !isRetirementGoal(event))
    .map((event) => ({
      event: event.event.trim(),
      event_type: event.event_type,
      year: Number.isFinite(event.year) ? event.year : null,
      age: Number.isFinite(event.age) ? event.age : null,
      event_timeline: event.event_timeline.trim(),
      cost_today: event.estimated_expense.trim() || event.expense_amount || null,
      estimated_expense: event.estimated_expense.trim() || null,
      expense_amount: Number.isFinite(event.expense_amount) ? event.expense_amount : null,
      inflation_pct: Number.isFinite(event.inflation_pct) ? event.inflation_pct : null,
      expense_basis: event.expense_basis || 'unknown',
      origin: 'mentioned',
      notes: event.notes.trim(),
    }));
}

function getMergedProfile() {
  const fromInputs = readProfileInputs() || {};
  const merged = { ...(currentProfile || {}) };
  for (const [key, value] of Object.entries(fromInputs)) {
    if (Array.isArray(value)) {
      merged[key] = value;
    } else if (value !== null && value !== undefined && value !== '') {
      merged[key] = value;
    }
  }
  merged.loans = loansState.filter((l) => l.monthly_emi || l.outstanding_principal);
  merged.lock_in_assets = lockInState.filter((a) => a.balance);
  merged.other_income = otherIncomeState.filter((o) => o.monthly_amount);
  merged.dependents = dependentsState.filter((d) => d.name || d.age !== '' || d.monthly_expense_today);
  return merged;
}

const NUDGE_META = {
  current_age: { label: 'Current age', type: 'number', placeholder: 'e.g. 40', min: 1, max: 119 },
  target_retirement_age: { label: 'Age you hope to retire', type: 'number', placeholder: 'e.g. 60', min: 2, max: 119 },
  plan_end_age: { label: 'Plan through age', type: 'number', placeholder: '95', min: 40, max: 120 },
  monthly_income: { label: 'Take-home monthly income (after tax)', type: 'text', placeholder: 'e.g. 4 lakh', money: 'monthly' },
  monthly_expenses: { label: 'Usual monthly spending (excluding loan payments)', type: 'text', placeholder: 'e.g. 1 lakh', money: 'monthly' },
  monthly_investment: { label: 'How much do you invest each month?', type: 'text', placeholder: 'e.g. 50,000', money: 'monthly' },
  liquid_investments: { label: 'Savings you can withdraw (not emergency cash)', type: 'text', placeholder: 'e.g. 30 lakh', money: 'once' },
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
  currency: {
    label: 'Currency',
    type: 'select',
    options: [['INR', 'INR · Indian rupee'], ['USD', 'USD · US dollar'], ['GBP', 'GBP · British pound'], ['EUR', 'EUR · Euro']],
  },
};

const PROTECTION_META = [
  ['emergency_cash', { label: 'Emergency cash held (optional)', type: 'text', placeholder: 'e.g. 9 lakh', money: 'once' }],
  ['health_cover', { label: 'Health insurance cover (optional)', type: 'text', placeholder: 'e.g. 20 lakh', money: 'once' }],
  ['life_cover', { label: 'Term / life cover (optional)', type: 'text', placeholder: 'e.g. 1 crore', money: 'once' }],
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
      ? 'Add your emergency cash and insurance cover so your safety net checks use your real numbers.'
      : 'A few details will help us show a clearer range of possible outcomes and a plan based on your situation.';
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
      if (meta.type === 'number') control.inputMode = 'numeric';
      if (meta.money) {
        control.inputMode = 'decimal';
        control.dataset.money = meta.money;
      }
      if (meta.min !== undefined) control.min = String(meta.min);
      if (meta.max !== undefined) control.max = String(meta.max);
      if (merged[key] != null) control.value = String(merged[key]);
    }
    control.dataset.nudgeKey = key;
    control.id = `nudge-${key}`;
    if (meta.money) {
      const wrap = document.createElement('span');
      wrap.className = 'money-input';
      const prefix = document.createElement('span');
      prefix.dataset.moneyPrefix = '';
      prefix.setAttribute('aria-hidden', 'true');
      prefix.textContent = CURRENCY_SYMBOLS[profileCurrencyInput?.value || 'INR'];
      const preview = document.createElement('small');
      preview.className = 'money-preview';
      preview.dataset.moneyPreview = control.id;
      wrap.append(prefix, control);
      label.append(caption, wrap, preview);
      control.addEventListener('input', () => updateMoneyField(control));
      control.addEventListener('blur', () => updateMoneyField(control, { formatOnBlur: true }));
      updateMoneyField(control);
    } else {
      label.append(caption, control);
    }
    nudgeFields.append(label);
  };

  if (!includeProtectionOnly) {
    missingKeys.forEach((key) => {
      if (NUDGE_META[key]) addControl(key, NUDGE_META[key]);
    });
    const divider = document.createElement('div');
    divider.className = 'nudge-divider';
    divider.textContent = 'Optional — for stronger safety net checks';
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
      ? 'Calculating your plan…'
      : 'Looks right, show my plan';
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
  renderConfirmationPanel();

  const missing = window.FinGetReport ? window.FinGetReport.findMissingFields(profile) : [];
  if (missing.length > 0) {
    openNudgeModal(missing);
    return;
  }

  setApproveBusy(true, 'Preparing your retirement plan…');
  const skeleton = document.querySelector('#report-skeleton');
  if (skeleton) {
    setFlowStep('plan');
    skeleton.hidden = false;
  }
  try {
    const response = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        confirmed: true,
        profile,
        events: serializeEvents(),
        assumptions: readAssumptions(),
        transcript: story.value.trim(),
      }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      if (payload?.missingFields?.length) {
        setApproveBusy(false, '');
        renderConfirmationPanel(payload.followUpQuestions || null);
        openNudgeModal(payload.missingFields);
        return;
      }
      throw new Error(payload?.error || await readApiError(response, 'Could not generate report.', '/api/report'));
    }

    const result = await response.json();
    if (skeleton) skeleton.hidden = true;
    lastReportPayload = result;
    currentProfile = result.profile || currentProfile;
    renderProfileSnapshot();
    renderConfirmationPanel();
    window.FinGetReport?.renderFullReport(result);
    initWhatIfPanel(result);
    selectReportTab('overview');
    if (approveHint) {
      approveHint.textContent = 'Report generated from your confirmed values. Edit any input or goal above and click Confirm to recalculate.';
    }
    setApproveBusy(false, 'Report ready below.');
    setFlowStep('plan');
  } catch (error) {
    if (skeleton) skeleton.hidden = true;
    setApproveBusy(false, error.message || 'Could not generate the report. Please try again.');
    if (reportStatus) reportStatus.dataset.state = 'error';
  }
}

approveGenerateBtn?.addEventListener('click', () => {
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
  if (key === 'current_age' || key === 'target_retirement_age' || key === 'plan_end_age') {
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
  if (profilePlanEndAgeInput && updated.plan_end_age != null) profilePlanEndAgeInput.value = updated.plan_end_age;
  if (profileIncomeInput && updated.monthly_income) profileIncomeInput.value = updated.monthly_income;
  if (profileExpensesInput && updated.monthly_expenses) profileExpensesInput.value = updated.monthly_expenses;
  if (profileInvestmentInput && updated.monthly_investment != null) profileInvestmentInput.value = updated.monthly_investment;
  if (profileSavingsInput && updated.liquid_investments != null) profileSavingsInput.value = updated.liquid_investments;
  if (profilePlaceInput && updated.place) profilePlaceInput.value = updated.place;
  if (profileCurrencyInput && updated.currency) profileCurrencyInput.value = updated.currency;
  if (profileEmergencyInput && updated.emergency_cash != null) profileEmergencyInput.value = updated.emergency_cash;
  if (profileHealthCoverInput && updated.health_cover != null) profileHealthCoverInput.value = updated.health_cover;
  if (profileLifeCoverInput && updated.life_cover != null) profileLifeCoverInput.value = updated.life_cover;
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
  setFlowStep('map');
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
try {
  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (savedDraft) restoreDraft(JSON.parse(savedDraft));
  else setFlowStep(stepFromHash() || 'tell', { push: false, scroll: false });
} catch {
  setFlowStep('tell', { push: false, scroll: false });
  if (draftStatus) draftStatus.textContent = 'This browser could not restore a draft from this device.';
}

// --- Phase 3: Report Tabs, Action Jump Buttons & "What if?" Web Worker ---
const reportTabButtons = Array.from(document.querySelectorAll('[data-report-tab]'));
const reportTabPanels = Array.from(document.querySelectorAll('[data-report-panel]'));

function selectReportTab(tabName) {
  reportTabButtons.forEach((btn) => {
    const active = btn.dataset.reportTab === tabName;
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute('tabindex', active ? '0' : '-1');
  });
  reportTabPanels.forEach((panel) => {
    panel.hidden = panel.dataset.reportPanel !== tabName;
  });
}

reportTabButtons.forEach((btn, idx) => {
  btn.addEventListener('click', () => selectReportTab(btn.dataset.reportTab));
  btn.addEventListener('keydown', (e) => {
    let target = null;
    if (e.key === 'ArrowRight') target = reportTabButtons[(idx + 1) % reportTabButtons.length];
    else if (e.key === 'ArrowLeft') target = reportTabButtons[(idx - 1 + reportTabButtons.length) % reportTabButtons.length];
    else if (e.key === 'Home') target = reportTabButtons[0];
    else if (e.key === 'End') target = reportTabButtons[reportTabButtons.length - 1];
    if (target) {
      e.preventDefault();
      target.focus();
      selectReportTab(target.dataset.reportTab);
    }
  });
});

document.querySelector('#action-plan')?.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action-jump]');
  if (!btn) return;
  const target = btn.dataset.actionJump;
  if (target === 'map') {
    setFlowStep('map');
  } else if (target === 'check') {
    setFlowStep('check');
  } else if (target === 'protection') {
    selectReportTab('protection');
    document.querySelector('#tab-protection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (target === 'whatif') {
    selectReportTab('overview');
    document.querySelector('#whatif-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

let whatIfWorker = null;
let whatIfRequestId = 0;
let whatIfDebounce = null;
let whatIfBaseReport = null;
let whatIfBasePayload = null;

function renderWhatIfCompare(baseReport, nextReport) {
  const container = document.querySelector('#whatif-compare');
  if (!container || !baseReport) return;
  const c = baseReport.assumptions.currency;
  const fmt = (n) => (window.FinGetReport ? window.FinGetReport.formatMoney(n, c) : String(n));
  const after = nextReport || baseReport;
  const rows = [
    ['Freedom Age', baseReport.freedom?.freedomAge ?? 'Over 75', after.freedom?.freedomAge ?? 'Over 75'],
    ['Plan funded', `${Number(baseReport.metrics.fundedPct ?? baseReport.metrics.readinessScore).toFixed(1)}%`, `${Number(after.metrics.fundedPct ?? after.metrics.readinessScore).toFixed(1)}%`],
    ['Safe monthly spend', `${fmt(baseReport.freedom?.safeMonthlySpend || 0)}/mo`, `${fmt(after.freedom?.safeMonthlySpend || 0)}/mo`],
    ['Chance lasts to 95', `${baseReport.monteCarlo.probability95}%`, `${after.monteCarlo.probability95}%`],
  ];
  container.replaceChildren();
  rows.forEach(([label, beforeVal, afterVal]) => {
    const card = document.createElement('div');
    card.className = 'whatif-metric';
    const lbl = document.createElement('span');
    lbl.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = String(afterVal);
    const small = document.createElement('small');
    small.textContent = beforeVal === afterVal ? 'Unchanged' : `Was ${beforeVal}`;
    card.append(lbl, strong, small);
    container.append(card);
  });
}

function runWhatIfUpdate() {
  if (!whatIfBasePayload || !whatIfBaseReport) return;
  const rSlider = document.querySelector('#whatif-retire');
  const iSlider = document.querySelector('#whatif-invest');
  const sSlider = document.querySelector('#whatif-spend');
  const statusEl = document.querySelector('#whatif-status');
  const c = whatIfBaseReport.assumptions.currency;
  const fmt = (n) => (window.FinGetReport ? window.FinGetReport.formatMoney(n, c) : String(n));

  const nextR = Number(rSlider.value);
  const nextInvest = Number(iSlider.value);
  const nextSpend = Number(sSlider.value);

  document.querySelector('#whatif-retire-val').textContent = String(nextR);
  document.querySelector('#whatif-invest-val').textContent = `${fmt(nextInvest)}/mo`;
  document.querySelector('#whatif-spend-val').textContent = `${fmt(nextSpend)}/mo`;

  if (statusEl) statusEl.textContent = 'Updating…';
  clearTimeout(whatIfDebounce);
  whatIfDebounce = setTimeout(() => {
    if (!whatIfWorker && typeof Worker !== 'undefined') {
      try {
        whatIfWorker = new Worker('./mc-worker.js', { type: 'module' });
        whatIfWorker.addEventListener('message', (evt) => {
          const { requestId, ok, report, error } = evt.data || {};
          if (requestId !== whatIfRequestId) return;
          if (ok && report) {
            renderWhatIfCompare(whatIfBaseReport, report);
            if (statusEl) statusEl.textContent = 'Updated';
          } else if (statusEl) {
            statusEl.textContent = error || 'Could not update';
          }
        });
      } catch {
        whatIfWorker = null;
      }
    }
    if (!whatIfWorker) {
      if (statusEl) statusEl.textContent = 'Live preview unavailable in this browser.';
      return;
    }
    const reqId = ++whatIfRequestId;
    const baseProfile = whatIfBasePayload.profile || whatIfBaseReport.confirmedProfile;
    const nextPlanEnd = Math.max(Number(baseProfile.plan_end_age || whatIfBaseReport.inputs.planEndAge || 95), nextR + 1);
    whatIfWorker.postMessage({
      requestId: reqId,
      payload: {
        planYear: whatIfBaseReport.planYear || new Date().getFullYear(),
        profile: {
          ...baseProfile,
          target_retirement_age: nextR,
          plan_end_age: nextPlanEnd,
          monthly_investment: nextInvest,
          monthly_expenses: nextSpend,
        },
        events: whatIfBasePayload.events || whatIfBaseReport.goalPlans || [],
        assumptions: whatIfBasePayload.assumptions || whatIfBaseReport.assumptions,
      },
    });
  }, 140);
}

function initWhatIfPanel(payload) {
  const panel = document.querySelector('#whatif-panel');
  if (!panel || !payload?.report) return;
  whatIfBasePayload = payload;
  whatIfBaseReport = payload.report;
  const r = payload.report;
  const c = r.assumptions.currency;
  const fmt = (n) => (window.FinGetReport ? window.FinGetReport.formatMoney(n, c) : String(n));

  const rSlider = document.querySelector('#whatif-retire');
  const iSlider = document.querySelector('#whatif-invest');
  const sSlider = document.querySelector('#whatif-spend');
  const minR = Math.max(20, (r.inputs.currentAge || 25) + 1);
  rSlider.min = String(minR);
  rSlider.max = '75';
  rSlider.value = String(Math.min(75, Math.max(minR, r.inputs.retireAge)));

  const investMax = Math.max(r.inputs.monthlyInvestment * 3, r.inputs.monthlyIncome * 1.2, 200_000);
  iSlider.min = '0';
  iSlider.max = String(Math.round(investMax / 5000) * 5000);
  iSlider.step = String(c === 'INR' ? 5000 : 100);
  iSlider.value = String(r.inputs.monthlyInvestment);

  const spendMax = Math.max(r.inputs.monthlyExpenses * 2, r.inputs.monthlyIncome * 1.2, 200_000);
  sSlider.min = '0';
  sSlider.max = String(Math.round(spendMax / 5000) * 5000);
  sSlider.step = String(c === 'INR' ? 5000 : 100);
  sSlider.value = String(r.inputs.monthlyExpenses);

  document.querySelector('#whatif-retire-val').textContent = rSlider.value;
  document.querySelector('#whatif-invest-val').textContent = `${fmt(Number(iSlider.value))}/mo`;
  document.querySelector('#whatif-spend-val').textContent = `${fmt(Number(sSlider.value))}/mo`;
  const statusEl = document.querySelector('#whatif-status');
  if (statusEl) statusEl.textContent = '';

  renderWhatIfCompare(r, r);
  panel.hidden = false;
}

['#whatif-retire', '#whatif-invest', '#whatif-spend'].forEach((sel) => {
  document.querySelector(sel)?.addEventListener('input', runWhatIfUpdate);
});
document.querySelector('#whatif-reset-btn')?.addEventListener('click', () => {
  if (whatIfBasePayload) initWhatIfPanel(whatIfBasePayload);
});

// Restore the signed-in user's most recently generated report on page reload.
fetch('/api/report')
  .then(async (response) => {
    if (!response.ok) return null;
    return response.json();
  })
  .then((saved) => {
    if (!saved?.report) return;
    lastReportPayload = saved;
    currentProfile = saved.profile || currentProfile;
    currentEvents = (Array.isArray(saved.events) ? saved.events : []).map((event) => ({ ...event }));
    applyProfileToInputs(currentProfile);
    renderProfileSnapshot();
    window.FinGetReport?.renderFullReport(saved);
    initWhatIfPanel(saved);
    if (approveHint) approveHint.textContent = 'Your latest report is saved. Edit your timeline and click Confirm to replace it with an updated report.';
  })
  .catch(() => {});
