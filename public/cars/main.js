// Kindness Cars: feelings and getting along, told with cars. Name how a car feels and what would help, take turns at
// the crossroads, help a friend, be a good sport, read road signs, stay safe, and know the helper vehicles.
// Built on the shared puzzle engine (shared/quest.js); L is the level ("road") of the game being played, 0 to 3.
import { carArt, paint } from '/shared/paints.js';
import { $, wait, shuffle, pick, rand } from '/shared/core.js';
import { sfx } from '/shared/audio.js';
import { startQuest, pickPuzzle, tap, alive, miss, stage } from '/shared/quest.js';

const opts = list => list.map(([id, html]) => `<button class="opt" data-pick="${id}">${html}</button>`).join('');
const COLORS = { red: 'red', blue: 'blue', green: 'jungle', yellow: 'gold', purple: 'galaxy', orange: 'fire', pink: 'glitter', white: 'ice' };
const car = (color, mood = null) => carArt(paint(COLORS[color] || 'red'), mood);
const scene = (color, mood) => `<div class="carpic">${car(color, mood)}</div>`;
// A question with one kind or right answer among some that are not: text choices, shuffled.
function choose(label, text, good, bad, why, n, stageHtml) {
  const list = shuffle([good, ...shuffle(bad).slice(0, n - 1)]);
  return pickPuzzle({ label, text, say: text, why, stage: stageHtml, controls: opts(list.map(t => [t, t])) }, good);
}

// ---------- how does the car feel? ----------
const FEELINGS = { happy: '😊 happy', sad: '😢 sad', angry: '😠 angry', scared: '😨 scared', proud: '🤩 proud', surprised: '😮 surprised' };
// [colour, what happened, the feeling, why, what would help, things that would not help]
const STORIES = [
  ['blue', 'The blue car got a flat tire.', 'sad', 'A flat tire means it cannot go. That feels sad.', 'Help it change the tire', ['Laugh at it', 'Drive away fast']],
  ['red', 'The red car made a new friend today.', 'happy', 'Making a friend feels good.', 'Play together again tomorrow', ['Ignore the new friend', 'Take its toys']],
  ['yellow', 'A huge truck honked right behind the little yellow car.', 'scared', 'A sudden loud noise can be scary.', 'Say: you are safe now', ['Honk even louder', 'Tell it to stop being a baby']],
  ['green', 'Another car pushed in front of the green car.', 'angry', 'It is not fair when someone pushes in. That can make you angry.', 'Take a deep breath, then use calm words', ['Crash into that car', 'Yell as loud as it can']],
  ['purple', 'The purple car lost the big race.', 'sad', 'It tried hard and still lost. That feels sad.', 'Say: good try, you raced well', ['Say: you are slow', 'Laugh and point']],
  ['orange', 'The orange car learned to park all by itself.', 'proud', 'It did something hard on its own. That feels proud.', 'Say: well done, you did it', ['Say: that is easy', 'Do not look']],
  ['pink', 'The pink car is lost and cannot find its garage.', 'scared', 'Being lost is scary.', 'Help it find the way home', ['Leave it there', 'Tell it to hurry up']],
  ['white', 'Nobody let the white car join the game.', 'sad', 'Being left out hurts. That feels sad.', 'Say: come and play with us', ['Keep playing without it', 'Tell it to go away']],
  ['red', 'The red car drove into its garage and everyone shouted: surprise!', 'surprised', 'It did not expect a party. That is a surprise.', 'Say thank you to its friends', ['Drive away', 'Be grumpy']],
  ['blue', 'Someone took the blue car\'s parking spot without asking.', 'angry', 'Taking something without asking is not fair. That can make you angry.', 'Say: please ask me first next time', ['Push the other car', 'Take something of theirs']],
  ['green', 'The green car won a shiny trophy.', 'proud', 'Winning after trying hard feels proud.', 'Cheer and say: hooray for you', ['Say: I wanted that trophy', 'Hide the trophy']],
  ['yellow', 'The yellow car got a wash and a new coat of wax.', 'happy', 'Being clean and shiny feels happy.', 'Say: you look great', ['Splash mud on it', 'Say nothing nice']],
];
function makeFeel(L) {
  const [color, what, mood, why, help, unhelp] = pick(L === 0 ? STORIES.filter(s => ['happy', 'sad', 'angry', 'scared'].includes(s[2])) : STORIES);
  if (L >= 2 && Math.random() < (L === 2 ? .6 : .5)) {   // he already sees the feeling: what would help?
    return choose(`helps ${mood}`, `${what} It feels ${mood}. What would be kind?`, help, unhelp, `${help}. A kind word or a helping hand makes a hard feeling smaller, and a good one bigger.`, 3, scene(color, mood));
  }
  const wrong = shuffle(Object.keys(FEELINGS).filter(f => f !== mood && !(mood === 'happy' && f === 'proud') && !(mood === 'proud' && f === 'happy'))).slice(0, L === 0 ? 1 : 2);
  const text = `${what} How does it feel?`;
  return pickPuzzle({ label: `feel ${mood}`, text, say: text, why: `It feels ${mood}. ${why}`, stage: scene(color, mood),
    controls: opts(shuffle([mood, ...wrong]).map(f => [f, FEELINGS[f]])) }, mood);
}

