import { cachedFetch } from './cache.js';
import { escapeHtml } from './dom.js';

async function fetchNews() {
  const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const ids = (await res.json()).slice(0, 5);
  const stories = await Promise.all(
    ids.map(async (id) => {
      const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
  );

  return stories
    .filter(Boolean)
    .map(({ id, title, url, score }) => ({ id, title, url, score }));
}

function getHostname(url) {
  if (!url) return 'news.ycombinator.com';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'news.ycombinator.com';
  }
}

function renderNewsList(list, stories) {
  list.innerHTML = stories
    .map((item) => {
      const href = item.url || `https://news.ycombinator.com/item?id=${item.id}`;
      const host = getHostname(item.url);
      return `
          <li>
            <a class="widget-row" href="${href}" target="_blank" rel="noopener">
              <span class="row-title">${escapeHtml(item.title)}</span>
              <span class="row-meta">${escapeHtml(host)} • ${item.score}▲</span>
            </a>
          </li>`;
    })
    .join('');
}

/**
 * Render Hacker News widget with stale-while-revalidate caching.
 */
export async function renderNews() {
  const list = document.getElementById('news-list');
  if (!list) return;

  let rendered = false;
  const task = cachedFetch('news', fetchNews, (stories) => {
    rendered = true;
    renderNewsList(list, stories);
  });

  if (!rendered) {
    list.innerHTML = `<li class="muted">Loading top news...</li>`;
  }

  try {
    await task;
  } catch (err) {
    if (!rendered) {
      list.innerHTML = `<li class="muted">Failed to load (${escapeHtml(err.message)})</li>`;
    }
  }
}
