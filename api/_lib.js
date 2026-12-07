// Shared helpers for PetAlong serverless functions (Vercel, Node 18+).
// Files starting with "_" are not exposed as routes by Vercel.
const { createClient } = require('@supabase/supabase-js');

// Only our own site may call these endpoints from a browser.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://petalonggo.com,https://www.petalonggo.com')
  .split(',').map(s => s.trim()).filter(Boolean);

function cors(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') { res.status(200).end(); return false; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return false; }
  // Browsers always send Origin on cross-site POST; reject foreign sites. Same-origin requests may omit it.
  if (origin && !ALLOWED_ORIGINS.includes(origin)) { res.status(403).json({ error: 'Forbidden' }); return false; }
  return true;
}

// Strict E.164 check. Only countries listed in SMS_ALLOWED_PREFIXES get SMS (default: +1 = USA/Canada).
// This is the main protection against SMS-pumping fraud, which bills the site owner per SMS.
function normalizePhone(raw) {
  let phone = String(raw || '').replace(/[^\d+]/g, '');
  // US/Canada by default: 10 digits (or 1 + 10 digits) without "+" become +1XXXXXXXXXX.
  if (!phone.startsWith('+')) {
    if (/^\d{10}$/.test(phone)) phone = '+1' + phone;
    else if (/^1\d{10}$/.test(phone)) phone = '+' + phone;
  }
  if (!/^\+[1-9]\d{9,14}$/.test(phone)) return null;
  const prefixes = (process.env.SMS_ALLOWED_PREFIXES || '+1').split(',').map(s => s.trim());
  if (!prefixes.some(p => phone.startsWith(p))) return null;
  if (phone.startsWith('+1') && phone.length !== 12) return null; // NANP numbers are exactly +1 and 10 digits
  return phone;
}

// Service-role client (server only). Returns null if env vars are missing, so SMS still works without it.
function adminClient() {
  const url = process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Who is calling? Validates the Supabase access token from the Authorization header.
async function userFromRequest(req, admin) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token || !admin) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data || !data.user) return null;
  return data.user;
}

// Is this a real SIM-card mobile number? Uses Twilio Lookup v2 Line Type Intelligence ($0.008 per check).
// Blocks internet numbers (Google Voice, TextNow = "nonFixedVoip"), landlines, toll-free, and non-US numbers.
// Returns { ok: true, type, carrier } or { ok: false, reason: 'not_mobile' | 'not_us' | 'lookup_failed', type }.
async function checkMobileLine(phone, fetchImpl) {
  const f = fetchImpl || fetch;
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return { ok: false, reason: 'lookup_failed', detail: 'no_credentials' };
  try {
    const r = await f('https://lookups.twilio.com/v2/PhoneNumbers/' + encodeURIComponent(phone) + '?Fields=line_type_intelligence', {
      headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + token).toString('base64') },
    });
    const j = await r.json();
    if (!r.ok) { console.error('[lookup] http', r.status, j && j.code); return { ok: false, reason: 'lookup_failed', detail: 'http ' + r.status + ' twilio ' + (j && j.code) }; }
    if (j.valid === false) return { ok: false, reason: 'not_mobile', type: 'invalid' };
    if (j.country_code && j.country_code !== 'US') return { ok: false, reason: 'not_us', type: j.country_code };
    const lti = j.line_type_intelligence || {};
    if (lti.error_code) { console.error('[lookup] lti error', lti.error_code); return { ok: false, reason: lti.error_code === 60601 ? 'not_us' : 'lookup_failed', detail: 'lti ' + lti.error_code }; }
    if (lti.type !== 'mobile') return { ok: false, reason: 'not_mobile', type: lti.type || 'unknown' };
    return { ok: true, type: 'mobile', carrier: lti.carrier_name || null };
  } catch (e) {
    console.error('[lookup]', e && e.message);
    return { ok: false, reason: 'lookup_failed', detail: 'exception' };
  }
}

const PHONE_ERRORS = {
  not_mobile: 'Use a mobile number with a SIM card. Internet numbers (Google Voice, TextNow and similar) and landlines are not accepted.',
  not_us: 'Only US mobile numbers are accepted.',
  lookup_failed: 'Could not check this number right now. Try again in a minute.',
};

module.exports = { cors, normalizePhone, adminClient, userFromRequest, checkMobileLine, PHONE_ERRORS };
