# Handoff: connect the games paywall to the Dash G Shopify store

You are picking up one piece of work: when a parent pays in the Dash G Shopify store, their family in this site
gets every game, and when a subscription ends they go back to the free games. The paywall itself is finished
and live. Only the payment hookup is missing.

The person who wrote the rest of this could not see the Dash G code. You can. Start there.

## What you have that the previous session did not

- The Dash G code on the owner's computer (they said it is in their "code" folder). It already has a Shopify
  integration with **both subscriptions and one-time purchases** working. Nobody on this side has read it.
- This repo: `begarland/charlie-train-game` on GitHub, branch `main`. Clone it next to the Dash G code.

## Step 1: read the Dash G Shopify code and write down what it does

Before designing anything, find and summarise (in your reply to the owner, not in a committed file):

- Which Shopify APIs it uses (Storefront, Admin, checkout links, a subscription app such as Shopify Subscriptions
  or Recharge) and which API version.
- How a purchase is tied to a user today: customer email, a cart or order attribute, a metafield, something else.
- Which webhooks it listens to, where they are received, and how it verifies them.
- How subscriptions are represented: which events mean "started", "renewed", "payment failed", "cancelled".
- Where its secrets live. Do not copy secret values anywhere; note only the variable names.

If the existing integration already receives webhooks on a Dash G server, the simplest design may be for that
server to call this site (see "Option B"). Decide after reading, and tell the owner which you chose and why.

## How the paywall works here (all of this is live)

- A family is `full` (every game) or `limited` (only some games). Column `families.plan`.
- A limited family's free games come from the sign-up code it joined with (`signup_codes.free_games`), or a
  default of one game per world. Logic: `lib/access.js` (`accessFor`, `allowed`, `CATALOG`).
- The games show a lock on anything not free (`public/shared/access.js`) and the server refuses to save
  progress for a locked game (`lib/routes/game.js`, `progress`).
- Three ways a family becomes `full` today:
  1. A parent types a full-access code on the family page: `POST /api/family/redeem` (`lib/routes/family.js`, `redeem`).
     It sets `plan = 'full'`, `upgrade_code`, `upgraded_at`.
  2. An admin presses "Give all" in the admin page: `PATCH /api/admin/families/:id` (`lib/routes/admin.js`, `setFamilyPlan`).
  3. They signed up with a full-access code.
- Limited families see a card on `/parents.html` with an "Unlock all games" button. Its link and wording are
  admin settings stored in `site_settings` (`upgrade_url`, `upgrade_text`), set from the admin page.
  Today that button only opens a link. Paying does not unlock anything yet. That is your job.

## What to build

1. **Know which family paid.** The "Unlock all games" link should carry the family's id into the Shopify
   checkout (for example as a cart/order attribute on a checkout permalink), so the order that comes back names
   the family. Matching on the buyer's email is a fallback only: parents sign up here with an email
   (`parents.email`), but they may pay with a different one.
2. **One-time purchase:** a paid order for the right product sets that family to `full`.
3. **Subscription:** started or renewed keeps the family `full`; cancelled or payment finally failed returns it
   to `limited` when the paid period ends, not before. This needs new columns. Suggested:
   `families.paid_until timestamptz`, `families.pay_kind text` ('once' | 'sub'), `families.shop_customer text`,
   `families.shop_subscription text`. A family unlocked by code or by an admin must never be locked by a
   subscription ending, so keep the reason for `full` distinguishable.
4. **A record of what happened:** a `payments` table (event id, kind, family, amount, raw event time) so the
   same webhook delivered twice does nothing the second time, and so the admin page can show revenue later.
5. **Fallback when the family cannot be matched:** do not drop the payment. Create a one-use full-access
   sign-up code (see `addCode` in `lib/routes/admin.js`) and get it to the buyer, and list unmatched payments
   in the admin page so the owner can fix them by hand.
6. **Cancelling must be easy:** a "Manage or cancel" link on the family page for subscribed families, going to
   the Shopify customer or subscription portal. The owner has been advised that one-tap cancel is the plan.
