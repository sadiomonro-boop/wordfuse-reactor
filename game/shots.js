// Wordfuse Reactor — deterministic demo states for screenshots.
// These stage a round through the game's own rules (no fake state),
// so the screenshots show a real game in progress and a real end of
// round. Only used when the page opens with ?shot=play or ?shot=end.
import { WORDS } from './words.js';

// The longest formable word that obeys the chain rule (or any word
// for the opener). Scans the list in length order, longest first.
function findChainWord(api) {
  const need = api.state().lastLetter;
  const candidates = [...WORDS]
    .filter((w) => w.length >= 4 && (!need || w[0].toUpperCase() === need))
    .sort((a, b) => b.length - a.length);
  for (const word of candidates) {
    const ids = api.pick(word.toUpperCase());
    if (ids) return ids;
  }
  return null;
}

export function stagePlay(api) {
  // Play three real words through the game's own rules, then leave a
  // fourth word half-selected, so the shot shows feedback, a chain,
  // and a live selection.
  api.start();
  api.stopTimer();
  api.setTime(47);
  for (let n = 0; n < 3; n++) {
    const ids = findChainWord(api);
    if (!ids) break;
    api.fire(ids, true);
  }
  // Half-select a follow-up word starting with the chain letter.
  const follow = findChainWord(api);
  if (follow) api.selection().ids = follow.slice(0, 3);
  api.render();
  api.feedback(`+${api.state().score} so far — chain ${api.state().chain}. Keep going!`, 'good');
}

export function stageEnd(api) {
  stagePlay(api);
  // Let the play state settle for half a second, then end the round
  // through the game's own endRound, so the shot shows a real end
  // screen with real stats.
  api.delay(() => {
    api.setTime(0);
    api.end();
  }, 500);
}
