import crypto from 'crypto';
import { HttpError, readJson, withGuards } from '../lib/http.js';
import { enforceRateLimit, visitorKey } from '../lib/rate-limit.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { text } from '../lib/validate.js';

const ROLES = ['Parent', 'Student', 'Alumni', 'Teacher', 'Visitor'];
const LINK = /https?:\/\/|www\./gi;

function cleanFeedback(body) {
  const feedback = {
    request_id: /^[0-9a-f-]{36}$/i.test(body.requestId) ? body.requestId : crypto.randomUUID(),
    name: text(body.name, 'Name', { max: 80 }),
    role: text(body.role, 'Role', { max: 20 }) || 'Visitor',
    contact: text(body.contact, 'Phone or email', { max: 120 }),
    message: text(body.message, 'Message', { max: 1000, min: 5 })
  };
  if (!ROLES.includes(feedback.role)) throw new HttpError(400, 'Please choose a valid role');
  const linksInMessage = (feedback.message.match(LINK) || []).length;
  if (linksInMessage > 2 || `${feedback.name} ${feedback.contact}`.match(LINK)) {
    throw new HttpError(400, 'Please remove the web links and try again');
  }
  return feedback;
}

async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = readJson(req);
  // People never see the "website" box, so only bots fill it in. Don't tell them it was ignored.
  if (body.website) return res.status(200).json({ ok: true, message: 'Inquiry received successfully' });

  const feedback = cleanFeedback(body);
  if (!isSupabaseConfigured()) {
    throw new HttpError(503, 'Messages cannot be sent right now. Please call or email the school.');
  }

  // Many people can share one school or mobile network address, so allow for that.
  await enforceRateLimit(res, `feedback:${visitorKey(req)}`, 10, 60 * 60);
  // Stops a flood sent from many addresses from filling the database.
  await enforceRateLimit(res, 'feedback:all', 200, 60 * 60);

  const { error } = await supabase.from('feedback').insert([feedback]);
  if (error) throw error;
  return res.status(200).json({ ok: true, message: 'Inquiry received successfully' });
}

export default withGuards(handler);
