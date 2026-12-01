import { isAuthenticated } from '../auth.js';
import { HttpError, readJson } from '../http.js';
import { readProfile, updateProfile } from '../profile-store.js';
import { bool, id as validId, imageUrl, pick, text } from '../validate.js';
import { isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_FILE = path.join(process.cwd(), 'data', 'school-data.json');

const RULES = {
  name: (v) => text(v, 'Alumni name', { max: 150, min: 1 }),
  batch: (v) => text(v, 'Batch', { max: 80 }),
  achievement: (v) => text(v, 'Achievement', { max: 3000 }),
  photo: (v) => imageUrl(v, 'Photo') || null,
  approved: (v) => bool(v, 'Published')
};

function localAlumni() {
  try {
    const local = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    if (Array.isArray(local.alumni)) return local.alumni;
  } catch {}
  return [];
}

async function getAlumniList() {
  if (!isSupabaseConfigured()) return localAlumni();
  const { values } = await readProfile();
  return Array.isArray(values.alumni) ? values.alumni : localAlumni();
}

// `change` edits the list in place, or returns a new one.
async function changeAlumniList(change) {
  let alumniList;
  if (isSupabaseConfigured()) {
    await updateProfile((values) => {
      const list = Array.isArray(values.alumni) ? values.alumni : localAlumni();
      alumniList = change(list) || list;
      values.alumni = alumniList;
    });
  } else {
    if (process.env.VERCEL) throw new HttpError(503, 'Database not configured');
    const list = localAlumni();
    alumniList = change(list) || list;
  }

  try {
    const local = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    local.alumni = alumniList;
    fs.writeFileSync(DATA_FILE, JSON.stringify(local, null, 2), 'utf-8');
  } catch (e) {}
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');

  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  // GET: Fetch alumni list
  if (req.method === 'GET') {
    const list = await getAlumniList();
    return res.status(200).json({ data: list });
  }

  // POST: Add new alumni entry
  if (req.method === 'POST') {
    const body = readJson(req);
    const newEntry = {
      id: crypto.randomUUID(),
      batch: '',
      achievement: '',
      photo: null,
      approved: true,
      ...pick({ name: '', ...body }, RULES),
      created_at: new Date().toISOString()
    };

    await changeAlumniList((list) => { list.unshift(newEntry); });

    return res.status(201).json({ success: true, data: newEntry });
  }

  // PUT: Update existing alumni entry
  if (req.method === 'PUT') {
    const body = readJson(req);
    const id = validId(body.id);
    const updates = pick(body, RULES);
    let saved;

    await changeAlumniList((list) => {
      const idx = list.findIndex(a => a.id === id);
      if (idx === -1) throw new HttpError(404, 'Alumni entry not found');
      saved = list[idx] = { ...list[idx], ...updates, updated_at: new Date().toISOString() };
    });

    return res.status(200).json({ success: true, data: saved });
  }

  // DELETE: Remove alumni entry
  if (req.method === 'DELETE') {
    const body = readJson(req);
    const id = validId(body.id || req.query.id);
    await changeAlumniList((list) => list.filter(a => a.id !== id));
    return res.status(200).json({ success: true, message: 'Alumni entry deleted' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
