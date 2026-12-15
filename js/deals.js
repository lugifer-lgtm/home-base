export async function renderDeals() {
  const list = document.getElementById('deals-list');
  list.innerHTML = `<li class="muted">Scanning deals...</li>`;

  const feedUrl = encodeURIComponent('https://www.reddit.com/r/FreeGameFindings/new/.rss');
  const api = `https://api.rss2json.com/v1/api.json?rss_url=${feedUrl}`;

  try {
    const res = await fetch(api);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.status !== 'ok') throw new Error(data.message || 'Feed error');

    const items = data.items.slice(0, 5);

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
  } catch (err) {
    list.innerHTML = `<li class="muted">Deals unavailable (${err.message})</li>`;
  }
}

function decodeHtml(str) {
  const txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}