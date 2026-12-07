const twilio = require('twilio');
const { cors, normalizePhone, adminClient, userFromRequest } = require('./_lib');

module.exports = async (req, res) => {
  if (!cors(req, res)) return;
  const phone = normalizePhone(req.body && req.body.phone);
  const code = String((req.body && req.body.code) || '').trim();
  if (!phone || !/^\d{4,10}$/.test(code)) return res.status(400).json({ error: 'Phone and code required' });

  try {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const result = await client.verify.v2.services(process.env.TWILIO_VERIFY_SID)
      .verificationChecks.create({ to: phone, code });
    if (result.status !== 'approved') return res.status(400).json({ error: 'Invalid code' });

    // Mark the Supabase profile as phone-verified. The phone number itself is NOT stored.
    const admin = adminClient();
    const user = await userFromRequest(req, admin);
    if (admin && user) {
      const { error } = await admin.from('profiles')
        .upsert({ id: user.id, phone_verified: true, phone_verified_at: new Date().toISOString() });
      if (error) console.error('[verify-code] profile upsert', error.message);
    }
    res.status(200).json({ success: true, profileUpdated: !!(admin && user) });
  } catch (err) {
    console.error('[verify-code]', err && err.code, err && err.message);
    res.status(500).json({ error: 'Could not check the code. Try again.' });
  }
};
