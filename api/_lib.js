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

module.exports = { cors, normalizePhone, adminClient, userFromRequest };
