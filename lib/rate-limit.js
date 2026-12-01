// Rate limits. Supabase holds the shared count (run supabase_rate_limits.sql).
// Each server also keeps its own count, which still applies if Supabase is unavailable.
import crypto from 'crypto';
import { isIPv6 } from 'net';
import { HttpError } from './http.js';
import { supabase, isSupabaseConfigured } from './supabase.js';

const MAX_KEYS = 5000;
const memory = new Map();

function clientAddress(req) {
  // Vercel overwrites this header, so visitors cannot fake it. Elsewhere it is not trusted.
  const forwarded = process.env.VERCEL ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
  const address = forwarded || req.socket?.remoteAddress || 'unknown';
  if (!isIPv6(address) || address.includes('.')) return address.replace(/^::ffff:/i, '');
  // One IPv6 user usually controls a whole /64, so count the /64 as one visitor.
  const [head, tail] = address.split('%')[0].toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const groups = tail === undefined ? start : [...start, ...Array(8 - start.length - end.length).fill('0'), ...end];
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
}

// Addresses are stored only as keyed hashes.
export function visitorKey(req) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET || 'local').update(clientAddress(req)).digest('hex');
}

function hitMemory(key, limit, windowSeconds) {
  const now = Date.now();
  if (!memory.has(key) && memory.size >= MAX_KEYS) {
    for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
    if (memory.size >= MAX_KEYS) memory.delete(memory.keys().next().value);
  }
  let entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { hits: 0, resetAt: now + windowSeconds * 1000 };
    memory.set(key, entry);
  }
  entry.hits += 1;
  return entry.hits <= limit ? 0 : Math.ceil((entry.resetAt - now) / 1000);
}

async function hitDatabase(key, limit, windowSeconds) {
  if (!isSupabaseConfigured()) return 0;
  try {
    const { data, error } = await supabase
      .rpc('check_rate_limit', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds })
      .abortSignal(AbortSignal.timeout(2500));
    if (error) throw error;
    return Number(data) || 0;
  } catch (err) {
    console.warn('Shared rate limit unavailable (run supabase_rate_limits.sql):', err.message);
    return 0;
  }
}

export async function enforceRateLimit(res, key, limit, windowSeconds) {
  const wait = hitMemory(key, limit, windowSeconds) || await hitDatabase(key, limit, windowSeconds);
  if (wait > 0) {
    res.setHeader('Retry-After', String(wait));
    throw new HttpError(429, `Too many attempts. Please try again in ${Math.ceil(wait / 60)} minute(s).`);
  }
}
