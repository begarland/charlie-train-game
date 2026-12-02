// The puzzle sections (Puzzle Ships, Physics Trucks) and how each keeps score.
// Every game inside a section has its own level: finishing enough trips at a game's top level
// opens the next level for that game only.
import { SEAS, SHIP_GAMES, VOYAGES_TO_UNLOCK } from './ships.js';
import { SITES, TRUCK_GAMES, JOBS_TO_UNLOCK } from './trucks.js';
import { BOAT_NAMES, TRUCK_NAMES, PLANE_NAMES, CAR_NAMES, asList } from './paints.js';
import { SKIES, PLANE_GAMES, FLIGHTS_TO_UNLOCK } from './planes.js';
import { ROADS, CAR_GAMES, DRIVES_TO_UNLOCK } from './cars.js';
// Boats and trucks a kid can earn by solving puzzles in that world (the looks live in public/shared/paints.js).
export const BOATS = asList(BOAT_NAMES), RIGS = asList(TRUCK_NAMES), JETS = asList(PLANE_NAMES), AUTOS = asList(CAR_NAMES);

export const QUESTS = {
  ships: { column: 'ship_level', levels: SEAS, games: SHIP_GAMES, need: VOYAGES_TO_UNLOCK, styles: BOATS, styleColumn: 'boat', tiersColumn: 'boat_tiers', extra: kid => ({ read: kid.ship_read }) },
  trucks: { column: 'truck_level', levels: SITES, games: TRUCK_GAMES, need: JOBS_TO_UNLOCK, styles: RIGS, styleColumn: 'truck', tiersColumn: 'truck_tiers', extra: kid => ({ explain: kid.explain_trucks }) },
  planes: { column: 'plane_level', levels: SKIES, games: PLANE_GAMES, need: FLIGHTS_TO_UNLOCK, styles: JETS, styleColumn: 'plane', tiersColumn: 'plane_tiers', extra: () => ({}) },
  cars: { column: 'car_level', levels: ROADS, games: CAR_GAMES, need: DRIVES_TO_UNLOCK, styles: AUTOS, styleColumn: 'car', tiersColumn: 'car_tiers', extra: () => ({}) },
};

// The level each game has reached. A game with no level of its own starts from the section's
// starting level (the column a parent sets with "set every game to").
export function levelsOf(kid, quest) {
  const cfg = QUESTS[quest], own = kid.quest_levels?.[quest] || {}, top = cfg.levels.length - 1;
  return Object.fromEntries(Object.keys(cfg.games).map(g =>
    [g, Math.max(0, Math.min(top, Number.isInteger(own[g]) ? own[g] : kid[cfg.column]))]));
}
