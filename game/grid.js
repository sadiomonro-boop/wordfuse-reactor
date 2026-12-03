// Chainspell Reactor — the letter grid: a seeded draw, and the gravity
// refill that drops fresh letters in after tiles fuse away.
import { LETTER_BAG } from './words.js';

export const GRID_SIZE = 5;

// mulberry32: a tiny deterministic generator. The round seed fixes the
// whole letter sequence, so a round never depends on the wall clock.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function drawLetter(rng) {
  const bag = LETTER_BAG;
  return bag[Math.floor(rng() * bag.length)];
}

// Build a fresh 5x5 board. A few vowels are forced in so the board is
// always playable: the first 8 tiles are A, E, I, O, U, A, E, I.
export function buildGrid(seed) {
  const rng = makeRng(seed);
  const tiles = [];
  let id = 0;
  const vowels = ['A', 'E', 'I', 'O', 'U'];
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      let letter = drawLetter(rng);
      if (id < 8) letter = vowels[id % vowels.length];
      tiles.push({ row, col, letter, id: id++ });
    }
  }
  return { tiles, rng };
}

// After a word fuses, its tiles leave the board and the letters above
// slide down; new letters drop in at the top. Returns the new tile list.
export function refillGrid(tiles, fusedIds, rng) {
  const keep = tiles.filter((t) => !fusedIds.has(t.id));
  const byCol = new Map();
  for (const t of keep) {
    if (!byCol.has(t.col)) byCol.set(t.col, []);
    byCol.get(t.col).push(t);
  }
  const next = [];
  let topId = Math.max(-1, ...tiles.map((t) => t.id)) + 1;
  for (let col = 0; col < GRID_SIZE; col++) {
    const column = (byCol.get(col) ?? []).sort((a, b) => a.row - b.row);
    const missing = GRID_SIZE - column.length;
    const fresh = [];
    for (let i = 0; i < missing; i++) {
      fresh.push({ row: i, col, letter: drawLetter(rng), id: topId++ });
    }
    const stacked = [...fresh, ...column];
    stacked.forEach((t, i) => {
      next.push({ ...t, row: i });
    });
  }
  next.sort((a, b) => a.row - b.row || a.col - b.col);
  return next;
}
