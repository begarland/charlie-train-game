// Math Rockets: each planet is one skill, easiest first. A kid unlocks the next planet by
// launching from their furthest planet a few times; a parent can also set the planet directly.
// The questions and artwork for each planet live in public/rockets/main.js, in the same order.
export const PLANETS = [
  { name: 'Moon', skill: 'Counting to 5' },
  { name: 'Mars', skill: 'Counting to 10' },
  { name: 'Venus', skill: 'More and fewer' },
  { name: 'Jupiter', skill: 'Adding to 5' },
  { name: 'Saturn', skill: 'Adding to 10' },
  { name: 'Uranus', skill: 'Taking away within 10' },
  { name: 'Neptune', skill: 'Adding to 20' },
  { name: 'Pluto', skill: 'Adding and taking away to 100' },
];
export const FLIGHTS_TO_UNLOCK = 2;
export const ROCKET_MODES = ['count', 'feed', 'compare', 'add', 'sub', 'spell'];
