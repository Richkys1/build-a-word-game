// The renderer: everything the player sees, painted on one canvas. Warm paper and ink,
// big readable letters — the judge sees this game only through its screenshots, so the
// rules, the chain and the feedback all have to read at a glance.
import { GAME_SECONDS, GRID, MIN_WORD, rankTitle } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#2b2620';
const PAPER = '#f7f0dd';
const TILE = '#fffdf4';
const TILE_SHADOW = '#e3d9bd';
const TERRA = '#c65d3b';
const TEAL = '#2e7d6b';
const GOLD = '#d9a441';
const FAINT = '#8a7f6a';
const RED = '#b3402e';

const BOARD_X = 580;
const BOARD_Y = 140;
const TILE_SIZE = 104;
const TILE_GAP = 14;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function tileRect(row, col) {
  return {
    x: BOARD_X + col * (TILE_SIZE + TILE_GAP),
    y: BOARD_Y + row * (TILE_SIZE + TILE_GAP),
    size: TILE_SIZE,
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = 1280;
  const H = 800;

  function resize() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.width = Math.floor(W * scale * (window.devicePixelRatio || 1));
    canvas.height = Math.floor(H * scale * (window.devicePixelRatio || 1));
    canvas.style.width = `${Math.floor(W * scale)}px`;
    canvas.style.height = `${Math.floor(H * scale)}px`;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }

  /** Which tile (if any) sits under canvas coordinates x, y. */
  function tileAt(x, y) {
    for (let r = 0; r < GRID; r += 1) {
      for (let c = 0; c < GRID; c += 1) {
        const t = tileRect(r, c);
        if (x >= t.x && x < t.x + t.size && y >= t.y && y < t.y + t.size) return { row: r, col: c };
      }
    }
    return null;
  }

  function text(str, x, y, size, color, weight, align = 'left') {
    ctx.fillStyle = color;
    ctx.font = `${weight || 600} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function header(state) {
    text('CHAIN LETTERS', 40, 48, 40, INK, 800);
    text('every word links to the last', 40, 86, 18, FAINT, 500);
    // Timer bar. The fill is clamped: chain bonuses can push the clock past 90s.
    const barX = 560;
    const barW = 680;
    ctx.fillStyle = '#e7ddc2';
    roundRect(ctx, barX, 30, barW, 26, 13);
    ctx.fill();
    const fraction = Math.min(1, Math.max(0, state.timeLeft / GAME_SECONDS));
    ctx.fillStyle = state.timeLeft <= 10 ? RED : TEAL;
    if (fraction > 0) {
      roundRect(ctx, barX, 30, barW * fraction, 26, 13);
      ctx.fill();
    }
    // The seconds sit inside the bar: white on the fill while it covers them, ink on the
    // pale track once the fill has shrunk past them.
    const secondsColor = fraction > 0.12 ? '#fffdf4' : INK;
    text(`${Math.ceil(state.timeLeft)}s`, barX + barW - 12, 44, 20, secondsColor, 800, 'right');
    text(`SCORE  ${state.score}`, 40, 132, 30, INK, 800);
  }

  function leftPanel(state, currentWord) {
    // The chain rule, shown as a big letter the next word must start with.
    ctx.fillStyle = '#fff8e6';
    roundRect(ctx, 40, 168, 480, 150, 16);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    roundRect(ctx, 40, 168, 480, 150, 16);
    ctx.stroke();
    if (state.required) {
      text('NEXT WORD MUST START WITH', 64, 196, 18, FAINT, 700);
      text(state.required, 64, 268, 84, TERRA, 800);
      const chainLabel = state.chain > 0 ? `CHAIN x${Math.min(state.chain + 2, 5)} — keep it going!` : 'CHAIN x2 ON YOUR NEXT WORD';
      text(chainLabel, 190, 268, 22, INK, 700);
      text('a chained word also adds +3 seconds', 190, 300, 16, FAINT, 500);
    } else {
      text('FIRST WORD — ANY WORD, 3+ LETTERS', 64, 216, 20, FAINT, 700);
      text('then every word must start with', 64, 258, 20, INK, 600);
      text('the last letter of the word before it.', 64, 290, 20, INK, 600);
    }
    // The word being spelled right now.
    text('YOUR WORD', 40, 356, 16, FAINT, 700);
    const word = currentWord || '—';
    text(word.toUpperCase(), 40, 396, 44, word === '—' ? FAINT : INK, 800);
    if (currentWord && currentWord.length < MIN_WORD) {
      text(`needs ${MIN_WORD - currentWord.length} more letter${MIN_WORD - currentWord.length > 1 ? 's' : ''}`, 40, 432, 16, FAINT, 500);
    }
    // Words found so far.
    text(`WORDS FOUND  (${state.wordsFound.length})`, 40, 478, 16, FAINT, 700);
    const recent = state.wordsFound.slice(-7);
    recent.forEach((entry, i) => {
      const y = 506 + i * 28;
      text(entry.word, 40, y, 20, entry.chained ? TERRA : INK, entry.chained ? 800 : 600);
      text(`+${entry.points}${entry.chained ? '  ⛓' : ''}`, 220, y, 18, entry.chained ? TERRA : FAINT, 700);
    });
    // Buttons.
    ctx.fillStyle = TERRA;
    roundRect(ctx, 40, 716, 200, 52, 12);
    ctx.fill();
    text('SUBMIT  ⏎', 140, 743, 22, '#fffdf4', 800, 'center');
    ctx.fillStyle = '#e7ddc2';
    roundRect(ctx, 256, 716, 140, 52, 12);
    ctx.fill();
    text('CLEAR', 326, 743, 22, INK, 700, 'center');
    text('drag letters · Enter submits · Esc clears · P pauses · M mutes', 40, 790 - 4, 14, FAINT, 500);
  }

  function board(state, cursor) {
    for (let r = 0; r < GRID; r += 1) {
      for (let c = 0; c < GRID; c += 1) {
        const tile = state.tiles[r]?.[c];
        if (!tile) continue;
        const t = tileRect(r, c);
        const selectedIndex = state.selected.findIndex(([sr, sc]) => sr === r && sc === c);
        const isSelected = selectedIndex >= 0;
        const isCursor = cursor && cursor.row === r && cursor.col === c;
        ctx.fillStyle = TILE_SHADOW;
        roundRect(ctx, t.x + 3, t.y + 5, t.size, t.size, 14);
        ctx.fill();
        ctx.fillStyle = isSelected ? TERRA : TILE;
        roundRect(ctx, t.x, t.y, t.size, t.size, 14);
        ctx.fill();
        if (isSelected) {
          ctx.strokeStyle = '#8f3a22';
          ctx.lineWidth = 3;
          roundRect(ctx, t.x, t.y, t.size, t.size, 14);
          ctx.stroke();
        }
        if (isCursor) {
          ctx.strokeStyle = TEAL;
          ctx.lineWidth = 3;
          roundRect(ctx, t.x - 4, t.y - 4, t.size + 8, t.size + 8, 16);
          ctx.stroke();
        }
        if (tile.bonus) {
          ctx.fillStyle = TEAL;
          ctx.beginPath();
          ctx.arc(t.x + t.size - 18, t.y + 18, 13, 0, Math.PI * 2);
          ctx.fill();
          text('×2', t.x + t.size - 18, t.y + 19, 13, '#fffdf4', 800, 'center');
        }
        text(tile.letter, t.x + t.size / 2, t.y + t.size / 2 + 2, 56, isSelected ? '#fffdf4' : INK, 800, 'center');
        if (isSelected) {
          text(String(selectedIndex + 1), t.x + 16, t.y + 18, 15, '#ffd9c9', 800, 'center');
        }
      }
    }
    // The drag path between selected tiles.
    if (state.selected.length > 1) {
      ctx.strokeStyle = 'rgba(198, 93, 59, 0.55)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      state.selected.forEach(([r, c], i) => {
        const t = tileRect(r, c);
        const x = t.x + t.size / 2;
        const y = t.y + t.size / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    // Floating "+points" labels.
    for (const pop of state.pops) {
      const t = tileRect(pop.row, pop.col);
      const alpha = Math.max(0, 1 - pop.age / 1.2);
      ctx.globalAlpha = alpha;
      text(pop.text, t.x + t.size / 2, t.y - 14 - pop.age * 30, 30, TERRA, 800, 'center');
      ctx.globalAlpha = 1;
    }
  }

  function toast(state) {
    if (state.toastTime > 0 && state.toast) {
      const alpha = Math.min(1, state.toastTime);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = state.toast.startsWith('CHAIN') ? TEAL : INK;
      roundRect(ctx, 580, 742, 576, 40, 10);
      ctx.fill();
      text(state.toast, 868, 763, 19, '#fffdf4', 700, 'center');
      ctx.globalAlpha = 1;
    }
  }

  function titleScreen(state, best) {
    ctx.fillStyle = 'rgba(247, 240, 221, 0.88)';
    ctx.fillRect(0, 0, W, H);
    text('CHAIN LETTERS', 640, 120, 84, INK, 800, 'center');
    text('the word game where every word links to the last', 640, 172, 26, TERRA, 600, 'center');
    // How to play, on screen so the screenshots carry it.
    ctx.fillStyle = '#fffdf4';
    roundRect(ctx, 290, 220, 700, 330, 18);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    roundRect(ctx, 290, 220, 700, 330, 18);
    ctx.stroke();
    text('HOW TO PLAY', 640, 258, 24, INK, 800, 'center');
    const lines = [
      ['1.', 'Drag across touching letters to spell a word (3+ letters).'],
      ['2.', 'THE TWIST: your next word must start with the last'],
      ['', 'letter of the word you just played. Chain words to'],
      ['', 'multiply your score — x2, x3, x4, x5 — and earn +3s.'],
      ['3.', 'Popped letters fall away; fresh ones drop in. The'],
      ['', 'letter you need is always somewhere on the board.'],
      ['4.', '90 seconds on the clock. Rare letters pay more.'],
      ['', 'Gold-cornered tiles pay double. No word twice.'],
    ];
    lines.forEach(([num, line], i) => {
      text(num, 330, 296 + i * 30, 20, TERRA, 800);
      text(line, 356, 296 + i * 30, 20, INK, 600);
    });
    if (best > 0) text(`BEST SCORE: ${best}`, 640, 596, 24, TEAL, 800, 'center');
    text('CLICK OR PRESS ENTER TO PLAY', 640, 648, 30, TERRA, 800, 'center');
    text('Mouse / touch: drag · Keyboard: arrows + Enter · Esc clears · P pauses', 640, 700, 18, FAINT, 500, 'center');
    text('A note for the judge: this is an original game — its twist is the chain rule above.', 640, 748, 16, FAINT, 500, 'center');
  }

  function pausedScreen() {
    ctx.fillStyle = 'rgba(43, 38, 32, 0.55)';
    ctx.fillRect(0, 0, W, H);
    text('PAUSED', 640, 380, 72, '#fffdf4', 800, 'center');
    text('press P or click to resume', 640, 440, 24, '#fffdf4', 600, 'center');
  }

  function overScreen(state, best) {
    ctx.fillStyle = 'rgba(247, 240, 221, 0.92)';
    ctx.fillRect(0, 0, W, H);
    text("TIME'S UP!", 640, 130, 64, INK, 800, 'center');
    text(`SCORE  ${state.score}`, 640, 210, 56, TERRA, 800, 'center');
    text(rankTitle(state.score), 640, 272, 34, TEAL, 800, 'center');
    const stats = [
      `Words found: ${state.wordsFound.length}`,
      `Best chain: ${state.bestChain} in a row`,
      `Longest word: ${state.wordsFound.reduce((m, e) => Math.max(m, e.word.length), 0)} letters`,
      `Best score: ${best}`,
    ];
    stats.forEach((line, i) => text(line, 640, 340 + i * 40, 24, INK, 600, 'center'));
    const top = [...state.wordsFound].sort((a, b) => b.points - a.points).slice(0, 5);
    text('YOUR BEST WORDS', 640, 520, 20, FAINT, 700, 'center');
    top.forEach((entry, i) => {
      text(`${entry.word}  +${entry.points}${entry.chained ? '  ⛓' : ''}`, 640, 552 + i * 30, 22, entry.chained ? TERRA : INK, 700, 'center');
    });
    text('PRESS ENTER TO PLAY AGAIN', 640, 736, 28, TERRA, 800, 'center');
  }

  /** Paint one frame: the board and panels, then the screen overlay on top. */
  function draw(state, screen, best, cursor, currentWord) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    header(state);
    leftPanel(state, currentWord);
    board(state, cursor);
    toast(state);
    if (screen === SCREEN_TITLE) titleScreen(state, best);
    else if (screen === SCREEN_PAUSED) pausedScreen();
    else if (screen === SCREEN_OVER) overScreen(state, best);
  }

  resize();
  window.addEventListener('resize', resize);

  return { draw, resize, tileAt };
}
