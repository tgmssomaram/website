// Safe reads and updates for the school profile, which is one JSON row.
import { HttpError } from './http.js';
import { supabase } from './supabase.js';

export const PROFILE_KEY = 'tgms_profile_tgms-somaram';

// Throws on a database error. Treating an error as an empty profile would let the next save erase the real one.
export async function readProfile() {
  const { data, error } = await supabase
    .from('school_profiles')
    .select('*')
    .eq('profile_key', PROFILE_KEY)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { values: {}, revision: 0, exists: false };
  const values = typeof data.values === 'string' ? JSON.parse(data.values) : (data.values || {});
  return { values, revision: data.revision, exists: true };
}

// Saves only if nobody else has saved since `current` was read. Returns null if someone has.
export async function saveProfile(current, values) {
  const row = { values, revision: (current.revision || 0) + 1, updated_at: new Date().toISOString() };
  if (!current.exists) {
    const { data, error } = await supabase
      .from('school_profiles')
      .insert({ ...row, id: PROFILE_KEY, profile_key: PROFILE_KEY })
      .select()
      .single();
    if (error?.code === '23505') return null;
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from('school_profiles')
    .update(row)
    .eq('profile_key', PROFILE_KEY)
    .eq('revision', current.revision)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Applies `change` to the latest values, retrying if another save gets in first.
export async function updateProfile(change) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readProfile();
    await change(current.values);
    const saved = await saveProfile(current, current.values);
    if (saved) return saved;
  }
  throw new HttpError(409, 'Someone else is saving changes. Please try again.');
}
