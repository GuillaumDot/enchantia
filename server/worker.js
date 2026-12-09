// server/worker.js — Cloudflare Worker : Douane Zero-Trust + Edge Cache du Trône (< 1 Ko).
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_KEY, APPLE_AUD.
const LIMITS = { carry: 25000, pvpLevel: 100, maxHp: 340 };
const json = (b, st = 200, h = {}) => new Response(JSON.stringify(b), { status: st, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...h } });

async function sb(env, path, init = {}) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`, 'content-type': 'application/json', prefer: 'return=representation', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  return r.status === 204 ? null : r.json();
}

const b64u = (x) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
let JWKS = null, JWKS_AT = 0;
async function appleSub(req, env) { // JWT Apple vérifié (RS256 via JWKS)
  const tok = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const [h, body, sig] = tok.split('.');
  if (!sig) return null;
  const head = JSON.parse(new TextDecoder().decode(b64u(h))), claims = JSON.parse(new TextDecoder().decode(b64u(body)));
  if (!JWKS || Date.now() - JWKS_AT > 3600000) { JWKS = (await (await fetch('https://appleid.apple.com/auth/keys')).json()).keys; JWKS_AT = Date.now(); }
  const jwk = JWKS.find((k) => k.kid === head.kid);
  if (!jwk || head.alg !== 'RS256') return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), new TextEncoder().encode(`${h}.${body}`));
  if (!ok || claims.iss !== 'https://appleid.apple.com' || claims.aud !== env.APPLE_AUD || claims.exp * 1000 < Date.now()) return null;
  return claims.sub;
}

function customs(p) { // CustomsValidator côté serveur (jamais confiance au client)
  const dv = new DataView(new Uint8Array(p.profile || []).buffer);
  if (dv.byteLength !== 64) return 'profile';
  const hp = dv.getUint16(16, true), maxHp = dv.getUint16(18, true), level = dv.getUint8(52), carry = dv.getUint32(40, true);
  if (hp > maxHp || maxHp > LIMITS.maxHp) return 'hp';
  if (carry > LIMITS.carry || level !== p.level) return 'carry_or_level';
  return null;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return json({}, 204, { 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,DELETE' });
    try {
      if (url.pathname === '/throne' && req.method === 'GET') {
        const cache = caches.default, hit = await cache.match(req);
        if (hit) return hit;
        const [t] = await sb(env, 'throne?id=eq.1&select=owner,side,archon_hp,lock_until,v');
        const res = json({ owner: t.owner ? 'claimed' : 'vacant', side: t.side, archonHp: t.archon_hp, lockUntil: t.lock_until ? Date.parse(t.lock_until) : 0, v: t.v }, 200, { 'cache-control': 'public, max-age=15' });
        ctx.waitUntil(cache.put(req, res.clone()));
        return res;
      }
      const sub = await appleSub(req, env);
      if (!sub) return json({ error: 'auth' }, 401);
      if (url.pathname === '/customs' && req.method === 'POST') {
        const p = await req.json(), bad = customs(p);
        if (bad) return json({ ok: false, reason: bad }, 422);
        await sb(env, 'players', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ apple_sub: sub, passport: p.passport, level: p.level, in_zone5: true }) });
        return json({ ok: true, ticket: crypto.randomUUID() });
      }
      if (url.pathname === '/throne/challenge' && req.method === 'POST') {
        const p = await req.json();
        const t = await sb(env, 'rpc/start_duel', { method: 'POST', body: JSON.stringify({ p_sub: sub, p_v: p.v }) });
        return json({ ok: true, duel: true, throne: t });
      }
      if (url.pathname === '/extract' && req.method === 'POST') {
        await sb(env, `players?apple_sub=eq.${encodeURIComponent(sub)}`, { method: 'PATCH', body: JSON.stringify({ in_zone5: false }) });
        return json({ ok: true });
      }
      if (url.pathname === '/account' && req.method === 'DELETE') {
        await sb(env, 'rpc/delete_account', { method: 'POST', body: JSON.stringify({ p_sub: sub }) });
        return json({ ok: true });
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      return json({ error: String(e.message || e) }, 500);
    }
  }
};
