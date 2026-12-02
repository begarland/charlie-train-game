// Bonus rounds for Math Rockets, Puzzle Ships and Physics Trucks: every few questions the player rolls a dice
// and gets one quick question of a DIFFERENT kind from the game they are in (words in a math game, sums in a
// reading game), so skills get mixed. Each world passes its own pictures and words, and which kinds it wants.
import { wait, shuffle, pick, rand, wiggle, sentence } from './core.js';
import { sfx, say } from './audio.js';

// How many turns between bonus rounds: the parent's choice, 2 to 5 (older saved copies may still say 'some' or 'lots').
export const turnsBetween = setting => ({ some: 3, lots: 2 }[setting] || (Number(setting) >= 2 ? Math.min(5, Number(setting)) : 0));     // the parent's "Bonus rounds" setting: every 3rd or every 2nd question
const RHYMES = [['star', 'car', 'jar', 'far'], ['moon', 'spoon', 'soon'], ['ship', 'chip', 'zip', 'dip'], ['boat', 'coat', 'goat'],
  ['truck', 'duck', 'luck'], ['crane', 'train', 'rain'], ['sail', 'mail', 'tail', 'nail'], ['bell', 'shell', 'well'], ['rock', 'sock', 'clock']];
const countUp = n => Array.from({ length: n }, (_, i) => i + 1).join(', ');
const things = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;
const numbers = (answer, max = 99) => [answer, ...shuffle([answer - 2, answer - 1, answer + 1, answer + 2].filter(n => n >= 0 && n <= max)).slice(0, 2)].sort((a, b) => a - b).map(String);
const row = (pic, n) => `<span class="bonus-pics">${pic.repeat(n)}</span>`;

// Each kind builds { label, ask, say, stage, choices, answer, why }.
const KINDS = {
  // ----- sums and counting (for the reading and physics worlds) -----
  count({ theme, level }) {
    const [name, pic] = pick(theme), n = rand(1, level === 0 ? 5 : 10);
    return { label: `count ${n}`, ask: 'How many?', say: `How many ${name}s can you count?`, stage: row(pic, n),
      choices: numbers(n), answer: String(n), why: `${countUp(n)}. There ${n === 1 ? 'is' : 'are'} ${things(n, name)}.` };
  },
  add({ theme, level }) {
    const [, pic] = pick(theme), top = [5, 10, 10, 20][level], a = rand(1, top - 1), b = rand(1, Math.min(top - a, 10));
    return { label: `${a}+${b}`, ask: `${a} + ${b}`, say: `${a} and ${b} more. How many in all?`, stage: a + b <= 12 ? `${row(pic, a)}<b class="bonus-op">+</b>${row(pic, b)}` : '',
      choices: numbers(a + b), answer: String(a + b), why: `${a} and ${b} make ${a + b}.` };
  },
  takeaway({ theme, level }) {
    const [, pic] = pick(theme), a = rand(2, [5, 10, 10, 20][level]), b = rand(1, a - 1);
    return { label: `${a}-${b}`, ask: `${a} − ${b}`, say: `${a} take away ${b}. How many are left?`, stage: a <= 12 ? row(pic, a) : '',
      choices: numbers(a - b), answer: String(a - b), why: `${a} take away ${b} leaves ${a - b}.` };
  },
  next({ level }) {
    const step = pick([[1], [1, 2], [2, 5, 10], [2, 5, 10]][level]), start = rand(0, 4) * step;
    const seq = [0, 1, 2, 3].map(i => start + i * step);
    return { label: `${start} by ${step}`, ask: `${seq.slice(0, 3).join(', ')}, ?`, say: `What comes next? ${seq.slice(0, 3).join(', ')}.`, stage: '',
      choices: numbers(seq[3]), answer: String(seq[3]), why: `It goes up by ${step} each time. After ${seq[2]} comes ${seq[3]}.` };
  },
  more({ level }) {
    const top = [5, 10, 20, 99][level], a = rand(0, top); let b = rand(0, top); while (b === a) b = rand(0, top);
    return { label: `${a} or ${b}`, ask: 'Which is more?', say: `Which is more: ${a}, or ${b}?`, stage: '',
      choices: [String(a), String(b)], answer: String(Math.max(a, b)), why: `${Math.max(a, b)} is more than ${Math.min(a, b)}.` };
  },
  // ----- letters and words (for the math and physics worlds) -----
  first({ theme, show }) {
    const [name, pic] = pick(theme), letter = name[0].toUpperCase();
    const others = shuffle([...'BCDFGHLMNPRST'].filter(l => l !== letter)).slice(0, 2);
    return { label: `first ${name}`, ask: 'What letter does it start with?', say: `What letter does ${name} start with?`, stage: row(pic, 1),
      choices: shuffle([letter, ...others]).map(show), answer: show(letter), why: `${name} starts with ${letter.toLowerCase()}.` };
  },
  match({ theme, show }) {
    const [[name, pic], ...rest] = shuffle(theme);
    return { label: `read ${name}`, ask: 'Which word is it?', say: `Which word says ${name}?`, stage: row(pic, 1),
      choices: shuffle([name, rest[0][0], rest[1][0]]).map(w => show(w.toUpperCase())), answer: show(name.toUpperCase()),
      why: `That word says ${name}. ${[...name].join(', ')}.` };
  },
  letters({ theme, show }) {
    const [name, pic] = pick(theme);
    return { label: `letters ${name}`, ask: `How many letters in ${show(name.toUpperCase())}?`, say: `How many letters are in ${name}?`, stage: row(pic, 1),
      choices: numbers(name.length), answer: String(name.length), why: `${name} has ${things(name.length, 'letter')}: ${[...name].join(', ')}.` };
  },
  rhyme({ show }) {
    const [set, ...rest] = shuffle(RHYMES), [word, twin] = shuffle(set);
    return { label: `rhyme ${word}`, ask: `Which word rhymes with ${show(word.toUpperCase())}?`, say: `Which word rhymes with ${word}?`, stage: '',
      choices: shuffle([twin, rest[0][0], rest[1][0]]).map(w => show(w.toUpperCase())), answer: show(twin.toUpperCase()),
      why: `${word} and ${twin} sound the same at the end.` };
  },
};

