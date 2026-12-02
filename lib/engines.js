// The engines a kid can earn, in unlock order. The first one is free; each of the others unlocks
// at a number of words made. Parents can change those numbers per kid. The look of each engine
// lives in public/game/main.js under the same id.
import { UNLOCK_STEPS, fillTiers, ENGINE_NAMES, asList } from './paints.js';
export const ENGINES = asList(ENGINE_NAMES);
export const DEFAULT_TIERS = UNLOCK_STEPS;
export const tiersFor = kid => fillTiers(kid.unlock_tiers);
