# Word Train

A touch-screen word game. A train's cars spell a word; the child taps the car
that needs a new letter and traces the letter to swap it (CAT → HAT → BAT …).
Parents sign in to see progress and add their own word trains.

## Ways to play

- **Swap a car**: change one car to turn a word (or sentence) into the next, tracing the new letters.
- **Build it**: put shuffled cars in order.
- **Missing car**: choose the missing car from three, then trace it.
- **Train yard**: free play; trace any letter onto any car.

Finished trains earn stars, which unlock engines and add stops to the kid's railway.

## How it is organised

- **Families** are the unit of sharing. A family has parents, kids and its own word trains.
- **Parents** sign in with email and password at `/login.html` and manage everything at `/parents.html`.
  New families need an invite link from an existing family.
- **Kids** sign in with a "ticket" link a parent creates for them. A kid's device can only play.

```
public/
  index.html         the game page (markup and styles)
  game/main.js       game engine: the four games, tracing, sounds, rewards
  game/letters.js    letter shapes as pen strokes, capitals and small letters
  sounds/            letter-sound clips (a.mp3 … z.mp3, sh, ch, th)
  sw.js              offline support for the installed app
  login.html, reset.html, ticket.html, parents.html (+ assets/)
api/index.js         one serverless function that routes /api/*
lib/routes/          auth, family (kids, trains, sharing, stats), game, weekly cron
lib/schema.js        Postgres tables; raise SCHEMA_VERSION when it changes
lib/trains.js        starter trains and the rules for parent-made trains
```

## Running it

Hosted on Vercel with a Neon Postgres database (`DATABASE_URL`).

Optional settings (Vercel environment variables):

- `RESEND_API_KEY`, `EMAIL_FROM`: turn on password-reset and weekly-summary emails (sent through Resend).
- `CRON_SECRET`: lets Vercel Cron call the weekly job.

Locally, with any Postgres:

```
npm install
DATABASE_URL=postgres://localhost/wordtrain npm run dev
```

## Changing content

- Starter trains: `BUILTIN_TRAINS` in `lib/trains.js`.
- Letter shapes: `public/game/letters.js` (strokes in a 100-wide box, in writing order).
- Letter sounds: replace any file in `public/sounds/` with your own recording of the same name.
- Engines and railway scenery: `LIVERIES` and `SCENERY` at the top of `public/game/main.js`.
