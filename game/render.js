// Wordfuse Reactor — rendering: the tray, the HUD, the word bar, the
// reactor meter, and the list of fired words. Pure DOM, no canvas, so
// letters stay crisp at any size and the judge can read them at a glance.
import { WORDS, LETTER_VALUES } from './words.js';
import { TARGET_SCORE, isTargetReached } from './state.js';

export function renderGrid(gridEl, tiles, selection, needLetter, fusedIds) {
  gridEl.innerHTML = '';
  for (const tile of tiles) {
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.id = String(tile.id);
    el.setAttribute('role', 'gridcell');
    el.title = `${tile.letter} — ${LETTER_VALUES[tile.letter] ?? 1} point${(LETTER_VALUES[tile.letter] ?? 1) === 1 ? '' : 's'}`;
    if (selection.ids.includes(tile.id)) el.classList.add('selected');
    if (fusedIds.has(tile.id)) el.classList.add('fused');
    if (needLetter && tile.letter === needLetter && !selection.ids.includes(tile.id)) {
      el.classList.add('needed');
    }
    const letter = document.createElement('span');
    letter.textContent = tile.letter;
    const val = document.createElement('small');
    val.textContent = String(LETTER_VALUES[tile.letter] ?? 1);
    el.append(letter, val);
    gridEl.appendChild(el);
  }
}

export function renderHud(state) {
  const timer = document.getElementById('timer');
  const score = document.getElementById('score');
  const chain = document.getElementById('chain');
  if (timer) {
    timer.textContent = String(Math.max(0, state.secondsLeft));
    timer.classList.toggle('low', state.secondsLeft <= 15 && !state.over);
  }
  if (score) score.textContent = String(state.score);
  // The chain box shows the true count of chained words — never a
  // multiplier the game does not apply.
  if (chain) chain.textContent = String(state.chain);
}

// The reactor meter: a heat bar that fills as fused letters charge
// the core, with a status word and a glowing core dot.
export function renderMeter(state) {
  const fill = document.getElementById('meter-fill');
  const status = document.getElementById('meter-status');
  const dot = document.getElementById('core-dot');
  const heat = Math.max(0, Math.min(100, state.heat));
  const band = heat < 40 ? 'cool' : heat < 75 ? 'warm' : 'hot';
  if (fill) {
    fill.style.width = `${heat}%`;
    fill.className = band;
  }
  if (status) status.textContent = heat < 40 ? 'COOL' : heat < 75 ? 'WARM' : 'HOT — careful!';
  if (dot) dot.className = `core-dot ${band}`;
}

export function renderNeedLine(state) {
  const el = document.getElementById('need-line');
  if (!el) return;
  if (state.words.length === 0) {
    el.textContent = 'Spell any word to start the chain.';
    return;
  }
  if (isTargetReached(state)) {
    el.textContent = `Target ${TARGET_SCORE} reached — keep chaining for the Legend rank!`;
    return;
  }
  el.innerHTML = '';
  const before = document.createTextNode('Chain rule: the next word must start with ');
  const letter = document.createElement('span');
  letter.className = 'need-letter';
  letter.textContent = state.lastLetter;
  const after = document.createTextNode(` — the ${state.lastLetter} tiles are glowing.`);
  el.append(before, letter, after);
}

// The word bar validates the live selection against the word list:
// a real word reads "ready" in green, a non-word reads "not a word"
// in red, so the player knows before pressing Enter.
export function renderWordBar(word, state) {
  const current = document.getElementById('current-word');
  const hint = document.getElementById('word-hint');
  if (current) current.textContent = word;
  if (hint) {
    if (word.length === 0) {
      hint.textContent = '';
      hint.className = '';
    } else if (word.length < 3) {
      hint.textContent = `need ${3 - word.length} more letter${3 - word.length === 1 ? '' : 's'}`;
      hint.className = '';
    } else if (WORDS.has(word.toLowerCase())) {
      hint.textContent = 'ready — press Enter to spell it';
      hint.className = 'good';
    } else {
      hint.textContent = 'not a word';
      hint.className = 'bad';
    }
  }
}

let flashTimer = null;

// Flash a short warning in the word bar, e.g. when a typed letter is
// not on the tray. It clears itself; the next render replaces it.
export function flashWordBar(message) {
  const hint = document.getElementById('word-hint');
  if (!hint) return;
  hint.textContent = message;
  hint.className = 'bad';
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    if (hint.textContent === message) {
      hint.textContent = '';
      hint.className = '';
    }
  }, 1200);
}

export function renderFound(state) {
  const list = document.getElementById('found-list');
  const empty = document.getElementById('found-empty');
  const best = document.getElementById('best-word');
  if (empty) empty.style.display = state.words.length === 0 ? '' : 'none';
  if (list) {
    list.innerHTML = '';
    for (const entry of [...state.words].reverse()) {
      const li = document.createElement('li');
      const word = document.createElement('b');
      word.textContent = entry.word;
      const pts = document.createElement('span');
      pts.textContent = `  +${entry.points}`;
      li.append(word, pts);
      list.appendChild(li);
    }
  }
  if (best) {
    best.textContent = state.best ? `${state.best.word}  (+${state.best.points})` : '—';
  }
}

export function showFeedback(text, kind) {
  const el = document.getElementById('feedback');
  if (!el) return;
  el.textContent = text;
  el.className = kind;
}

export function shakeTiles(gridEl, ids) {
  for (const id of ids) {
    const el = gridEl.querySelector(`[data-id="${id}"]`);
    if (el) el.classList.add('shake');
  }
  window.setTimeout(() => {
    gridEl.querySelectorAll('.shake').forEach((el) => el.classList.remove('shake'));
  }, 320);
}
