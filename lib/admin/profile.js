import { isAuthenticated } from '../auth.js';
import { readJson } from '../http.js';
import { readProfile, updateProfile } from '../profile-store.js';
import { bool, imageUrl, pick, text } from '../validate.js';
import { isSupabaseConfigured } from '../supabase.js';
import fs from 'fs';
import path from 'path';

const RULES = {
  name: (v) => text(v, 'School name'),
  teluguName: (v) => text(v, 'Telugu school name'),
  udise: (v) => text(v, 'UDISE code', { max: 30 }),
  collegeCode: (v) => text(v, 'College code', { max: 30 }),
  principal: (v) => text(v, 'Principal name', { max: 150 }),
  principalQualification: (v) => text(v, 'Principal qualification'),
  email: (v) => text(v, 'Email', { max: 254 }),
  phone: (v) => text(v, 'Phone', { max: 50 }),
  address: (v) => text(v, 'Address', { max: 500 }),
  pinCode: (v) => text(v, 'PIN code', { max: 10 }),
  principalPhoto: (v) => imageUrl(v, 'Principal photo'),
  campusPhotoUrl: (v) => imageUrl(v, 'Campus photo'),
  showAdmissionSeats: (v) => bool(v, 'Show admission seats')
};

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized' });

  if (!isSupabaseConfigured()) {
    return res.status(503).json({ error: 'Database not configured' });
  }

  if (req.method === 'GET') {
    const { values: val, revision } = await readProfile();

    // Normalize values so admin form can read both formats
    val.name = val.settings?.schoolTitle || val.name || 'Telangana Model School & Junior College, Somaram';
    val.teluguName = val.settings?.teluguTitle || val.teluguName || 'తెలంగాణ మోడల్ స్కూల్ & జూనియర్ కళాశాల, సోమారం';
    val.udise = val.udiseCode || val.udise || '36131100206';
    val.collegeCode = val.collegeCode || '15124';
    val.principal = (val.principal && typeof val.principal === 'object' ? val.principal.name : val.principal) || 'Dr.Bandari Sampath Kumar';
    val.principalQualification = (val.principal && typeof val.principal === 'object' ? val.principal.qualification : val.principalQualification) || 'Phd in chemistry, B.Ed.';
    val.email = (val.principal && typeof val.principal === 'object' ? val.principal.email : val.email) || 'tgmssomaram.knr@gmail.com';
    val.phone = (val.principal && typeof val.principal === 'object' ? val.principal.phone : val.phone) || '08727-285222';
    val.address = val.address || 'Somaram (Village), Saidapur Mandal, Karimnagar District, Telangana – 505490';
    val.principalPhoto = val.principalPhoto || (val.staffPhotos && val.staffPhotos[val.principal]) || '';
    val.campusPhotoUrl = val.campusPhotoUrl || '';
    val.showAdmissionSeats = val.showAdmissionSeats !== false;

    return res.status(200).json({ data: { values: val, revision } });
  }

  if (req.method === 'PUT') {
    const body = pick(readJson(req), RULES);
    let mergedValues;

    const data = await updateProfile((values) => {
      // The principal is stored as an object, so set that name separately below.
      const { principal, ...flat } = body;
      mergedValues = Object.assign(values, flat);

      // Deep sync to both formats (flat keys and nested keys used by main website)
      mergedValues.settings = mergedValues.settings || {};
      if (body.name) {
        mergedValues.name = body.name;
        mergedValues.settings.schoolTitle = body.name;
      }
      if (body.teluguName) {
        mergedValues.teluguName = body.teluguName;
        mergedValues.settings.teluguTitle = body.teluguName;
      }
      if (body.udise) {
        mergedValues.udise = body.udise;
        mergedValues.udiseCode = body.udise;
      }
      if (body.collegeCode) {
        mergedValues.collegeCode = body.collegeCode;
      }

      mergedValues.principal = mergedValues.principal || {};
      if (typeof mergedValues.principal === 'string') {
        mergedValues.principal = { name: mergedValues.principal };
      }
      if (body.principal) {
        mergedValues.principal.name = body.principal;
      }
      if (body.principalQualification) {
        mergedValues.principal.qualification = body.principalQualification;
      }
      if (body.email) {
        mergedValues.principal.email = body.email;
      }
      if (body.phone) {
        mergedValues.principal.phone = body.phone;
      }
      if (body.address) {
        mergedValues.address = body.address + (body.pinCode && !body.address.includes(body.pinCode) ? ' – ' + body.pinCode : '');
      }
      if (body.principalPhoto !== undefined) {
        mergedValues.principalPhoto = body.principalPhoto;
        if (mergedValues.principal && mergedValues.principal.name) {
          mergedValues.staffPhotos = mergedValues.staffPhotos || {};
          mergedValues.staffPhotos[mergedValues.principal.name] = body.principalPhoto;
        }
      }
      if (body.campusPhotoUrl !== undefined) {
        mergedValues.campusPhotoUrl = body.campusPhotoUrl;
      }
      if (body.showAdmissionSeats !== undefined) {
        mergedValues.showAdmissionSeats = Boolean(body.showAdmissionSeats);
      }
    });

    // Sync to local data/school-data.json
    try {
      const p = path.join(process.cwd(), 'data', 'school-data.json');
      if (fs.existsSync(p)) {
        const local = JSON.parse(fs.readFileSync(p, 'utf-8'));
        Object.assign(local, {
          settings: mergedValues.settings,
          principal: mergedValues.principal,
          principalPhoto: mergedValues.principalPhoto || local.principalPhoto,
          campusPhotoUrl: mergedValues.campusPhotoUrl || local.campusPhotoUrl,
          showAdmissionSeats: mergedValues.showAdmissionSeats !== undefined ? mergedValues.showAdmissionSeats : local.showAdmissionSeats,
          address: mergedValues.address,
          udiseCode: mergedValues.udiseCode,
          collegeCode: mergedValues.collegeCode
        });
        fs.writeFileSync(p, JSON.stringify(local, null, 2));
      }
    } catch {}

    return res.status(200).json({ data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
