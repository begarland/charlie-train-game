import { bad } from './http.js';

// Starter trains every family gets. Each stop changes exactly one letter.
export const BUILTIN_TRAINS = [
  [['CAT','🐱'],['HAT','🎩'],['BAT','🦇'],['BAG','🎒'],['BUG','🐛'],['BUS','🚌']],
  [['PIG','🐷'],['PIN','📌'],['PAN','🍳'],['VAN','🚐'],['CAN','🥫'],['CAP','🧢'],['CUP','🥤']],
  [['DOG','🐕'],['LOG','🪵'],['HOG','🐗'],['HUG','🤗'],['MUG','☕'],['JUG','🏺']],
  [['SUN','☀️'],['FUN','🎉'],['FIN','🦈'],['PIN','📌'],['PEN','🖊️'],['HEN','🐔'],['TEN','🔟']],
  [['BOX','📦'],['FOX','🦊'],['FIX','🔧'],['SIX','6️⃣'],['MIX','🥣']],
  [['JET','✈️'],['NET','🥅'],['NUT','🥜'],['HUT','🛖'],['CUT','✂️'],['CAT','🐱']],
].map(words => ({ key: 'b:' + words.map(w => w[0]).join('-').toLowerCase(), words }));

// Checks a parent-made train and returns it as [[WORD, emoji], ...].
export function validateTrain(input) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 10) throw bad('A train needs 2 to 10 words');
  const words = input.map(item => {
    const word = String(item?.word ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2,6}$/.test(word)) throw bad(`"${word || '?'}" must be 2–6 letters, A to Z only`);
    const emoji = [...String(item?.emoji ?? '').trim()].slice(0, 8).join('') || '🚂';
    return [word, emoji];
  });
  for (let i = 1; i < words.length; i++) {
    const [a, b] = [words[i - 1][0], words[i][0]];
    if (a.length !== b.length) throw bad(`${a} and ${b} need the same number of letters`);
    const changes = [...a].filter((ch, j) => ch !== b[j]).length;
    if (changes !== 1) throw bad(`${a} → ${b} must change exactly one letter`);
  }
  return words;
}
