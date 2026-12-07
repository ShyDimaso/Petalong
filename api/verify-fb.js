// Verifies a Facebook user access token on the server and marks the Supabase profile as fb_verified.
// Needs env: FB_APP_ID, FB_APP_SECRET, SUPABASE_URL (or REACT_APP_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
const { cors, adminClient, userFromRequest } = require('./_lib');

module.exports = async (req, res) => {
  if (!cors(req, res)) return;
  const fbToken = String((req.body && req.body.accessToken) || '');
  const appId = process.env.FB_APP_ID;
  const appSecret = process.env.FB_APP_SECRET;
  if (!fbToken || !appId || !appSecret) return res.status(400).json({ error: 'Not configured' });

  try {
    const dbg = await fetch('https://graph.facebook.com/debug_token?input_token=' + encodeURIComponent(fbToken) +
      '&access_token=' + encodeURIComponent(appId + '|' + appSecret)).then(r => r.json());
    const d = dbg && dbg.data;
    if (!d || !d.is_valid || String(d.app_id) !== String(appId)) return res.status(401).json({ error: 'Invalid Facebook token' });

    const me = await fetch('https://graph.facebook.com/me?fields=name&access_token=' + encodeURIComponent(fbToken)).then(r => r.json());
    const admin = adminClient();
    const user = await userFromRequest(req, admin);
    if (!admin || !user) return res.status(401).json({ error: 'No session' });

    const { error } = await admin.from('profiles').upsert({
      id: user.id, fb_verified: true, fb_verified_at: new Date().toISOString(),
      display_name: (me && me.name) ? String(me.name).slice(0, 80) : null,
    });
    if (error) { console.error('[verify-fb] upsert', error.message); return res.status(500).json({ error: 'Save failed' }); }
    res.status(200).json({ success: true });
  } catch (err) {
    console.error('[verify-fb]', err && err.message);
    res.status(500).json({ error: 'Verification failed' });
  }
};
