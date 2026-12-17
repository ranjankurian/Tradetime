// Asks for a user ID and password before serving any page or function on the site.
// Set TRADETIME_USER and TRADETIME_PASSWORD in Netlify: Site configuration > Environment variables.
// If they are not set, the site stays locked.
const enc = new TextEncoder();
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}
const deny = (msg) => new Response(msg, {
  status: 401,
  headers: { 'WWW-Authenticate': 'Basic realm="Tradetime", charset="UTF-8"', 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
});

export default async (request, context) => {
  const user = Netlify.env.get('TRADETIME_USER'), pass = Netlify.env.get('TRADETIME_PASSWORD');
  if (!user || !pass) return new Response('Tradetime is locked: set TRADETIME_USER and TRADETIME_PASSWORD in Netlify.', { status: 503, headers: { 'cache-control': 'no-store' } });
  const h = request.headers.get('authorization') || '';
  if (!h.startsWith('Basic ')) return deny('Sign in to see Tradetime.');
  let raw = '';
  try { raw = new TextDecoder().decode(Uint8Array.from(atob(h.slice(6)), (c) => c.charCodeAt(0))); } catch { return deny('Sign in to see Tradetime.'); }
  const i = raw.indexOf(':');
  const okU = await same(raw.slice(0, i), user), okP = await same(raw.slice(i + 1), pass);
  if (i < 0 || !(okU && okP)) return deny('Wrong user ID or password.');
  const res = await context.next();
  res.headers.set('cache-control', 'private, no-store');
  return res;
};

export const config = { path: '/*' };
