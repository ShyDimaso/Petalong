// Общий помощник для входа (файл с "_" — это не адрес API, Vercel его не публикует).
// Один Facebook-аккаунт или один номер телефона = всегда один и тот же пользователь Supabase.
// Возвращает одноразовый token_hash; браузер меняет его на сессию через supabase.auth.verifyOtp.
const { createClient } = require('@supabase/supabase-js');

module.exports = async function issueSession(key, displayName) {
  const url = process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('Server not configured: SUPABASE_SERVICE_ROLE_KEY');

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  // Технический адрес, письма на него не отправляются.
  const email = `${key}@users.petalonggo.com`;

  const { error: createErr } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { login: key.split('-')[0], name: displayName || null },
  });
  if (createErr && !/already|registered|exists/i.test(createErr.message || '')) throw createErr;

  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  return data.properties.hashed_token;
};
