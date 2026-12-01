import { HttpError, send, readJson } from '../lib/http.js';
import { getSession } from '../lib/auth.js';
import * as auth from '../lib/routes/auth.js';
import * as family from '../lib/routes/family.js';
import * as game from '../lib/routes/game.js';

// method, path pattern (":id" is a parameter), handler
const ROUTES = [
  ['GET', 'me', auth.me],
  ['POST', 'auth/signup', auth.signup],
  ['POST', 'auth/login', auth.login],
  ['POST', 'auth/logout', auth.logout],
  ['POST', 'auth/ticket', auth.ticket],
  ['POST', 'auth/password', auth.changePassword],
  ['GET', 'family', family.overview],
  ['PATCH', 'family', family.updateFamily],
  ['POST', 'parents', family.addParent],
  ['DELETE', 'parents/:id', family.removeParent],
  ['POST', 'kids', family.addKid],
  ['DELETE', 'kids/:id', family.removeKid],
  ['POST', 'kids/:id/ticket', family.newTicket],
  ['GET', 'kids/:id/stats', family.kidStats],
  ['DELETE', 'kids/:id/progress', family.clearProgress],
  ['POST', 'trains', family.addTrain],
  ['DELETE', 'trains/:id', family.removeTrain],
  ['GET', 'game', game.playlist],
  ['POST', 'progress', game.progress],
];

function match(method, path) {
  const parts = path.split('/').filter(Boolean);
  for (const [m, pattern, handler] of ROUTES) {
    const want = pattern.split('/');
    if (m !== method || want.length !== parts.length) continue;
    const params = {};
    if (want.every((w, i) => w[0] === ':' ? (params[w.slice(1)] = decodeURIComponent(parts[i]), true) : w === parts[i]))
      return { handler, params };
  }
  return null;
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://local');
    const path = url.searchParams.get('__route') ?? url.pathname.replace(/^\/api\/?/, '');
    const route = match(req.method, path);
    if (!route) throw new HttpError(404, 'Not found');
    const [session, body] = await Promise.all([getSession(req), readJson(req)]);
    send(res, 200, await route.handler({ req, res, session, body, params: route.params, query: url.searchParams }));
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message, code: err.code });
    console.error(err);
    send(res, 500, { error: 'Something went wrong on our side' });
  }
}
