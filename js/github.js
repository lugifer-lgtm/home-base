export async function renderGithub() {
  const list = document.getElementById('github-list');
  list.innerHTML = `<li class="muted">Loading trending repos...</li>`;

  const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const url = `https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=5`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { items = [] } = await res.json();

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
  } catch (err) {
    list.innerHTML = `<li class="muted">Failed to load (${err.message})</li>`;
  }
}

function formatStars(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}