import { CONFIG } from './config.js';
import { cachedFetch } from './cache.js';
import { escapeHtml } from './dom.js';

const WEATHER_MAX_AGE_MS = 30 * 60 * 1000;
const DAY_MS = 86400000;
const DEADLINES_STORAGE_KEY = 'hb_deadlines';

const WMO_LABELS = new Map([
  [0, 'Clear'],
  [1, 'Partly cloudy'],
  [2, 'Partly cloudy'],
  [3, 'Overcast'],
  [45, 'Fog'],
  [48, 'Fog'],
  [51, 'Drizzle'],
  [53, 'Drizzle'],
  [55, 'Drizzle'],
  [56, 'Drizzle'],
  [57, 'Drizzle'],
  [61, 'Rain'],
  [63, 'Rain'],
  [65, 'Rain'],
  [66, 'Rain'],
  [67, 'Rain'],
  [71, 'Snow'],
  [73, 'Snow'],
  [75, 'Snow'],
  [77, 'Snow'],
  [80, 'Rain'],
  [81, 'Rain'],
  [82, 'Rain'],
  [85, 'Snow'],
  [86, 'Snow'],
  [95, 'Thunderstorm'],
  [96, 'Thunderstorm'],
  [99, 'Thunderstorm'],
]);

function getWmoLabel(code) {
  return WMO_LABELS.get(code) ?? 'Cloudy';
}

function formatTime(date) {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function parseEventTime(value, now) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value);
  }
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  const timeOnly = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (timeOnly) {
    const [, h, m, s] = timeOnly;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(h), Number(m), Number(s || 0));
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Render the next or ongoing calendar event into #next-event-pill.
 */
export function renderNextEvent(events = window.__TODAY_EVENTS__) {
  const pill = document.getElementById('next-event-pill');
  if (!pill) return;

  const list = Array.isArray(events) ? events : [];
  const now = new Date();
  const nowMs = now.getTime();

  const active = list
    .map((evt) => {
      const start = parseEventTime(evt?.start, now);
      const end = parseEventTime(evt?.end, now);
      if (!start || !end) return null;
      return {
        title: evt.title || evt.summary || 'Untitled',
        start,
        end,
        startMs: start.getTime(),
        endMs: end.getTime(),
      };
    })
    .filter((evt) => evt && evt.endMs > nowMs)
    .sort((a, b) => a.startMs - b.startMs)[0];

  if (!active) {
    pill.textContent = 'Schedule clear';
    return;
  }

  if (active.startMs <= nowMs) {
    pill.textContent = `Now: ${active.title} (ends ${formatTime(active.end)})`;
  } else {
    pill.textContent = `Next: ${active.title} • ${formatTime(active.start)}`;
  }
}

async function fetchWeather() {
  const { lat, lon } = CONFIG?.weather ?? {};
  if (typeof lat !== 'number' || typeof lon !== 'number') {
    throw new Error('Weather coordinates missing');
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,weather_code&hourly=precipitation_probability&forecast_hours=3&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  const temp = data?.current?.temperature_2m;
  const code = data?.current?.weather_code;
  if (typeof temp !== 'number' || typeof code !== 'number') {
    throw new Error('Malformed weather response');
  }

  const pops = (data?.hourly?.precipitation_probability ?? [])
    .slice(0, 3)
    .map(Number)
    .filter(Number.isFinite);
  const maxPop = pops.length ? Math.max(...pops) : 0;

  return { temp, code, maxPop };
}

function renderWeatherPill(pill, { temp, code, maxPop }) {
  const condition = getWmoLabel(code);
  const rainAlert = maxPop >= 50;
  const label = CONFIG?.weather?.label;

  pill.classList.toggle('is-alert', rainAlert);
  pill.textContent = rainAlert
    ? `${Math.round(temp)}°C • ${condition} • Rain ${Math.round(maxPop)}%`
    : `${Math.round(temp)}°C • ${condition}`;
  pill.title = label ? `${label} — Click to refresh` : 'Click to refresh weather';
}

/**
 * Fetch and render weather using a 30-minute stale-while-revalidate cache.
 */
export async function refreshWeather() {
  const pill = document.getElementById('weather-pill');
  if (!pill) return;

  let rendered = false;
  const task = cachedFetch(
    'weather',
    fetchWeather,
    (weather) => {
      rendered = true;
      renderWeatherPill(pill, weather);
    },
    { maxAgeMs: WEATHER_MAX_AGE_MS }
  );

  if (!rendered) {
    pill.classList.remove('is-alert');
    pill.textContent = 'Weather...';
  }

  try {
    await task;
  } catch {
    if (!rendered) {
      pill.classList.remove('is-alert');
      pill.textContent = 'Weather unavailable';
    }
  }
}

function parseUtcDayMs(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr ?? '').trim());
  if (match) {
    const [, y, m, d] = match;
    return Date.UTC(Number(y), Number(m) - 1, Number(d));
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function getTodayStartUtcMs() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function sanitizeDeadlines(items) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      const label = typeof item?.label === 'string' ? item.label.trim() : '';
      const date = typeof item?.date === 'string' ? item.date.trim() : '';
      const utcMs = parseUtcDayMs(date);
      if (!label || utcMs === null) return null;
      return { label, date, utcMs };
    })
    .filter(Boolean)
    .sort((a, b) => a.utcMs - b.utcMs || a.label.localeCompare(b.label))
    .map(({ label, date }) => ({ label, date }));
}

