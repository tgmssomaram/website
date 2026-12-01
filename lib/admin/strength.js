import { isAuthenticated } from '../auth.js';
import { HttpError, readJson } from '../http.js';
import { readProfile, updateProfile } from '../profile-store.js';
import { int, list, text } from '../validate.js';
import { supabase, isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';

const DEFAULT_STRENGTH = {
  year: '2026–27',
  groups: [
    {
      title: 'School · Classes VI–X',
      rows: [['VI', 48, 33], ['VII', 55, 21], ['VIII', 63, 34], ['IX', 51, 46], ['X', 55, 39]]
    },
    {
      title: 'Junior College · First Year (Intermediate)',
      rows: [['MPC', 18, 28], ['BiPC', 4, 37], ['CEC', 15, 16], ['ACE', 7, 10]]
    },
    {
      title: 'Junior College · Second Year (Intermediate)',
      rows: [['MPC', 16, 33], ['BiPC', 0, 39], ['CEC', 15, 11]]
    }
  ],
  sections: [['IX A', 49], ['IX B', 50], ['X A', 46], ['X B', 48], ['I CEC', 31], ['II CEC', 25]]
};

function cleanStrength(input) {
  const count = (v) => int(v ?? 0, 'Student count', 10000);
  const name = (v) => text(v, 'Class name', { max: 80, min: 1 });
  return {
    year: text(input?.year, 'Academic year', { max: 30 }) || DEFAULT_STRENGTH.year,
    groups: list(input?.groups, 'Groups', 20).map((group) => ({
      title: text(group?.title, 'Group title', { max: 150 }),
      rows: list(group?.rows, 'Classes', 50).map((row) => {
        const [className, boys, girls] = list(row, 'Class row', 10);
        return [name(className), count(boys), count(girls)];
      })
    })),
    sections: list(input?.sections ?? [], 'Sections', 100).map((row) => {
      const [section, students] = list(row, 'Section row', 10);
      return [name(section), count(students)];
    })
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');

  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  // GET: Fetch current strength data
  if (req.method === 'GET') {
    if (isSupabaseConfigured()) {
      // If loading fails, stop. Showing the defaults could lead to them being saved over the real numbers.
      const { values } = await readProfile();
      if (values.strength?.groups) return res.status(200).json({ data: values.strength });
    }

    // Fallback to local data
    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        if (local.strength) return res.status(200).json({ data: local.strength });
      }
    } catch {}

    return res.status(200).json({ data: DEFAULT_STRENGTH });
  }

  // PUT: Update strength data
  if (req.method === 'PUT') {
    const body = readJson(req);
    const strengthData = cleanStrength(body.strength || body);

    if (isSupabaseConfigured()) {
      await updateProfile((values) => { values.strength = strengthData; });

      // Also sync rows to public.student_strength relational table
      try {
        const rowsToInsert = [];
        let idx = 1;
        for (const group of strengthData.groups || []) {
          const groupType = /Classes VI|High School/i.test(group.title) ? 'high_school' :
                           /First Year/i.test(group.title) ? 'intermediate_1' : 'intermediate_2';
          for (const r of group.rows || []) {
            rowsToInsert.push({
              academic_year: strengthData.year || '2026–27',
              group_type: groupType,
              class_name: String(r[0]),
              boys: Number(r[1]) || 0,
              girls: Number(r[2]) || 0,
              order_index: idx++,
              is_active: true
            });
          }
        }
        if (rowsToInsert.length) {
          const removed = await supabase.from('student_strength').delete().eq('academic_year', strengthData.year);
          if (removed.error) throw removed.error;
          const added = await supabase.from('student_strength').insert(rowsToInsert);
          if (added.error) throw added.error;
        }
      } catch (dbErr) {
        console.warn('student_strength table sync notice:', dbErr.message);
      }
    } else if (process.env.VERCEL) {
      throw new HttpError(503, 'Database not configured');
    }

    // Sync to local data/school-data.json
    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        local.strength = strengthData;
        fs.writeFileSync(p, JSON.stringify(local, null, 2), 'utf-8');
      }
    } catch (writeErr) {
      console.warn('Could not write local data/school-data.json:', writeErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Student enrolment & strength updated successfully',
      data: strengthData
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
