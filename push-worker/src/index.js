/* HRITEY daily push sender — Cloudflare Worker.
 *
 * Routes:
 *   GET  /health     -> { ok: true }
 *   POST /subscribe  -> stores a PushSubscription (from app/js/push.js) in KV
 *   DELETE /subscribe-> removes one by endpoint
 * Cron (see wrangler.toml): runs every 15 minutes. Each subscription stores
 * its device time zone (IANA name, default America/Los_Angeles); a run sends to
 * every subscription whose LOCAL hour is 7 and that has not been sent today
 * (its local date), so everyone gets Today's Bread at about 7 AM their own
 * time (Dec 15 2026: moved from 9 AM to 7 AM).
 *
 * The app also reports "done", the last local date the person finished the
 * quiz (sent with the subscription on open and after each quiz). With it:
 *   - Evening nudge (local 7 PM): the day's verse, ONLY if today is not done
 *     yet and the person was active in the last two days (no nagging).
 *   - Lapse note: after 2+ missed days in a row, the 7 AM push is replaced
 *     once per gap by Matthew 11:28 ("Come unto me... and I will give you rest.
 *     Your daily bread is waiting."). Following mornings return to the verse.
 * Subscriptions that never report "done" (older app versions) only get the
 * 7 AM verse. Free-plan friendly: one KV list per run (tz + last-sent local date
 * live in the key metadata), reads/sends only for due subscriptions, and at
 * most MAX_SENDS_PER_RUN sends per run (leftovers go out on the next run,
 * still inside the local 9 o'clock hour).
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

// ---- Time zones ---------------------------------------------------------------
const DEFAULT_TZ = 'America/Los_Angeles';
const SEND_HOUR = 7;            // local hour at which Today's Bread is sent (was 9 until Dec 15 2026)
const EVENING_HOUR = 19;        // local hour for the gentle evening nudge (only if today isn't done)
// Lapse text (Matthew 11:28 KJV, shortened with an ellipsis). Keep in one place.
const LAPSE_TITLE = 'Come unto me';
const LAPSE_BODY = 'Come unto me\u2026 and I will give you rest. Your daily bread is waiting.';
const MAX_SENDS_PER_RUN = 15;   // keeps one run inside free-plan subrequest/CPU limits

function validTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return null;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return null; }
}
const fmtCache = new Map();
function localParts(now, tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: 'numeric', hourCycle: 'h23',
    });
    fmtCache.set(tz, f);
  }
  const parts = f.formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 };
}
function pacificDateKey(now) { return localParts(now, DEFAULT_TZ).date; }
function pacificHour(now) { return localParts(now, DEFAULT_TZ).hour; }
function validDateKey(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; }
function daysBetween(a, b) {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
// Everything the cron needs rides in KV key metadata (one list per run).
function metaOf(sub) {
  return { tz: sub.tz, last: sub.lastSent || '', done: sub.done || '', eve: sub.eveSent || '', lapse: sub.lapseFor || '' };
}
// What (if anything) is due for one subscription right now.
function dueKind(meta, local) {
  const done = validDateKey(meta.done);
  const gap = done ? daysBetween(done, local.date) : null;
  if (local.hour === SEND_HOUR && meta.last !== local.date) {
    if (done && gap >= 3 && meta.lapse !== done) return 'lapse';
    return 'daily';
  }
  if (local.hour === EVENING_HOUR && meta.eve !== local.date && done && gap >= 1 && gap <= 2) return 'evening';
  return null;
}

// ---- Daily payload from the shared data file --------------------------------
async function loadDays(env) {
  const res = await fetch(env.DATA_URL || 'https://hritey.com/data/days.json', {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`days.json HTTP ${res.status}`);
  const data = await res.json();
  return data.days || {};
}

// `today` is the subscriber's LOCAL date (YYYY-MM-DD); if days.json has no entry
// for it yet, the most recent earlier day is used.
function payloadForDate(env, days, today, kind = 'daily') {
  const available = Object.keys(days).filter((k) => k <= today).sort();
  const key = days[today] ? today : available[available.length - 1];
  if (!key || !days[key] || !days[key].verses || !days[key].verses.length) return null;
  const verse = days[key].verses[0];
  const site = (env.SITE_URL || 'https://hritey.com').replace(/\/$/, '');
  let body = verse.text || '';
  if (body.length > 140) body = body.slice(0, 137).trimEnd() + '…';
  const icon = `${site}/app/icons/icon-192.png`;
  const url = `${site}/app/?date=${key}`;
  if (kind === 'lapse') {
    return { date: key, payload: { title: LAPSE_TITLE, ref: 'Matthew 11:28', body: LAPSE_BODY, icon, url, date: key, tag: 'hritey-lapse' } };
  }
  const payload = {
    title: kind === 'evening' ? 'Your daily bread is waiting' : "Today's Bread",
    ref: verse.ref,
    body: verse.ref ? `${verse.ref} — ${body}` : body,
    icon,
    url,
    date: key,
  };
  if (kind === 'evening') payload.tag = `hritey-evening-${key}`;
  return { date: key, payload };
}
async function buildDailyPayload(env, now) {
  return payloadForDate(env, await loadDays(env), pacificDateKey(now));
}

async function runDailySend(env, now) {
  if (!env.PUSH_SUBSCRIPTIONS) throw new Error('PUSH_SUBSCRIPTIONS KV binding is not configured');

  // One list pass; tz + last-sent local date ride in each key's metadata, so
  // no per-subscription read is needed to decide who is due.
  const due = [];
  let total = 0, cursor;
  do {
    const page = await env.PUSH_SUBSCRIPTIONS.list({ prefix: 'sub:', cursor });
    cursor = page.list_complete ? undefined : page.cursor;
    for (const entry of page.keys) {
      total++;
      const meta = entry.metadata || {};
      const tz = validTimeZone(meta.tz) || DEFAULT_TZ;
      const local = localParts(now, tz);
      const kind = dueKind(meta, local);
      if (!kind) continue;
      due.push({ name: entry.name, tz, localDate: local.date, kind });
    }
  } while (cursor);
  if (!due.length) return { subscriptions: total, due: 0 };

  const days = await loadDays(env);
  const batch = due.slice(0, MAX_SENDS_PER_RUN);
  let sent = 0, removed = 0, failed = 0;
  for (const item of batch) {
    const raw = await env.PUSH_SUBSCRIPTIONS.get(item.name);
    if (!raw) continue;
    let subscription;
    try { subscription = JSON.parse(raw); } catch { continue; }
    const built = payloadForDate(env, days, item.localDate, item.kind);
    if (!built) continue;
    try {
      const res = await sendPush(env, subscription, built.payload);
      if (res.status === 404 || res.status === 410) {
        await env.PUSH_SUBSCRIPTIONS.delete(item.name);
        removed++;
        continue;
      }
      if (!res.ok) { failed++; continue; }
      sent++;
      // Remember the local date we sent for, so this subscription is not
      // sent again today (checked from the list metadata above).
      subscription.tz = item.tz;
      if (item.kind === 'evening') subscription.eveSent = item.localDate;
      else subscription.lastSent = item.localDate;
      if (item.kind === 'lapse') subscription.lapseFor = subscription.done || '';
      await env.PUSH_SUBSCRIPTIONS.put(item.name, JSON.stringify(subscription),
        { metadata: metaOf(subscription) });
    } catch { failed++; }
  }
  return { subscriptions: total, due: due.length, attempted: batch.length, sent, removed, failed,
    deferred: due.length - batch.length };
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
  const tz = validTimeZone(data.tz) || null;
  // Existing record (if any): keep its time zone / last-sent date unless the
  // device reports something new; skip the KV write when nothing changed.
  let prev = null;
  const prevRaw = await env.PUSH_SUBSCRIPTIONS.get(key);
  if (prevRaw) { try { prev = JSON.parse(prevRaw); } catch { prev = null; } }
  const finalTz = tz || (prev && validTimeZone(prev.tz)) || DEFAULT_TZ;
  const keys = { p256dh: data.keys.p256dh, auth: data.keys.auth };
  // Last local date the quiz was finished (reported by the app); keep the
  // newer of the stored and reported values.
  let done = validDateKey(data.done) || null;
  const prevDone = prev && validDateKey(prev.done);
  if (prevDone && (!done || prevDone > done)) done = prevDone;
  if (prev && prev.tz === finalTz && prev.keys && prev.keys.p256dh === keys.p256dh && prev.keys.auth === keys.auth
      && (prev.done || null) === done) {
    return json(env, request, 200, { ok: true, unchanged: true, tz: finalTz });
  }
  let lastSent = prev && prev.lastSent ? prev.lastSent : null;
  if (!prev) {
    // Brand-new subscriber: if their local 7 o'clock hour has already begun
    // today, start tomorrow rather than sending a late first push.
    const local = localParts(new Date(), finalTz);
    if (local.hour >= SEND_HOUR) lastSent = local.date;
  }
  const subscription = {
    endpoint,
    expirationTime: data.expirationTime || null,
    keys,
    tz: finalTz,
    lastSent,
    done,
    eveSent: (prev && prev.eveSent) || null,
    lapseFor: (prev && prev.lapseFor) || null,
    createdAt: (prev && prev.createdAt) || new Date().toISOString(),
  };
  await env.PUSH_SUBSCRIPTIONS.put(key, JSON.stringify(subscription),
    { metadata: metaOf(subscription) });
  return json(env, request, prev ? 200 : 201, { ok: true, tz: finalTz });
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
export const __test = { dueKind, daysBetween, payloadForDate, encryptPayload, vapidAuthorization, buildDailyPayload, pacificHour, pacificDateKey, localParts, validTimeZone, runDailySend, handleSubscribe };