// ---------- who goes first? ----------
const ORDER = ['first', 'second', 'third'];
function makeTurns(L) {
  if (L >= 2 && Math.random() < .45) {   // someone who always goes first
    const [who, pic, text, why] = pick([
      ['ambulance', '🚑', 'An ambulance comes with its siren on. Who goes first?', 'The ambulance. Everyone pulls over so it can reach someone who needs help.'],
      ['kid', '🚸', 'Children are waiting at the crosswalk. Who goes first?', 'The children. Cars always stop and let people cross.'],
      ['firetruck', '🚒', 'A fire truck comes with its lights flashing. Who goes first?', 'The fire truck. Everyone lets it through so it can get to the fire.'],
    ]);
    const color = pick(['red', 'blue', 'green']);
    return pickPuzzle({ label: `turns ${who}`, text, say: text, why,
      stage: `<div class="lineup">${shuffle([`<button class="card who" data-pick="${who}" aria-label="${who}"><span class="emo">${pic}</span></button>`, `<button class="card who" data-pick="car" aria-label="The ${color} car">${car(color)}</button>`]).join('')}</div>` }, who);
  }
  const colors = shuffle(['red', 'blue', 'green', 'yellow', 'purple']).slice(0, L === 0 ? 2 : 3), first = colors[0];
  // Later roads say it the other way round, so he has to work out who was there first.
  const text = L >= 3 && colors.length === 3
    ? `The ${colors[1]} car came after the ${colors[0]} car. The ${colors[2]} car came last. Who goes first?`
    : colors.map((c, i) => `The ${c} car got to the stop sign ${ORDER[i]}.`).join(' ') + ' Who goes first?';
  return pickPuzzle({ label: `turns ${colors.length}`, text, say: text,
    why: `The ${first} car was there first, so it goes first. Waiting for your turn is fair to everyone.`,
    stage: `<div class="lineup"><span class="emo sign">🛑</span>${shuffle(colors).map(c => `<button class="card who" data-pick="${c}" aria-label="The ${c} car">${car(c)}</button>`).join('')}</div>` }, first);
}

// ---------- help a friend ----------
const HELP = [
  ['blue', 'sad', 'A car has broken down at the side of the road. What do you do?', 'Stop and ask: can I help?', ['Zoom past', 'Honk and laugh'], 'Stopping to help is kind. One day you might need help too.'],
  ['yellow', 'sad', 'A little car cannot reach the gas pump. What do you do?', 'Help it reach', ['Go first and leave', 'Say: too bad'], 'Helping someone smaller is kind.'],
  ['green', 'surprised', 'A car dropped all its boxes on the road. What do you do?', 'Help pick them up', ['Drive over the boxes', 'Keep going'], 'Many wheels make light work. Helping tidy up is kind.'],
  ['pink', 'sad', 'A new car is all alone at the car park. What do you do?', 'Say hi and ask it to play', ['Whisper about it', 'Pretend not to see it'], 'Saying hello helps a new friend feel welcome.'],
  ['purple', 'sad', 'Your friend is crying. What do you do?', 'Ask: are you okay?', ['Tell it to stop crying', 'Drive away'], 'Asking shows you care. Sometimes a friend just needs someone to listen.'],
  ['red', 'angry', 'Two cars want the same parking spot. What is fair?', 'Take turns', ['The biggest car gets it', 'Push the other car out'], 'Taking turns is fair. Everyone gets a go.'],
  ['white', 'scared', 'You bumped another car by accident. What do you do?', 'Say sorry and check it is okay', ['Say: it was your fault', 'Drive off quickly'], 'Everyone has accidents. Saying sorry and checking helps make it right.'],
  ['orange', 'happy', 'A friend shares its tools with you. What do you say?', 'Thank you!', ['Give me more', 'Nothing'], 'Saying thank you shows your friend you noticed their kindness.'],
  ['blue', 'sad', 'Your friend cannot do the tricky turn. What do you do?', 'Show it how, slowly', ['Say: that is easy', 'Laugh'], 'Showing a friend how is kind. You were learning once too.'],
  ['green', 'happy', 'There is one cookie left and two cars. What is fair?', 'Break it in half and share', ['Eat it fast', 'Hide it'], 'Sharing means everyone gets some.'],
];
function makeHelp(L) {
  const [color, mood, text, good, bad, why] = pick(HELP);
  return choose(`help ${good.toLowerCase().slice(0, 30)}`, text, good, bad, why, L === 0 ? 2 : 3, scene(color, mood));
}

