// A rough school-grade guide (US grades) for math and reading, worked out from the hardest level a kid has done
// well here: at least NEED answers right first try at that level. It is a talking point for parents, not a test.
import { q } from './db.js';
import { PLANETS, SHOP_LEVELS } from './rockets.js';
import { SEAS } from './ships.js';

export const NEED = 8;
export const GRADE_NAMES = { '-1': 'Pre-K', 0: 'Kindergarten', 1: '1st grade', 2: '2nd grade', 3: '3rd grade' };
const PLANET_GRADE = [-1, -1, 0, 0, 0, 1, 1, 1, 2];          // Moon … Pluto
const SHOP_GRADE = [0, 1, 1, 2, 2, 2, 2, 2, 3];              // Penny shop … Dollar change shop
const SEA_GRADE = [0, 1, 1, 2];                              // Harbor … Deep ocean
const FIRST = `wrong_taps = 0 and (game <> 'train' or not hinted)`;

// What each kid has got right first try, grouped finely enough to judge a level. Pass kid ids, or none for everyone.
export async function evidence(kidIds = null) {
  return q(`select kid_id, game, train_key, mode, letter, length(replace(to_word, ' ', '')) as len, (to_word like '% %') as sentence,
              split_part(from_word, ' ', 1) as kind, count(*) filter (where ${FIRST})::int as right
            from swaps ${kidIds ? 'where kid_id = any($1)' : ''} group by 1, 2, 3, 4, 5, 6, 7, 8`, kidIds ? [kidIds] : []);
}
// rows: one kid's evidence. Returns { math, reading }, each { grade, name, because } or null when there is too little to go on.
export function gradesFrom(rows) {
  const total = keep => rows.filter(keep).reduce((n, r) => n + r.right, 0);
  const best = list => list.filter(Boolean).sort((a, b) => b.grade - a.grade)[0] || null;
  const item = (grade, because) => ({ grade, name: GRADE_NAMES[grade], because });
  const math = [];
  PLANETS.forEach((p, i) => { if (total(r => r.game === 'rockets' && r.train_key === 'planet:' + i) >= NEED) math.push(item(PLANET_GRADE[i], `${p.skill.toLowerCase()} (${p.name})`)); });
  SHOP_LEVELS.forEach((s, i) => { if (total(r => r.game === 'rockets' && r.train_key === 'game:shop' && r.letter === String(i)) >= NEED) math.push(item(SHOP_GRADE[i], `${s.skill.toLowerCase()} (Space shop)`)); });
  if (total(r => r.train_key === 'game:stacks' && (r.kind === 'load' || (r.kind === 'share' && false))) >= NEED) math.push(item(2, 'making equal stacks by hand (Fuel stacks)'));
  if (total(r => r.train_key === 'game:stacks' && r.kind === 'stacks') >= NEED) math.push(item(3, 'multiplying with equal stacks (Fuel stacks)'));
  if (total(r => r.train_key === 'game:stacks' && r.kind === 'share') >= NEED) math.push(item(3, 'sharing into equal stacks, the start of dividing (Fuel stacks)'));
  const words = len => total(r => r.game === 'train' && ['swap', 'build', 'missing', 'depot'].includes(r.mode) && !r.sentence && r.len === len);
  const reading = [
    words(3) >= NEED && item(0, 'three-letter words (Word Trains)'),
    words(4) >= NEED && item(1, 'four-letter words (Word Trains)'),
    (words(5) + words(6)) >= NEED && item(1, 'five-letter words (Word Trains)'),
    total(r => r.game === 'train' && r.sentence) >= NEED && item(1, 'reading short sentences (Word Trains)'),
    ...SEAS.map((s, i) => total(r => r.game === 'ships' && r.mode !== 'bonus' && r.mode !== 'turn' && r.letter === String(i)) >= NEED && item(SEA_GRADE[i], `${s.skill.toLowerCase()} (Puzzle Ships, ${s.name})`)),
  ];
  return { math: best(math), reading: best(reading) };
}
// Age in whole years on a day, and the grade most kids of that age are in (US): 5 is Kindergarten.
export function ageOn(kid, today = new Date()) {
  if (!kid.birth_year || !kid.birth_month || !kid.birth_day) return null;
  const had = today.getUTCMonth() + 1 > kid.birth_month || (today.getUTCMonth() + 1 === kid.birth_month && today.getUTCDate() >= kid.birth_day);
  const age = today.getUTCFullYear() - kid.birth_year - (had ? 0 : 1);
  return age >= 0 && age < 19 ? age : null;
}
export const usualGrade = age => age == null ? null : Math.max(-1, Math.min(12, age - 5));
// Days until the next birthday (0 = today), by the given calendar day "YYYY-MM-DD".
export function daysToBirthday(kid, day) {
  if (!kid.birth_month || !kid.birth_day) return null;
  const now = new Date(day + 'T00:00:00Z'); let next = new Date(Date.UTC(now.getUTCFullYear(), kid.birth_month - 1, kid.birth_day));
  if (next < now) next = new Date(Date.UTC(now.getUTCFullYear() + 1, kid.birth_month - 1, kid.birth_day));
  return Math.round((next - now) / 864e5);
}
