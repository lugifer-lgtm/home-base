import { CONFIG } from './config.js';
import { clearAppCache } from './cache.js';
import { initLauncher } from './launcher.js';
import { initScratchpad } from './scratchpad.js';
import { initAmbient, refreshAmbient } from './ambient.js';
import { initDropBin } from './dropbin.js';
import { initStatusDots, checkTileStatuses } from './status.js';
import { renderDeals } from './deals.js';
import { renderGithub } from './github.js';
import { renderNews } from './news.js';
import { renderStocks } from './stocks.js';
import { renderMails } from './mails.js';

function updateClock() {
  const el = document.getElementById('clock');
  if (!el) return;
  el.textContent = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function renderLinks() {
  const grid = document.getElementById('links-grid');
  if (!grid || !CONFIG?.links) return;
  grid.innerHTML = CONFIG.links
    .map(
      (link) => `
      <a class="card" href="${link.url}" target="_blank" rel="noopener">
        ${link.icon ? `<span style="color:var(--accent);display:flex">${link.icon}</span>` : ''}
        <span>${link.name}</span>
      </a>`
    )
    .join('');
}

function refreshWidgets() {
  renderDeals();
  renderGithub();
  renderNews();
  renderStocks();
  renderMails();
  refreshAmbient();
  checkTileStatuses();
}

window.clearAppCache = clearAppCache;

document.addEventListener('keydown', (e) => {
  if (e.altKey && e.shiftKey && (e.key?.toLowerCase() === 'r' || e.code === 'KeyR')) {
    e.preventDefault();
    clearAppCache();
    refreshWidgets();
  }
});

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration failures in unsupported contexts
    });
  });
}

updateClock();
setInterval(updateClock, 1000);
renderLinks();
initLauncher();
initScratchpad();
initAmbient();
initDropBin();
initStatusDots();
refreshWidgets();
registerServiceWorker();

// Silent 5-minute background refresh when tab is active
setInterval(() => {
  if (!document.hidden) refreshWidgets();
}, 5 * 60 * 1000);