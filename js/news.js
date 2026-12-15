export async function renderNews() {
  const list = document.getElementById('news-list');
  list.innerHTML = `<li class="muted">Loading top news...</li>`;

  try {
    const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const ids = (await res.json()).slice(0, 5);
    const stories = await Promise.all(
      ids.map((id) =>
        fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json())
      )
    );

    list.innerHTML = stories
      .map((item) => {
        const href = item.url || `https://news.ycombinator.com/item?id=${item.id}`;
        const host = item.url ? new URL(item.url).hostname.replace(/^www\./, '') : 'news.ycombinator.com';
        return `
          <li>
            <a class="widget-row" href="${href}" target="_blank" rel="noopener">
              <span class="row-title">${escapeHtml(item.title)}</span>
              <span class="row-meta">${escapeHtml(host)} • ${item.score}▲</span>
            </a>
          </li>`;
      })
      .join('');
  } catch (err) {
    list.innerHTML = `<li class="muted">Failed to load (${err.message})</li>`;
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}