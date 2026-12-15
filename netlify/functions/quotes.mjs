// Latest price and previous close for the indices on the page, at /.netlify/functions/quotes.
// Tries Yahoo Finance first, then CNBC's quote service. Index data may be delayed.
const SYMBOLS = { '^NSEI': '.NSEI', '^IXIC': '.IXIC' }; // Yahoo symbol -> CNBC symbol
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36', Accept: 'application/json' };
const num = (v) => (v == null ? NaN : typeof v === 'number' ? v : parseFloat(String(v).replace(/[,%+]/g, '')));

async function yahoo(sym, host) {
  const r = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m`, { headers: UA });
  if (!r.ok) throw new Error(`yahoo ${r.status}`);
  const m = (await r.json())?.chart?.result?.[0]?.meta;
  const q = { price: num(m?.regularMarketPrice), prev: num(m?.chartPreviousClose ?? m?.previousClose), src: 'Yahoo Finance' };
  if (!isFinite(q.price) || !isFinite(q.prev)) throw new Error('yahoo no data');
  return q;
}

async function cnbcAll() {
  const syms = Object.values(SYMBOLS).join('|');
  const r = await fetch(`https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(syms)}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`, { headers: UA });
  if (!r.ok) throw new Error(`cnbc ${r.status}`);
  const j = await r.json();
  let list = j?.FormattedQuoteResult?.FormattedQuote || [];
  if (!Array.isArray(list)) list = [list];
  const out = {};
  for (const q of list) {
    const price = num(q.last), prev = num(q.previous_day_closing);
    if (isFinite(price) && isFinite(prev)) out[q.symbol] = { price, prev, src: 'CNBC' };
  }
  return out;
}

export default async () => {
  const out = {}, errs = [];
  await Promise.all(Object.keys(SYMBOLS).map(async (s) => {
    for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
      try { out[s] = await yahoo(s, host); return; } catch (e) { errs.push(`${s} ${host}: ${e.message}`); }
    }
  }));
  if (Object.keys(SYMBOLS).some((s) => !out[s])) {
    try {
      const c = await cnbcAll();
      for (const [y, cs] of Object.entries(SYMBOLS)) if (!out[y] && c[cs]) out[y] = c[cs];
    } catch (e) { errs.push(`cnbc: ${e.message}`); }
  }
  for (const s of Object.keys(SYMBOLS)) if (!out[s]) out[s] = null;
  if (errs.length) out._errors = errs;
  return new Response(JSON.stringify(out), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=30', 'access-control-allow-origin': '*' },
  });
};
