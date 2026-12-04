// Input: drag across tiles with mouse or touch, or steer a cursor with the keyboard.
// The renderer owns the board's pixel geometry; input asks it which tile a point is on.
export const ACTION_CONFIRM = 'confirm'; // Enter / Space: submit the word
export const ACTION_CLEAR = 'clear'; // Escape / Backspace: clear the selection
export const ACTION_PAUSE = 'pause'; // P: pause
export const ACTION_START = 'start'; // Enter on the title screen: play

export function createInput(canvas, tileAt, callbacks) {
  let dragging = false;
  let cursor = { row: 2, col: 2 }; // the keyboard cursor's tile
  let cursorVisible = false;

  function pointToTile(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    return tileAt(x, y);
  }

  function onDown(event) {
    event.preventDefault();
    const tile = pointToTile(event);
    cursorVisible = false;
    if (!tile) {
      callbacks.onEmptyPress?.();
      return;
    }
    dragging = true;
    callbacks.onTileDown(tile.row, tile.col);
  }

  function onMove(event) {
    if (!dragging) return;
    event.preventDefault();
    const tile = pointToTile(event);
    if (tile) callbacks.onTileEnter(tile.row, tile.col);
  }

  function onUp(event) {
    if (!dragging) return;
    event.preventDefault();
    dragging = false;
    callbacks.onTileUp?.();
  }

  function onKey(event) {
    const key = event.key;
    if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      cursorVisible = true;
      if (key === 'ArrowUp') cursor.row = Math.max(0, cursor.row - 1);
      if (key === 'ArrowDown') cursor.row = Math.min(4, cursor.row + 1);
      if (key === 'ArrowLeft') cursor.col = Math.max(0, cursor.col - 1);
      if (key === 'ArrowRight') cursor.col = Math.min(4, cursor.col + 1);
      callbacks.onCursor?.(cursor.row, cursor.col);
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (cursorVisible) callbacks.onTileDown(cursor.row, cursor.col);
      else callbacks.onAction?.(ACTION_CONFIRM);
      return;
    }
    if (key === 'Escape' || key === 'Backspace') {
      event.preventDefault();
      callbacks.onAction?.(ACTION_CLEAR);
      return;
    }
    if (key === 'p' || key === 'P') {
      callbacks.onAction?.(ACTION_PAUSE);
    }
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onUp);
  window.addEventListener('keydown', onKey);

  return {
    get cursor() {
      return cursorVisible ? { ...cursor } : null;
    },
    stopDragging() {
      dragging = false;
    },
  };
}
