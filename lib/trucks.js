// Physics Trucks: "what will happen?" puzzles on a construction site. Difficulty is a "site": every game
// gets harder from one site to the next. A kid opens the next site by finishing a few jobs (five right
// answers each) at their furthest site; a parent can also set the site directly.
// The puzzles themselves live in public/trucks/main.js.
export const SITES = [
  { name: 'Sandbox', skill: 'Two things to compare: steeper, heavier, longer' },
  { name: 'Building site', skill: 'A second idea in each game: friction, pillars, rope length' },
  { name: 'Big dig', skill: 'Three choices and small sums' },
  { name: 'Skyscraper', skill: 'Tricky cases worked out with numbers' },
];
export const TRUCK_GAMES = {
  ramps: 'Dump truck ramps', crane: 'Crane', ball: 'Wrecking ball', seesaw: 'Seesaw beam',
  dozer: 'Bulldozer', bridge: 'Bridge', magnet: 'Magnet crane',
};
export const JOBS_TO_UNLOCK = 2;
