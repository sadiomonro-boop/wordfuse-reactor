// Wordfuse Reactor — wiring: screens, timer, buttons, shuffle and
// meltdown, and the screenshot modes (?shot=start|play|end) that stage
// deterministic demo states for screenshots. Live rounds seed from
// the clock, so no two rounds open alike; staged rounds keep a fixed
// seed, plus the ?seed= value when one is given.
import { buildGrid, refillGrid, drawLetter } from './grid.js';
import { newRound, judgeWord, acceptWord, chargeReactor, rankFor, isTargetReached, pointsToTarget, TARGET_SCORE, MELTDOWN_AT } from './state.js';
import { newSelection, selectionWord, clickTile, typeLetter, undoLast, clearSelection, bindKeyboard } from './input.js';
import { renderGrid, renderHud, renderMeter, renderNeedLine, renderWordBar, renderFound, showFeedback, flashWordBar, shakeTiles } from './render.js';
import { stagePlay, stageEnd } from './shots.js';

const ROUND_SEED = 20261229;
const SHUFFLE_COST = 5;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const shotSeed = params.get('seed');

const gridEl = document.getElementById('grid');
const startScreen = document.getElementById('start-screen');
const endScreen = document.getElementById('end-screen');

let roundNumber = 1;

// Live rounds seed from the clock; staged rounds keep the fixed seed.
function roundSeed() {
  if (shot) return ROUND_SEED + (shotSeed ? Number(shotSeed) || 0 : 0) + roundNumber;
  return (Date.now() + roundNumber * 7919) % 2147483647;
}

let seed = roundSeed();
let state = newRound(seed);
let board = buildGrid(seed);
let selection = newSelection();
let fusedIds = new Set();
let timerId = null;
let refillTimerId = null;

function tilesById() {
  return new Map(board.tiles.map((t) => [t.id, t]));
}

function renderAll() {
  renderGrid(gridEl, board.tiles, selection, state.lastLetter, fusedIds);
  renderHud(state);
  renderMeter(state);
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

// A rejected word while the core is hot melts it down: the tray
// scrambles, the core cools to 25, and the selection is lost.
function meltdown() {
  for (const tile of board.tiles) tile.letter = drawLetter(board.rng);
  state.heat = 25;
  clearSelection(selection);
  ensureNeededLetter();
  renderAll();
}

// After a refill (or a shuffle), make sure the tray holds at least
// one tile of the letter the chain needs — otherwise a round could
// stall with no legal word at all. The letter is guaranteed, never
// the whole word: the player still has to build it.
function ensureNeededLetter() {
  if (!state.lastLetter) return;
  if (board.tiles.some((t) => t.letter === state.lastLetter)) return;
  const candidates = board.tiles.filter((t) => !selection.ids.includes(t.id));
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(board.rng() * candidates.length)];
  pick.letter = state.lastLetter;
}

function fireWord(ids, immediate = false) {
  const word = ids.map((id) => tilesById().get(id).letter).join('');
  const verdict = judgeWord(word, state);
  if (!verdict.ok) {
    if (state.heat >= MELTDOWN_AT) {
      // Meltdown re-renders the tray, so shake after it, not before.
      meltdown();
      shakeTiles(gridEl, ids);
      showFeedback(`${verdict.reason} MELTDOWN! The core was too hot — the tray scrambled.`, 'bad');
    } else {
      showFeedback(verdict.reason, 'bad');
      shakeTiles(gridEl, ids);
    }
    return false;
  }
  acceptWord(word, verdict.points, state);
  const charge = chargeReactor(state, word);
  fusedIds = new Set(ids);
  clearSelection(selection);
  renderAll();
  let message = `+${verdict.points} — "${word}" fired! Chain ${state.chain}.`;
  if (charge.overloaded) message += ` OVERLOAD! +${charge.bonus} bonus.`;
  showFeedback(message, 'good');
  const doRefill = () => {
    refillTimerId = null;
    board.tiles = refillGrid(board.tiles, fusedIds, board.rng);
    fusedIds = new Set();
    ensureNeededLetter();
    renderAll();
  };
  if (immediate) doRefill();
  else refillTimerId = window.setTimeout(doRefill, 380);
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

// Shuffle: redraw every unselected tile for a small point cost (never
// below zero), so a round can never stall on missing letters.
function shuffleTray() {
  if (state.over || !state.started) return;
  const taken = Math.min(SHUFFLE_COST, state.score);
  state.score -= taken;
  const picked = new Set(selection.ids);
  for (const tile of board.tiles) {
    if (!picked.has(tile.id)) tile.letter = drawLetter(board.rng);
  }
  ensureNeededLetter();
  renderAll();
  showFeedback(taken > 0 ? `Shuffled the tray — −${taken} points.` : 'Shuffled the tray.', 'info');
}

function startRound() {
  window.clearTimeout(refillTimerId);
  refillTimerId = null;
  seed = roundSeed();
  state = newRound(seed);
  board = buildGrid(seed);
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
  window.clearTimeout(refillTimerId);
  refillTimerId = null;
  window.clearInterval(timerId);
  state.over = true;
  state.started = false;
  renderHud(state);
  showFeedback('', 'info');
  const title = document.getElementById('end-title');
  const scoreEl = document.getElementById('end-score');
  const verdictEl = document.getElementById('end-verdict');
  const statsEl = document.getElementById('end-stats');
  const rank = rankFor(state.score);
  if (title) title.textContent = isTargetReached(state) ? 'REACTOR MASTER!' : 'ROUND OVER';
  if (scoreEl) scoreEl.textContent = `${state.score} points`;
  if (verdictEl) {
    verdictEl.textContent = isTargetReached(state)
      ? `Rank: ${rank} — target was ${TARGET_SCORE}.`
      : `Rank: ${rank} — ${pointsToTarget(state)} points short of the ${TARGET_SCORE} target.`;
  }
  if (statsEl) {
    const best = state.best ? `${state.best.word} (+${state.best.points})` : '—';
    statsEl.innerHTML =
      `Words fired: <b>${state.words.length}</b><br>` +
      `Words chained: <b>${state.chain}</b><br>` +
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
document.getElementById('shuffle-btn').addEventListener('click', shuffleTray);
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
    const picked = typeLetter(selection, key, board.tiles);
    renderAll();
    if (picked === null) flashWordBar(`no ${key.toUpperCase()} on the tray`);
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
    if (!startScreen.classList.contains('hidden')) {
      startRound();
      return true;
    }
    return false;
  },
});

// ---- deterministic demo states for screenshots ----
const shotApi = {
  start: startRound,
  stopTimer: () => window.clearInterval(timerId),
  setTime: (n) => { state.secondsLeft = n; },
  fire: fireWord,
  pick: tilesForWord,
  state: () => state,
  selection: () => selection,
  render: renderAll,
  feedback: showFeedback,
  end: endRound,
  delay: (fn, ms) => window.setTimeout(fn, ms),
};

if (shot === 'play') {
  stagePlay(shotApi);
} else if (shot === 'end') {
  stageEnd(shotApi);
} else {
  renderAll();
}
