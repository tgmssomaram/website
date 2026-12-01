import { isAuthenticated } from '../auth.js';
import { readJson } from '../http.js';
import { updateProfile } from '../profile-store.js';
import { bool, date, id as validId, pick, text } from '../validate.js';
import { supabase, isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';

const RULES = {
  title: (v) => text(v, 'Title', { min: 1 }),
  detail: (v) => text(v, 'Details', { max: 5000 }),
  date: (v) => date(v),
  is_active: (v) => bool(v, 'Active')
};

async function syncNoticesToSchoolProfile() {
  if (!isSupabaseConfigured()) return;
  try {
    const { data: items, error } = await supabase
      .from('notices')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const formattedNotices = items.map(n => ({
      id: n.id,
      title: n.title,
      detail: n.detail || n.title,
      date: n.date || new Date().toISOString().slice(0, 10)
    }));

    await updateProfile((values) => {
      values.notices = formattedNotices;
      values.flashNews = formattedNotices;
    });

    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        local.notices = formattedNotices;
        local.flashNews = formattedNotices;
        fs.writeFileSync(p, JSON.stringify(local, null, 2));
      }
    } catch {}
  } catch (err) {
    console.warn('Sync notices to profile notice:', err.message);
  }
}

// Older notices can have dates the date picker cannot show, so it sends a blank. Keep the saved date.
function readNotice(req) {
  const body = readJson(req);
  if (!body.date) delete body.date;
  return body;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ error: 'Database not configured' });
  }

  if (req.method === 'GET') {
    const all = req.query.all === 'true';
    let query = supabase.from('notices').select('*').order('created_at', { ascending: false });
    if (!all) query = query.eq('is_active', true);
    const { data, error } = await query;
    if (error) throw error;
    return res.status(200).json({ data });
  }

  if (req.method === 'POST') {
    const { date: day, is_active = true, ...fields } = pick({ title: '', ...readNotice(req) }, RULES);
    const notice = { ...fields, is_active, ...(day ? { date: day } : {}) };
    const { data, error } = await supabase
      .from('notices')
      .insert([notice])
      .select()
      .single();
    if (error) throw error;

    await syncNoticesToSchoolProfile();
    return res.status(201).json({ data });
  }

  if (req.method === 'PUT') {
    const body = readNotice(req);
    const id = validId(body.id);
    const updates = pick(body, RULES);
    const { data, error } = await supabase
      .from('notices')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;

    await syncNoticesToSchoolProfile();
    return res.status(200).json({ data });
  }

  if (req.method === 'DELETE') {
    const body = readJson(req);
    const id = validId(body.id || req.query.id);
    const { error } = await supabase.from('notices').delete().eq('id', id);
    if (error) throw error;

    await syncNoticesToSchoolProfile();
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
