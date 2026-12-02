// After a level is finished (a train, a blast-off, a voyage, a job): play again, or go back to all the games?
import { withQuery } from './session.js';
import { audio, say } from './audio.js';

// Shows the two big buttons over the game. Resolves when "Play again" is tapped;
// "All games" leaves for the "which game?" screen.
export function askAgain(into, question = 'Play again, or pick another game?') {
  return new Promise(resolve => {
    const sheet = document.createElement('div');
    sheet.className = 'again';
    sheet.innerHTML = `<div class="again-card"><p>🎉 Well done!</p>
      <button data-again="again">▶ Play again</button><button data-again="games">🎮 All games</button></div>`;
    sheet.addEventListener('click', e => {
      const choice = e.target.closest('[data-again]')?.dataset.again;
      if (!choice) return;
      audio();
      if (choice === 'games') { location.href = withQuery('/'); return; }
      sheet.remove();
      resolve('again');
    });
    into.append(sheet);
    say(question);
  });
}
// Removes the prompt if play is stopped another way.
export const dropAgain = () => document.querySelectorAll('.again').forEach(el => el.remove());
