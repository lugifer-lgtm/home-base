export async function renderStocks() {
  const list = document.getElementById('stocks-list');
  list.innerHTML = `<li class="muted">Loading markets & gold...</li>`;

  try {
    const [cgRes, fxRes] = await Promise.all([
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=pax-gold,tether-gold,bitcoin,ethereum,solana&vs_currencies=inr,usd&include_24hr_change=true'),
      fetch('https://open.er-api.com/v6/latest/USD'),
    ]);

    const cg = await cgRes.json();
    const fx = await fxRes.json();
    const usdInr = fx.rates.INR;

    // 1 PAXG = 1 troy oz of physical fine gold (31.1035g)
    const gold10gInr = Math.round((cg['pax-gold'].inr / 31.1035) * 10);

    const rows = [
      { label: 'GOLD (24K / 10g)', price: `₹${gold10gInr.toLocaleString('en-IN')}`, pct: cg['pax-gold'].inr_24h_change, href: 'https://www.tradingview.com/symbols/XAUUSD/' },
      { label: 'USD / INR', price: `₹${usdInr.toFixed(2)}`, pct: 0, href: 'https://www.tradingview.com/symbols/USDINR/' },
      { label: 'BITCOIN', price: `$${cg.bitcoin.usd.toLocaleString('en-US')}`, pct: cg.bitcoin.usd_24h_change, href: 'https://www.tradingview.com/symbols/BTCUSD/' },
      { label: 'ETHEREUM', price: `$${cg.ethereum.usd.toLocaleString('en-US')}`, pct: cg.ethereum.usd_24h_change, href: 'https://www.tradingview.com/symbols/ETHUSD/' },
      { label: 'SOLANA', price: `$${cg.solana.usd.toLocaleString('en-US')}`, pct: cg.solana.usd_24h_change, href: 'https://www.tradingview.com/symbols/SOLUSD/' },
    ];

    list.innerHTML = rows
      .map(({ label, price, pct, href }) => {
        const up = pct >= 0;
        const color = up ? '#4ade80' : '#f87171';
        const sign = up ? '+' : '';
        return `
          <li>
            <a class="widget-row" href="${href}" target="_blank" rel="noopener">
              <span class="row-title">${label}</span>
              <span class="row-meta" style="color:${color}">${price} (${sign}${pct.toFixed(2)}%)</span>
            </a>
          </li>`;
      })
      .join('');
  } catch (err) {
    list.innerHTML = `<li class="muted">Feed unavailable (${err.message})</li>`;
  }
}