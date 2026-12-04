// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh board, steered by a simple autopilot that searches the board for dictionary
// words and submits the best one, so every frame is what a real game looks like and the
// same seed always gives the same frame.
import { CHAIN_CAP, GRID, LETTER_VALUES, MAX_WORD, MIN_WORD, STEP, lengthMultiplier } from './config.js';
import { WORD_LIST, isWord } from './words.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/** Every prefix of every dictionary word, so the search prunes dead paths early. */
const PREFIXES = new Set();
for (const word of WORD_LIST) {
  for (let i = 1; i < word.length; i += 1) PREFIXES.add(word.slice(0, i));
}

function neighboursOf(row, col) {
  const out = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < GRID && c >= 0 && c < GRID) out.push([r, c]);
    }
  }
  return out;
}

/** Score a path the way the world does, so the pilot chases real points. */
function scorePath(state, path, word) {
  let base = 0;
  for (const [r, c] of path) {
    const tile = state.tiles[r][c];
    base += LETTER_VALUES[tile.letter] * (tile.bonus ? 2 : 1);
  }
  const chained = state.required !== null && word[0].toUpperCase() === state.required;
  const chainMult = chained ? Math.min(state.chain + 2, CHAIN_CAP) : 1;
  return { points: Math.round(base * lengthMultiplier(word.length) * chainMult), chained };
}

/**
 * The best word on the board right now: a chain word when one exists, else the
 * highest-scoring word. Returns { path, word } or null when the board has no word.
 */
export function findBestWord(state) {
  let best = null;
  let bestKey = -1;
  const used = state.usedWords;
  const tiles = state.tiles;

  function search(path, letters) {
    const word = letters.join('').toLowerCase();
    if (path.length >= MIN_WORD && isWord(word) && !used.has(word)) {
      const { points, chained } = scorePath(state, path, word);
      const key = (chained ? 10000 : 0) + points;
      if (key > bestKey) {
        bestKey = key;
        best = { path: [...path], word };
      }
    }
    if (path.length >= MAX_WORD) return;
    if (path.length >= 2 && !PREFIXES.has(word)) return;
    const [lastR, lastC] = path[path.length - 1];
    for (const [r, c] of neighboursOf(lastR, lastC)) {
      if (path.some(([pr, pc]) => pr === r && pc === c)) continue;
      path.push([r, c]);
      letters.push(tiles[r][c].letter);
      search(path, letters);
      path.pop();
      letters.pop();
    }
  }

  for (let r = 0; r < GRID; r += 1) {
    for (let c = 0; c < GRID; c += 1) {
      search([[r, c]], [tiles[r][c].letter]);
    }
  }
  return best;
}

/** Play one word with the autopilot: select the path, submit, let the clock run a little. */
function playWord(world, seconds) {
  const found = findBestWord(world.state);
  if (!found) return false;
  for (const [r, c] of found.path) world.select(r, c);
  world.submit();
  for (let i = 0; i < seconds / STEP; i += 1) world.step(STEP);
  return true;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const started = world.state.timeLeft;
  let elapsed = 0;
  while (elapsed < limit) {
    if (world.state.over) break;
    if (!playWord(world, 1.2)) {
      // No word on the board: let the clock run and try again.
      for (let i = 0; i < 1 / STEP; i += 1) {
        if (world.step(STEP) & EVENT_OVER) break;
      }
      elapsed += 1;
      continue;
    }
    elapsed += 1.2;
    if (name === 'play' && started - world.state.timeLeft >= PLAY_SECONDS) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
