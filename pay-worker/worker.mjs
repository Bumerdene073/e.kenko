// KENKŌ ⇄ Wire (wire.mn) payment bridge. Cloudflare Worker, deployed separately from the site.
//
//   POST /pay/create   {order_id, phone}  -> {url} hosted checkout on pay.wire.mn
//                      (QPay QR, bank apps, and any loan operators connected in Wire: StorePay, Pocket Zero)
//   GET  /pay/status?order_id=&phone=     -> {payment_status}  (also polls Wire as a webhook fallback)
//   POST /pay/webhook                      <- Wire events, signed with WirePayment-Signature
//
// Secrets (Worker → Settings → Variables and Secrets), never in the site code:
//   WIRE_SECRET_KEY            sk_live_…  from app.wire.mn
//   WIRE_WEBHOOK_SECRET        whsec_…    returned once when the webhook endpoint is created
//   SUPABASE_URL               https://kqwfalavtncvtqksyonp.supabase.co
//   SUPABASE_SERVICE_KEY       Supabase secret / service_role key (server only)
//   ALLOWED_ORIGINS            https://e.kenko.mn,https://kenko-review.kenko-store.pages.dev
//
// The amount always comes from the orders table, never from the browser.

const WIRE_API = 'https://api.wire.mn/v1';
const SIGNATURE_TOLERANCE_S = 300;

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers}});

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return {};
  return {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin'};
}

const digits = v => String(v ?? '').replace(/\D/g, '');
const samePhone = (a, b) => { const x = digits(a), y = digits(b); return x.length >= 6 && x.slice(-8) === y.slice(-8); };

// ---------- Supabase (service key, bypasses RLS: keep queries narrow) ----------
function sbHeaders(env, extra = {}) {
  const key = env.SUPABASE_SERVICE_KEY;
  // New-style sb_secret_ keys go in apikey only; legacy service_role JWTs also need Authorization.
  const h = {apikey: key, 'Content-Type': 'application/json', ...extra};
  if (!String(key).startsWith('sb_secret_')) h.Authorization = `Bearer ${key}`;
  return h;
}
const ORDER_FIELDS = 'id,phone,total_amount,payment_method,payment_status,order_status,wire_payment_intent';

async function getOrder(env, filter) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/orders?${filter}&select=${ORDER_FIELDS}&limit=1`, {headers: sbHeaders(env)});
  if (!r.ok) throw new Error(`supabase_read_${r.status}`);
  return (await r.json())[0] || null;
}
async function patchOrder(env, filter, values) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/orders?${filter}`, {
    method: 'PATCH', headers: sbHeaders(env, {Prefer: 'return=representation'}), body: JSON.stringify(values)});
  if (!r.ok) throw new Error(`supabase_write_${r.status}`);
  return r.json();
}
// Only ever moves pending -> paid, so a late or replayed event cannot undo an admin's change.
async function markPaid(env, order, intent) {
  if (Math.round(Number(order.total_amount)) !== Number(intent.amount) || intent.currency !== 'MNT') {
    console.error('Amount mismatch, not marking paid', {order: order.id, intent: intent.id});
    return false;
  }
  const rows = await patchOrder(env, `id=eq.${order.id}&payment_status=eq.pending`, {payment_status: 'paid'});
  if (!rows.length) { console.warn('Order not pending, left unchanged', {order: order.id}); return false; }
  console.log('Order paid', {order: order.id, intent: intent.id});
  return true;
}

// ---------- Wire ----------
async function wire(env, method, path, body, idempotencyKey) {
  const headers = {Authorization: `Bearer ${env.WIRE_SECRET_KEY}`};
  if (body) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const r = await fetch(WIRE_API + path, {method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000)});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = data?.error?.code || data?.code || r.status;
    console.error('Wire API error', {path, status: r.status, code});
    throw Object.assign(new Error(`wire_${code}`), {status: r.status, code});
  }
  return data;
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifySignature(header, raw, secret, now = Date.now()) {
  const parts = Object.fromEntries(String(header || '').split(',').map(p => p.trim().split('=')).filter(p => p.length === 2));
  const t = Number(parts.t), v1 = String(parts.v1 || '').toLowerCase();
  if (!Number.isFinite(t) || !v1) return false;
  if (Math.abs(now / 1000 - t) > SIGNATURE_TOLERANCE_S) return false;
  return safeEqual(await hmacHex(secret, `${parts.t}.${raw}`), v1);
}

// ---------- Handlers ----------
async function loadCustomerOrder(env, orderId, phone) {
  if (!/^\d{1,18}$/.test(String(orderId || ''))) return {error: json(400, {error: 'Захиалгын дугаар буруу.'})};
  const order = await getOrder(env, `id=eq.${orderId}`);
  if (!order || !samePhone(order.phone, phone)) return {error: json(404, {error: 'Захиалга олдсонгүй.'})};
  return {order};
}

