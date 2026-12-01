# Word Train

A touch-screen word game. A train's cars spell a word; the child taps the car
that needs a new letter and traces the letter to swap it (CAT → HAT → BAT …).
Parents sign in to see progress and add their own word trains.

## How it is organised

- **Families** are the unit of sharing. A family has parents, kids and its own word trains.
- **Parents** sign in with email and password at `/login.html` and manage everything at `/parents.html`.
- **Kids** sign in with a "ticket" link a parent creates for them. A kid's device can only play.

```
public/            static pages (no build step)
  index.html       the game
  login.html       parent sign-in and family sign-up
  parents.html     kids, progress, word trains, parents
  ticket.html      kid login link landing page
api/index.js       one serverless function that routes /api/*
lib/routes/        auth, family (kids, trains, stats) and game endpoints
lib/schema.js      Postgres tables, created automatically on first request
lib/trains.js      starter trains and the rules for parent-made trains
```

## Running it

Hosted on Vercel with a Neon Postgres database (`DATABASE_URL`).

Locally, with any Postgres:

```
npm install
DATABASE_URL=postgres://localhost/wordtrain npm run dev
```

## Changing content

- Starter trains: `BUILTIN_TRAINS` in `lib/trains.js`.
- Letter shapes: the `LETTERS` table in `public/index.html` (strokes in a 100 × 120 box, in writing order).