// ---------- good sport races ----------
const SPORT = [
  ['You lost the race. What do you say?', 'Good race! You were fast.', ['No fair! I quit!', 'You cheated!'], 'A good sport says well done, even after losing.'],
  ['You won the race. What do you say?', 'Thanks! You raced well too.', ['Ha ha, you are slow!', 'I am the best, you are the worst'], 'A good winner is kind to the others. They tried hard too.'],
  ['Your friend won a trophy. What do you say?', 'Hooray for you!', ['I should have won', 'That trophy is ugly'], 'Being happy for a friend makes their good day even better.'],
  ['You spun out and came last. What do you do?', 'Try again next time', ['Never race again', 'Blame the road'], 'Everyone comes last sometimes. Trying again is how you get better.'],
  ['A friend wants a turn with the fast car. What do you say?', 'Sure, your turn!', ['No, it is mine', 'Maybe never'], 'Taking turns means everyone gets to have fun.'],
  ['The race is hard and you want to stop. What do you tell yourself?', 'Keep trying. I can do hard things.', ['I am no good at this', 'This is a stupid race'], 'Hard things get easier when you keep trying.'],
  ['The other team is losing badly. What do you do?', 'Cheer: you can do it!', ['Laugh at them', 'Show off'], 'Cheering for others is what good sports do.'],
  ['The judge says you went off the track. What do you do?', 'Say okay and follow the rule', ['Argue and shout', 'Do it again on purpose'], 'Rules keep the race fair and safe for everyone.'],
  ['You did not get picked for the first race. What do you do?', 'Wait for the next one and cheer', ['Sulk in the garage', 'Say the race is dumb'], 'Waiting is hard. Cheering makes the waiting more fun.'],
];
function makeSport(L) {
  const [text, good, bad, why] = pick(SPORT);
  return choose(`sport ${good.toLowerCase().slice(0, 30)}`, text, good, bad, why, L === 0 ? 2 : 3,
    `<div class="carpic race">${car(pick(['red', 'blue', 'green']))}<span class="emo">🏁</span></div>`);
}

