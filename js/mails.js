import { isCampusConfigured, loadCampus } from './campus.js';
import { escapeHtml } from './dom.js';

/**
 * Render college mails widget using the shared campus stale-while-revalidate cache.
 */
export async function renderMails() {
  const list = document.getElementById('mails-list');
  if (!list) return;

  if (!isCampusConfigured()) {
    list.innerHTML = `<li class="muted">Add your Apps Script URL in js/campus.js</li>`;
    return;
  }

  let rendered = false;
  const loadPromise = loadCampus(({ mails }) => {
    rendered = true;
    renderMailsList(list, mails);
  });

  if (!rendered) {
    list.innerHTML = `<li class="muted">Loading college mails...</li>`;
  }

  try {
    await loadPromise;
  } catch (err) {
    if (!rendered) {
      list.innerHTML = `<li class="muted">Failed to load (${escapeHtml(err.message)})</li>`;
    }
  }
}

function renderMailsList(list, mails) {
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
}

function timeAgo(ms) {
  const mins = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return hrs < 24 ? `${hrs}h` : `${Math.floor(hrs / 24)}d`;
}