function writeDeadlines(items) {
  const sorted = sanitizeDeadlines(items);
  try {
    localStorage.setItem(DEADLINES_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage access or quota errors
  }
  return sorted;
}

function readDeadlines() {
  try {
    const raw = localStorage.getItem(DEADLINES_STORAGE_KEY);
    if (raw === null) {
      const seeded = sanitizeDeadlines(CONFIG?.deadlines ?? []);
      writeDeadlines(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return sanitizeDeadlines(parsed);
  } catch {
    return [];
  }
}

function formatDeadlineDate(dateStr) {
  const utcMs = parseUtcDayMs(dateStr);
  if (utcMs === null) return String(dateStr ?? '');
  return new Date(utcMs).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getDeadlineBadge(days) {
  if (days < 0) return { text: 'Past', className: 'deadline-badge is-past' };
  if (days === 0) return { text: 'Today', className: 'deadline-badge is-alert' };
  return {
    text: `${days}d`,
    className: days <= 3 ? 'deadline-badge is-alert' : 'deadline-badge',
  };
}

/**
 * Render all saved reminders sorted chronologically into #deadlines-list.
 */
export function renderDeadlinesList() {
  const listEl = document.getElementById('deadlines-list');
  if (!listEl) return;

  const items = readDeadlines();
  if (!items.length) {
    listEl.innerHTML = '<li class="deadlines-empty">No reminders yet.</li>';
    return;
  }

  const todayStart = getTodayStartUtcMs();
  listEl.innerHTML = items
    .map((item, index) => {
      const target = parseUtcDayMs(item.date);
      const days = Math.ceil((target - todayStart) / DAY_MS);
      const badge = getDeadlineBadge(days);
      const safeLabel = escapeHtml(item.label);
      const safeDate = escapeHtml(formatDeadlineDate(item.date));

      return `
        <li class="deadline-row">
          <div class="deadline-item-main">
            <span class="deadline-item-label">${safeLabel}</span>
            <span class="deadline-item-date">${safeDate}</span>
          </div>
          <div class="deadline-item-actions">
            <span class="${badge.className}">${badge.text}</span>
            <button class="deadline-delete-btn" type="button" data-index="${index}" aria-label="Delete ${safeLabel}" title="Delete reminder">&times;</button>
          </div>
        </li>`;
    })
    .join('');
}

/**
 * Render nearest upcoming deadline countdown into #deadline-pill.
 */
export function renderDeadline() {
  const pill = document.getElementById('deadline-pill');
  if (!pill) return;

  const todayStart = getTodayStartUtcMs();
  const nearest = readDeadlines()
    .map((item) => {
      const target = parseUtcDayMs(item.date);
      if (target === null) return null;
      const days = Math.ceil((target - todayStart) / DAY_MS);
      return { label: item.label, days };
    })
    .filter((item) => item && item.days >= 0)
    .sort((a, b) => a.days - b.days)[0];

  pill.hidden = false;

  if (!nearest) {
    pill.textContent = '+ Reminder';
    pill.classList.remove('is-alert');
    pill.classList.add('is-empty');
    return;
  }

  pill.classList.remove('is-empty');
  pill.textContent = nearest.days === 0 ? `Today • ${nearest.label}` : `${nearest.days}d • ${nearest.label}`;
  pill.classList.toggle('is-alert', nearest.days <= 3);
}

function initDeadlinesModal() {
  const pill = document.getElementById('deadline-pill');
  const dialog = document.getElementById('deadlines-modal');
  const closeBtn = document.getElementById('deadlines-close');
  const form = document.getElementById('deadlines-form');
  const labelInput = document.getElementById('deadline-label-input');
  const dateInput = document.getElementById('deadline-date-input');
  const listEl = document.getElementById('deadlines-list');

  if (!pill || !dialog) return;

  pill.addEventListener('click', () => {
    renderDeadlinesList();
    if (!dialog.open) {
      dialog.showModal();
    }
    labelInput?.focus();
  });

  closeBtn?.addEventListener('click', () => dialog.close());

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      dialog.close();
    }
  });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const label = labelInput?.value.trim() ?? '';
    const date = dateInput?.value.trim() ?? '';
    if (!label || parseUtcDayMs(date) === null) return;

    const items = readDeadlines();
    items.push({ label, date });
    writeDeadlines(items);

    form.reset();
    renderDeadlinesList();
    renderDeadline();
    labelInput?.focus();
  });

  listEl?.addEventListener('click', (e) => {
    const deleteBtn = e.target.closest('.deadline-delete-btn');
    if (!deleteBtn) return;

    const index = Number(deleteBtn.dataset.index);
    if (!Number.isInteger(index) || index < 0) return;

    const items = readDeadlines();
    if (index >= items.length) return;

    items.splice(index, 1);
    writeDeadlines(items);
    renderDeadlinesList();
    renderDeadline();
  });
}

/**
 * Initialize listeners and initial state for the top-bar ambient strip.
 */
export function initAmbient() {
  renderNextEvent(window.__TODAY_EVENTS__);
  window.addEventListener('campus:updated', (e) => {
    renderNextEvent(e?.detail?.events ?? window.__TODAY_EVENTS__);
  });

  const weatherPill = document.getElementById('weather-pill');
  weatherPill?.addEventListener('click', () => {
    refreshWeather();
  });

  initDeadlinesModal();
  renderDeadline();
}

/**
 * Refresh weather, deadline countdown, and active event status.
 */
export function refreshAmbient() {
  renderNextEvent(window.__TODAY_EVENTS__);
  renderDeadline();
  if (document.getElementById('deadlines-modal')?.open) {
    renderDeadlinesList();
  }
  return refreshWeather();
}
