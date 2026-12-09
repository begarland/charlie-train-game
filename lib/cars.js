// Kindness Cars: feelings, taking turns, helping, being a good sport, road signs, safety and community helpers.
// Difficulty is a "road"; each game has its own, opened by finishing drives. The puzzles live in public/cars/main.js.
export const ROADS = [
  { name: 'Driveway', skill: 'Naming a feeling, the kind choice out of two' },
  { name: 'Neighborhood', skill: 'Why they feel that way, three choices' },
  { name: 'Town', skill: 'What would help, who goes first with three cars' },
  { name: 'Highway', skill: 'Trickier feelings, signs by shape and by word' },
];
export const CAR_GAMES = {
  feel: 'How does the car feel?', turns: 'Who goes first?', help: 'Help a friend', sport: 'Good sport races',
  signs: 'Road signs', safety: 'Safe and sound', helpers: 'Helper cars', wash: 'Car wash',
};
export const DRIVES_TO_UNLOCK = 2;
