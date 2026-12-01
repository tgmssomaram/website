import { isAuthenticated } from '../auth.js';
import { HttpError, readJson } from '../http.js';
import { readProfile, updateProfile } from '../profile-store.js';
import { imageUrl, list, text, webUrl } from '../validate.js';
import { supabase, isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';

const DEFAULT_MESSAGE = {
  title: 'Principal’s Message',
  teluguTitle: 'ప్రిన్సిపాల్ సందేశం',
  text: 'Welcome to Telangana Model School & Junior College, Somaram. Our institution is dedicated to nurturing young minds with high-quality English medium education, modern scientific inquiry, and strong ethical values. With modern laboratories, digital classrooms, and 100% free education provided by the Government of Telangana, we empower every student to achieve excellence.',
  teluguText: 'సోమారం తెలంగాణ మోడల్ స్కూల్ & జూనియర్ కళాశాలకు స్వాగతం. నాణ్యమైన ఆంగ్ల మాధ్యమ విద్య, నైతిక విలువలు, శాస్త్రీయ దృక్పథాన్ని పెంపొందించడమే మా లక్ష్యం. అత్యాధునిక ప్రయోగశాలలు, డిజిటల్ తరగతులు మరియు రాష్ట్ర ప్రభుత్వ 100% ఉచిత విద్యా సదుపాయాలతో విద్యార్థులను భావి భారత పౌరులుగా తీర్చిదిద్దుతున్నాము.',
  importantTitle: 'Principal FAC · Dr. Bandari Sampath Kumar',
  importantText: 'Admissions for Classes VI to XII are conducted through the state CGG entrance portal. Textbooks, uniforms, and mid-day meals are 100% free.',
  image: 'images/parents-meeting.jpg',
  imageAlt: 'Principal address and parent-teacher meeting',
  imageCaption: 'Dr. Bandari Sampath Kumar, Principal FAC addressing parents and students.',
  links: [
    { label: 'TG Model Schools Portal', url: 'https://telanganams.cgg.gov.in/TGMSWEB20/#/' },
    { label: 'Academic Calendar 2026–27', url: 'https://tgmssomaram.in/#calendar' }
  ]
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');

  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  // GET: Fetch current principal message & press note
  if (req.method === 'GET') {
    if (isSupabaseConfigured()) {
      // Try dedicated principal_messages table first
      const { data: dbMsg, error } = await supabase
        .from('principal_messages')
        .select('*')
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      // If loading fails, stop. Showing the defaults could lead to them being saved over the real message.
      if (error) throw error;
      if (dbMsg) {
        return res.status(200).json({
          data: {
            title: dbMsg.title || DEFAULT_MESSAGE.title,
            teluguTitle: dbMsg.telugu_title || DEFAULT_MESSAGE.teluguTitle,
            text: dbMsg.message || DEFAULT_MESSAGE.text,
            teluguText: dbMsg.telugu_message || DEFAULT_MESSAGE.teluguText,
            importantTitle: dbMsg.important_title || DEFAULT_MESSAGE.importantTitle,
            importantText: dbMsg.important_text || DEFAULT_MESSAGE.importantText,
            image: dbMsg.image_url || DEFAULT_MESSAGE.image,
            imageAlt: dbMsg.image_caption || DEFAULT_MESSAGE.imageAlt,
            imageCaption: dbMsg.image_caption || DEFAULT_MESSAGE.imageCaption,
            links: Array.isArray(dbMsg.links) ? dbMsg.links : DEFAULT_MESSAGE.links
          }
        });
      }

      // Check school_profiles values
      const { values } = await readProfile();
      if (values.principalPress) {
        return res.status(200).json({ data: Object.assign({}, DEFAULT_MESSAGE, values.principalPress) });
      }
    }

    // Fallback to local school-data.json
    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        if (local.principalPress) {
          return res.status(200).json({ data: Object.assign({}, DEFAULT_MESSAGE, local.principalPress) });
        }
      }
    } catch {}

    return res.status(200).json({ data: DEFAULT_MESSAGE });
  }

  // PUT: Update principal message
  if (req.method === 'PUT') {
    const body = readJson(req);
    const payload = {
      title: text(body.title, 'Title') || 'Principal’s Message',
      teluguTitle: text(body.teluguTitle, 'Telugu title'),
      text: text(body.text, 'Message', { max: 10000 }),
      teluguText: text(body.teluguText, 'Telugu message', { max: 10000 }),
      importantTitle: text(body.importantTitle, 'Important title') || 'Principal Important Message',
      importantText: text(body.importantText, 'Important message', { max: 5000 }),
      image: imageUrl(body.image, 'Photo'),
      imageAlt: text(body.imageAlt, 'Photo description', { max: 500 }),
      imageCaption: text(body.imageCaption, 'Photo caption', { max: 500 }),
      links: list(body.links ?? [], 'Links', 20).map((item) => ({
        label: text(item?.label, 'Link text', { max: 200 }),
        url: webUrl(item?.url, 'Link address')
      }))
    };

    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from('principal_messages')
        .insert([{
          title: payload.title,
          telugu_title: payload.teluguTitle,
          message: payload.text,
          telugu_message: payload.teluguText,
          important_title: payload.importantTitle,
          important_text: payload.importantText,
          image_url: payload.image,
          image_caption: payload.imageCaption,
          links: payload.links,
          is_active: true,
          updated_at: new Date().toISOString()
        }]);
      if (error) throw error;
      await updateProfile((values) => { values.principalPress = payload; });
    } else if (process.env.VERCEL) {
      throw new HttpError(503, 'Database not configured');
    }

    // Sync to local data/school-data.json
    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        local.principalPress = payload;
        fs.writeFileSync(p, JSON.stringify(local, null, 2));
      }
    } catch (err) {
      console.warn('Local file write warning:', err.message);
    }

    return res.status(200).json({ success: true, data: payload });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
