// Проверяет токен Facebook на сервере и выдаёт постоянный вход PetAlong.
const issueSession = require('./_session');

const APP_ID = process.env.FACEBOOK_APP_ID || '1649000143071192';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { accessToken } = req.body || {};
  if (!accessToken) return res.status(400).json({ error: 'accessToken required' });

  try {
    const tok = encodeURIComponent(accessToken);
    // токен должен быть выдан именно нашему приложению Facebook
    const appR = await fetch(`https://graph.facebook.com/v21.0/app?access_token=${tok}`);
    const app = await appR.json();
    if (!appR.ok || String(app.id) !== APP_ID) return res.status(401).json({ error: 'Invalid Facebook token' });

    const meR = await fetch(`https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${tok}`);
    const me = await meR.json();
    if (!meR.ok || !me.id) return res.status(401).json({ error: 'Invalid Facebook token' });

    const token_hash = await issueSession(`fb-${me.id}`, me.name);
    res.status(200).json({ token_hash });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
