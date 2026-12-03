// Wordfuse Reactor — input: clicking tiles, typing letters, and the
// keys that spell, undo and clear. Selection is a list of tile ids in
// the order the player picked them; each tile may be used once per word.
export function newSelection() {
  return { ids: [] };
}

export function selectionWord(selection, tilesById) {
  return selection.ids.map((id) => tilesById.get(id).letter).join('');
}

export function canAdd(selection, id) {
  return !selection.ids.includes(id);
}

// Click a tile: add it; tap the last picked tile to undo one letter;
// tap a tile picked earlier to trim the word back before that tile.
export function clickTile(selection, id) {
  const at = selection.ids.indexOf(id);
  if (at !== -1) {
    const wasLast = at === selection.ids.length - 1;
    selection.ids.length = at;
    return wasLast ? 'removed' : 'trimmed';
  }
  selection.ids.push(id);
  return 'added';
}

// Type a letter: pick the first still-unused tile carrying it.
// Returns the tile id, or null when no such tile is on the tray —
// the caller uses the null to tell the player the letter is missing.
export function typeLetter(selection, letter, tiles) {
  const upper = letter.toUpperCase();
  const tile = tiles.find((t) => t.letter === upper && !selection.ids.includes(t.id));
  if (!tile) return null;
  selection.ids.push(tile.id);
  return tile.id;
}

export function undoLast(selection) {
  selection.ids.pop();
}

export function clearSelection(selection) {
  selection.ids.length = 0;
}

// Wire the keyboard. Returns a cleanup function. `hooks` carries the
// actions the game provides: type, spell, undo, clear, and start.
// Enter starts the round from the start screen (the start hook
// reports whether it started one) and spells a word during play.
export function bindKeyboard(hooks) {
  function onKey(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;
    if (key === 'Enter') {
      event.preventDefault();
      if (hooks.start && hooks.start()) return;
      hooks.spell();
    } else if (key === 'Backspace') {
      event.preventDefault();
      hooks.undo();
    } else if (key === 'Escape') {
      hooks.clear();
    } else if (/^[a-zA-Z]$/.test(key)) {
      hooks.type(key);
    }
  }
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
