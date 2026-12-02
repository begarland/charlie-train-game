import { HttpError, send, readJson } from '../lib/http.js';
import { getSession } from '../lib/auth.js';
import * as auth from '../lib/routes/auth.js';
import * as family from '../lib/routes/family.js';
import * as game from '../lib/routes/game.js';
import * as cron from '../lib/routes/cron.js';
import * as speech from '../lib/routes/speech.js';
import * as admin from '../lib/routes/admin.js';
import * as billing from '../lib/routes/billing.js';

// method, path pattern (":id" is a parameter), handler
const ROUTES = [
  ['GET', 'version', () => ({ sha: (process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7) })],
  ['GET', 'me', auth.me],
  ['PATCH', 'me', auth.updateMe],
  ['POST', 'auth/signup', auth.signup],
  ['POST', 'auth/login', auth.login],
  ['POST', 'auth/logout', auth.logout],
  ['POST', 'auth/ticket', auth.ticket],
  ['POST', 'auth/password', auth.changePassword],
  ['POST', 'auth/forgot', auth.forgot],
  ['POST', 'auth/reset', auth.reset],
  ['GET', 'family', family.overview],
  ['PATCH', 'family', family.updateFamily],
  ['POST', 'parents', family.addParent],
  ['DELETE', 'parents/:id', family.removeParent],
  ['POST', 'invites', family.addInvite],
  ['POST', 'kids', family.addKid],
  ['PATCH', 'kids/:id', family.updateKid],
  ['DELETE', 'kids/:id', family.removeKid],
  ['POST', 'kids/:id/ticket', family.newTicket],
  ['GET', 'kids/:id/stats', family.kidStats],
  ['DELETE', 'kids/:id/progress', family.clearProgress],
  ['POST', 'kids/:id/time', family.moreTime],
  ['POST', 'trains', family.addTrain],
  ['GET', 'trains/shared', family.sharedTrains],
  ['PATCH', 'trains/:id', family.updateTrain],
  ['POST', 'trains/:id/copy', family.copyTrain],
  ['DELETE', 'trains/:id', family.removeTrain],
  ['GET', 'game', game.playlist],
  ['POST', 'progress', game.progress],
  ['POST', 'style', game.style],
  ['POST', 'playtime', game.playtime],
  ['POST', 'device', game.device],
  ['GET', 'join/:code', admin.join],
  ['GET', 'cron/weekly', cron.weekly],
  ['GET', 'speech', speech.speak],
  ['GET', 'admin/stats', admin.stats],
  ['GET', 'admin/emails', admin.emails],
  ['POST', 'admin/emails/test', admin.testEmail],
  ['GET', 'admin/codes', admin.codes],
  ['POST', 'admin/codes', admin.addCode],
  ['PATCH', 'admin/codes/:code', admin.updateCode],
  ['DELETE', 'admin/codes/:code', admin.removeCode],
  ['PATCH', 'admin/families/:id', admin.setFamilyPlan],
  ['DELETE', 'admin/families/:id', admin.removeFamily],
  ['POST', 'admin/upgrade', admin.setUpgrade],
  ['POST', 'family/redeem', family.redeem],
  ['POST', 'auth/code', auth.checkCode],
  ['POST', 'billing/checkout', billing.checkout],
  ['PATCH', 'admin/payments/:id', billing.assign],
  ['POST', 'admin/shop', admin.setShop],
  // Shopify signs the raw body, so this one route reads the request itself: no JSON parsing, no session needed.
  ['POST', 'shopify/webhook', billing.webhook, { raw: true }],
];

function match(method, path) {
  const parts = path.split('/').filter(Boolean);
  for (const [m, pattern, handler, opts = {}] of ROUTES) {
    const want = pattern.split('/');
    if (m !== method || want.length !== parts.length) continue;
    const params = {};
    if (want.every((w, i) => w[0] === ':' ? (params[w.slice(1)] = decodeURIComponent(parts[i]), true) : w === parts[i]))
      return { handler, params, opts };
  }
  return null;
}

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://local');
    const path = url.searchParams.get('__route') ?? url.pathname.replace(/^\/api\/?/, '');
    const route = match(req.method, path);
    if (!route) throw new HttpError(404, 'Not found');
    // Touching req.body on Vercel parses (and uses up) the body, so a raw route must not go through readJson.
    const [session, body] = route.opts.raw ? [null, null] : await Promise.all([getSession(req), readJson(req)]);
    const result = await route.handler({ req, res, session, body, params: route.params, query: url.searchParams });
    if (result?.raw) {   // a file (such as a sound clip) instead of JSON
      res.statusCode = 200;
      res.setHeader('Content-Type', result.type);
      res.setHeader('Cache-Control', result.cache);
      return res.end(result.raw);
    }
    send(res, 200, result);
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message, code: err.code });
    console.error(err);
    send(res, 500, { error: 'Something went wrong on our side' });
  }
}
