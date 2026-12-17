import { cachedFetch } from './cache.js';
import { escapeHtml } from './dom.js';

async function fetchStocks() {
  const [cgRes, fxRes] = await Promise.all([
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=pax-gold,tether-gold,bitcoin,ethereum,solana&vs_currencies=inr,usd&include_24hr_change=true'),
    fetch('https://open.er-api.com/v6/latest/USD'),
  ]);

  if (!cgRes.ok) throw new Error(`HTTP ${cgRes.status}`);
  if (!fxRes.ok) throw new Error(`HTTP ${fxRes.status}`);

  const cg = await cgRes.json();
  const fx = await fxRes.json();
  const usdInr = fx.rates.INR;

  // 1 PAXG = 1 troy oz of physical fine gold (31.1035g)
  const gold10gInr = Math.round((cg['pax-gold'].inr / 31.1035) * 10);

  return [
    { label: 'GOLD (24K / 10g)', price: `₹${gold10gInr.toLocaleString('en-IN')}`, pct: cg['pax-gold'].inr_24h_change, href: 'https://www.tradingview.com/symbols/XAUUSD/' },
    { label: 'USD / INR', price: `₹${usdInr.toFixed(2)}`, pct: 0, href: 'https://www.tradingview.com/symbols/USDINR/' },
    { label: 'BITCOIN', price: `$${cg.bitcoin.usd.toLocaleString('en-US')}`, pct: cg.bitcoin.usd_24h_change, href: 'https://www.tradingview.com/symbols/BTCUSD/' },
    { label: 'ETHEREUM', price: `$${cg.ethereum.usd.toLocaleString('en-US')}`, pct: cg.ethereum.usd_24h_change, href: 'https://www.tradingview.com/symbols/ETHUSD/' },
    { label: 'SOLANA', price: `$${cg.solana.usd.toLocaleString('en-US')}`, pct: cg.solana.usd_24h_change, href: 'https://www.tradingview.com/symbols/SOLUSD/' },
  ];
}

function renderStocksList(list, rows) {
  list.innerHTML = rows
    .map(({ label, price, pct, href }) => {
      const up = pct >= 0;
      const color = up ? '#4ade80' : '#f87171';
      const sign = up ? '+' : '';
      return `
          <li>
            <a class="widget-row" href="${href}" target="_blank" rel="noopener">
              <span class="row-title">${escapeHtml(label)}</span>
              <span class="row-meta" style="color:${color}">${escapeHtml(price)} (${sign}${pct.toFixed(2)}%)</span>
            </a>
          </li>`;
    })
    .join('');
}

/**
 * Render Stocks & Gold widget with stale-while-revalidate caching.
 */
export async function renderStocks() {
  const list = document.getElementById('stocks-list');
  if (!list) return;

  let rendered = false;
  const task = cachedFetch('stocks', fetchStocks, (rows) => {
    rendered = true;
    renderStocksList(list, rows);
  });

  if (!rendered) {
    list.innerHTML = `<li class="muted">Loading markets & gold...</li>`;
  }

  try {
    await task;
  } catch (err) {
    if (!rendered) {
      list.innerHTML = `<li class="muted">Feed unavailable (${escapeHtml(err.message)})</li>`;
    }
  }
}
