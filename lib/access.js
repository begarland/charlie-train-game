// Which games a family can play. Most families have everything ("full"). A family on the "limited" plan
// gets only the free games of the sign-up code they came in on, and the rest show a lock.
// Letters, Numbers, engines and the like are never locked.
import { one } from './db.js';
import { SHIP_GAMES } from './ships.js';
import { TRUCK_GAMES } from './trucks.js';

export const CATALOG = {
  train: { name: 'Word Trains', games: { swap: 'Swap a car', build: 'Build it', missing: 'Missing car', depot: 'Train depot', yard: 'Train yard', name: 'My name' } },
  rockets: { name: 'Math Rockets', games: { trip: 'Planet trip', find: 'Number hunt', line: 'Space hops', pattern: 'Patterns', shop: 'Space shop', build: 'Number builder' } },
  ships: { name: 'Puzzle Ships', games: SHIP_GAMES },
  trucks: { name: 'Physics Trucks', games: TRUCK_GAMES },
};
export const ALL_GAMES = Object.entries(CATALOG).flatMap(([world, w]) => Object.keys(w.games).map(g => `${world}:${g}`));
// Used when a limited family has no code to take a list from: one game from each world.
export const DEFAULT_FREE = ['train:swap', 'rockets:trip', 'ships:orders', 'trucks:ramps'];
export const cleanGames = list => Array.isArray(list) ? ALL_GAMES.filter(g => list.includes(g)) : [];

// { plan: 'full', free: null } or { plan: 'limited', free: ['train:swap', ...] }
export async function accessFor(familyId) {
  const f = await one(`select f.plan, c.free_games from families f left join signup_codes c on c.code = f.signup_code where f.id = $1`, [familyId]);
  if (!f || f.plan !== 'limited') return { plan: 'full', free: null };
  const own = cleanGames(f.free_games);
  return { plan: 'limited', free: own.length ? own : DEFAULT_FREE };
}
// The game a saved answer belongs to. Bonus rounds ride along with whatever game they interrupt.
export function gameKey(game, mode) {
  if (mode === 'bonus' || mode === 'math') return null;
  if (game === 'rockets') return ['find', 'line', 'pattern', 'shop', 'build'].includes(mode) ? `rockets:${mode}` : 'rockets:trip';
  return `${game}:${mode}`;
}
export const allowed = (access, game, mode) => { const key = gameKey(game, mode); return !access.free || !key || access.free.includes(key); };
