import { adminConfig, safeEqual, sessionCookie } from '../auth.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const { email, password } = body;

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const config = adminConfig();
  if (!config) {
    console.error('Admin login disabled: set ADMIN_EMAIL, ADMIN_PASSWORD (12+ characters) and JWT_SECRET (32+ characters).');
    return res.status(503).json({ error: 'Admin login is not configured on the server.' });
  }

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