// ---------- road signs ----------
const sign = inner => `<svg viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
const SIGNS = {
  stop: { pic: sign('<path d="M30 6 H70 L94 30 V70 L70 94 H30 L6 70 V30 Z" fill="#d62828" stroke="#fff" stroke-width="5"/><text x="50" y="59" text-anchor="middle" font-size="24" font-weight="700" fill="#fff">STOP</text>'),
    name: 'stop sign', means: 'Stop', shape: 'an octagon, with 8 sides', word: 'STOP' },
  yield: { pic: sign('<path d="M6 12 H94 L50 92 Z" fill="#fff" stroke="#d62828" stroke-width="10" stroke-linejoin="round"/><text x="50" y="42" text-anchor="middle" font-size="15" font-weight="700" fill="#d62828">YIELD</text>'),
    name: 'yield sign', means: 'Slow down and let others go first', shape: 'a triangle, with 3 sides', word: 'YIELD' },
  go: { pic: sign('<rect x="30" y="4" width="40" height="92" rx="10" fill="#2b2d42"/><circle cx="50" cy="22" r="11" fill="#555"/><circle cx="50" cy="50" r="11" fill="#555"/><circle cx="50" cy="78" r="11" fill="#2ecc71"/>'),
    name: 'green light', means: 'Go', shape: null, word: null },
  red: { pic: sign('<rect x="30" y="4" width="40" height="92" rx="10" fill="#2b2d42"/><circle cx="50" cy="22" r="11" fill="#e74c3c"/><circle cx="50" cy="50" r="11" fill="#555"/><circle cx="50" cy="78" r="11" fill="#555"/>'),
    name: 'red light', means: 'Stop and wait', shape: null, word: null },
  walk: { pic: sign('<path d="M50 4 L96 50 L50 96 L4 50 Z" fill="#ffd23f" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/><text x="50" y="64" text-anchor="middle" font-size="38">🚶</text>'),
    name: 'crossing sign', means: 'People may be crossing here', shape: 'a diamond', word: null },
  limit: { pic: sign('<rect x="18" y="6" width="64" height="88" rx="6" fill="#fff" stroke="#2b2d42" stroke-width="4"/><text x="50" y="28" text-anchor="middle" font-size="12" font-weight="700" fill="#2b2d42">SPEED</text><text x="50" y="42" text-anchor="middle" font-size="12" font-weight="700" fill="#2b2d42">LIMIT</text><text x="50" y="80" text-anchor="middle" font-size="34" font-weight="700" fill="#2b2d42">25</text>'),
    name: 'speed limit sign', means: 'Do not go faster than this', shape: 'a rectangle', word: 'SPEED LIMIT' },
  noentry: { pic: sign('<circle cx="50" cy="50" r="44" fill="#d62828" stroke="#fff" stroke-width="4"/><rect x="20" y="42" width="60" height="16" rx="3" fill="#fff"/>'),
    name: 'do not enter sign', means: 'Do not go in this way', shape: 'a circle', word: null },
  train: { pic: sign('<circle cx="50" cy="50" r="44" fill="#ffd23f" stroke="#2b2d42" stroke-width="4"/><path d="M22 22 L78 78 M78 22 L22 78" stroke="#2b2d42" stroke-width="7"/><text x="26" y="58" font-size="20" font-weight="700" fill="#2b2d42">R</text><text x="62" y="58" font-size="20" font-weight="700" fill="#2b2d42">R</text>'),
    name: 'railroad sign', means: 'Train tracks ahead', shape: 'a circle', word: null },
};
function makeSigns(L) {
  const ids = Object.keys(SIGNS), cards = (list) => `<div class="lineup">${shuffle(list).map(id => `<button class="card signcard" data-pick="${id}" aria-label="A sign">${SIGNS[id].pic}</button>`).join('')}</div>`;
  const kind = L === 0 ? 'means' : L === 1 ? pick(['means', 'what']) : L === 2 ? pick(['shape', 'what']) : pick(['word', 'shape', 'what']);
  if (kind === 'shape' || kind === 'word') {
    const pool = ids.filter(id => SIGNS[id][kind]), id = pick(pool), s = SIGNS[id];
    const wrong = shuffle(ids.filter(x => x !== id && SIGNS[x][kind] !== s[kind])).slice(0, 2);
    const text = kind === 'shape' ? `Which sign is ${s.shape}?` : `Which sign says ${s.word}?`;
    return pickPuzzle({ label: `sign ${kind} ${id}`, text, say: text.replace('STOP', 'stop').replace('YIELD', 'yield').replace('SPEED LIMIT', 'speed limit'),
      why: `The ${s.name}. It is ${s.shape}. It means: ${s.means.toLowerCase()}.`, stage: cards([id, ...wrong]) }, id);
  }
  const id = pick(L === 0 ? ['stop', 'go', 'red', 'walk'] : ids), s = SIGNS[id];
  if (kind === 'what') {   // see the sign, pick what it means
    const wrong = shuffle(ids.filter(x => x !== id && SIGNS[x].means !== s.means)).slice(0, 2).map(x => SIGNS[x].means);
    return pickPuzzle({ label: `sign what ${id}`, text: 'What does this sign mean?', say: 'What does this sign mean?', why: `It is a ${s.name}. It means: ${s.means.toLowerCase()}.`,
      stage: `<div class="lineup"><span class="card signcard big">${s.pic}</span></div>`, controls: opts(shuffle([s.means, ...wrong]).map(m => [m, m])) }, s.means);
  }
  const wrong = shuffle(ids.filter(x => x !== id && SIGNS[x].means !== s.means && !(id === 'stop' && x === 'red') && !(id === 'red' && x === 'stop'))).slice(0, L === 0 ? 1 : 2);
  const text = `Which one means: ${s.means.toLowerCase()}?`;
  return pickPuzzle({ label: `sign means ${id}`, text, say: text, why: `The ${s.name} means: ${s.means.toLowerCase()}.`, stage: cards([id, ...wrong]) }, id);
}

// ---------- safe and sound ----------
const SAFETY = [
  ['💺', 'You get in the car. What do you do first?', 'Buckle my seatbelt', ['Stand on the seat', 'Lean out of the window'], 'A seatbelt holds you safely in your seat, every single ride.'],
  ['🚸', 'You want to cross the street. What do you do?', 'Stop, look both ways and hold a hand', ['Run across fast', 'Close my eyes and go'], 'Looking both ways lets you see cars coming. Holding a hand keeps you together.'],
  ['✋', 'The crossing light shows a red hand. What do you do?', 'Wait', ['Walk anyway', 'Run'], 'The red hand means wait. The walking person means it is your turn.'],
  ['⚽', 'Your ball rolls into the street. What do you do?', 'Stop and ask a grown-up', ['Run after it', 'Send my friend to get it'], 'Never run into the street. A grown-up can get the ball safely.'],
  ['🚲', 'You are going to ride your bike. What do you put on?', 'A helmet', ['A cape', 'Nothing'], 'A helmet protects your head if you fall.'],
  ['🚶', 'Where is the safest place to cross the street?', 'At the crosswalk', ['Between parked cars', 'Anywhere I like'], 'Drivers look for people at the crosswalk.'],
  ['🚗', 'The car is moving. Where do your hands and head stay?', 'Inside the car', ['Out of the window', 'On the door handle'], 'Inside is safe. Things outside the car go by very fast.'],
  ['🚂', 'The train gates are down and the lights flash. What do you do?', 'Wait behind the gate', ['Duck under the gate', 'Race the train'], 'A train cannot stop quickly. Always wait until the gates lift.'],
  ['🅿️', 'You are walking in a car park. What do you do?', 'Hold a grown-up\'s hand', ['Run between the cars', 'Hide behind a car'], 'Drivers backing out cannot always see small people.'],
  ['🌙', 'You are walking outside when it is getting dark. What helps drivers see you?', 'Bright clothes or a light', ['Dark clothes', 'Walking in the road'], 'Bright colors and lights are easy for drivers to see.'],
];
function makeSafety(L) {
  const [pic, text, good, bad, why] = pick(SAFETY);
  return choose(`safe ${good.toLowerCase().slice(0, 30)}`, text, good, bad, why, L === 0 ? 2 : 3, `<div class="bigpic">${pic}</div>`);
}

// ---------- helper cars ----------
const HELPERS = [
  ['fire', '🚒', 'fire truck', 'There is a fire! Who comes to help?', 'Puts out fires'],
  ['ambulance', '🚑', 'ambulance', 'Someone is hurt. Who comes to help?', 'Takes hurt or sick people to the hospital'],
  ['police', '🚓', 'police car', 'Someone is lost and needs help finding home. Who can help?', 'Helps keep people safe'],
  ['bus', '🚌', 'school bus', 'It is time for school. Who takes the children?', 'Takes children to school'],
  ['tow', '🛻', 'tow truck', 'A car has broken down and cannot move. Who comes?', 'Pulls broken cars to the garage'],
  ['garbage', '🚛', 'garbage truck', 'The bins are full. Who takes the trash away?', 'Takes the trash away'],
  ['mail', '🚐', 'mail van', 'Grandma sent you a letter. Who brings it?', 'Brings letters and packages'],
];
function makeHelpers(L) {
  const [id, pic, name, text, job] = pick(L === 0 ? HELPERS.slice(0, 4) : HELPERS);
  if (L >= 2 && Math.random() < .5) {   // the other way round: what does it do?
    const wrong = shuffle(HELPERS.filter(h => h[0] !== id)).slice(0, 2).map(h => h[4]);
    return pickPuzzle({ label: `helper job ${id}`, text: `What does the ${name} do?`, say: `What does the ${name} do?`, why: `The ${name}: ${job.toLowerCase()}.`,
      stage: `<div class="bigpic">${pic}</div>`, controls: opts(shuffle([job, ...wrong]).map(j => [j, j])) }, job);
  }
  const wrong = shuffle(HELPERS.filter(h => h[0] !== id)).slice(0, L === 0 ? 1 : 2);
  return pickPuzzle({ label: `helper ${id}`, text, say: text, why: `The ${name}. It ${job[0].toLowerCase() + job.slice(1)}.${id === 'fire' || id === 'ambulance' ? ' In an emergency, grown-ups call 9 1 1.' : ''}`,
    stage: `<div class="lineup">${shuffle([[id, pic, name], ...wrong.map(h => [h[0], h[1], h[2]])]).map(([i, p, n]) => `<button class="card who" data-pick="${i}" aria-label="${n}"><span class="emo">${p}</span></button>`).join('')}</div>` }, id);
}

// ---------- car wash: do the steps in order ----------
// A friend's car is muddy and sad. Use the right tools in the right order: the order is shown in pictures at first,
// then only said, then said in a trickier way ("dry it last; before that, rinse"). Scrubbing means rubbing off every mud spot.
const TOOLS = { soap: ['🧼', 'Soap', 'put on soap'], scrub: ['🧽', 'Scrub', 'scrub off the mud'], rinse: ['🚿', 'Rinse', 'rinse it'], dry: ['🌬️', 'Dry', 'dry it'], wax: ['✨', 'Wax', 'wax it'] };
const MUD_AT = [[22, 62], [70, 58], [44, 74], [84, 72], [14, 76], [56, 40]];   // where mud can be, in % of the picture
const cap = t => t[0].toUpperCase() + t.slice(1);
function makeWash(L) {
  const color = pick(['red', 'blue', 'green', 'yellow', 'purple', 'orange']);
  let steps, text, shown = L <= 1, offered;
  if (L === 0) { steps = ['scrub', 'rinse']; offered = steps; text = 'This car is muddy. Scrub off the mud, then rinse.'; }
  else if (L === 1) { steps = ['soap', 'scrub', 'rinse', 'dry']; offered = steps; text = 'Wash the car. Do the steps in order.'; }
  else {
    const order = ['soap', 'scrub', 'rinse', 'dry', 'wax'], n = L === 2 ? 3 : 4;
    steps = shuffle(order).slice(0, n).sort((a, b) => order.indexOf(a) - order.indexOf(b)); offered = order;
    const say = steps.map(t => TOOLS[t][2]), skipped = order.find(t => !steps.includes(t));
    text = L === 2 ? `${cap(say[0])}, then ${say[1]}, then ${say[2]}.`
      : pick([`${cap(say[3])} last. Before that, ${say[2]}. But start like this: ${say[0]}, then ${say[1]}.`,
              `Do not ${TOOLS[skipped][2]} today. ${cap(say[0])}, ${say[1]}, ${say[2]}, and then ${say[3]}.`,
              `After you ${say[0]}, ${say[1]}. Then ${say[2]}, and ${say[3]} at the end.`]);
  }
  const muddy = steps.includes('scrub'), spots = muddy ? shuffle(MUD_AT).slice(0, L === 0 ? 3 : L === 1 ? 4 : 5) : [];
  const solution = steps.flatMap(t => t === 'scrub' ? ['[data-tool="scrub"]', ...spots.map((_, i) => `[data-mud="${i}"]`)] : [`[data-tool="${t}"]`]);
  const q = { label: `wash ${steps.join(' ')}`, text, say: text, solution,
    why: `${steps.map(t => TOOLS[t][1]).join(', then ')}. Helping a friend get clean is kind. Look how proud the car is!`,
    stage: `<div class="wash" id="wash">${shown ? `<ol class="wash-steps">${steps.map((t, i) => `<li data-row="${i}">${TOOLS[t][0]}</li>`).join('<li class="then">→</li>')}</ol>` : ''}
      <div class="wash-bay${muddy ? '' : ' dusty'}" id="washBay"><div id="washCar">${car(color, 'sad')}</div>
        ${spots.map(([x, y], i) => `<button class="mud" data-mud="${i}" style="left:${x}%;top:${y}%" aria-label="Mud spot" disabled></button>`).join('')}<div class="fx" id="washFx"></div></div></div>`,
    controls: shuffle(offered).map(t => `<button class="tool" data-tool="${t}" aria-label="${TOOLS[t][1]}"><span>${TOOLS[t][0]}</span><small>${TOOLS[t][1]}</small></button>`).join(''),
    async run(my) {
      const fx = kind => { const box = $('washFx'); if (!box) return; box.className = 'fx ' + kind;
        box.innerHTML = kind === 'dry' || kind === 'none' ? '' : Array.from({ length: kind === 'wax' ? 6 : 14 }, () => `<i style="left:${rand(4, 92)}%;top:${rand(8, 82)}%;animation-delay:${rand(0, 400)}ms">${{ soap: '🫧', rinse: '💧', wax: '✨', scrub: '' }[kind]}</i>`).join(''); };
      let next = 0, wrong = 0;
      while (next < steps.length) {
        const el = await tap('[data-tool]:not(.done)');
        if (!alive(my) || !el) return null;
        const tool = el.dataset.tool;
        if (tool !== steps[next]) { await miss(q, ++wrong, el); if (wrong >= 3) document.querySelector(`[data-tool="${steps[next]}"]`)?.classList.add('right'); continue; }
        el.classList.add('done'); el.classList.remove('right'); sfx.tick(next * 3); stage.querySelector(`[data-row="${next}"]`)?.classList.add('ticked');
        if (tool === 'scrub') {   // rub off every spot of mud
          const mud = [...stage.querySelectorAll('.mud')]; mud.forEach(m => { m.disabled = false; }); $('washBay')?.classList.add('scrubbing');
          for (let left = mud.length; left > 0; left--) {
            const spot = await tap('.mud:not(.gone)');
            if (!alive(my) || !spot) return null;
            spot.classList.add('gone'); sfx.tick(left);
          }
          $('washBay')?.classList.remove('scrubbing');
        } else fx(tool);
        if (tool === 'rinse' || tool === 'dry') $('washBay')?.classList.remove('dusty');
        next++;
      }
      const c = $('washCar'); if (c) c.innerHTML = car(color, 'proud'); $('washBay')?.classList.add('clean'); $('washBay')?.classList.remove('dusty');
      await wait(700);
      return wrong;
    } };
  return q;
}

startQuest({
  hearOptions: true,
  id: 'cars', title: 'Kindness Cars',
  games: {
    feel: { name: 'How does the car feel?', make: makeFeel },
    turns: { name: 'Who goes first?', make: makeTurns },
    help: { name: 'Help a friend', make: makeHelp },
    sport: { name: 'Good sport races', make: makeSport },
    signs: { name: 'Road signs', make: makeSigns },
    safety: { name: 'Safe and sound', make: makeSafety },
    helpers: { name: 'Helper cars', make: makeHelpers },
    wash: { name: 'Car wash', make: makeWash },
  },
  levels: ['Driveway', 'Neighborhood', 'Town', 'Highway'], levelIcon: '🛣️',
  steps: 5, route: ['🚗', '🏁'],
  cheers: ['That was kind!', 'Yes! Good thinking.', 'Beep beep! Well done.', 'What a good friend!'],
  arrival: { art: '🏁🏆', text: 'You finished the drive! Kindness wins!', confetti: ['🚗', '⭐', '💛', '🏁', '🏆'], unlocked: 'New road' },
  homeArt: () => '🚗',
  // His own car, in sixteen looks earned by solving puzzles (names in step with lib/paints.js).
  styles: { field: 'car', noun: 'car', pick: 'Tap to drive', art: carArt,
    names: ['Red Racer', 'Blue Zoomer', 'Rainbow Car', 'Glitter Car', 'Galaxy Car', 'Christmas Car', 'Candy Car', 'Golden Racer', 'Jungle Car', 'Tiger Car', 'Ocean Car', 'Dino Car', 'Fire Racer', 'Ice Car', 'Unicorn Car', 'Robot Car'] },
  tally: n => `🏁 ${n} drive${n === 1 ? '' : 's'}`,
  offline: 'The car cannot reach the garage. Check the internet, then reload.',
  bonus: { kinds: ['count', 'add', 'more', 'first', 'letters', 'match', 'rhyme'],
    theme: [['car', '🚗'], ['bus', '🚌'], ['cone', '🚧'], ['wheel', '🛞'], ['flag', '🏁'], ['key', '🔑']] },
});
