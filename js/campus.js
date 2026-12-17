import { cachedFetch } from './cache.js';

const CAMPUS_URL = 'https://script.google.com/macros/s/AKfycbw2JgMUXLCn5RiVmMcHZPlkPetP3rO9mbdMvNiP1rrRkf6rPtLSWeD7a85we5TLGlGv/exec';

let inFlightFetch = null;

/**
 * Check whether the Apps Script endpoint URL is configured.
 */
export function isCampusConfigured() {
  return CAMPUS_URL.startsWith('http');
}

/**
 * Normalize Apps Script payload, preserving compatibility with legacy array caches.
 */
export function normalizeCampusPayload(payload) {
  if (Array.isArray(payload)) {
    return { mails: payload, events: [] };
  }
  return {
    mails: Array.isArray(payload?.mails) ? payload.mails : [],
    events: Array.isArray(payload?.events) ? payload.events : [],
  };
}

/**
 * Fetch the shared Apps Script payload once, coalescing concurrent calls.
 */
export function fetchCampus() {
  if (!inFlightFetch) {
    inFlightFetch = fetch(CAMPUS_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .finally(() => {
        inFlightFetch = null;
      });
  }
  return inFlightFetch;
}

function publishCampusEvents(payload, meta) {
  window.__TODAY_EVENTS__ = payload.events;
  window.dispatchEvent(
    new CustomEvent('campus:updated', {
      detail: {
        mails: payload.mails,
        events: payload.events,
        fromCache: meta.fromCache,
      },
    })
  );
}

/**
 * Load campus mails and events through the shared stale-while-revalidate cache.
 */
export function loadCampus(onData) {
  return cachedFetch('campus', fetchCampus, (rawPayload, meta) => {
    const payload = normalizeCampusPayload(rawPayload);
    publishCampusEvents(payload, meta);
    onData?.(payload, meta);
  });
}
