export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
export const bad = (message, code) => new HttpError(400, message, code);

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export async function readJson(req) {
  if (req.method === 'GET' || req.method === 'DELETE') return {};
  // Requiring JSON blocks cross-site form posts from riding on the session cookie.
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'Send JSON');
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 100_000) throw new HttpError(413, 'Too large'); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw bad('Invalid JSON'); }
}

export function text(value, { name = 'Value', min = 1, max = 60 } = {}) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (s.length < min || s.length > max) throw bad(`${name} must be ${min}–${max} characters`);
  return s;
}
