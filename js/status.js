const STATUS_CACHE_KEY = 'hb_cache_status';
const STATUS_CACHE_TTL_MS = 4 * 60 * 1000 + 55 * 1000;
const FETCH_TIMEOUT_MS = 4000;

let latestRunId = 0;
let activeCheckPromise = null;

function parseHttpUrl(rawHref) {
  if (typeof rawHref !== 'string') return null;
  const trimmed = rawHref.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function readStatusCache() {
  try {
    const raw = localStorage.getItem(STATUS_CACHE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    const isValid =
      parsed &&
      typeof parsed === 'object' &&
      parsed.data &&
      typeof parsed.data === 'object' &&
      typeof parsed.ts === 'number' &&
      Number.isFinite(parsed.ts);

    if (!isValid || Date.now() - parsed.ts >= STATUS_CACHE_TTL_MS) {
      localStorage.removeItem(STATUS_CACHE_KEY);
      return null;
    }
    return parsed.data;
  } catch {
    try {
      localStorage.removeItem(STATUS_CACHE_KEY);
    } catch {
      // Ignore storage access errors
    }
    return null;
  }
}

function writeStatusCache(results, ts) {
  try {
    localStorage.setItem(STATUS_CACHE_KEY, JSON.stringify({ data: results, ts }));
  } catch {
    // Ignore storage access or quota errors
  }
}

function ensureStatusDot(card) {
  let dot = card.querySelector('.status-dot');
  if (!dot) {
    dot = document.createElement('span');
    dot.className = 'status-dot is-checking';
    dot.setAttribute('aria-hidden', 'true');
    card.appendChild(dot);
  }
  return dot;
}

function applyDotState(dot, state) {
  dot.classList.remove('is-checking', 'is-up', 'is-down');
  if (state === 'up') {
    dot.classList.add('is-up');
    dot.removeAttribute('title');
  } else if (state === 'down') {
    dot.classList.add('is-down');
    dot.title = 'Unreachable / timeout';
  } else {
    dot.classList.add('is-checking');
    dot.removeAttribute('title');
  }
}

async function probeUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    await fetch(url, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return 'up';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

function getCheckableTiles() {
  const grid = document.getElementById('links-grid');
  if (!grid) return [];

  const tiles = [];
  for (const card of grid.querySelectorAll('.card')) {
    const url = parseHttpUrl(card.getAttribute('href'));
    if (!url) {
      card.querySelector('.status-dot')?.remove();
      continue;
    }
    tiles.push({ card, url, dot: ensureStatusDot(card) });
  }
  return tiles;
}

/**
 * Check reachability of all HTTP(S) Bento link tiles and update their status dots.
 */
export async function checkTileStatuses({ force = false } = {}) {
  const tiles = getCheckableTiles();
  if (!tiles.length) return;

  const cached = force ? null : readStatusCache();
  if (cached && tiles.every(({ url }) => cached[url] === 'up' || cached[url] === 'down')) {
    for (const { url, dot } of tiles) {
      applyDotState(dot, cached[url]);
    }
    return;
  }

  if (!force && activeCheckPromise) {
    return activeCheckPromise;
  }

  const runId = ++latestRunId;
  const checkStartedAt = Date.now();
  const results = {};

  for (const { dot } of tiles) {
    applyDotState(dot, 'checking');
  }

  const uniqueUrls = [...new Set(tiles.map((t) => t.url))];
  const runPromise = Promise.all(
    uniqueUrls.map(async (url) => {
      const state = await probeUrl(url);
      results[url] = state;
      if (runId !== latestRunId) return;

      for (const tile of tiles) {
        if (tile.url === url) {
          applyDotState(tile.dot, state);
        }
      }
    })
  ).then(() => {
    if (runId === latestRunId) {
      writeStatusCache(results, checkStartedAt);
    }
  }).finally(() => {
    if (activeCheckPromise === runPromise) {
      activeCheckPromise = null;
    }
  });

  activeCheckPromise = runPromise;
  return runPromise;
}

/**
 * Initialize live status dots on Bento link tiles.
 */
export function initStatusDots() {
  return checkTileStatuses();
}
