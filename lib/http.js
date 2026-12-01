// Shared request checks for every API route.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The site only calls its own API, so requests sent by other websites are refused.
function isCrossSite(req) {
  const origin = req.headers.origin;
  if (origin) {
    try {
      return new URL(origin).host !== req.headers.host;
    } catch {
      return true;
    }
  }
  return ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']);
}

export function readJson(req) {
  let body;
  try {
    // Vercel parses req.body on first access and throws if the JSON is invalid.
    body = req.body;
    if (typeof body === 'string' && body) body = JSON.parse(body);
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
  if (body === undefined || body === null || body === '') return {};
  if (typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Invalid request body');
  return body;
}

export function withGuards(handler) {
  return async function guarded(req, res) {
    try {
      if (req.method === 'OPTIONS') return res.status(204).end();
      if (!['GET', 'HEAD'].includes(req.method)) {
        if (isCrossSite(req)) throw new HttpError(403, 'Requests from other websites are not allowed');
        const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (['POST', 'PUT'].includes(req.method) && type !== 'application/json') {
          throw new HttpError(415, 'Content-Type must be application/json');
        }
      }
      return await handler(req, res);
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      console.error('API error:', err);
      return res.status(500).json({ error: 'Something went wrong. Please try again.' });
    }
  };
}
