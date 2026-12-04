// Chain Letters: the numbers that tune the game. One place to change the feel.
export const GRID = 5; // the board is GRID x GRID letter tiles
export const GAME_SECONDS = 90; // one game lasts this long (plus chain time bonuses)
export const CHAIN_TIME_BONUS = 3; // seconds added per chained word
export const CHAIN_TIME_BONUS_CAP = 30; // total bonus seconds a game can earn
export const MIN_WORD = 3; // words shorter than this never score
export const MAX_WORD = 8; // the longest word the board can spell
export const CHAIN_CAP = 5; // the chain multiplier stops growing here
export const BONUS_TILE_CHANCE = 0.12; // share of fresh tiles that double their letter
export const STEP = 1 / 60; // the world advances in fixed steps of this many seconds
export const BEST_KEY = 'chain-letters-best';
export const SHOT_SEED = 1;

/** Scrabble-style letter values: rare letters pay more. */
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

/** How often each letter is dealt, in English-ish proportions. */
export const LETTER_BAG =
  'EEEEEEEEEEEE' + 'AAAAAAAAA' + 'IIIIIIIII' + 'OOOOOOOO' + 'NNNNNN' + 'RRRRRR' +
  'TTTTTT' + 'LLLL' + 'SSSS' + 'UUUU' + 'DDDD' + 'GGG' + 'BB' + 'CC' + 'MM' +
  'PP' + 'FF' + 'HH' + 'VV' + 'WW' + 'YY' + 'K' + 'J' + 'X' + 'Q' + 'Z';

/** Length bonus: longer words pay more per letter. */
export function lengthMultiplier(length) {
  if (length <= 3) return 1;
  if (length === 4) return 1.5;
  if (length === 5) return 2;
  return 3;
}

/** The title a score earns on the end screen. */
export function rankTitle(score) {
  if (score >= 700) return 'CHAIN MASTER';
  if (score >= 450) return 'LEXICON WEAVER';
  if (score >= 250) return 'CHAIN BUILDER';
  if (score >= 100) return 'WORD WANDERER';
  return 'LETTER SPROUT';
}
