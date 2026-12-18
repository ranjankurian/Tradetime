// Your IBKR positions with live prices, at /.netlify/functions/positions. Needs the site's user ID and password.
// Netlify environment variables (Site configuration > Environment variables):
//   TRADETIME_USER, TRADETIME_PASSWORD  - the sign-in for this data
//   IBKR_FLEX_TOKEN, IBKR_FLEX_QUERY_ID - an IBKR Flex Web Service token and an Activity Flex Query with Open Positions
// Positions come from the Flex query (as of IBKR's last statement); prices and day change are live from Yahoo Finance.
const FLEX = 'https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36' };
const enc = new TextEncoder();
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', ...h } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}
async function authorized(req) {
  const user = process.env.TRADETIME_USER, pass = process.env.TRADETIME_PASSWORD;
  if (!user || !pass) return null;
  const h = req.headers.get('authorization') || '';
  if (!h.startsWith('Basic ')) return false;
  let raw = '';
  try { raw = Buffer.from(h.slice(6), 'base64').toString('utf8'); } catch { return false; }
  const i = raw.indexOf(':');
  if (i < 0) return false;
  const [a, b] = await Promise.all([same(raw.slice(0, i), user), same(raw.slice(i + 1), pass)]);
  return a && b;
}

const tag = (xml, t) => (xml.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1];
const attrs = (s) => { const o = {}; for (const m of s.matchAll(/(\w+)="([^"]*)"/g)) o[m[1]] = m[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'"); return o; };

let flexCache = null; // { at, positions }
async function flexPositions() {
  if (flexCache && Date.now() - flexCache.at < 15 * 60e3) return flexCache;
  const t = process.env.IBKR_FLEX_TOKEN, q = process.env.IBKR_FLEX_QUERY_ID;
  if (!t || !q) throw Object.assign(new Error('IBKR Flex token or query ID is not set'), { code: 'not_configured' });
  const r = await fetch(`${FLEX}/SendRequest?t=${encodeURIComponent(t)}&q=${encodeURIComponent(q)}&v=3`, { headers: UA });
  const x = await r.text();
  const ref = tag(x, 'ReferenceCode');
  if (!ref) throw new Error(`IBKR: ${tag(x, 'ErrorMessage') || 'no reference code'}`);
  let s = '';
  for (let n = 0; n < 4; n++) {
    await sleep(n ? 2000 : 1000);
    s = await (await fetch(`${FLEX}/GetStatement?t=${encodeURIComponent(t)}&q=${encodeURIComponent(ref)}&v=3`, { headers: UA })).text();
    if (!/<FlexStatementResponse/.test(s) || !/<Status>Warn<\/Status>|1019/.test(s)) break; // 1019: still generating
  }
  if (!/<FlexQueryResponse/.test(s)) throw new Error(`IBKR: ${tag(s, 'ErrorMessage') || 'statement not ready'}`);
  const positions = [...s.matchAll(/<OpenPosition\s([^>]*?)\/?>/g)].map((m) => attrs(m[1]))
    .filter((a) => !a.levelOfDetail || a.levelOfDetail === 'SUMMARY')
    .map((a) => ({
      contract_id: +a.conid, symbol: a.symbol, contract_description: a.description && a.assetCategory !== 'STK' ? a.description : a.symbol,
      position: +a.position, market_price: +a.markPrice, market_value: +a.positionValue, currency: a.currency,
      average_price: +(a.costBasisPrice || a.openPrice), unrealized_pnl: +a.fifoPnlUnrealized, asset_class: a.assetCategory,
      exchange: a.listingExchange || '', multiplier: +(a.multiplier || 1),
    }));
  const asOf = attrs((s.match(/<FlexStatement\s([^>]*)>/) || [])[1] || '').whenGenerated || null;
  flexCache = { at: Date.now(), positions, asOf };
  return flexCache;
}

function ysym(p) {
  if (p.asset_class !== 'STK' && p.asset_class !== 'ETF') return null;
  const s = String(p.symbol || '').trim().replace(/[ .]/g, '-');
  if (!s) return null;
  const ex = p.exchange.toUpperCase();
  if (ex.startsWith('LSE')) return s + '.L';
  if (ex === 'NSE') return s + '.NS';
  if (ex === 'BSE') return s + '.BO';
  return s;
}
async function yahoo(sym) {
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    try {
      const r = await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m`, { headers: UA });
      if (!r.ok) continue;
      const m = (await r.json())?.chart?.result?.[0]?.meta;
      const last = +m?.regularMarketPrice, prev = +(m?.chartPreviousClose ?? m?.previousClose);
      if (isFinite(last) && isFinite(prev)) return { last, ch: last - prev, cp: prev ? (last - prev) / prev * 100 : 0 };
    } catch {}
  }
  return null;
}

export default async (req) => {
  const ok = await authorized(req);
  if (ok === null) return json({ error: 'not_configured', message: 'Set TRADETIME_USER and TRADETIME_PASSWORD in Netlify.' }, 503);
  if (!ok) return json({ error: 'unauthorized' }, 401);
  try {
    const { positions, asOf } = await flexPositions();
    const snap = {};
    await Promise.all(positions.map(async (p) => { const y = ysym(p); if (y) { const q = await yahoo(y); if (q) snap[p.contract_id] = q; } }));
    return json({ positions, snap, asOf });
  } catch (e) {
    return json({ error: e.code || 'ibkr_error', message: e.message }, 502);
  }
};
