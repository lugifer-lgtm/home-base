import { CONFIG } from './config.js';

const BANGS = {
  '!gh': { label: 'GitHub Search', url: (q) => `https://github.com/search?q=${encodeURIComponent(q)}` },
  '!yt': { label: 'YouTube Search', url: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
  '!r':  { label: 'Reddit Search', url: (q) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}` },
  '!g':  { label: 'Google Search', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
};

export function initLauncher() {
  const dialog = document.getElementById('launcher');
  const openBtn = document.getElementById('open-launcher');
  const input = document.getElementById('launcher-input');
  const results = document.getElementById('launcher-results');
  if (!dialog || !input || !results) return;

  let items = [];
  let activeIdx = 0;

  const open = () => {
    dialog.showModal();
    input.value = '';
    render('');
  };

  openBtn?.addEventListener('click', open);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      dialog.open ? dialog.close() : open();
    }
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  function render(raw) {
    const q = raw.trim();
    const prefix = q.split(/\s+/)[0]?.toLowerCase();
    const rest = q.slice(prefix.length).trim();

    if (BANGS[prefix]) {
      items = [{
        name: `${BANGS[prefix].label}: "${rest || '...'}"`,
        meta: prefix,
        url: BANGS[prefix].url(rest),
      }];
    } else {
      const matched = CONFIG.links
        .filter((l) => l.name.toLowerCase().includes(q.toLowerCase()))
        .map((l) => ({ name: l.name, meta: 'Link', url: l.url }));

      items = q
        ? [...matched, { name: `Search Google for "${q}"`, meta: 'Enter', url: BANGS['!g'].url(q) }]
        : matched;
    }

    activeIdx = 0;
    results.innerHTML = items
      .map((item, i) => `
        <li class="${i === 0 ? 'active' : ''}" data-idx="${i}">
          <span>${item.name}</span>
          <span style="opacity:.5;font-size:.78rem">${item.meta}</span>
        </li>`)
      .join('');
  }

  input.addEventListener('input', () => render(input.value));

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = (activeIdx + 1) % Math.max(1, items.length);
      updateActive();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = (activeIdx - 1 + items.length) % Math.max(1, items.length);
      updateActive();
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      window.open(items[activeIdx].url, '_blank', 'noopener');
      dialog.close();
    }
  });

  results.addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    const item = items[Number(li.dataset.idx)];
    if (item) {
      window.open(item.url, '_blank', 'noopener');
      dialog.close();
    }
  });

  function updateActive() {
    results.querySelectorAll('li').forEach((el, i) => {
      el.classList.toggle('active', i === activeIdx);
    });
  }
}