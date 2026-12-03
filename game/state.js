// Wordfuse Reactor — the round state: score, chain, timer, reactor
// heat, and the rules that judge every submitted word.
import { WORDS, LETTER_VALUES } from './words.js';

export const ROUND_SECONDS = 90;
export const TARGET_SCORE = 180;
export const MIN_WORD = 3;

// Reactor core: fused letters charge the core. At 100% it overloads
// for a bonus; a rejected word while the core is at 75% or hotter
// melts it down and scrambles the board.
export const OVERLOAD_AT = 100;
export const MELTDOWN_AT = 75;
export const OVERLOAD_BONUS = 25;

export function newRound(seed) {
  return {
    seed,
    score: 0,
    chain: 0, // consecutive chained words; 0 means no chain yet
    lastLetter: null, // the letter the next word must start with
    words: [], // { word, points } in the order they were fired
    best: null, // { word, points } best word so far
    secondsLeft: ROUND_SECONDS,
    heat: 0, // reactor core charge, 0 to 100
    over: false,
    started: false,
  };
}

// Points for one word: letter values summed, then a length multiplier,
// then a chain bonus that grows with the chain AND the word length,
// so long words beat spamming short ones. `chain` is the chain count
// before this word fires, so the first word earns no chain bonus.
export function scoreWord(word, chain) {
  const letters = word.split('').reduce((sum, ch) => sum + (LETTER_VALUES[ch] ?? 1), 0);
  const len = word.length;
  const mult = len <= 3 ? 1 : len === 4 ? 1.5 : len === 5 ? 2 : 2.5;
  const base = Math.round(letters * mult);
  return base + chain * len;
}

// Heat a word adds to the reactor core: twice its summed letter
// values, so a long, rare-letter word charges the core fast.
export function heatForWord(word) {
  return word.split('').reduce((sum, ch) => sum + 2 * (LETTER_VALUES[ch] ?? 1), 0);
}

// Charge the core after a word fires. Returns { overloaded, bonus }:
// at 100% the core overloads, pays a bonus, and cools back to 25.
export function chargeReactor(state, word) {
  state.heat += heatForWord(word);
  if (state.heat >= OVERLOAD_AT) {
    state.heat = 25;
    state.score += OVERLOAD_BONUS;
    return { overloaded: true, bonus: OVERLOAD_BONUS };
  }
  return { overloaded: false, bonus: 0 };
}

// Rank titles shown at the end of a round.
export function rankFor(score) {
  if (score >= 320) return 'Reactor Legend';
  if (score >= TARGET_SCORE) return 'Reactor Master';
  if (score >= 100) return 'Chain Adept';
  if (score >= 40) return 'Apprentice Speller';
  return 'Reactor Trainee';
}

// Has the player reached the round target yet?
export function isTargetReached(state) {
  return state.score >= TARGET_SCORE;
}

// How many more points the player needs to reach the target (never
// negative, so the HUD can show "0 to go" once the target is met).
export function pointsToTarget(state) {
  return Math.max(0, TARGET_SCORE - state.score);
}

// Judge a submitted word. Returns { ok, points, reason }. The chain
// check comes before the dictionary check, so a word that breaks the
// chain tells the player exactly which letter it needed.
export function judgeWord(word, state) {
  const w = word.toLowerCase();
  if (w.length < MIN_WORD) return { ok: false, reason: `Too short — words need at least ${MIN_WORD} letters.` };
  if (state.lastLetter && w[0].toUpperCase() !== state.lastLetter) {
    return { ok: false, reason: `The chain needs a word starting with ${state.lastLetter}.` };
  }
  if (!WORDS.has(w)) return { ok: false, reason: `"${word}" is not in the reactor word list.` };
  if (state.words.some((entry) => entry.word === w.toUpperCase())) {
    return { ok: false, reason: `"${word}" was already fired this round.` };
  }
  return { ok: true, points: scoreWord(w.toUpperCase(), state.chain) };
}

// Apply an accepted word to the state and return the points earned.
export function acceptWord(word, points, state) {
  const upper = word.toUpperCase();
  state.words.push({ word: upper, points });
  state.score += points;
  state.chain += 1;
  state.lastLetter = upper[upper.length - 1];
  if (!state.best || points > state.best.points) state.best = { word: upper, points };
  return points;
}
