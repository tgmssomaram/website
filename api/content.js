import { isAuthenticated } from '../lib/auth.js';
import { HttpError, readJson, withGuards } from '../lib/http.js';
import { PROFILE_KEY, readProfile, saveProfile } from '../lib/profile-store.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import fs from 'fs';
import path from 'path';

const MAX_PROFILE_SIZE = 4 * 1024 * 1024;

function getFallbackData() {
  try {
    const p = path.join(process.cwd(), 'data', 'school-data.json');
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    }
  } catch (e) {}
  return null;
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');

  // GET: Real-time sync of school profile + active faculty + gallery + notices
  if (req.method === 'GET') {
    if (isSupabaseConfigured()) {
      try {
        const [profileRes, facultyRes, galleryRes, noticesRes] = await Promise.all([
          supabase
            .from('school_profiles')
            .select('values, revision')
            .eq('profile_key', PROFILE_KEY)
            .maybeSingle(),
          supabase
            .from('faculty')
            .select('*')
            .eq('is_active', true)
            .order('order_index', { ascending: true }),
          supabase
            .from('gallery_items')
            .select('*')
            .eq('is_active', true)
            .order('created_at', { ascending: false }),
          supabase
            .from('notices')
            .select('*')
            .eq('is_active', true)
            .order('created_at', { ascending: false })
        ]);

        if (profileRes.error) throw profileRes.error;
        // If another table fails, still show the saved profile, but do not let this partial copy be saved.
        const failed = [facultyRes, galleryRes, noticesRes].find((r) => r.error);
        if (failed) console.error('Partial content load:', failed.error);

        let profileValues = profileRes.data?.values || getFallbackData() || {};
        if (typeof profileValues === 'string') {
          try { profileValues = JSON.parse(profileValues); } catch {}
        }

        // Live Faculty Sync
        if (facultyRes.data && facultyRes.data.length > 0) {
          const rawRows = facultyRes.data.filter(f => f && f.is_active !== false);
          const seenFaculty = new Set();
          const facultyRows = [];
          for (const f of rawRows) {
            const key = (f.name || f.id || '').trim().toLowerCase();
            if (!key || seenFaculty.has(key)) continue;
            seenFaculty.add(key);
            facultyRows.push(f);
          }

          function normalizeCategory(cat, des) {
            if (cat && ['teaching', 'guest', 'vocational', 'support'].includes(cat)) return cat;
            const d = String(des || '').toUpperCase();
            if (d.includes('HBT') || d.includes('GUEST')) return 'guest';
            if (d.includes('VOCATIONAL') || d.includes('TRAINER')) return 'vocational';
            if (d.includes('SUPPORT') || d.includes('ATTENDER') || d.includes('WATCHMAN') || 
                d.includes('OFFICE') || d.includes('ASSISTANT') || d.includes('SWEEPER') || 
                d.includes('SCAVENGER') || d.includes('OPERATOR') || d.includes('RECORD') || 
                d.includes('PHYSICAL DIRECTOR') || d.includes('PD') || d.includes('STAFF')) {
              return 'support';
            }
            return 'teaching';
          }

          facultyRows.forEach(f => {
            f.category = normalizeCategory(f.category, f.designation);
          });

          profileValues.facultyList = facultyRows;

          const regular = facultyRows.filter(f => f.category === 'teaching');
          const guest = facultyRows.filter(f => f.category === 'guest');
          const vocational = facultyRows.filter(f => f.category === 'vocational');
          const support = facultyRows.filter(f => f.category === 'support');

          profileValues.faculty = regular.map(f => [
            f.name,
            f.designation + (f.subject ? ' / ' + f.subject : ''),
            f.qualification || ''
          ]);
          profileValues.guest = guest.map(f => [
            f.name,
            f.designation + (f.subject ? ' / ' + f.subject : ''),
            f.qualification || ''
          ]);
          profileValues.vocational = vocational.map(f => [
            f.name,
            f.designation + (f.subject ? ' / ' + f.subject : ''),
            f.qualification || ''
          ]);
          profileValues.support = support.map(f => [
            f.name,
            f.designation + (f.subject ? ' / ' + f.subject : ''),
            f.qualification || ''
          ]);

          profileValues.staffPhotos = profileValues.staffPhotos || {};
          facultyRows.forEach(f => {
            if (f.photo_url) profileValues.staffPhotos[f.name] = f.photo_url;
          });

          const princ = facultyRows.find(f => /principal/i.test(f.designation));
          if (princ) {
            profileValues.principal = profileValues.principal || {};
            profileValues.principal.name = princ.name;
            profileValues.principal.designation = princ.designation;
            profileValues.principal.qualification = princ.qualification;
            profileValues.principal.email = profileValues.principal.email || 'tgmssomaram.knr@gmail.com';
            profileValues.principal.phone = profileValues.principal.phone || '08727-285222';
            if (princ.photo_url) profileValues.principalPhoto = princ.photo_url;
          }
        } else if (!facultyRes.error) {
          profileValues.guest = [];
          profileValues.vocational = [];
          profileValues.support = [];
        }

        // Live Gallery Sync (Strictly separate from faculty photos)
        if (Array.isArray(galleryRes.data)) {
          const facultyPhotoUrls = new Set();
          if (Array.isArray(profileValues.facultyList)) {
            profileValues.facultyList.forEach(f => {
              if (f && f.photo_url) facultyPhotoUrls.add(String(f.photo_url).trim().toLowerCase());
            });
          }
          if (profileValues.principalPhoto) facultyPhotoUrls.add(String(profileValues.principalPhoto).trim().toLowerCase());
          if (profileValues.staffPhotos) {
            Object.values(profileValues.staffPhotos).forEach(u => {
              if (u) facultyPhotoUrls.add(String(u).trim().toLowerCase());
            });
          }

          profileValues.gallery = galleryRes.data
            .filter(g => {
              if (!g || !g.image_url) return false;
              const url = String(g.image_url).trim().toLowerCase();
              if (facultyPhotoUrls.has(url)) return false;
              if (url.includes('/school-media/faculty/') || url.includes('/faculty/')) return false;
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
        }

        // Live Notices & Flash News Sync
        if (Array.isArray(noticesRes.data)) {
          const mappedNotices = noticesRes.data.map(n => ({
            id: n.id,
            title: n.title,
            detail: n.detail || n.title,
            date: n.date || new Date().toISOString().slice(0, 10)
          }));
          profileValues.notices = mappedNotices;
          profileValues.flashNews = mappedNotices;
        }

        // Clean out any lingering false or mock data
        profileValues.showAdmissionSeats = Boolean(profileValues.showAdmissionSeats && profileValues.seatsConfig);
        if (Array.isArray(profileValues.flashNews)) {
          profileValues.flashNews = profileValues.flashNews.filter(n => n && n.title && !String(n.id).startsWith('somaram-welcome-'));
        }
        if (Array.isArray(profileValues.notices)) {
          profileValues.notices = profileValues.notices.filter(n => n && n.title && !String(n.id).startsWith('somaram-welcome-'));
        }

        // Ensure strength, alumni, and principalPress are present
        const fallback = getFallbackData();
        if (!profileValues.strength && fallback?.strength) {
          profileValues.strength = fallback.strength;
        }
        if (!profileValues.alumni && Array.isArray(fallback?.alumni)) {
          profileValues.alumni = fallback.alumni;
        }
        if (!profileValues.principalPress && fallback?.principalPress) {
          profileValues.principalPress = fallback.principalPress;
        }

        return res.status(200).json({
          values: {
            [PROFILE_KEY]: JSON.stringify(profileValues)
          },
          revision: failed ? -1 : (profileRes.data?.revision || 0)
        });
      } catch (err) {
        console.error('Supabase query error in api/content:', err);
      }
    }

    // Fallback to local data file
    const localData = getFallbackData();
    return res.status(200).json({
      values: {
        [PROFILE_KEY]: JSON.stringify(localData || {})
      },
      // Revision -1 never matches a saved profile, so this fallback cannot overwrite one.
      revision: -1
    });
  }

  // PUT: Save updated school profile (from Admin Panel)
  if (req.method === 'PUT') {
    if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

    if (!isSupabaseConfigured()) {
      return res.status(503).json({
        error: 'Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_ANON_KEY to your Vercel Environment Variables.'
      });
    }

    const body = readJson(req);
    const valuesObj = body.values || {};
    let parsed = valuesObj[PROFILE_KEY] || valuesObj;
    try {
      if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    } catch {
      throw new HttpError(400, 'Invalid school profile');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Object.keys(parsed).length) {
      throw new HttpError(400, 'Invalid school profile');
    }
    if (JSON.stringify(parsed).length > MAX_PROFILE_SIZE) throw new HttpError(413, 'The school profile is too large');

    // Only save over the version this page loaded, so a newer change is not lost.
    const current = await readProfile();
    const data = body.revision === current.revision ? await saveProfile(current, parsed) : null;
    if (!data) throw new HttpError(409, 'The school profile has changed. Reload the page and try again.');

    // Also update local file if present
    try {
      const localPath = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(localPath)) {
        fs.writeFileSync(localPath, JSON.stringify(parsed, null, 2), 'utf-8');
      }
    } catch (writeErr) {
      console.warn('Could not write local data/school-data.json:', writeErr.message);
    }

    return res.status(200).json({ success: true, revision: data.revision, data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}

export default withGuards(handler);
