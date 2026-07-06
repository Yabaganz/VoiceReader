// storage.js — thin wrapper around localStorage. No app logic lives here,
// just key names and safe get/set/parse helpers.

// The ".v1" suffix lets a future breaking change to the stored shape
// bump to ".v2" without needing to migrate or crash on old data — old
// keys are simply ignored and the app starts fresh for that piece of state.
export const KEYS = {
  PRESETS: 'voicereader.presets.v1',
  SETTINGS: 'voicereader.settings.v1',
  HISTORY: 'voicereader.history.v1',
};

// Read + JSON.parse a key, returning `fallback` if it's missing, or if
// the stored value is corrupted/unparsable for any reason.
export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// JSON.stringify + write a key.
export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage can throw (quota, privacy mode) — fail silently,
    // the app still works for the current session.
  }
}

// Delete a single key (used by "Clear history").
export function removeKey(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
