import { isAuthenticated } from '../auth.js';
import { HttpError, readJson } from '../http.js';
import { updateProfile } from '../profile-store.js';
import { bool, id as validId, imageUrl, int, pick, text } from '../validate.js';
import { supabase, isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';

const RULES = {
  title: (v) => text(v, 'Title'),
  image_url: (v) => {
    const url = imageUrl(v, 'Photo');
    if (!url) throw new HttpError(400, 'A photo is required');
    if (url.toLowerCase().includes('/faculty/')) {
      throw new HttpError(400, 'Faculty portrait photos cannot be added to Campus Gallery.');
    }
    return url;
  },
  category: (v) => text(v, 'Category', { max: 80 }),
  gallery_type: (v) => {
    if (!['campus', 'school'].includes(v)) throw new HttpError(400, 'Invalid gallery type');
    return v;
  },
  caption: (v) => text(v, 'Caption', { max: 1000 }),
  is_active: (v) => bool(v, 'Active'),
  order_index: (v) => int(v, 'Order')
};

async function syncGalleryToSchoolProfile() {
  if (!isSupabaseConfigured()) return;
  try {
    const { data: items, error } = await supabase
      .from('gallery_items')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Fetch faculty photos to strictly exclude from gallery
    const { data: facultyRows, error: facultyError } = await supabase.from('faculty').select('photo_url');
    if (facultyError) throw facultyError;
    const facultyUrls = new Set();
    if (Array.isArray(facultyRows)) {
      facultyRows.forEach(f => {
        if (f.photo_url) facultyUrls.add(String(f.photo_url).trim().toLowerCase());
      });
    }

    const gallery = items
      .filter(g => {
        if (!g.image_url) return false;
        const u = String(g.image_url).trim().toLowerCase();
        if (facultyUrls.has(u)) return false;
        if (u.includes('/school-media/faculty/') || u.includes('/faculty/')) return false;
        const meta = ((g.category || '') + ' ' + (g.title || '')).toLowerCase();
        if (/^(faculty|teacher|staff|principal)/i.test(meta)) return false;
        return true;
      })
      .map(g => ({
        src: g.image_url,
        title: g.title,
        te: g.caption || g.title,
        category: g.category || 'Campus Gallery',
        gallery_type: g.gallery_type || (/campus|building|gate|ground|lab/i.test((g.category || '') + ' ' + (g.title || '')) ? 'campus' : 'school')
      }));

    await updateProfile((values) => { values.gallery = gallery; });

    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        local.gallery = gallery;
        fs.writeFileSync(p, JSON.stringify(local, null, 2));
      }
    } catch {}
  } catch (err) {
    console.warn('Sync gallery to profile notice:', err.message);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  if (!isSupabaseConfigured()) {
    if (req.method === 'GET') {
      try {
        const p = path.join(process.cwd(), 'data', 'school-data.json');
        if (fs.existsSync(p)) {
          const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
          const items = (local.gallery || []).map((g, idx) => ({
            id: 'local-' + idx,
            title: g.title,
            image_url: g.src,
            category: g.category || 'School Photo Gallery',
            gallery_type: g.gallery_type || (/campus/i.test(g.category || '') ? 'campus' : 'school'),
            caption: g.te || g.title,
            is_active: true
          }));
          return res.status(200).json({ data: items });
        }
      } catch {}
    }
    return res.status(503).json({ error: 'Database not configured' });
  }

  if (req.method === 'GET') {
    let query = supabase
      .from('gallery_items')
      .select('*')
      .order('created_at', { ascending: false });
    if (req.query.category) {
      query = query.eq('category', req.query.category);
    }
    if (req.query.gallery_type) {
      query = query.eq('gallery_type', req.query.gallery_type);
    }
    let { data, error } = await query;
    if (error) throw error;

    return res.status(200).json({ data: data || [] });
  }

  if (req.method === 'POST') {
    const body = readJson(req);
    const { title, image_url, category, gallery_type, caption, is_active } = pick({ image_url: '', title: '', ...body }, RULES);
    const gType = gallery_type || (/campus/i.test(category || '') ? 'campus' : 'school');
    const { data, error } = await supabase
      .from('gallery_items')
      .insert([{
        title,
        image_url,
        category: category || (gType === 'campus' ? 'Campus Gallery' : 'School Photo Gallery'),
        gallery_type: gType,
        caption,
        is_active: is_active !== undefined ? is_active : true
      }])
      .select()
      .single();
    if (error) throw error;

    await syncGalleryToSchoolProfile();
    return res.status(201).json({ data });
  }

  if (req.method === 'PUT') {
    const body = readJson(req);
    const id = validId(body.id);
    const updates = pick(body, RULES);
    const { data, error } = await supabase
      .from('gallery_items')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;

    await syncGalleryToSchoolProfile();
    return res.status(200).json({ data });
  }

  if (req.method === 'DELETE') {
    const body = readJson(req);
    const id = validId(body.id || req.query.id);
    const { error } = await supabase.from('gallery_items').delete().eq('id', id);
    if (error) throw error;

    await syncGalleryToSchoolProfile();
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
