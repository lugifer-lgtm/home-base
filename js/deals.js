import { cachedFetch } from './cache.js';
import { escapeHtml } from './dom.js';

async function fetchDeals() {
  const feedUrl = encodeURIComponent('https://www.reddit.com/r/FreeGameFindings/new/.rss');
  const api = `https://api.rss2json.com/v1/api.json?rss_url=${feedUrl}`;

  const res = await fetch(api);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.status !== 'ok') throw new Error(data.message || 'Feed error');

  return data.items.slice(0, 5).map(({ title, link }) => ({ title, link }));
}

function renderDealsList(list, items) {
  list.innerHTML = items
    .map(
      (item) => `
        <li>
          <a class="widget-row" href="${item.link}" target="_blank" rel="noopener">
            <span class="row-title">${escapeHtml(decodeHtml(item.title))}</span>
            <span class="row-meta">r/FreeGameFindings</span>
          </a>
        </li>`
    )
    .join('');
}

/**
 * Render Deal Radar widget with stale-while-revalidate caching.
 */
export async function renderDeals() {
  const list = document.getElementById('deals-list');
  if (!list) return;

  let rendered = false;
  const task = cachedFetch('deals', fetchDeals, (items) => {
    rendered = true;
    renderDealsList(list, items);
  });

  if (!rendered) {
    list.innerHTML = `<li class="muted">Scanning deals...</li>`;
  }

  try {
    await task;
  } catch (err) {
    if (!rendered) {
      list.innerHTML = `<li class="muted">Deals unavailable (${escapeHtml(err.message)})</li>`;
    }
  }
}

function decodeHtml(str) {
  const txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}
