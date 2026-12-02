import { bad } from './http.js';
import { q } from './db.js';

// A train is a list of stops. In a "word" train every car carries a letter (SH, CH and TH ride
// together in one car). In a "sentence" train every car carries a whole word.
export const carsOf = (text, kind) => kind === 'sentence' ? text.split(' ') : text.match(/SH|CH|TH|[A-Z]/g) || [];

const W = (...words) => ({ kind: 'word', words });
const S = (...words) => ({ kind: 'sentence', words });

// Starter trains every family gets, easiest first. Each stop changes exactly one car.
export const BUILTIN_TRAINS = [
  W(['CAT','🐱'],['HAT','🎩'],['BAT','🦇'],['BAG','🎒'],['BUG','🐛'],['BUS','🚌']),
  W(['PIG','🐷'],['PIN','📌'],['PAN','🍳'],['VAN','🚐'],['CAN','🥫'],['CAP','🧢'],['CUP','🥤']),
  W(['DOG','🐕'],['LOG','🪵'],['HOG','🐗'],['HUG','🤗'],['MUG','☕'],['JUG','🏺']),
  W(['SUN','☀️'],['FUN','🎉'],['FIN','🦈'],['PIN','📌'],['PEN','🖊️'],['HEN','🐔'],['TEN','🔟']),
  W(['BOX','📦'],['FOX','🦊'],['FIX','🔧'],['SIX','6️⃣'],['MIX','🥣']),
  W(['JET','✈️'],['NET','🥅'],['NUT','🥜'],['HUT','🛖'],['CUT','✂️'],['CAT','🐱']),
  W(['CAKE','🎂'],['LAKE','🏞️'],['LIKE','👍'],['BIKE','🚲'],['HIKE','🥾']),
  W(['BOAT','⛵'],['COAT','🧥'],['GOAT','🐐'],['GOAL','🥅']),
  W(['BALL','⚽'],['BELL','🔔'],['BILL','💵'],['HILL','⛰️']),
  W(['SHIP','🚢'],['CHIP','🍟'],['CHOP','🪓'],['SHOP','🛒']),
  W(['TRAIN','🚂'],['BRAIN','🧠'],['DRAIN','🚰'],['GRAIN','🌾']),
  W(['HOUSE','🏠'],['MOUSE','🐭'],['MOOSE','🫎'],['GOOSE','🪿']),
  W(['LIGHT','💡'],['NIGHT','🌙'],['RIGHT','➡️'],['SIGHT','👀'],['FIGHT','🥊']),
  W(['BLACK','⚫'],['BLOCK','🧱'],['CLOCK','🕐'],['CLICK','🖱️']),
  S(['THE CAT SAT','🐱'],['THE DOG SAT','🐕'],['THE DOG RAN','🏃'],['THE PIG RAN','🐷'],['THE PIG HID','🙈']),
  S(['I SEE A BUS','🚌'],['I SEE A VAN','🚐'],['I SEE A JET','✈️'],['WE SEE A JET','👀']),
].map(t => ({ key: 'b:' + t.words.map(w => w[0]).join('-').toLowerCase().replace(/ /g, '_'), ...t }));

// Checks a parent-made train and returns it as [[TEXT, emoji], ...].
export function validateTrain(kind, input) {
  if (kind !== 'word' && kind !== 'sentence') throw bad('A train is made of words or sentences');
  if (!Array.isArray(input) || input.length < 2 || input.length > 20) throw bad(`A train needs 2 to 20 ${kind}s`);
  const words = input.map(item => {
    const text = String(item?.word ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (kind === 'word' && !/^[A-Z]{2,6}$/.test(text)) throw bad(`"${text || '?'}" must be 2–6 letters, A to Z only`);
    if (kind === 'sentence' && !/^[A-Z]{1,6}( [A-Z]{1,6}){1,4}$/.test(text))
      throw bad(`"${text || '?'}" must be 2–5 short words, letters only`);
    const emoji = [...String(item?.emoji ?? '').trim()].slice(0, 8).join('') || '🚂';
    return [text, emoji];
  });
  for (let i = 1; i < words.length; i++) {
    const [a, b] = [carsOf(words[i - 1][0], kind), carsOf(words[i][0], kind)];
    const changes = a.length === b.length ? a.filter((car, j) => car !== b[j]).length : -1;
    if (changes !== 1) throw bad(`${words[i - 1][0]} → ${words[i][0]} must change exactly one ${kind === 'word' ? 'letter' : 'word'}`);
  }
  return words;
}

// The trains a family's kids play, in order.
export async function familyTrains(familyId) {
  const [family] = await q('select use_builtin from families where id = $1', [familyId]);
  const custom = (await q('select id, kind, words from trains where family_id = $1 order by created_at', [familyId]))
    .map(t => ({ key: 'c:' + t.id, kind: t.kind, words: t.words }));
  return [...(family?.use_builtin || !custom.length ? BUILTIN_TRAINS : []), ...custom];
}