async function handleCreate(request, env) {
  let body;
  try { body = await request.json(); } catch { return json(400, {error: 'JSON шаардлагатай.'}); }
  const {order, error} = await loadCustomerOrder(env, body?.order_id, body?.phone);
  if (error) return error;
  if (order.payment_status === 'paid') return json(200, {paid: true});
  if (order.payment_status !== 'pending' || order.order_status === 'cancelled') return json(409, {error: 'Энэ захиалгыг төлөх боломжгүй.'});
  if (order.payment_method !== 'wire') return json(409, {error: 'Энэ захиалга QPay-ээр төлөгдөхөөр бүртгэгдээгүй.'});

  let intent = null;
  if (order.wire_payment_intent) {
    intent = await wire(env, 'GET', `/payment_intents/${encodeURIComponent(order.wire_payment_intent)}`);
    if (intent.status === 'succeeded') { await markPaid(env, order, intent); return json(200, {paid: true}); }
    // Only a finished-without-payment intent is replaced. requires_action / processing can be a
    // bank-app confirmation or a StorePay / Pocket Zero credit decision still in progress.
    if (['canceled', 'cancelled', 'failed', 'payment_failed', 'expired'].includes(intent.status)) intent = null;
    else if (intent.status !== 'requires_payment_method') return json(200, {processing: true, status: intent.status});
  }
  if (!intent) {
    intent = await wire(env, 'POST', '/payment_intents', {
      amount: Math.round(Number(order.total_amount)), currency: 'MNT',
      description: `KENKŌ захиалга #${order.id}`,
      metadata: {order_id: String(order.id)},
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }, `kenko-order-${order.id}-after-${order.wire_payment_intent || 'none'}`);
    await patchOrder(env, `id=eq.${order.id}`, {wire_payment_intent: intent.id});
  }
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const origin = request.headers.get('Origin') || '';
  const site = new URL(allowed.includes(origin) ? origin : (allowed[0] || 'https://e.kenko.mn'));
  const back = `${site.origin}/checkout.html?order=${order.id}`;
  const session = await wire(env, 'POST', '/checkout/sessions',
    {payment_intent: intent.id, success_url: back, cancel_url: back + '&cancel=1'}, `kenko-session-${intent.id}-${site.host}`);
  if (!/^https:\/\/pay\.wire\.mn\//.test(session.url || '')) throw new Error('wire_bad_session_url');
  return json(200, {url: session.url});
}

async function handleStatus(url, env) {
  const {order, error} = await loadCustomerOrder(env, url.searchParams.get('order_id'), url.searchParams.get('phone'));
  if (error) return error;
  let status = order.payment_status, intentStatus = null;
  if (status === 'pending' && order.wire_payment_intent) {
    const intent = await wire(env, 'GET', `/payment_intents/${encodeURIComponent(order.wire_payment_intent)}`);
    intentStatus = intent.status;
    if (intent.status === 'succeeded' && await markPaid(env, order, intent)) status = 'paid';
  }
  return json(200, {order_id: order.id, payment_status: status, payment_method: order.payment_method,
    total_amount: Number(order.total_amount), intent_status: intentStatus});
}

async function handleWebhook(request, env) {
  const raw = await request.text();
  if (raw.length > 65536) return json(413, {error: 'too large'});
  let event;
  try { event = JSON.parse(raw); } catch { return json(400, {error: 'invalid json'}); }
  if (!env.WIRE_WEBHOOK_SECRET) {
    // First registration: Wire pings before we know the whsec_. Acknowledge only that ping.
    return event?.type === 'endpoint.verification' ? json(200, {ok: true}) : json(503, {error: 'webhook secret not set'});
  }
  if (!await verifySignature(request.headers.get('WirePayment-Signature'), raw, env.WIRE_WEBHOOK_SECRET)) {
    return json(400, {error: 'bad signature'});
  }
  if (event.type !== 'payment_intent.succeeded') return json(200, {ignored: event.type});
  const piId = String(event.data?.id || '');
  if (!/^pi_[A-Za-z0-9_]+$/.test(piId)) return json(200, {ignored: 'no intent'});
  const order = await getOrder(env, `wire_payment_intent=eq.${encodeURIComponent(piId)}`);
  if (!order) { console.warn('No order for intent', piId); return json(200, {ignored: 'unknown intent'}); }
  // Re-read the intent from Wire rather than trusting the event body alone.
  const intent = await wire(env, 'GET', `/payment_intents/${encodeURIComponent(piId)}`);
  if (intent.status === 'succeeded') await markPaid(env, order, intent);
  return json(200, {ok: true});
}

async function handleVerification(request, env) {
  if (request.headers.get('WirePayment-Verification') !== 'true') return json(404, {error: 'not found'});
  const sig = request.headers.get('WirePayment-Signature');
  const valid = env.WIRE_WEBHOOK_SECRET ? await verifySignature(sig, '', env.WIRE_WEBHOOK_SECRET) : null;
  console.log('Webhook verification ping', {signature_valid: valid});
  return json(200, {ok: true});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    const withCors = r => { for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r; };
    try {
      // Wire verifies a new endpoint with a signed GET (WirePayment-Verification: true) and expects 2xx.
      // Answering it changes nothing; the signature check result is only logged.
      if (url.pathname === '/pay/webhook' && request.method === 'GET') return await handleVerification(request, env);
      if (url.pathname === '/pay/webhook' && request.method === 'POST') return await handleWebhook(request, env);
      if (!env.WIRE_SECRET_KEY || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return withCors(json(503, {error: 'Төлбөрийн тохиргоо дутуу байна.'}));
      if (url.pathname === '/pay/create' && request.method === 'POST') return withCors(await handleCreate(request, env));
      if (url.pathname === '/pay/status' && request.method === 'GET') return withCors(await handleStatus(url, env));
      return withCors(json(404, {error: 'not found'}));
    } catch (e) {
      console.error('Unhandled', String(e?.message || e));
      const setup = ['wire_connector_required', 'wire_settlement_account_required'].includes(e?.message);
      return withCors(json(502, {error: setup ? 'Wire дээр төлбөрийн тохиргоо дуусаагүй байна.' : 'Төлбөрийн системд түр алдаа гарлаа. Дахин оролдоно уу.'}));
    }
  },
};

export {verifySignature, hmacHex, samePhone};
