const MAILS_URL = 'https://script.google.com/macros/s/AKfycbw2JgMUXLCn5RiVmMcHZPlkPetP3rO9mbdMvNiP1rrRkf6rPtLSWeD7a85we5TLGlGv/exec';

export async function renderMails() {
  const list = document.getElementById('mails-list');
  if (!MAILS_URL.startsWith('http')) {
    list.innerHTML = `<li class="muted">Add your Apps Script URL in js/mails.js</li>`;
    return;
  }

  list.innerHTML = `<li class="muted">Loading college mails...</li>`;

  try {
    const res = await fetch(MAILS_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const mails = await res.json();

    list.innerHTML = mails
      .map(
        (m) => `
        <li>
          <a class="widget-row" href="${m.url}" target="_blank" rel="noopener">
            <span class="row-title" style="${m.unread ? 'font-weight:600;color:#fff' : ''}">${escapeHtml(m.subject)}</span>
            <span class="row-meta">${escapeHtml(m.from)} • ${timeAgo(m.date)}</span>
          </a>
        </li>`
      )
      .join('');
  } catch (err) {
    list.innerHTML = `<li class="muted">Failed to load (${err.message})</li>`;
  }
}

function timeAgo(ms) {
  const mins = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return hrs < 24 ? `${hrs}h` : `${Math.floor(hrs / 24)}d`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
