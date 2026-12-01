// Signed, expiring admin sessions. Fails closed when the server is not configured.
import crypto from 'crypto';

const COOKIE = 'tgms_admin_session';
const MAX_AGE = 8 * 60 * 60; // seconds

export function adminConfig() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const secret = process.env.JWT_SECRET || '';
  if (!email || password.length < 12 || secret.length < 32) return null;
  return { email, password, secret };
}

export function safeEqual(a, b) {
  const hash = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}

// The password is part of the signing key, so changing it ends all old sessions.
function sign(payload, config) {
  const key = JSON.stringify([config.secret, config.email, config.password]);
  return crypto.createHmac('sha256', key).update(payload).digest('base64url');
}

function cookie(value, maxAge) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export function sessionCookie(config) {
  const payload = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return cookie(`${payload}.${sign(payload, config)}`, MAX_AGE);
}

export function clearedCookie() {
  return cookie('', 0);
}

export function isAuthenticated(req) {
  const config = adminConfig();
  if (!config) return false;
  return String(req.headers.cookie || '').split(';').some((part) => {
    const [name, ...rest] = part.trim().split('=');
    if (name !== COOKIE) return false;
    const [expires, signature, extra] = rest.join('=').split('.');
    if (!/^\d+$/.test(expires || '') || !signature || extra !== undefined) return false;
    if (Number(expires) <= Date.now() / 1000) return false;
    return safeEqual(signature, sign(expires, config));
  });
}
