// Map Planes: geography, directions, clocks, weather and pilot checklists. Difficulty is a "sky": every game gets
// harder from one sky to the next. A kid opens the next sky for a game by finishing a few flights (five right
// answers each) at their furthest one; a parent can also set it. The puzzles live in public/planes/main.js.
export const SKIES = [
  { name: 'Runway', skill: 'Continents, one step, o\'clock times' },
  { name: 'Clouds', skill: 'Countries by one clue, two steps, half past' },
  { name: 'Jet stream', skill: 'More places, three steps, quarter hours' },
  { name: 'Around the world', skill: 'Trickier clues, longer routes, five-minute times' },
];
export const PLANE_GAMES = {
  months: 'Flight calendar',
  fly: 'Fly to the place', where: 'Where in the world?', compass: 'Compass flying',
  clock: 'Departure board', weather: 'Weather check', checklist: 'Pilot checklist',
};
export const FLIGHTS_TO_UNLOCK = 2;
