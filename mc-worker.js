// Web Worker running the deterministic Fin Get retirement engine off the main thread.
// Imports finance.js verbatim so "What if?" sliders match server calculations identically.
import { computeRetirementReport } from './finance.js';

self.addEventListener('message', (event) => {
  const { requestId, payload } = event.data || {};
  try {
    const report = computeRetirementReport(payload);
    self.postMessage({
      requestId,
      ok: true,
      report,
    });
  } catch (error) {
    self.postMessage({
      requestId,
      ok: false,
      error: error?.message || 'Could not update the plan.',
    });
  }
});
