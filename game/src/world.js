// Chain Letters' world: the board, the chain, the clock and the score. No drawing here,
// no input here — just the rules, so the screenshot autopilot can play the same game.
import {
  BONUS_TILE_CHANCE, CHAIN_CAP, CHAIN_TIME_BONUS, CHAIN_TIME_BONUS_CAP,
  GAME_SECONDS, GRID, LETTER_BAG, LETTER_VALUES, MAX_WORD, MIN_WORD, STEP,
  lengthMultiplier,
} from './config.js';
import { isWord } from './words.js';

export const EVENT_NONE = 0;
export const EVENT_SCORE = 1; // a word scored
export const EVENT_ERROR = 2; // a word was refused (with a reason in state.toast)
export const EVENT_OVER = 4; // the clock ran out
export const EVENT_TICK = 8; // one second of clock passed

/** A tile on the board: its letter, and whether it pays double. */
function dealTile(random) {
  return { letter: random.pick(LETTER_BAG), bonus: random.next() < BONUS_TILE_CHANCE };
}

function neighbours(row, col) {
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

export function createWorld(random) {
  const state = {
    tiles: [], // tiles[row][col]
    selected: [], // [row, col] pairs, in the order the player picked them
    score: 0,
    chain: 0, // how many chained words in a row (0 = no chain yet)
    bestChain: 0,
    required: null, // the letter the next word must start with (null = any word)
    wordsFound: [], // { word, points, chained } newest last
    usedWords: new Set(),
    timeLeft: GAME_SECONDS,
    bonusTimeEarned: 0,
    over: false,
    toast: '', // the last feedback message for the player
    toastTime: 0,
    pops: [], // floating "+points" labels: { x, y, text, age }
    justScored: [], // cells that just popped, for the renderer to flash
    lastWord: '',
  };

  function fillBoard() {
    state.tiles = [];
    for (let r = 0; r < GRID; r += 1) {
      const row = [];
      for (let c = 0; c < GRID; c += 1) row.push(dealTile(random));
      state.tiles.push(row);
    }
  }

  function boardHas(letter) {
    for (let r = 0; r < GRID; r += 1) {
      for (let c = 0; c < GRID; c += 1) {
        if (state.tiles[r][c] && state.tiles[r][c].letter === letter) return true;
      }
    }
    return false;
  }

  /** Drop the popped cells' columns down and deal fresh letters on top. */
  function refill(cells) {
    const popped = new Set(cells.map(([r, c]) => `${r},${c}`));
    for (let c = 0; c < GRID; c += 1) {
      const kept = [];
      for (let r = GRID - 1; r >= 0; r -= 1) {
        if (!popped.has(`${r},${c}`)) kept.push(state.tiles[r][c]);
      }
      let r = GRID - 1;
      for (const tile of kept) {
        state.tiles[r][c] = tile;
        r -= 1;
      }
      while (r >= 0) {
        state.tiles[r][c] = dealTile(random);
        r -= 1;
      }
    }
    // The chain must always be continuable: if the required letter is nowhere on
    // the board, swap one fresh tile for it (a fresh tile, so no word is destroyed).
    if (state.required && !boardHas(state.required)) {
      const fresh = [];
      for (let r = 0; r < GRID; r += 1) {
        for (let c = 0; c < GRID; c += 1) {
          if (!popped.has(`${r},${c}`)) continue;
          fresh.push([r, c]);
        }
      }
      if (fresh.length > 0) {
        const [r, c] = fresh[random.int(fresh.length)];
        state.tiles[r][c] = { letter: state.required, bonus: false };
      }
    }
  }

  function selectedWord() {
    return state.selected.map(([r, c]) => state.tiles[r][c].letter).join('').toLowerCase();
  }

  function canSelect(row, col) {
    if (state.selected.length === 0) return true;
    const [lastR, lastC] = state.selected[state.selected.length - 1];
    return neighbours(lastR, lastC).some(([r, c]) => r === row && c === col);
  }

  function select(row, col) {
    if (state.over) return false;
    if (state.selected.some(([r, c]) => r === row && c === col)) return false;
    if (!canSelect(row, col)) return false;
    state.selected.push([row, col]);
    return true;
  }

  /** Stepping back along the path un-selects the tail (dragging back over it). */
  function backtrack(row, col) {
    const index = state.selected.findIndex(([r, c]) => r === row && c === col);
    if (index >= 0 && index < state.selected.length - 1) {
      state.selected.length = index + 1;
      return true;
    }
    return false;
  }

  function clearSelection() {
    state.selected = [];
  }

  function scoreWord(word) {
    let base = 0;
    for (let i = 0; i < state.selected.length; i += 1) {
      const [r, c] = state.selected[i];
      const tile = state.tiles[r][c];
      base += LETTER_VALUES[tile.letter] * (tile.bonus ? 2 : 1);
    }
    const chained = state.required !== null && word[0].toUpperCase() === state.required;
    // The first word pays x1; the first chained word pays x2, the next x3, up to x5.
    const chainMult = chained ? Math.min(state.chain + 2, CHAIN_CAP) : 1;
    return { points: Math.round(base * lengthMultiplier(word.length) * chainMult), chained, chainMult };
  }

  function submit() {
    if (state.over) return EVENT_NONE;
    const word = selectedWord();
    const cells = [...state.selected];
    if (word.length < MIN_WORD) {
      state.toast = word.length === 0 ? 'DRAG ACROSS LETTERS TO SPELL A WORD' : 'TOO SHORT — 3 LETTERS OR MORE';
      state.toastTime = 1.6;
      clearSelection();
      return EVENT_ERROR;
    }
    if (word.length > MAX_WORD) {
      state.toast = 'TOO LONG — 8 LETTERS AT MOST';
      state.toastTime = 1.6;
      clearSelection();
      return EVENT_ERROR;
    }
    if (!isWord(word)) {
      state.toast = `"${word.toUpperCase()}" IS NOT IN THE WORD LIST`;
      state.toastTime = 1.8;
      clearSelection();
      return EVENT_ERROR;
    }
    if (state.usedWords.has(word)) {
      state.toast = `"${word.toUpperCase()}" ALREADY PLAYED`;
      state.toastTime = 1.8;
      clearSelection();
      return EVENT_ERROR;
    }
    const { points, chained, chainMult } = scoreWord(word);
    state.score += points;
    state.usedWords.add(word);
    state.lastWord = word.toUpperCase();
    let timeBonus = 0;
    if (chained) {
      state.chain += 1;
      state.bestChain = Math.max(state.bestChain, state.chain);
      timeBonus = Math.min(CHAIN_TIME_BONUS, CHAIN_TIME_BONUS_CAP - state.bonusTimeEarned);
      if (timeBonus > 0) {
        state.timeLeft += timeBonus;
        state.bonusTimeEarned += timeBonus;
      }
    } else {
      state.chain = 0;
    }
    state.required = word[word.length - 1].toUpperCase();
    state.wordsFound.push({ word: state.lastWord, points, chained });
    const [lastR, lastC] = cells[cells.length - 1];
    state.pops.push({ row: lastR, col: lastC, text: `+${points}`, age: 0 });
    state.justScored = cells;
    state.toast = chained
      ? `CHAIN x${chainMult}! "${state.lastWord}" +${points}${timeBonus > 0 ? '  +3s' : ''}`
      : `"${state.lastWord}" +${points}`;
    state.toastTime = 2.2;
    refill(cells);
    clearSelection();
    return EVENT_SCORE;
  }

  function reset() {
    state.score = 0;
    state.chain = 0;
    state.bestChain = 0;
    state.required = null;
    state.wordsFound = [];
    state.usedWords = new Set();
    state.timeLeft = GAME_SECONDS;
    state.bonusTimeEarned = 0;
    state.over = false;
    state.toast = '';
    state.toastTime = 0;
    state.pops = [];
    state.justScored = [];
    state.lastWord = '';
    state.selected = [];
    fillBoard();
  }

  /** Advance the clock and the floating labels. Returns an event bitmask. */
  function step(dt) {
    if (state.over) return EVENT_NONE;
    let events = EVENT_NONE;
    const before = Math.ceil(state.timeLeft);
    state.timeLeft -= dt;
    if (Math.ceil(state.timeLeft) !== before && state.timeLeft > 0) events |= EVENT_TICK;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      state.selected = [];
      return events | EVENT_OVER;
    }
    if (state.toastTime > 0) state.toastTime -= dt;
    for (const pop of state.pops) pop.age += dt;
    state.pops = state.pops.filter((pop) => pop.age < 1.2);
    if (state.justScored.length > 0 && state.pops.length === 0) state.justScored = [];
    return events;
  }

  reset();
  return {
    state,
    reset,
    select,
    backtrack,
    clearSelection,
    submit,
    step,
    selectedWord,
    neighbours,
  };
}
