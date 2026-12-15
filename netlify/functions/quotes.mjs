// Returns the latest price and previous close for the indices shown on the page.
// Served at /.netlify/functions/quotes on Netlify. Data from Yahoo Finance (delayed for some markets).
const SYMBOLS = ['^NSEI', '^IXIC'];

async function quote(sym) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m`;
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Tradetime)' } });
  if (!r.ok) throw new Error(`${sym}: HTTP ${r.status}`);
  const m = (await r.json())?.chart?.result?.[0]?.meta;
  if (!m) throw new Error(`${sym}: no data`);
  return {
    price: m.regularMarketPrice,
    prev: m.chartPreviousClose ?? m.previousClose,
    time: m.regularMarketTime,
  };
}

export default async () => {
  const out = {};
  await Promise.all(SYMBOLS.map(async (s) => {
    try { out[s] = await quote(s); } catch (e) { out[s] = null; }
  }));
  return new Response(JSON.stringify(out), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=30' },
  });
};
