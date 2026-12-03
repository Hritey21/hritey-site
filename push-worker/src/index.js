/* HRITEY daily push sender — Cloudflare Worker.
 *
 * Routes:
 *   GET  /health     -> { ok: true }
 *   POST /subscribe  -> stores a PushSubscription (from app/js/push.js) in KV
 *   DELETE /subscribe-> removes one by endpoint
 * Cron (see wrangler.toml): runs at 22:00 and 23:00 UTC; only sends when it
 * is 15:00 in America/Los_Angeles, so 3 PM Pacific holds across DST.
 *
 * Secrets (never in this repo): VAPID_PRIVATE_KEY via `wrangler secret put`.
 * The matching VAPID public key is a plain var in wrangler.toml and is also
 * the key in app/js/push.js — keep those two in sync.
 */

const text = (s) => new TextEncoder().encode(s);

function b64uToBytes(value) {
  const base64 = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function bytesToB64u(bytes) {
  let raw = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) raw += String.fromCharCode(arr[i]);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function concat(...parts) {
  const list = parts.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p)));
  const out = new Uint8Array(list.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of list) { out.set(p, offset); offset += p.length; }
  return out;
}
async function hmac(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, dataBytes));
}
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', text(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- Web Push payload encryption (RFC 8291, aes128gcm) ---------------------
async function encryptPayload(subscription, payloadText) {
  const uaPublic = b64uToBytes(subscription.keys.p256dh);
  const authSecret = b64uToBytes(subscription.keys.auth);

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const uaKey = await crypto.subtle.importKey(
    'raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey }, ephemeral.privateKey, 256));

  const prkKey = await hmac(authSecret, ecdhSecret);
  const ikm = await hmac(prkKey, concat(text('WebPush: info\u0000'), uaPublic, asPublic, [1]));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(text('Content-Encoding: aes128gcm\u0000'), [1]))).slice(0, 16);
  const nonce = (await hmac(prk, concat(text('Content-Encoding: nonce\u0000'), [1]))).slice(0, 12);

  // One record: plaintext || 0x02 (final-record delimiter), AES-128-GCM.
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey,
    concat(text(payloadText), [2])));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, [asPublic.length], asPublic, ciphertext);
}

// ---- VAPID (RFC 8292): ES256 JWT signed with the private key ---------------
async function vapidAuthorization(env, endpoint) {
  const publicRaw = b64uToBytes(env.VAPID_PUBLIC_KEY);
  const jwk = {
    kty: 'EC', crv: 'P-256',
    x: bytesToB64u(publicRaw.slice(1, 33)),
    y: bytesToB64u(publicRaw.slice(33, 65)),
    d: env.VAPID_PRIVATE_KEY,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = bytesToB64u(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = bytesToB64u(text(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: env.VAPID_SUBJECT || 'https://hritey.com/',
  })));
  const signingInput = `${header}.${claims}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, text(signingInput));
  return `vapid t=${signingInput}.${bytesToB64u(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
}

async function sendPush(env, subscription, payloadObject) {
  const body = await encryptPayload(subscription, JSON.stringify(payloadObject));
  const authorization = await vapidAuthorization(env, subscription.endpoint);
  return fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body,
  });
}

// ---- Daily payload from the shared data file --------------------------------
function pacificDateKey(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function pacificHour(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', hour: 'numeric', hour12: false,
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === 'hour').value);
}

