// history.js — add/load/delete/clear reading history entries.
// Every time a reading finishes starting (see speech.js's `onSpoken`
// callback), the full text gets logged here so the user can revisit
// something they read recently without retyping or re-uploading it.

import { state, persistHistory, clearHistoryStorage } from './state.js';
import { el } from './dom.js';
import { renderHistory, renderText, refreshDetectedLang } from './ui.js';
import { detectLang } from './lang-detect.js';

// Add a piece of text to history. Called by speech.js right after a
// fresh (non-restart) reading starts.
//
// - De-duplicates by exact text match (re-reading the same passage
//   bumps it to the top instead of creating a second entry).
// - Caps the list at the most recent 20 items.
export function addHistory(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return;

  state.history = state.history.filter((h) => h.text !== trimmed);
  state.history.unshift({
    id: crypto.randomUUID(),
    preview: trimmed.slice(0, 80), // short snippet shown in the list row
    text: trimmed, // full text, restored verbatim by loadHistoryItem
    at: Date.now(),
    chars: trimmed.length,
    lang: detectLang(trimmed),
  });
  state.history = state.history.slice(0, 20);

  persistHistory();
  renderHistoryList();
}

// Load a past entry's text back into the editor (does not auto-play —
// the user presses Play themselves, same as pasting text manually).
export function loadHistoryItem(id) {
  const h = state.history.find((x) => x.id === id);
  if (!h) return;
  state.text = h.text;
  el.textInput.value = state.text;
  renderText();
  refreshDetectedLang();
}

// Remove a single history entry by id.
export function deleteHistoryItem(id) {
  state.history = state.history.filter((h) => h.id !== id);
  persistHistory();
  renderHistoryList();
}

// Wipe the entire history list (the "Clear all" button).
export function clearHistory() {
  state.history = [];
  clearHistoryStorage();
  renderHistoryList();
}

// Re-render the history list, wiring each row's Load/Delete buttons to
// the functions above. Exported so main.js can call it once at startup.
export function renderHistoryList() {
  renderHistory({ onLoad: loadHistoryItem, onDelete: deleteHistoryItem });
}