let waiting = null, since = 0, expecting = null;
// Call when play stops (the Home button) so a bonus round that is waiting for a tap lets go.
export function cancelBonus() { if (waiting) waiting(null); }
function nextTap(box, selector) {
  return new Promise(resolve => {
    const done = v => { waiting = null; box.removeEventListener('click', onClick); resolve(v); };
    const onClick = e => { const el = e.target.closest(selector); if (el) done(el); };
    waiting = done;
    box.addEventListener('click', onClick);
  });
}

// Plays a bonus round when one is due. setting is the parent's choice ('off', or '2' to '5' turns).
// Resolves with { label, answer, wrong, why } after a right answer, or null if none was due or play stopped.
export async function maybeBonus({ setting, kinds, theme, level = 0, lower = false, stage, controls, setText, alive }) {
  const every = turnsBetween(setting);
  if (!every || ++since < every) return null;
  since = 0;
  const show = text => lower ? text.toLowerCase() : text;
  // He rolls the dice himself to start the round.
  stage.innerHTML = '';
  controls.innerHTML = '<button class="bonus-dice" data-bonus="dice" aria-label="Roll the dice">🎲</button>';
  controls.hidden = false;
  setText('⭐ Bonus round! Roll the dice.');
  say('Bonus round! Roll the dice.');
  expecting = 'dice';
  const die = await nextTap(controls, '[data-bonus]');
  if (!die || !alive()) return null;
  die.classList.add('rolling'); sfx.tick(4); sfx.tick(10);
  await wait(700);
  if (!alive()) return null;
  const q = KINDS[pick(kinds)]({ theme, level: Math.max(0, Math.min(3, level)), show });
  stage.innerHTML = q.stage ? `<div class="bonus-stage">${q.stage}</div>` : '';
  controls.innerHTML = q.choices.map(c => `<button class="bonus-choice" data-bonus="${c}">${c}</button>`).join('');
  setText(sentence(q.ask));
  say(q.say);
  let wrong = 0;
  expecting = q.answer;
  for (;;) {
    const el = await nextTap(controls, '[data-bonus]');
    if (!el || !alive()) return null;
    if (el.dataset.bonus === q.answer) break;
    wrong++; sfx.boop(); wiggle(el);
    if (wrong >= 2) controls.querySelector(`[data-bonus="${q.answer}"]`)?.classList.add('right');
  }
  controls.innerHTML = '';
  sfx.win();
  return { label: q.label, answer: q.answer, wrong, why: q.why && sentence(q.why) };
}

// For the automated checks: what the bonus round on screen is waiting for ('dice', the right answer, or null).
export const bonusWaiting = () => waiting ? expecting : null;
