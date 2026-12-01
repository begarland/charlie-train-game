// The engines a kid can earn, in unlock order. The first one is free; each of the others unlocks
// at a number of words made. Parents can change those numbers per kid. The look of each engine
// lives in public/game/main.js under the same id.
export const ENGINES = [
  { id: 'red', name: 'Red Rocket' },
  { id: 'blue', name: 'Blue Bolt' },
  { id: 'rainbow', name: 'Rainbow Racer' },
  { id: 'glitter', name: 'Glitter Train' },
  { id: 'galaxy', name: 'Galaxy Train' },
  { id: 'christmas', name: 'Christmas Train' },
  { id: 'candy', name: 'Candy Train' },
  { id: 'gold', name: 'Golden Arrow' },
];
export const DEFAULT_TIERS = [5, 10, 15, 20, 25, 35, 50];

export const tiersFor = kid => Array.isArray(kid.unlock_tiers) && kid.unlock_tiers.length === DEFAULT_TIERS.length
  ? kid.unlock_tiers : DEFAULT_TIERS;
