const twilio = require('twilio');
const { cors, normalizePhone, adminClient, userFromRequest, checkMobileLine } = require('./_lib');

module.exports = async (req, res) => {
  if (!cors(req, res)) return;
  const phone = normalizePhone(req.body && req.body.phone);
  const code = String((req.body && req.body.code) || '').trim();
  if (!phone || !/^\d{4,10}$/.test(code)) return res.status(400).json({ error: 'Phone and code required' });

  const admin = adminClient();
  const user = await userFromRequest(req, admin);
  if (!admin || !user) return res.status(401).json({ error: 'Session expired. Refresh the page and try again.' });

  try {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const result = await client.verify.v2.services(process.env.TWILIO_VERIFY_SID)
      .verificationChecks.create({ to: phone, code });
    if (result.status !== 'approved') return res.status(400).json({ error: 'Invalid code' });

    // One phone = one active account: if this number was verified on another account, it moves here.
    await admin.from('profiles').update({ phone: null, phone_verified: false, phone_line_type: null })
      .eq('phone', phone).neq('id', user.id);
    // Record the real line type. "unchecked" = Twilio Lookup was unavailable (trial account); re-check later.
    const line = await checkMobileLine(phone);
    if (!line.ok && line.reason !== 'lookup_failed') return res.status(400).json({ error: 'Use a mobile number with a SIM card.', code: line.reason });
    const { error } = await admin.from('profiles').upsert({
      id: user.id, phone, phone_line_type: line.ok ? 'mobile' : 'unchecked', phone_verified: true, phone_verified_at: new Date().toISOString(),
    });
    if (error) { console.error('[verify-code] profile upsert', error.message); return res.status(500).json({ error: 'Save failed. Try again.' }); }
    res.status(200).json({ success: true });
  } catch (err) {
    console.error('[verify-code]', err && err.code, err && err.message);
    res.status(500).json({ error: 'Could not check the code. Try again.' });
  }
};
