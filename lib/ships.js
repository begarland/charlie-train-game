// Puzzle Ships: reading-comprehension and logic games at sea. Difficulty is a "sea": every game gets
// harder from one sea to the next. A kid opens the next sea by finishing a few voyages (five right
// answers each) in their furthest sea; a parent can also set the sea directly.
// The puzzles themselves live in public/ships/main.js.
export const SEAS = [
  { name: 'Harbor', skill: 'Short orders, one clue at a time' },
  { name: 'Bay', skill: 'Longer sentences, two details' },
  { name: 'Open sea', skill: 'Three details, bigger puzzles' },
  { name: 'Deep ocean', skill: 'Tricky sentences with "not" and "between"' },
];
export const SHIP_GAMES = {
  orders: "Captain's orders", which: 'Which ship?', bottle: 'Message in a bottle',
  cargo: 'Do not sink!', course: 'Plot the course', flags: 'Signal flags', who: 'Who goes where?', turn: 'Turn the wheel', search: 'Word search',
};
export const VOYAGES_TO_UNLOCK = 2;
