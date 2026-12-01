import { adminConfig, safeEqual, sessionCookie } from '../auth.js';
import { readJson } from '../http.js';
import { enforceRateLimit, visitorKey } from '../rate-limit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, password } = readJson(req);

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password ||
      email.length > 254 || password.length > 256) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const config = adminConfig();
  if (!config) {
    console.error('Admin login disabled: set ADMIN_EMAIL, ADMIN_PASSWORD (12+ characters) and JWT_SECRET (32+ characters).');
    return res.status(503).json({ error: 'Admin login is not configured on the server.' });
  }

  // Count each attempt before checking it, so parallel guesses cannot get around the limit.
  // The limit is per address, so an attacker cannot lock the real admin out from elsewhere.
  await enforceRateLimit(res, `login:${visitorKey(req)}`, 8, 15 * 60);

  const emailOk = safeEqual(email.trim().toLowerCase(), config.email);
  const passwordOk = safeEqual(password, config.password);
  if (emailOk && passwordOk) {
    res.setHeader('Set-Cookie', sessionCookie(config));
    return res.status(200).json({
      success: true,
      user: { email: config.email, role: 'superadmin' }
    });
  }

  return res.status(401).json({ error: 'Invalid credentials. Please check your email and password.' });
}
