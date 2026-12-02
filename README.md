# Word Trains, Math Rockets, Puzzle Ships and Physics Trucks

Four touch-screen learning games that share one set of family accounts.

- **Word Trains** (`/train/`): a train's cars spell a word; the child swaps, builds, finds and traces letters, words and sentences.
- **Math Rockets** (`/rockets/`): count aliens, feed them snacks, add and take away. Every right answer adds rocket fuel;
  five answers and the rocket blasts off. Each planet is a harder skill.

- **Puzzle Ships** (`/ships/`): reading-comprehension and logic puzzles at sea: follow the captain's written orders, find the
  ship that matches a description, read a message in a bottle, load cargo without sinking, plot a course with arrows,
  continue a flag pattern, and work out who rides which boat from clues. Five right answers finish a voyage; each sea is harder.
- **Physics Trucks** (`/trucks/`): "what will happen?" puzzles on a building site: ramps (slope and friction), a crane
  (pulleys), a wrecking ball (pendulums), a seesaw beam (levers), a bulldozer (pushes and momentum), bridges and a magnet
  crane. He guesses, watches what really happens, and hears why. Five right answers finish a job; each site is harder.

After signing in, a kid lands on `/`, which asks which game to play.

## How it is organised

- **Families** are the unit of sharing. A family has parents, kids and its own word trains.
- **Parents** sign in with email and password at `/login.html` and manage everything at `/parents.html`.
  New families need an invite link from an existing family.
- **Kids** sign in with a "ticket" link a parent creates for them. A kid's device can only play.

```
public/
  index.html         "which game?" screen
  shared/            used by every game
    core.js          small helpers, confetti
    audio.js         sound effects, speech, letter-sound clips
    session.js       who is playing; saving answers, with an offline queue
    trace.js         the letter-tracing board
    quest.js         the engine behind Puzzle Ships and Physics Trucks: notes, trips, levels, saving
    letters.js       letter shapes as pen strokes, capitals and small letters
    base.css         page basics, buttons, tracing board, answer buttons
  train/             Word Trains: index.html, main.js, train.css
  rockets/           Math Rockets: index.html, main.js, rockets.css
  ships/             Puzzle Ships: index.html, main.js, ships.css
  trucks/            Physics Trucks: index.html, main.js, trucks.css
  sounds/            letter-sound clips (a.mp3 … z.mp3, sh, ch, th)
  sw.js              offline support for the installed app
  login.html, reset.html, ticket.html, parents.html (+ assets/)
api/index.js         one serverless function that routes /api/*
lib/routes/          auth, family (kids, trains, sharing, stats), game, weekly cron
lib/schema.js        Postgres tables; raise SCHEMA_VERSION when it changes
lib/trains.js        starter trains and the rules for parent-made trains
lib/engines.js       the engines a kid can earn and their default unlock tiers
lib/rockets.js       Math Rockets planets (one skill each) and unlock rule
lib/ships.js         Puzzle Ships seas (difficulty levels) and game names
lib/trucks.js        Physics Trucks sites (difficulty levels) and game names
```

### Adding another game

For a puzzle section like Puzzle Ships or Physics Trucks: make a folder with a page and a `main.js` that calls
`startQuest()` from `shared/quest.js` with its games; add an entry to `QUESTS` in `lib/routes/game.js` and a level
column in `lib/schema.js`; add a door to `public/index.html` and a tab in `public/assets/parents.js`.

For a different kind of game, build on the other modules in `shared/` and send answers through `createReporter()`
with your own `game` name.

## For parents

On the family page each kid has: letters and tracing settings, bonus rounds (all games), optional time limits (a daily
limit and play hours, counted on the server), and a tab per game with its progress, levels and unlocks.

## Running it

Hosted on Vercel with a Neon Postgres database (`DATABASE_URL`).

Optional settings (Vercel environment variables):

- `RESEND_API_KEY`, `EMAIL_FROM`: turn on password-reset and weekly-summary emails (sent through Resend).
- `CRON_SECRET`: lets Vercel Cron call the weekly job.
- `POLLY_ACCESS_KEY_ID`, `POLLY_SECRET_ACCESS_KEY`: turn on natural speech from Amazon Polly. Each phrase is generated once and
  saved in the database; without these the games use the device's own voice. Optional: `POLLY_VOICE` (default `Ivy`),
  `POLLY_ENGINE` (default `neural`), `POLLY_REGION` (default `us-east-1`).

Locally, with any Postgres:

```
npm install
DATABASE_URL=postgres://localhost/wordtrain npm run dev
```

## Changing content

- Starter trains: `BUILTIN_TRAINS` in `lib/trains.js`.
- Letter shapes: `public/shared/letters.js` (strokes in a 100-wide box, in writing order).
- Letter sounds: replace any file in `public/sounds/` with your own recording of the same name.
- Engines and railway scenery: `LIVERIES` and `SCENERY` at the top of `public/train/main.js`.
- Math Rockets questions and planets: the question builders and `PLANETS` in `public/rockets/main.js` (keep the order in step with `lib/rockets.js`).
