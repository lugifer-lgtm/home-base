import { escapeHtml } from './dom.js';

const STORAGE_KEY = 'hb_dropbin';
const TOAST_DURATION_MS = 2000;

let toastTimer = null;

function parseHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed) || !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function formatDefaultTitle(parsedUrl) {
  return parsedUrl.hostname.replace(/^www\./i, '') || parsedUrl.href;
}

function normalizeTitle(rawTitle, parsedUrl) {
  if (typeof rawTitle !== 'string') return formatDefaultTitle(parsedUrl);
  const cleaned = rawTitle.replace(/\s+/g, ' ').trim();
  if (!cleaned || /^https?:\/\//i.test(cleaned)) {
    return formatDefaultTitle(parsedUrl);
  }
  return cleaned;
}

function createItemId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `db_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const seenUrls = new Set();
  const sanitized = [];

  for (const item of rawItems) {
    const parsed = parseHttpUrl(item?.url);
    if (!parsed || seenUrls.has(parsed.href)) continue;
    seenUrls.add(parsed.href);

    const id =
      typeof item?.id === 'string' && item.id.trim()
        ? item.id.trim()
        : createItemId();
    const title = normalizeTitle(item?.title, parsed);
    const ts =
      typeof item?.ts === 'number' && Number.isFinite(item.ts)
        ? item.ts
        : Date.now();

    sanitized.push({ id, url: parsed.href, title, ts });
  }

  return sanitized;
}

function readDropBin() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    return sanitizeItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeDropBin(items) {
  const clean = sanitizeItems(items);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage access or quota errors
  }
  return clean;
}

function getOrCreateToast() {
  let toast = document.getElementById('dropbin-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'dropbin-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  return toast;
}

function showToast(message) {
  const toast = getOrCreateToast();
  toast.textContent = message;
  toast.classList.add('is-visible');

  if (toastTimer !== null) {
    clearTimeout(toastTimer);
  }
  toastTimer = setTimeout(() => {
    toastTimer = null;
    toast.classList.remove('is-visible');
  }, TOAST_DURATION_MS);
}

function renderDropBin() {
  const strip = document.getElementById('dropbin-strip');
  if (!strip) return;

  const items = readDropBin();
  if (!items.length) {
    strip.innerHTML = '';
    strip.hidden = true;
    return;
  }

  strip.hidden = false;
  strip.innerHTML = items
    .map((item) => {
      const safeId = escapeHtml(item.id);
      const safeUrl = escapeHtml(item.url);
      const safeTitle = escapeHtml(item.title);
      return `
        <span class="dropbin-pill">
          <a class="dropbin-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="${safeUrl}">${safeTitle}</a>
          <button class="dropbin-remove" type="button" data-id="${safeId}" aria-label="Remove ${safeTitle}" title="Remove">&times;</button>
        </span>`;
    })
    .join('');
}

function addToDropBin(rawUrl, rawTitle = '') {
  const parsed = parseHttpUrl(rawUrl);
  if (!parsed) return { saved: false, reason: 'invalid' };

  const items = readDropBin();
  if (items.some((item) => item.url === parsed.href)) {
    return { saved: false, reason: 'duplicate' };
  }

  const next = [
    {
      id: createItemId(),
      url: parsed.href,
      title: normalizeTitle(rawTitle, parsed),
      ts: Date.now(),
    },
    ...items,
  ];
  writeDropBin(next);
  renderDropBin();
  return { saved: true, reason: 'added' };
}

function removeFromDropBin(id) {
  const items = readDropBin();
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return;
  writeDropBin(next);
  renderDropBin();
}

function isEditingOrModalOpen(target) {
  if (document.querySelector('dialog[open]')) return true;
  const active = document.activeElement instanceof Element ? document.activeElement : null;
  const candidate = active ?? (target instanceof Element ? target : null);
  if (!candidate) return false;
  if (candidate.closest('input, textarea, select, dialog, [contenteditable="true"], [contenteditable=""]')) {
    return true;
  }
  return candidate instanceof HTMLElement && candidate.isContentEditable;
}

function hasPotentialUrlDrag(dataTransfer) {
  if (!dataTransfer?.types) return false;
  const types = Array.from(dataTransfer.types);
  if (types.includes('Files') && !types.includes('text/uri-list')) {
    return false;
  }
  return types.includes('text/uri-list') || types.includes('text/plain');
}

function extractDroppedLink(dataTransfer) {
  if (!dataTransfer) return null;

  let url = null;
  const uriList = dataTransfer.getData('text/uri-list');
  if (uriList) {
    const candidate = uriList
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (candidate && parseHttpUrl(candidate)) {
      url = candidate;
    }
  }

  if (!url) {
    const plain = dataTransfer.getData('text/plain');
    if (plain && parseHttpUrl(plain)) {
      url = plain.trim();
    }
  }

  if (!url) return null;

  let title = '';
  const html = dataTransfer.getData('text/html');
  if (html && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      title = doc.querySelector('a')?.textContent?.trim() ?? '';
    } catch {
      title = '';
    }
  }

  return { url, title };
}

function saveAndNotify(rawUrl, rawTitle = '') {
  const result = addToDropBin(rawUrl, rawTitle);
  if (result.saved) {
    showToast('Saved to Drop Bin');
  } else if (result.reason === 'duplicate') {
    showToast('Already in Drop Bin');
  }
}

/**
 * Initialize the Link Drop Bin strip, global paste capture, and drag-and-drop saving.
 */
export function initDropBin() {
  const strip = document.getElementById('dropbin-strip');
  if (!strip) return;

  renderDropBin();

  strip.addEventListener('click', (e) => {
    const removeBtn = e.target instanceof Element ? e.target.closest('.dropbin-remove') : null;
    if (!removeBtn) return;
    e.preventDefault();
    e.stopPropagation();
    const { id } = removeBtn.dataset;
    if (id) removeFromDropBin(id);
  });

  document.addEventListener('paste', (e) => {
    if (isEditingOrModalOpen(e.target)) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!parseHttpUrl(text)) return;

    e.preventDefault();
    saveAndNotify(text);
  });

  let dragDepth = 0;
  let isInternalDrag = false;

  const resetDragState = () => {
    dragDepth = 0;
    isInternalDrag = false;
    document.body.classList.remove('is-dropbin-dragover');
  };

  document.addEventListener('dragstart', (e) => {
    isInternalDrag = e.target instanceof Element && Boolean(e.target.closest('#dropbin-strip'));
  });

  document.addEventListener('dragend', resetDragState);
  window.addEventListener('blur', resetDragState);

  document.addEventListener('dragenter', (e) => {
    if (isInternalDrag || isEditingOrModalOpen(e.target)) return;
    if (!hasPotentialUrlDrag(e.dataTransfer)) return;
    dragDepth += 1;
    document.body.classList.add('is-dropbin-dragover');
  });

  document.addEventListener('dragover', (e) => {
    if (isInternalDrag || isEditingOrModalOpen(e.target)) return;
    if (!hasPotentialUrlDrag(e.dataTransfer)) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  });

  document.addEventListener('dragleave', () => {
    if (dragDepth === 0) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      document.body.classList.remove('is-dropbin-dragover');
    }
  });

  document.addEventListener('drop', (e) => {
    const wasInternal = isInternalDrag;
    resetDragState();
    if (wasInternal || isEditingOrModalOpen(e.target)) return;

    const extracted = extractDroppedLink(e.dataTransfer);
    if (!extracted) return;

    e.preventDefault();
    saveAndNotify(extracted.url, extracted.title);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      renderDropBin();
    }
  });
}
