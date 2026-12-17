import { cachedFetch } from './cache.js';
import { escapeHtml } from './dom.js';

async function fetchGithub() {
  const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const url = `https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=5`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { items = [] } = await res.json();

  return items.map(({ full_name, html_url, stargazers_count }) => ({
    full_name,
    html_url,
    stargazers_count,
  }));
}

function renderGithubList(list, items) {
  list.innerHTML = items
    .map(
      (repo) => `
        <li>
          <a class="widget-row" href="${repo.html_url}" target="_blank" rel="noopener">
            <span class="row-title">${escapeHtml(repo.full_name)}</span>
            <span class="row-meta">★ ${formatStars(repo.stargazers_count)}</span>
          </a>
        </li>`
    )
    .join('');
}

/**
 * Render GitHub Trending widget with stale-while-revalidate caching.
 */
export async function renderGithub() {
  const list = document.getElementById('github-list');
  if (!list) return;

  let rendered = false;
  const task = cachedFetch('github', fetchGithub, (items) => {
    rendered = true;
    renderGithubList(list, items);
  });

  if (!rendered) {
    list.innerHTML = `<li class="muted">Loading trending repos...</li>`;
  }

  try {
    await task;
  } catch (err) {
    if (!rendered) {
      list.innerHTML = `<li class="muted">Failed to load (${escapeHtml(err.message)})</li>`;
    }
  }
}

function formatStars(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
