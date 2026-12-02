// Unlockable looks ("paints") shared by all four worlds: engines, rockets, boats and trucks.
// The first look in each world is free; each of the others unlocks at a number of answers in that world.
// A parent can change those numbers per kid.
export const UNLOCK_STEPS = [5, 10, 15, 20, 25, 35, 50, 65, 80, 100, 120, 140, 160, 180, 200];
// A kid's saved numbers may be from when there were fewer looks: keep theirs, fill the rest from the usual
// ones, and never let a later look cost less than the one before it.
export function fillTiers(saved, defaults = UNLOCK_STEPS) {
  if (!Array.isArray(saved)) return defaults;
  const out = [];
  defaults.forEach((d, i) => { const n = Number.isInteger(saved[i]) && saved[i] >= 1 ? saved[i] : d; out.push(i ? Math.max(n, out[i - 1]) : n); });
  return out;
}
// The eight looks added after the first eight, named per world below. Ids match public/shared/paints.js.
const names = (first, rest) => [...first, ...rest];
export const ENGINE_NAMES = names(
  [['red', 'Red Rocket'], ['blue', 'Blue Bolt'], ['rainbow', 'Rainbow Racer'], ['glitter', 'Glitter Train'], ['galaxy', 'Galaxy Train'], ['christmas', 'Christmas Train'], ['candy', 'Candy Train'], ['gold', 'Golden Arrow']],
  [['jungle', 'Jungle Train'], ['tiger', 'Tiger Train'], ['ocean', 'Ocean Express'], ['dino', 'Dino Train'], ['fire', 'Fire Train'], ['ice', 'Ice Train'], ['unicorn', 'Unicorn Train'], ['robot', 'Robot Train']]);
export const ROCKET_NAMES = names(
  [['classic', 'Star Hopper'], ['blue', 'Blue Comet'], ['rainbow', 'Rainbow Rocket'], ['glitter', 'Glitter Rocket'], ['galaxy', 'Galaxy Cruiser'], ['christmas', 'Christmas Rocket'], ['candy', 'Candy Rocket'], ['gold', 'Golden Rocket']],
  [['jungle', 'Jungle Jet'], ['tiger', 'Tiger Rocket'], ['ocean', 'Ocean Rocket'], ['dino', 'Dino Rocket'], ['fire', 'Fire Rocket'], ['ice', 'Ice Rocket'], ['unicorn', 'Unicorn Rocket'], ['robot', 'Robot Rocket']]);
export const BOAT_NAMES = [['red', 'Red Sailboat'], ['blue', 'Blue Wave'], ['rainbow', 'Rainbow Boat'], ['glitter', 'Glitter Boat'], ['galaxy', 'Galaxy Ship'], ['christmas', 'Christmas Boat'], ['candy', 'Candy Boat'], ['gold', 'Golden Galleon'],
  ['jungle', 'Jungle Boat'], ['tiger', 'Tiger Boat'], ['ocean', 'Dolphin Boat'], ['dino', 'Dino Boat'], ['fire', 'Fire Boat'], ['ice', 'Ice Breaker'], ['unicorn', 'Unicorn Boat'], ['robot', 'Robot Boat']];
export const TRUCK_NAMES = [['red', 'Red Dump Truck'], ['blue', 'Blue Hauler'], ['rainbow', 'Rainbow Truck'], ['glitter', 'Glitter Truck'], ['galaxy', 'Galaxy Truck'], ['christmas', 'Christmas Truck'], ['candy', 'Candy Truck'], ['gold', 'Golden Digger'],
  ['jungle', 'Jungle Truck'], ['tiger', 'Tiger Truck'], ['ocean', 'Ocean Truck'], ['dino', 'Dino Truck'], ['fire', 'Fire Truck'], ['ice', 'Ice Truck'], ['unicorn', 'Unicorn Truck'], ['robot', 'Robot Truck']];
export const PLANE_NAMES = [['red', 'Red Flyer'], ['blue', 'Blue Jet'], ['rainbow', 'Rainbow Plane'], ['glitter', 'Glitter Plane'], ['galaxy', 'Galaxy Jet'], ['christmas', 'Christmas Plane'], ['candy', 'Candy Plane'], ['gold', 'Golden Eagle'],
  ['jungle', 'Jungle Plane'], ['tiger', 'Tiger Jet'], ['ocean', 'Ocean Plane'], ['dino', 'Dino Plane'], ['fire', 'Fire Jet'], ['ice', 'Ice Plane'], ['unicorn', 'Unicorn Plane'], ['robot', 'Robot Jet']];
export const CAR_NAMES = [['red', 'Red Racer'], ['blue', 'Blue Zoomer'], ['rainbow', 'Rainbow Car'], ['glitter', 'Glitter Car'], ['galaxy', 'Galaxy Car'], ['christmas', 'Christmas Car'], ['candy', 'Candy Car'], ['gold', 'Golden Racer'],
  ['jungle', 'Jungle Car'], ['tiger', 'Tiger Car'], ['ocean', 'Ocean Car'], ['dino', 'Dino Car'], ['fire', 'Fire Racer'], ['ice', 'Ice Car'], ['unicorn', 'Unicorn Car'], ['robot', 'Robot Car']];
export const asList = pairs => pairs.map(([id, name]) => ({ id, name }));
