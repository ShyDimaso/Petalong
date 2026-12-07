const twilio = require('twilio');
const { cors, normalizePhone, checkMobileLine, PHONE_ERRORS } = require('./_lib');

module.exports = async (req, res) => {
  if (!cors(req, res)) return;
  const phone = normalizePhone(req.body && req.body.phone);
  if (!phone) return res.status(400).json({ error: 'Enter a 10-digit US mobile number, e.g. 402 555 0100', code: 'bad_format' });

  // Real SIM-card mobile numbers only. Checked BEFORE sending, so we never pay for SMS to fake numbers.
  const line = await checkMobileLine(phone);
  // If Twilio Lookup itself is unavailable (e.g. trial account quota, error 60627), do not lock everyone out:
  // send the SMS anyway; verify-code records the number as "unchecked". Known non-mobile numbers are always blocked.
  if (!line.ok && line.reason === 'lookup_failed') {
    console.warn('[send-code] lookup unavailable, sending without line check:', line.detail);
  } else if (!line.ok) {
    console.warn('[send-code] rejected', line.reason, line.type || '');
    return res.status(400).json({ error: PHONE_ERRORS[line.reason], code: line.reason });
  }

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
