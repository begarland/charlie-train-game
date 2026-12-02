// Paying in the Dash G Shopify store. Parents start a checkout from the family page; Shopify tells us about paid
// orders by webhook (lib/routes/billing.js). What a family has paid for is always worked out again from the payments
// table, so a repeated, late or cancelled order can only ever move it to the right answer.
import crypto from 'node:crypto';
import { q, one } from './db.js';
import { bad, HttpError } from './http.js';

export const API_VERSION = '2026-04';          // the same Storefront API version the Dash G site uses
export const GRACE_DAYS = 3;                   // a renewal that is a little late does not lock anyone out
const DAY = 864e5;

const domain = () => (process.env.SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
export const shopStatus = () => ({ domain: domain() || null, storefront: !!process.env.SHOPIFY_STOREFRONT_TOKEN, webhook: !!process.env.SHOPIFY_WEBHOOK_SECRET });

// Shopify signs the raw body with the app's secret: base64 HMAC-SHA256 in X-Shopify-Hmac-Sha256.
export function verifyHmac(raw, header) {
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET;
  if (!secret || typeof header !== 'string' || !header) return false;
  const want = crypto.createHmac('sha256', secret).update(raw).digest();
  const got = Buffer.from(header, 'base64');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// ---- what is for sale: set on the admin page, one line per offer ----
// Each offer is its own product variant, so an order line says which offer it was. A subscription offer also names the
// selling plan to check out with. days: how long one payment lasts (null = for good).
const numId = v => String(v ?? '').trim().match(/(\d+)$/)?.[1] || null;
export async function getOffers() {
  const row = await one(`select value from site_settings where key = 'shop_offers'`);
  try { return JSON.parse(row?.value || '[]'); } catch { return []; }
}
export function parseOffers(textValue) {
  const lines = String(textValue || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length > 6) throw bad('At most 6 offers');
  return lines.map((line, i) => {
    const [label, variant, plan, days] = line.split('|').map(s => (s || '').trim());
    const n = days ? Number(days) : null;
    if (!label || label.length > 60) throw bad(`Offer ${i + 1}: give it a name of up to 60 characters`);
    if (!numId(variant)) throw bad(`Offer ${i + 1}: the variant id is missing`);
    if (plan && !numId(plan)) throw bad(`Offer ${i + 1}: the selling plan id should be a number`);
    if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 3660)) throw bad(`Offer ${i + 1}: days must be a whole number, or empty for "for good"`);
    if (plan && n === null) throw bad(`Offer ${i + 1}: a subscription needs the number of days one payment covers`);
    return { label, variant: numId(variant), plan: plan ? numId(plan) : null, days: n };
  });
}
export const offersText = offers => offers.map(o => [o.label, o.variant, o.plan || '', o.days ?? ''].join(' | ')).join('\n');

// ---- checkout: a cart made through the Storefront API, carrying the family id as a cart attribute ----
// The attribute comes back on the order as a note attribute named "family".
export async function checkoutUrl({ offer, familyId, email }) {
  const { domain: d, storefront } = shopStatus();
  if (!d || !storefront) throw new HttpError(503, 'Paying is not switched on yet');
  const line = { merchandiseId: `gid://shopify/ProductVariant/${offer.variant}`, quantity: 1 };
  if (offer.plan) line.sellingPlanId = `gid://shopify/SellingPlan/${offer.plan}`;
  const input = { lines: [line], attributes: [{ key: 'family', value: familyId }], ...(email ? { buyerIdentity: { email } } : {}) };
  const res = await fetch(`https://${d}/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': process.env.SHOPIFY_STOREFRONT_TOKEN },
    body: JSON.stringify({ query: `mutation($input: CartInput) { cartCreate(input: $input) { cart { checkoutUrl } userErrors { field message } } }`, variables: { input } }),
  });
  const data = await res.json().catch(() => ({}));
  const url = data?.data?.cartCreate?.cart?.checkoutUrl;
  if (!res.ok || !url) {
    console.error('shopify cartCreate failed', res.status, JSON.stringify(data?.errors || data?.data?.cartCreate?.userErrors || data).slice(0, 500));
    throw new HttpError(502, 'The shop did not answer. Try again in a minute.');
  }
  return url;
}

// ---- which family an order is for ----
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function matchFamily(order) {
  const attr = (order.note_attributes || []).find(a => a?.name === 'family')?.value;
  if (typeof attr === 'string' && UUID.test(attr) && await one('select 1 from families where id = $1', [attr])) return { familyId: attr, by: 'checkout' };
  const customer = order.customer?.id != null ? String(order.customer.id) : null;
  if (customer) {
    const f = await one('select id from families where shop_customer = $1', [customer]);
    if (f) return { familyId: f.id, by: 'customer' };   // renewals: the same Shopify customer as the first order
  }
  // Last resort: the buyer's email is a parent's sign-in email, and only one family has it.
  const mail = String(order.email || order.contact_email || order.customer?.email || '').trim().toLowerCase();
  if (mail) {
    const hits = await q('select distinct family_id from parents where lower(email) = $1', [mail]);
    if (hits.length === 1) return { familyId: hits[0].family_id, by: 'email' };
  }
  return { familyId: null, by: null };
}

// The offer an order bought, if any: the first line whose variant is one of ours.
export function offerIn(order, offers) {
  for (const li of order.line_items || []) {
    const o = offers.find(x => x.variant === String(li.variant_id ?? ''));
    if (o) return o;
  }
  return null;
}
export const paidUntilFor = (offer, at) => offer.days == null ? null : new Date(at.getTime() + (offer.days + (offer.plan ? GRACE_DAYS : 0)) * DAY);

// ---- bring a family in line with what it has paid for ----
export async function applyPayments(familyId) {
  if (!familyId) return;
  const sum = await one(`select count(*)::int as n, bool_or(paid_until is null) as forever, max(paid_until) as until,
      (array_agg(kind order by event_at desc))[1] as last_kind, (array_agg(customer_id order by event_at desc) filter (where customer_id is not null))[1] as customer
    from payments where family_id = $1 and kind in ('once', 'sub') and cancelled_at is null`, [familyId]);
  if (!sum.n) {   // nothing paid (any more): forget the payment and lock it again only if payment was the reason it was open
    await q(`update families set pay_kind = null, paid_until = null, plan = case when full_via = 'shop' then 'limited' else plan end,
             full_via = case when full_via = 'shop' then null else full_via end where id = $1`, [familyId]);
    return;
  }
  const kind = sum.forever ? 'once' : sum.last_kind, until = sum.forever ? null : sum.until;
  const live = sum.forever || new Date(until) > new Date();
  await q(`update families set pay_kind = $2, paid_until = $3, shop_customer = coalesce($4, shop_customer),
      plan = case when $5 then 'full' when full_via = 'shop' then 'limited' else plan end,
      full_via = case when $5 and plan = 'limited' then 'shop' when $5 then full_via when full_via = 'shop' then null else full_via end,
      upgraded_at = case when $5 and plan = 'limited' then now() else upgraded_at end
    where id = $1`, [familyId, kind, until, sum.customer, live]);
}

// A one-use code that unlocks every game, for a payment we could not tie to a family.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomCode = () => [...crypto.randomBytes(8)].map(b => ALPHABET[b % 32]).join('');
export async function fallbackCode(label) {
  return (await one(`insert into signup_codes (code, label, max_uses, access, free_games) values ($1, $2, 1, 'full', '[]') returning code`,
    [randomCode(), label.slice(0, 40)])).code;
}
