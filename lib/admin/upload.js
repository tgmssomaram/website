import { isAuthenticated } from '../auth.js';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { HttpError, readJson } from '../http.js';
import { supabase, isSupabaseConfigured } from '../supabase.js';

// Vercel accepts requests up to 4.5 MB, and base64 makes a file a third larger. Keep in sync with js/admin/api.js.
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_BASE64 = Math.ceil(MAX_BYTES / 3) * 4;
const FOLDERS = ['general', 'alumni', 'faculty', 'gallery', 'campus'];
const BUCKET = 'school-media';

// Uses the file's actual contents, not the name or type the browser sent.
function detectImage(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { type: 'image/jpeg', ext: 'jpg' };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { type: 'image/png', ext: 'png' };
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  return null;
}

async function ensureBucket() {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw error;
  if (buckets.some((b) => b.name === BUCKET)) return;
  const { error: createError } = await supabase.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
  });
  if (createError) throw createError;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');

  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { data, folder = 'general' } = readJson(req);

  if (!FOLDERS.includes(folder)) throw new HttpError(400, 'Invalid upload folder');
  if (typeof data !== 'string' || !data) throw new HttpError(400, 'No image data provided');

  const base64 = data.slice(data.startsWith('data:') ? data.indexOf(',') + 1 : 0);
  if (base64.length > MAX_BASE64) throw new HttpError(413, 'Photo is too large. The limit is 3 MB.');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new HttpError(400, 'Invalid image data');

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length > MAX_BYTES) throw new HttpError(413, 'Photo is too large. The limit is 3 MB.');
  const image = detectImage(buffer);
  if (!image) throw new HttpError(415, 'Only JPG, PNG and WebP photos are allowed');

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${image.ext}`;

  if (isSupabaseConfigured()) {
    try {
      await ensureBucket();
      const storagePath = `${folder}/${fileName}`;
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, buffer, { contentType: image.type, upsert: false });
      if (error) throw error;

      const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
      return res.status(200).json({ success: true, url: urlData.publicUrl, storage: 'supabase', name: fileName });
    } catch (err) {
      console.error('Supabase storage upload failed:', err.message);
      throw new HttpError(502, 'The photo could not be saved. Please try again.');
    }
  }

  // Vercel cannot keep files on disk, so local saving is only for development.
  if (process.env.VERCEL) throw new HttpError(503, 'Photo storage is not configured');
  const uploadDir = path.join(process.cwd(), 'images', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.writeFileSync(path.join(uploadDir, fileName), buffer);
  return res.status(200).json({ success: true, url: `/images/uploads/${fileName}`, storage: 'local', name: fileName });
}
