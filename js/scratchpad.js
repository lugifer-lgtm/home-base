const STORAGE_KEY = 'hb_scratchpad';
const SAVE_DEBOUNCE_MS = 200;
const CLEAR_CONFIRM_THRESHOLD = 50;
const COPIED_RESET_MS = 1500;

function readSavedNote() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeSavedNote(text) {
  try {
    if (text) {
      localStorage.setItem(STORAGE_KEY, text);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage access or quota errors
  }
}

/**
 * Initialize the Quick Scratchpad modal, persistence, and Ctrl+. shortcut.
 */
export function initScratchpad() {
  const dialog = document.getElementById('scratchpad-modal');
  const openBtn = document.getElementById('open-scratchpad');
  const closeBtn = document.getElementById('scratchpad-close');
  const copyBtn = document.getElementById('scratchpad-copy');
  const clearBtn = document.getElementById('scratchpad-clear');
  const statusEl = document.getElementById('scratchpad-status');
  const input = document.getElementById('scratchpad-input');

  if (!dialog || !input) return;

  let saveTimer = null;
  let copyTimer = null;

  const setStatus = (state) => {
    if (!statusEl) return;
    const isSaving = state === 'Saving...';
    statusEl.textContent = state;
    statusEl.classList.toggle('is-saving', isSaving);
  };

  const flushSave = () => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    writeSavedNote(input.value);
    setStatus('Saved');
  };

  const openModal = () => {
    if (!dialog.open) {
      input.value = readSavedNote();
      setStatus('Saved');
      dialog.showModal();
    }
    input.focus();
  };

  const toggleModal = () => {
    if (dialog.open) {
      dialog.close();
    } else {
      openModal();
    }
  };

  input.value = readSavedNote();
  setStatus('Saved');

  openBtn?.addEventListener('click', openModal);
  closeBtn?.addEventListener('click', () => dialog.close());

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', flushSave);
  window.addEventListener('pagehide', flushSave);

  input.addEventListener('input', () => {
    setStatus('Saving...');
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      writeSavedNote(input.value);
      setStatus('Saved');
    }, SAVE_DEBOUNCE_MS);
  });

  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      if (copyTimer !== null) {
        clearTimeout(copyTimer);
      }
      copyBtn.textContent = 'Copied!';
      copyBtn.classList.add('is-copied');
      copyTimer = setTimeout(() => {
        copyTimer = null;
        copyBtn.textContent = 'Copy';
        copyBtn.classList.remove('is-copied');
      }, COPIED_RESET_MS);
    } catch {
      // Ignore clipboard permission errors
    }
  });

  clearBtn?.addEventListener('click', () => {
    if (input.value.length > CLEAR_CONFIRM_THRESHOLD) {
      const confirmed = window.confirm('Clear all scratchpad notes?');
      if (!confirmed) return;
    }
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    input.value = '';
    writeSavedNote('');
    setStatus('Saved');
    input.focus();
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === '.' || e.code === 'Period')) {
      e.preventDefault();
      toggleModal();
    }
  });
}