async function buildDailyPayload(env, now) {
  const res = await fetch(env.DATA_URL || 'https://hritey.com/data/days.json', {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`days.json HTTP ${res.status}`);
  const data = await res.json();
  const days = data.days || {};
  const today = pacificDateKey(now);
  const available = Object.keys(days).filter((k) => k <= today).sort();
  const key = days[today] ? today : available[available.length - 1];
  if (!key || !days[key] || !days[key].verses || !days[key].verses.length) return null;
  const verse = days[key].verses[0];
  const site = (env.SITE_URL || 'https://hritey.com').replace(/\/$/, '');
  let body = verse.text || '';
  if (body.length > 140) body = body.slice(0, 137).trimEnd() + '…';
  return {
    date: key,
    payload: {
      title: "Today's Bread",
      ref: verse.ref,
      body: verse.ref ? `${verse.ref} — ${body}` : body,
      icon: `${site}/app/icons/icon-192.png`,
      url: `${site}/app/?date=${key}`,
      date: key,
    },
  };
}

async function runDailySend(env, now) {
  if (pacificHour(now) !== 15) return { skipped: 'not-15:00-pacific' };
  if (!env.PUSH_SUBSCRIPTIONS) throw new Error('PUSH_SUBSCRIPTIONS KV binding is not configured');
  const built = await buildDailyPayload(env, now);
  if (!built) return { skipped: 'no-day-content' };

  const sentKey = `sent:${built.date}`;
  if (await env.PUSH_SUBSCRIPTIONS.get(sentKey)) return { skipped: 'already-sent', date: built.date };

  let sent = 0, removed = 0, failed = 0, cursor;
  do {
    const page = await env.PUSH_SUBSCRIPTIONS.list({ prefix: 'sub:', cursor });
    cursor = page.list_complete ? undefined : page.cursor;
    for (const entry of page.keys) {
      const raw = await env.PUSH_SUBSCRIPTIONS.get(entry.name);
      if (!raw) continue;
      let subscription;
      try { subscription = JSON.parse(raw); } catch { continue; }
      try {
        const res = await sendPush(env, subscription, built.payload);
        if (res.status === 404 || res.status === 410) {
          await env.PUSH_SUBSCRIPTIONS.delete(entry.name);
          removed++;
        } else if (res.ok) sent++;
        else failed++;
      } catch { failed++; }
    }
  } while (cursor);

  await env.PUSH_SUBSCRIPTIONS.put(sentKey, new Date().toISOString(), { expirationTtl: 172800 });
  return { date: built.date, sent, removed, failed };
}

// ---- HTTP routes --------------------------------------------------------------
function corsHeaders(env, request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || 'https://hritey.com')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const allow = allowed.includes(origin) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}
function json(env, request, status, object) {
  return new Response(JSON.stringify(object), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(env, request) },
  });
}

async function handleSubscribe(env, request, remove) {
  if (!env.PUSH_SUBSCRIPTIONS) return json(env, request, 500, { ok: false, error: 'KV not configured' });
  let data;
  try { data = await request.json(); } catch { return json(env, request, 400, { ok: false, error: 'invalid JSON' }); }
  const endpoint = data && data.endpoint;
  if (!endpoint || typeof endpoint !== 'string') {
    return json(env, request, 400, { ok: false, error: 'endpoint required' });
  }
  const key = `sub:${await sha256Hex(endpoint)}`;
  if (remove) {
    await env.PUSH_SUBSCRIPTIONS.delete(key);
    return json(env, request, 200, { ok: true, removed: true });
  }
  let url;
  try { url = new URL(endpoint); } catch { return json(env, request, 400, { ok: false, error: 'invalid endpoint' }); }
  if (url.protocol !== 'https:' || !data.keys || !data.keys.p256dh || !data.keys.auth) {
    return json(env, request, 400, { ok: false, error: 'a full PushSubscription JSON is required' });
  }
  const subscription = {
    endpoint,
    expirationTime: data.expirationTime || null,
    keys: { p256dh: data.keys.p256dh, auth: data.keys.auth },
    createdAt: new Date().toISOString(),
  };
  await env.PUSH_SUBSCRIPTIONS.put(key, JSON.stringify(subscription));
  return json(env, request, 201, { ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }
    if (url.pathname === '/health') return json(env, request, 200, { ok: true, service: 'hritey-push' });
    if (url.pathname === '/subscribe' && request.method === 'POST') return handleSubscribe(env, request, false);
    if (url.pathname === '/subscribe' && request.method === 'DELETE') return handleSubscribe(env, request, true);
    return json(env, request, 404, { ok: false, error: 'not found' });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      runDailySend(env, new Date(event.scheduledTime || Date.now()))
        .then((result) => console.log('daily send', result))
        .catch((err) => console.error('daily send failed', err))
    );
  },
};

// Exported for local verification only; not used by the Worker routes.
export const __test = { encryptPayload, vapidAuthorization, buildDailyPayload, pacificHour, pacificDateKey };
