// Which games a family can play. Most families have everything ("full"). A family on the "limited" plan
// gets only the free games of the sign-up code they came in on, and the rest show a lock.
// Letters, Numbers, engines and the like are never locked.
import { one, q } from './db.js';
import { SHIP_GAMES } from './ships.js';
import { TRUCK_GAMES } from './trucks.js';
import { PLANE_GAMES } from './planes.js';
import { CAR_GAMES } from './cars.js';

export const CATALOG = {
  train: { name: 'Word Trains', games: { swap: 'Swap a car', build: 'Build it', missing: 'Missing car', depot: 'Train depot', yard: 'Train yard', name: 'My name' } },
  rockets: { name: 'Math Rockets', games: { trip: 'Planet trip', find: 'Number hunt', line: 'Space hops', pattern: 'Patterns', shop: 'Space shop', build: 'Number builder', stacks: 'Fuel stacks' } },
  ships: { name: 'Puzzle Ships', games: SHIP_GAMES },
  trucks: { name: 'Physics Trucks', games: TRUCK_GAMES },
  planes: { name: 'Map Planes', games: PLANE_GAMES },
  cars: { name: 'Kindness Cars', games: CAR_GAMES },
};
export const ALL_GAMES = Object.entries(CATALOG).flatMap(([world, w]) => Object.keys(w.games).map(g => `${world}:${g}`));
// Used when a limited family has no code to take a list from: one game from each world.
export const DEFAULT_FREE = ['train:swap', 'rockets:trip', 'ships:orders', 'trucks:ramps', 'planes:fly', 'cars:feel'];
export const cleanGames = list => Array.isArray(list) ? ALL_GAMES.filter(g => list.includes(g)) : [];

// A family that has every game only because of a subscription goes back to its free games once the paid time runs out.
// Families unlocked any other way (at sign-up, by a code, by an admin) never do.
export const LAPSED = `plan = 'full' and full_via = 'shop' and paid_until is not null and paid_until < now()`;
export const lapseAll = () => q(`update families set plan = 'limited', full_via = null where ${LAPSED}`);

// { plan: 'full', free: null } or { plan: 'limited', free: ['train:swap', ...] }
export async function accessFor(familyId) {
  let f = await one(`select f.plan, (${LAPSED}) as lapsed, c.free_games
                     from families f left join signup_codes c on c.code = f.signup_code where f.id = $1`, [familyId]);
  if (f?.lapsed) { await q(`update families set plan = 'limited', full_via = null where id = $1 and ${LAPSED}`, [familyId]); f = { ...f, plan: 'limited' }; }
  if (!f || f.plan !== 'limited') return { plan: 'full', free: null };
  const own = cleanGames(f.free_games);
  return { plan: 'limited', free: own.length ? own : DEFAULT_FREE };
}
// The game a saved answer belongs to. Bonus rounds ride along with whatever game they interrupt.
export function gameKey(game, mode) {
  if (mode === 'bonus' || mode === 'math') return null;
  if (game === 'rockets') return ['find', 'line', 'pattern', 'shop', 'build', 'stacks'].includes(mode) ? `rockets:${mode}` : 'rockets:trip';
  return `${game}:${mode}`;
}
export const allowed = (access, game, mode) => { const key = gameKey(game, mode); return !access.free || !key || access.free.includes(key); };
