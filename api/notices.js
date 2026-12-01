import { isAuthenticated } from '../lib/auth.js';
import { HttpError, readJson, withGuards } from '../lib/http.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { date, text } from '../lib/validate.js';

async function handler(req, res) {
  if (req.method === 'GET') {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('notices')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false });

        if (!error && data) return res.status(200).json({ notices: data });
      } catch (e) {}
    }
    return res.status(200).json({ notices: [] });
  }

  if (req.method === 'POST') {
    if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!isSupabaseConfigured()) throw new HttpError(503, 'Supabase not configured');

    const body = readJson(req);
    const title = text(body.title, 'Title', { min: 1 });
    const { data, error } = await supabase
      .from('notices')
      .insert([{
        title,
        detail: text(body.detail, 'Details', { max: 5000 }) || title,
        date: body.date ? date(body.date) : new Date().toISOString().slice(0, 10),
        is_active: true
      }])
      .select()
      .single();

    if (error) throw error;
    return res.status(201).json({ notice: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}

export default withGuards(handler);
