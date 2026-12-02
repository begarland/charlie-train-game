// Paying for every game in the Dash G Shopify store.
//   POST /api/billing/checkout   a parent picks an offer; we make a Shopify cart that names the family and send them to its checkout
//   POST /api/shopify/webhook    Shopify tells us an order was paid or cancelled (no session: trusted only by its signature)
// Admin: unmatched payments, and putting one on the right family by hand.
import { q, one } from '../db.js';
import { bad, HttpError } from '../http.js';
import { requireParent, requireAdmin } from '../auth.js';
import { accessFor } from '../access.js';
import { sendEmail, emailEnabled, escapeHtml, siteUrl } from '../email.js';
import { verifyHmac, getOffers, checkoutUrl, matchFamily, offerIn, paidUntilFor, applyPayments, fallbackCode } from '../shop.js';

export async function checkout({ session, body }) {
  requireParent(session);
  const offers = await getOffers(), offer = offers[Number(body.offer)];
  if (!offer) throw bad('Pick one of the offers');
  if ((await accessFor(session.familyId)).plan === 'full') throw bad('Your family already has every game');
  const me = await one('select email from parents where id = $1', [session.parentId]);
  return { url: await checkoutUrl({ offer, familyId: session.familyId, email: me?.email }) };
}

async function readRaw(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 1_000_000) throw new HttpError(413, 'Too large'); chunks.push(Buffer.from(c)); }
  return Buffer.concat(chunks);
}

export async function webhook({ req }) {
  const raw = await readRaw(req);
  const topic = String(req.headers['x-shopify-topic'] || '').slice(0, 60);
  const note = (signed, outcome, order) => q('insert into shop_hooks (topic, bytes, signed, outcome, order_name) values ($1, $2, $3, $4, $5)',
    [topic || null, raw.length, signed, String(outcome).slice(0, 200), order?.name ? String(order.name).slice(0, 40) : null]).catch(() => {});
  if (!verifyHmac(raw, req.headers['x-shopify-hmac-sha256'])) {
    await note(false, !raw.length ? 'refused: the message arrived empty' : !req.headers['x-shopify-hmac-sha256'] ? 'refused: no signature' : 'refused: the signature does not match the webhook secret');
    throw new HttpError(401, 'Bad signature');
  }
  let order; try { order = JSON.parse(raw.toString('utf8')); } catch { await note(true, 'refused: not JSON'); throw bad('Invalid JSON'); }
  let result;
  if (topic === 'orders/paid') result = await paid(order, String(req.headers['x-shopify-event-id'] || req.headers['x-shopify-webhook-id'] || ''));
  else if (topic === 'orders/cancelled') result = await cancelled(order);
  else result = { ok: true, ignored: 'topic' };
  await note(true, result.family ? 'unlocked a family' : result.unmatched ? 'paid, but no family matched: a code was made' : result.duplicate ? 'already handled (repeat delivery)'
    : result.cancelled != null ? `cancelled ${result.cancelled} payment(s)` : result.ignored === 'topic' ? 'ignored: not a paid or cancelled order' : 'ignored: not a Homegrown Academy product', order);
  return result;
}

async function paid(order, eventId) {
  const offer = offerIn(order, await getOffers());
  if (!offer) return { ok: true, ignored: 'not a games order' };   // the store sells other things too
  const at = new Date(order.processed_at || order.created_at || Date.now());
  const match = await matchFamily(order);
  // The unique (topic, order_id) key is what makes a second delivery of the same webhook do nothing.
  const row = await one(`insert into payments (event_id, topic, order_id, order_name, kind, family_id, matched_by, customer_id, amount, currency, paid_until, event_at)
      values ($1, 'orders/paid', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict (topic, order_id) do nothing returning id`,
    [eventId || null, String(order.id), order.name || null, offer.plan ? 'sub' : 'once', match.familyId, match.by,
     order.customer?.id != null ? String(order.customer.id) : null, order.current_total_price ?? order.total_price ?? null,
     order.currency || null, paidUntilFor(offer, at), at]);
  if (!row) return { ok: true, duplicate: true };
  if (match.familyId) { await applyPayments(match.familyId); return { ok: true, family: match.familyId }; }

  // Nobody matched: never drop it. Make a one-use code, email it to the buyer if email is on, and list it for the admin.
  const code = await fallbackCode(`Shop order ${order.name || order.id}`);
  await q('update payments set fallback_code = $2 where id = $1', [row.id, code]);
  const to = order.email || order.contact_email || order.customer?.email;
  if (to && emailEnabled()) await sendEmail({ to, subject: 'Your code for every game', html:
    `<p>Thank you for your order ${escapeHtml(order.name || '')}.</p><p>Your code is <b style="font-size:20px">${code}</b>.</p>
     <p>Sign in on <a href="${siteUrl()}/parents.html">the family page</a> and type it under "Have a code?". New here? Use it to <a href="${siteUrl()}/login.html?invite=${code}">sign up</a>.</p>` });
  return { ok: true, unmatched: true };
}

// A cancelled (refunded or voided) order no longer counts. Cancelling the subscription itself sends no order: the family
// simply keeps everything until the paid time ends.
async function cancelled(order) {
  const rows = await q(`update payments set cancelled_at = coalesce(cancelled_at, now()) where topic = 'orders/paid' and order_id = $1 returning family_id, fallback_code`, [String(order.id)]);
  for (const r of rows) {
    if (r.fallback_code) await q(`update signup_codes set active = false where code = $1`, [r.fallback_code]);
    await applyPayments(r.family_id);
  }
  return { ok: true, cancelled: rows.length };
}

// When a family uses the code made for an unmatched payment, that payment becomes theirs (so renewals find them too).
export async function claimFallback(code, familyId) {
  const rows = await q(`update payments set family_id = $2, matched_by = 'code' where fallback_code = $1 and family_id is null returning id`, [code, familyId]);
  if (rows.length) { await q(`update families set full_via = 'shop' where id = $1 and full_via in ('code', 'signup')`, [familyId]); await applyPayments(familyId); }
}

// ---- admin ----
export async function assign({ session, params, body }) {
  await requireAdmin(session);
  const fam = await one('select id from families where id::text = $1', [String(body.familyId || '')]);
  if (!fam) throw bad('Pick a family');
  const row = await one(`update payments set family_id = $2, matched_by = 'admin' where id::text = $1 and family_id is null returning fallback_code`, [String(params.id), fam.id]);
  if (!row) throw new HttpError(404, 'That payment is already matched');
  if (row.fallback_code) await q(`update signup_codes set active = false where code = $1 and uses = 0`, [row.fallback_code]);
  await applyPayments(fam.id);
  return { ok: true };
}
