// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the dealt letters. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ERROR, EVENT_OVER, EVENT_SCORE, EVENT_TICK } from './world.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__gameState = () => ({
    screen: scene.screen, score: world.state.score,
    words: world.state.wordsFound.length, chain: world.state.bestChain,
    timeLeft: Math.round(world.state.timeLeft),
  });
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null, '');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.tileAt(x, y), {
    onTileDown(row, col) {
      sound.unlock();
      if (screen === SCREEN_TITLE) {
        startGame();
        return;
      }
      if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        return;
      }
      if (screen !== SCREEN_PLAY) return;
      const selected = world.state.selected;
      const last = selected[selected.length - 1];
      if (last && last[0] === row && last[1] === col) {
        // Tapping (or pressing Enter on) the last tile of the path submits the word.
        submitWord();
        return;
      }
      if (world.backtrack(row, col)) return;
      if (world.select(row, col)) sound.select();
    },
    onTileEnter(row, col) {
      if (screen !== SCREEN_PLAY) return;
      if (world.backtrack(row, col)) return;
      if (world.select(row, col)) sound.select();
    },
    onTileUp() {
      if (screen !== SCREEN_PLAY) return;
      if (world.state.selected.length > 0) submitWord();
    },
    onEmptyPress() {
      if (screen === SCREEN_TITLE) {
        sound.unlock();
        startGame();
      }
    },
    onCursor(row, col) {
      // The keyboard cursor is drawn by the renderer; nothing to do here.
    },
    onAction(action) {
      sound.unlock();
      if (action === ACTION_CONFIRM) {
        if (screen === SCREEN_TITLE) startGame();
        else if (screen === SCREEN_OVER) startGame();
        else if (screen === SCREEN_PLAY) submitWord();
      } else if (action === ACTION_CLEAR) {
        if (screen === SCREEN_PLAY) world.clearSelection();
      } else if (action === ACTION_PAUSE) {
        if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
        else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      }
    },
  });

  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // A small hook for automated playtests: the board, the score and the clock.
  window.__gameState = () => ({
    screen,
    score: world.state.score,
    words: world.state.wordsFound.length,
    chain: world.state.chain,
    timeLeft: Math.round(world.state.timeLeft),
    tiles: world.state.tiles.map((row) => row.map((tile) => tile.letter).join('')),
    selected: world.state.selected,
    toast: world.state.toast,
  });

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce('Game started. Drag across touching letters to spell a word.');
  }

  function submitWord() {
    if (world.state.selected.length === 0) return;
    const events = world.submit();
    if (events & EVENT_SCORE) {
      sound.score(world.state.chain > 0);
      if (world.state.chain >= 2) sound.chain(world.state.chain);
      announce(`${world.state.lastWord} scored. Score ${world.state.score}.`);
    } else if (events & EVENT_ERROR) {
      sound.error();
      announce(world.state.toast);
    }
  }

  function onButtonPress(x, y) {
    // The two buttons under the word list: SUBMIT (40,716,200x52) and CLEAR (256,716,140x52).
    if (x >= 40 && x < 240 && y >= 716 && y < 768) {
      if (screen === SCREEN_PLAY) submitWord();
      return true;
    }
    if (x >= 256 && x < 396 && y >= 716 && y < 768) {
      if (screen === SCREEN_PLAY) world.clearSelection();
      return true;
    }
    return false;
  }

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    if (screen === SCREEN_PLAY && onButtonPress(x, y)) {
      input.stopDragging();
      event.stopPropagation();
    }
  }, true);

  window.addEventListener('keydown', (event) => {
    if ((event.key === 'm' || event.key === 'M') && screen === SCREEN_PLAY) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  });

  function frame(now) {
    const delta = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_PLAY) {
      accumulator += delta;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = world.step(STEP);
        if (events & EVENT_TICK && world.state.timeLeft <= 10 && world.state.timeLeft > 0) sound.tick();
        if (events & EVENT_OVER) {
          screen = SCREEN_OVER;
          sound.over();
          if (world.state.score > best) {
            best = world.state.score;
            saveBest(best);
          }
          announce(`Time's up. You scored ${world.state.score}.`);
        }
      }
    }
    const currentWord = screen === SCREEN_PLAY ? world.selectedWord() : '';
    renderer.draw(world.state, screen, best, input.cursor, currentWord);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
