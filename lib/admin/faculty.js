import { isAuthenticated } from '../auth.js';
import { HttpError, readJson } from '../http.js';
import { updateProfile } from '../profile-store.js';
import { bool, id as validId, imageUrl, int, pick, text } from '../validate.js';
import { supabase, isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';

const RULES = {
  name: (v) => text(v, 'Name', { max: 150, min: 1 }),
  category: (v) => {
    if (!['teaching', 'guest', 'vocational', 'support'].includes(v)) throw new HttpError(400, 'Invalid staff category');
    return v;
  },
  designation: (v) => text(v, 'Designation', { max: 150 }),
  subject: (v) => text(v, 'Subject', { max: 150 }),
  qualification: (v) => text(v, 'Qualification', { max: 300 }),
  photo_url: (v) => imageUrl(v, 'Photo'),
  order_index: (v) => int(v, 'Order'),
  is_active: (v) => bool(v, 'Active')
};

export function normalizeFacultyCategory(category, designation) {
  if (category && ['teaching', 'guest', 'vocational', 'support'].includes(category)) {
    return category;
  }
  const des = String(designation || '').toUpperCase();
  if (des.includes('HBT') || des.includes('GUEST')) return 'guest';
  if (des.includes('VOCATIONAL') || des.includes('TRAINER')) return 'vocational';
  if (des.includes('SUPPORT') || des.includes('ATTENDER') || des.includes('WATCHMAN') || 
      des.includes('OFFICE') || des.includes('ASSISTANT') || des.includes('SWEEPER') || 
      des.includes('SCAVENGER') || des.includes('OPERATOR') || des.includes('RECORD') || 
      des.includes('PHYSICAL DIRECTOR') || des.includes('PD') || des.includes('STAFF')) {
    return 'support';
  }
  return 'teaching';
}

async function syncFacultyToSchoolProfile() {
  if (!isSupabaseConfigured()) return;
  try {
    const { data: facultyRows, error } = await supabase
      .from('faculty')
      .select('*')
      .order('order_index', { ascending: true });

    if (error) throw error;

    const rawActive = facultyRows.filter(f => f.is_active !== false);
    const seenFaculty = new Set();
    const activeFaculty = [];
    for (const f of rawActive) {
      const key = (f.name || f.id || '').trim().toLowerCase();
      if (!key || seenFaculty.has(key)) continue;
      seenFaculty.add(key);
      activeFaculty.push(f);
    }
    activeFaculty.forEach(f => {
      f.category = normalizeFacultyCategory(f.category, f.designation);
    });

    const { values } = await updateProfile((values) => {
      values.facultyList = activeFaculty;

      const regular = activeFaculty.filter(f => f.category === 'teaching');
      const guest = activeFaculty.filter(f => f.category === 'guest');
      const vocational = activeFaculty.filter(f => f.category === 'vocational');
      const support = activeFaculty.filter(f => f.category === 'support');

      values.faculty = regular.map(f => [
        f.name,
        f.designation + (f.subject ? ' / ' + f.subject : ''),
        f.qualification || ''
      ]);
      values.guest = guest.map(f => [
        f.name,
        f.designation + (f.subject ? ' / ' + f.subject : ''),
        f.qualification || ''
      ]);
      values.vocational = vocational.map(f => [
        f.name,
        f.designation + (f.subject ? ' / ' + f.subject : ''),
        f.qualification || ''
      ]);
      values.support = support.map(f => [
        f.name,
        f.designation + (f.subject ? ' / ' + f.subject : ''),
        f.qualification || ''
      ]);

      values.staffPhotos = values.staffPhotos || {};
      activeFaculty.forEach(f => {
        if (f.photo_url) values.staffPhotos[f.name] = f.photo_url;
      });

      const princ = activeFaculty.find(f => /principal/i.test(f.designation));
      if (princ) {
        values.principal = values.principal || {};
        values.principal.name = princ.name;
        values.principal.designation = princ.designation;
        values.principal.qualification = princ.qualification;
        values.principal.email = values.principal.email || 'tgmssomaram.knr@gmail.com';
        values.principal.phone = values.principal.phone || '08727-285222';
        if (princ.photo_url) values.principalPhoto = princ.photo_url;
      }
    });

    // Also update local data/school-data.json if present
    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        Object.assign(local, {
          facultyList: activeFaculty,
          faculty: values.faculty,
          guest: values.guest,
          vocational: values.vocational,
          support: values.support,
          staffPhotos: values.staffPhotos,
          principal: values.principal,
          principalPhoto: values.principalPhoto || local.principalPhoto
        });
        fs.writeFileSync(p, JSON.stringify(local, null, 2));
      }
    } catch {}
  } catch (err) {
    console.warn('Sync faculty to profile notice:', err.message);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ error: 'Database not configured' });
  }

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('faculty')
      .select('*')
      .order('order_index', { ascending: true })
      .order('is_active', { ascending: false });
    if (error) throw error;
    if (Array.isArray(data)) {
      data.forEach(f => {
        f.category = normalizeFacultyCategory(f.category, f.designation);
      });
    }
    return res.status(200).json({ data });
  }

  if (req.method === 'POST') {
    const body = readJson(req);
    const { name, designation, subject, qualification, photo_url, order_index, is_active, category } = pick({ name: '', ...body }, RULES);
    const cat = normalizeFacultyCategory(category, designation);

    let insertPayload = {
      name,
      designation,
      subject,
      qualification,
      photo_url,
      order_index: order_index || 0,
      is_active: is_active !== undefined ? is_active : true,
      category: cat
    };

    let { data, error } = await supabase
      .from('faculty')
      .insert([insertPayload])
      .select()
      .single();

    // Safe fallback if category column is not in Supabase yet
    if (error && (error.code === 'PGRST204' || error.code === '42703' || String(error.message).includes('category'))) {
      delete insertPayload.category;
      const retry = await supabase
        .from('faculty')
        .insert([insertPayload])
        .select()
        .single();
      data = retry.data;
      error = retry.error;
      if (data) data.category = cat;
    }

    if (error) throw error;
    await syncFacultyToSchoolProfile();
    return res.status(201).json({ data });
  }

  if (req.method === 'PUT') {
    const body = readJson(req);
    const id = validId(body.id);
    const updates = pick(body, RULES);

    let { data, error } = await supabase
      .from('faculty')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    // Safe fallback if category column is not in Supabase yet
    if (error && (error.code === 'PGRST204' || error.code === '42703' || String(error.message).includes('category'))) {
      const cat = updates.category;
      delete updates.category;
      const retry = await supabase
        .from('faculty')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
      if (data && cat) data.category = cat;
    }

    if (error) throw error;
    await syncFacultyToSchoolProfile();
    return res.status(200).json({ data });
  }

  if (req.method === 'DELETE') {
    const body = readJson(req);
    const id = validId(body.id || req.query.id);
    const { error } = await supabase.from('faculty').delete().eq('id', id);
    if (error) throw error;
    await syncFacultyToSchoolProfile();
    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
