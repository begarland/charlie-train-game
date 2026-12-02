// Math Rockets: each planet is one skill, easiest first. A kid unlocks the next planet by
// launching from their furthest planet a few times; a parent can also set the planet directly.
// The questions and artwork for each planet live in public/rockets/main.js, in the same order.
export const PLANETS = [
  { name: 'Moon', skill: 'Counting to 5' },
  { name: 'Mercury', skill: 'Counting to 10' },
  { name: 'Venus', skill: 'More and fewer' },
  { name: 'Mars', skill: 'Adding to 10' },
  { name: 'Jupiter', skill: 'Taking away within 10' },
  { name: 'Saturn', skill: 'Adding and taking away to 20' },
  { name: 'Uranus', skill: 'Tens: counting, adding and taking away to 100' },
  { name: 'Neptune', skill: 'Two-digit numbers and ones, to 50' },
  { name: 'Pluto', skill: 'Adding and taking away to 100' },
];
export const FLIGHTS_TO_UNLOCK = 2;
export const ROCKET_MODES = ['count', 'feed', 'compare', 'add', 'sub', 'spell', 'find', 'line', 'pattern', 'shop', 'build', 'stacks', 'bonus'];
// Side games on the Math Rockets home screen. They follow the kid's planet for difficulty but do not unlock planets.
export const ROCKET_GAMES = { find: 'Number hunt', line: 'Space hops', pattern: 'Patterns', shop: 'Space shop', build: 'Number builder', stacks: 'Fuel stacks', bonus: 'Bonus rounds' };

// Rocket ships a kid can earn. The first is free; each of the others unlocks at a number of
// Math Rockets answers, which parents can change per kid. Looks live in public/rockets/main.js.
export const SHIPS = [
  { id: 'classic', name: 'Star Hopper' },
  { id: 'blue', name: 'Blue Comet' },
  { id: 'rainbow', name: 'Rainbow Rocket' },
  { id: 'glitter', name: 'Glitter Rocket' },
  { id: 'galaxy', name: 'Galaxy Cruiser' },
  { id: 'christmas', name: 'Christmas Rocket' },
  { id: 'candy', name: 'Candy Rocket' },
  { id: 'gold', name: 'Golden Rocket' },
];
export const DEFAULT_SHIP_TIERS = [5, 10, 15, 20, 25, 35, 50];
export const shipTiersFor = kid => Array.isArray(kid.rocket_tiers) && kid.rocket_tiers.length === DEFAULT_SHIP_TIERS.length
  ? kid.rocket_tiers : DEFAULT_SHIP_TIERS;

// The Space shop has its own ladder: one new coin per level. A kid opens the next level with
// SHOP_ANSWERS_TO_UNLOCK right answers at their highest one; a parent can also set the level.
// The coins and prices for each level live in public/rockets/main.js, in the same order.
export const SHOP_LEVELS = [
  { name: 'Penny shop', skill: 'Space pennies, prices to 10' },
  { name: 'Nickel shop', skill: 'Pennies and nickels, prices to 25' },
  { name: 'Dime shop', skill: 'Pennies, nickels and dimes, prices to 50' },
  { name: 'Quarter shop', skill: 'All four coins, prices to 100' },
  { name: 'Change shop', skill: 'Paying and working out change' },
  { name: 'Dollar shop', skill: 'Space dollars: $1 and $5 bills, prices to $20' },
  { name: 'Big bill shop', skill: '$1, $5, $10 and $20 bills, prices to $100' },
  { name: 'Dollars and coins shop', skill: 'Bills and coins together, prices like $3.45' },
  { name: 'Dollar change shop', skill: 'Paying and change with dollars and coins' },
];
export const SHOP_ANSWERS_TO_UNLOCK = 8;
