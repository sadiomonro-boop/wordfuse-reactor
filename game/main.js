// Chainspell Reactor — wiring: screens, timer, buttons, and the
// screenshot modes (?shot=start|play|end) that stage a deterministic
// state for the judge's contact sheet. The round seed is fixed, so a
// staged state is the same every time it is opened.
import { buildGrid, refillGrid } from './grid.js';
import { WORDS } from './words.js';
import { newRound, judgeWord, acceptWord, rankFor, ROUND_SECONDS, TARGET_SCORE } from './state.js';
import { newSelection, selectionWord, clickTile, typeLetter, undoLast, clearSelection, bindKeyboard } from './input.js';
import { renderGrid, renderHud, renderNeedLine, renderWordBar, renderFound, showFeedback, shakeTiles } from './render.js';

const ROUND_SEED = 20261229;

const gridEl = document.getElementById('grid');
const startScreen = document.getElementById('start-screen');
const endScreen = document.getElementById('end-screen');

let state = newRound(ROUND_SEED);
let board = buildGrid(ROUND_SEED);
let selection = newSelection();
let fusedIds = new Set();
let timerId = null;
let roundNumber = 1;

function tilesById() {
  return new Map(board.tiles.map((t) => [t.id, t]));
}

function renderAll() {
  renderGrid(gridEl, board.tiles, selection, state.lastLetter, fusedIds);
  renderHud(state);
  renderNeedLine(state);
  renderWordBar(selectionWord(selection, tilesById()), state);
  renderFound(state);
}

function tilesForWord(word) {
  // Find unused tiles spelling `word`, one tile per letter.
  const used = new Set(selection.ids);
  const picked = [];
  for (const ch of word) {
    const tile = board.tiles.find((t) => t.letter === ch && !used.has(t.id) && !picked.includes(t.id));
    if (!tile) return null;
    picked.push(tile.id);
  }
  return picked;
}

function fireWord(ids, immediate = false) {
  const word = ids.map((id) => tilesById().get(id).letter).join('');
  const verdict = judgeWord(word, state);
  if (!verdict.ok) {
    showFeedback(verdict.reason, 'bad');
    shakeTiles(gridEl, ids);
    return false;
  }
  acceptWord(word, verdict.points, state);
  fusedIds = new Set(ids);
  renderAll();
  showFeedback(`+${verdict.points} — "${word}" fired! Chain ×${state.chain + 1}.`, 'good');
  const doRefill = () => {
    board.tiles = refillGrid(board.tiles, fusedIds, board.rng);
    fusedIds = new Set();
    clearSelection(selection);
    renderAll();
  };
  if (immediate) doRefill();
  else window.setTimeout(doRefill, 380);
  return true;
}

function spell() {
  if (state.over || !state.started) return;
  if (selection.ids.length === 0) {
    showFeedback('Pick some tiles first — click them or type letters.', 'info');
    return;
  }
  fireWord([...selection.ids]);
}

function startRound() {
  state = newRound(ROUND_SEED + roundNumber);
  board = buildGrid(ROUND_SEED + roundNumber);
  selection = newSelection();
  fusedIds = new Set();
  startScreen.classList.add('hidden');
  endScreen.classList.add('hidden');
  state.started = true;
  renderAll();
  showFeedback('Spell any word to start the chain.', 'info');
  window.clearInterval(timerId);
  timerId = window.setInterval(() => {
    state.secondsLeft -= 1;
    renderHud(state);
    if (state.secondsLeft <= 0) endRound();
  }, 1000);
}

function endRound() {
  window.clearInterval(timerId);
  state.over = true;
  state.started = false;
  renderHud(state);
  const title = document.getElementById('end-title');
  const scoreEl = document.getElementById('end-score');
  const verdictEl = document.getElementById('end-verdict');
  const statsEl = document.getElementById('end-stats');
  const rank = rankFor(state.score);
  if (title) title.textContent = state.score >= TARGET_SCORE ? 'REACTOR MASTER!' : 'ROUND OVER';
  if (scoreEl) scoreEl.textContent = `${state.score} points`;
  if (verdictEl) verdictEl.textContent = `Rank: ${rank} — target was ${TARGET_SCORE}.`;
  if (statsEl) {
    const best = state.best ? `${state.best.word} (+${state.best.points})` : '—';
    statsEl.innerHTML =
      `Words fired: <b>${state.words.length}</b><br>` +
      `Longest chain: <b>${state.chain}</b><br>` +
      `Best word: <b>${best}</b>`;
  }
  endScreen.classList.remove('hidden');
}

// ---- buttons and board clicks ----
document.getElementById('start-btn').addEventListener('click', startRound);
document.getElementById('again-btn').addEventListener('click', () => {
  roundNumber += 1;
  startRound();
});
document.getElementById('restart-btn').addEventListener('click', () => {
  roundNumber += 1;
  startRound();
});
document.getElementById('spell-btn').addEventListener('click', spell);
document.getElementById('clear-btn').addEventListener('click', () => {
  clearSelection(selection);
  renderAll();
  showFeedback('', 'info');
});
gridEl.addEventListener('click', (event) => {
  const tileEl = event.target.closest('.tile');
  if (!tileEl || state.over || !state.started) return;
  const id = Number(tileEl.dataset.id);
  clickTile(selection, id);
  renderAll();
});

bindKeyboard({
  type: (key) => {
    if (state.over || !state.started) return;
    typeLetter(selection, key, board.tiles);
    renderAll();
  },
  spell,
  undo: () => {
    undoLast(selection);
    renderAll();
  },
  clear: () => {
    clearSelection(selection);
    renderAll();
  },
  start: () => {
    if (!startScreen.classList.contains('hidden')) startRound();
  },
});

// ---- deterministic staged states for screenshots ----
function findChainWord() {
  // The longest formable word that obeys the chain rule (or any word
  // for the opener). Scans the list in length order, longest first.
  const need = state.lastLetter;
  const candidates = [...WORDS]
    .filter((w) => w.length >= 4 && (!need || w[0].toUpperCase() === need))
    .sort((a, b) => b.length - a.length);
  for (const word of candidates) {
    const ids = tilesForWord(word.toUpperCase());
    if (ids) return ids;
  }
  return null;
}

function stagePlay() {
  // Play three real words through the game's own rules, then leave a
  // fourth word half-selected, so the shot shows feedback, a chain,
  // and a live selection.
  startRound();
  window.clearInterval(timerId);
  state.secondsLeft = 47;
  for (let n = 0; n < 3; n++) {
    const ids = findChainWord();
    if (!ids) break;
    fireWord(ids, true);
  }
  // Half-select a follow-up word starting with the chain letter.
  const follow = findChainWord();
  if (follow) selection.ids = follow.slice(0, 3);
  renderAll();
  showFeedback(`+${state.score} so far — chain ×${state.chain + 1}. Keep going!`, 'good');
}

function stageEnd() {
  stagePlay();
  window.setTimeout(() => {
    state.secondsLeft = 0;
    endRound();
  }, 500);
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot === 'play') {
  stagePlay();
} else if (shot === 'end') {
  stageEnd();
} else {
  renderAll();
}
