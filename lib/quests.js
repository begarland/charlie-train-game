// The puzzle sections (Puzzle Ships, Physics Trucks) and how each keeps score.
// Every game inside a section has its own level: finishing enough trips at a game's top level
// opens the next level for that game only.
import { SEAS, SHIP_GAMES, VOYAGES_TO_UNLOCK } from './ships.js';
import { SITES, TRUCK_GAMES, JOBS_TO_UNLOCK } from './trucks.js';

export const QUESTS = {
  ships: { column: 'ship_level', levels: SEAS, games: SHIP_GAMES, need: VOYAGES_TO_UNLOCK, extra: kid => ({ read: kid.ship_read }) },
  trucks: { column: 'truck_level', levels: SITES, games: TRUCK_GAMES, need: JOBS_TO_UNLOCK, extra: kid => ({ explain: kid.explain_trucks }) },
};

// The level each game has reached. A game with no level of its own starts from the section's
// starting level (the column a parent sets with "set every game to").
export function levelsOf(kid, quest) {
  const cfg = QUESTS[quest], own = kid.quest_levels?.[quest] || {}, top = cfg.levels.length - 1;
  return Object.fromEntries(Object.keys(cfg.games).map(g =>
    [g, Math.max(0, Math.min(top, Number.isInteger(own[g]) ? own[g] : kid[cfg.column]))]));
}
