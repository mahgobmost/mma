// Undo in the page editor.
//
// Three changes and three undos have to land exactly on the state the page opened with. The editor kept
// its stacks in two `useState`s and pushed from inside a state updater — a side effect in a function React
// is allowed to run twice, which is how a stack ends up with the same step in it twice and «تراجع» walks
// back past the change it was supposed to stop at.
//
// So the stacks are plain arrays and these functions are the only thing that moves them.
export const HISTORY_LIMIT = 50;

/** One change: what was there becomes history, and the redo path is dropped — a new edit is a new future. */
export function pushHistory<T>(past: T[], present: T, limit = HISTORY_LIMIT): T[] {
  return [...past.slice(-(limit - 1)), present];
}

/** «تراجع»: back one step, and the step we left becomes the first thing «إعادة» returns to. */
export function stepBack<T>(past: T[], present: T, future: T[], limit = HISTORY_LIMIT): { past: T[]; present: T; future: T[] } | null {
  const previous = past[past.length - 1];
  if (previous === undefined) return null;
  return { past: past.slice(0, -1), present: previous, future: [present, ...future].slice(0, limit) };
}

/** «إعادة»: forward one step, and what we left goes back on the undo stack. */
export function stepForward<T>(past: T[], present: T, future: T[], limit = HISTORY_LIMIT): { past: T[]; present: T; future: T[] } | null {
  const next = future[0];
  if (next === undefined) return null;
  return { past: pushHistory(past, present, limit), present: next, future: future.slice(1) };
}