7. **Admin:** show per family whether it is paid, how (one-time, subscription, code, by hand), and until when.

### Option A: this site receives the Shopify webhooks

Add a route such as `POST /api/shopify/webhook`. Two things in this codebase will trip you up:

- Shopify signs the **raw** request body (`X-Shopify-Hmac-Sha256`). `api/index.js` calls `readJson`
  (`lib/http.js`), which uses the already-parsed `req.body` on Vercel. You need the raw bytes for this one route,
  so read the stream yourself for it (and make sure Vercel has not consumed it) before verifying.
- Every non-GET route currently requires `Content-Type: application/json` and most require a session cookie.
  The webhook has no session; it is trusted only because the signature checks out. Compare signatures in
  constant time.

### Option B: the Dash G server tells this site

If Dash G already receives and verifies the webhooks, add a small authenticated endpoint here (for example
`POST /api/billing/grant` with a shared secret in a header) that takes a family id, a kind and a paid-until
date, and have Dash G call it. Fewer moving parts on this side; the secret goes in both places' env vars.

## Rules of this codebase

- **No build step.** Plain ES modules. Static files in `public/`, one serverless function `api/index.js` with a
  route table, handlers in `lib/routes/*.js`. Postgres via `q` and `one` from `lib/db.js`.
- **Schema changes** go in `lib/schema.js`: add idempotent statements to `SCHEMA` and raise `SCHEMA_VERSION`
  (it is 16 now). One-off data changes go in `MIGRATIONS` under the new version number. It runs by itself on
  the next request after deploy.
- **Deploying is pushing to `main`.** Vercel builds and deploys. `GET /api/version` returns the live commit.
- **Secrets** go in the Vercel project's environment variables, never in the repo and never in chat. Suggested
  names: `SHOPIFY_WEBHOOK_SECRET`, `SHOPIFY_STORE_DOMAIN`, `BILLING_SHARED_SECRET`. (Names starting `AWS_` are
  reserved on Vercel.) The owner adds the values.
- **Database:** the site's Neon database is the Vercel store "word-train-db". The owner has a separate database
  called `charlie-db` that has nothing to do with this site. Do not touch it.
- **Privacy:** the admin page deliberately shows family and parent names but no emails. Keep payment details
  to what is needed (ids, amounts, dates). No card data ever reaches this site.
- **Kids' screens** (`/`, `/train/`, `/rockets/`, `/ships/`, `/trucks/`) must not gain links that leave the
  site or anything about money. Payment lives on `/parents.html` only.
- Existing families are all `full` and must stay that way.

## Running it locally

```
DATABASE_URL=postgres://... PORT=3111 node scripts/dev-server.js
```

Any empty Postgres database works; the schema creates itself. The first family to sign up needs no code and its
parents become admins. Use Shopify's test mode or a development store for payments; never test against real cards.

## How to know it works

Show each of these happening, with a test store:

1. A limited family buys the one-time product: within a minute its locks are gone, and the admin page shows it as paid.
2. The same webhook delivered twice changes nothing the second time.
3. A request with a wrong or missing signature is refused and changes nothing.
4. A subscription starts: family is full. It renews: still full, paid-until moves forward.
5. The subscription is cancelled: family stays full until paid-until, then returns to its free games.
6. A family unlocked by code or by an admin is unaffected by any of the above.
7. A payment that names no known family appears as unmatched in admin and yields a working one-use code.
8. A family that was already full before this work is still full.

## Decisions that belong to the owner (ask, do not guess)

- Prices and which products exist. Discussed so far: about $5 a month ("cheaper than a cup of coffee"), possibly
  a yearly price and a one-time lifetime price. Nothing is final.
- Whether a subscription has a free trial.
- What a parent sees and is emailed after paying (this site's email sending is built but switched off until a
  `RESEND_API_KEY` is set).
- Whether the Dash G logo and name appear on the unlock button and receipts.

## When you finish

Tell the owner, in plain words: which option you built and why, what they must set in Vercel and in Shopify
(webhook address, products), which of the eight checks above you saw pass and which you could not run, and
anything in the Dash G code that looked wrong on the way.
