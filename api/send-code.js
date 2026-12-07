const twilio = require('twilio');
const { cors, normalizePhone } = require('./_lib');

module.exports = async (req, res) => {
  if (!cors(req, res)) return;
  const phone = normalizePhone(req.body && req.body.phone);
  if (!phone) return res.status(400).json({ error: 'Enter a US or Canada number, e.g. +1 402 555 0100' });

  try {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await client.verify.v2.services(process.env.TWILIO_VERIFY_SID)
      .verifications.create({ to: phone, channel: 'sms' });
    res.status(200).json({ success: true });
  } catch (err) {
    // Full details go to Vercel logs only; the browser gets a generic message.
    console.error('[send-code]', err && err.code, err && err.status, err && err.message);
    const tooMany = err && (err.status === 429 || err.code === 60203);
    res.status(tooMany ? 429 : 500).json({ error: tooMany ? 'Too many attempts. Try again later.' : 'Could not send the code. Try again later.' });
  }
};
