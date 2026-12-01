// Input checks shared by the API routes. Each one throws a 400 error for bad input.
import { HttpError } from './http.js';

const fail = (message) => { throw new HttpError(400, message); };

export function text(value, label, { max = 300, min = 0 } = {}) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail(`${label} must be text`);
  // Remove control characters, but keep tabs and line breaks.
  const clean = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (clean.length < min) fail(min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`);
  if (clean.length > max) fail(`${label} must be ${max} characters or fewer`);
  return clean;
}

export function bool(value, label) {
  if (typeof value !== 'boolean') fail(`${label} must be true or false`);
  return value;
}

export function int(value, label, max = 100000) {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value;
  if (!Number.isInteger(number) || number < 0 || number > max) fail(`${label} must be a whole number from 0 to ${max}`);
  return number;
}

export function id(value) {
  if (typeof value !== 'string' || !/^[\w-]{1,100}$/.test(value)) fail('A valid id is required');
  return value;
}

export function date(value, label = 'Date') {
  const valid = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
  if (!valid) fail(`${label} must be a valid date`);
  return value;
}

export function webUrl(value, label) {
  const clean = text(value, label, { max: 2000, min: 1 });
  try {
    if (['https:', 'http:'].includes(new URL(clean).protocol)) return clean;
  } catch {}
  return fail(`${label} must be a web address starting with https://`);
}

// A web address or a path on this site. Older photos saved as embedded JPG, PNG or WebP still work.
export function imageUrl(value, label) {
  if (typeof value === 'string' && value.length <= 4200000 &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  const clean = text(value, label, { max: 2000 });
  if (!clean || /^\/?[\w.-][^\\:<>"'`]*$/.test(clean)) return clean;
  return webUrl(clean, label);
}

export function list(value, label, max) {
  if (!Array.isArray(value) || value.length > max) fail(`${label} must be a list of up to ${max} items`);
  return value;
}

// Check only the fields that were sent, and ignore any that are not in the rules.
export function pick(body, rules) {
  const result = {};
  for (const [key, check] of Object.entries(rules)) {
    if (body[key] !== undefined) result[key] = check(body[key]);
  }
  return result;
}
