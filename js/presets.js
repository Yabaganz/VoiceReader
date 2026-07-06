// presets.js — save/apply/delete reading presets.
// A preset is a named snapshot of the voice/speed/pitch/volume +
// accessibility toggles, so a user can switch between "moods" (e.g. a
// fast voice for skimming vs. a slow dyslexia-friendly one) in one tap.

import { state, persistPresets, persistSettings } from './state.js';
import { el } from './dom.js';
import { renderPresets, syncControlsFromState } from './ui.js';
import { restartFromCurrent } from './speech.js';

// Save the current control values as a new preset, named from the
// preset-name input (or auto-numbered if left blank).
export function savePreset() {
  const name = el.presetName.value.trim() || `Preset ${state.presets.length + 1}`;
  state.presets.push({
    id: crypto.randomUUID(),
    name,
    rate: state.rate,
    pitch: state.pitch,
    volume: state.volume,
    voiceURI: state.voiceURI,
    dyslexia: state.dyslexia,
    highlight: state.highlight,
    autoLang: state.autoLang,
  });
  el.presetName.value = '';
  persistPresets();
  renderPresetsList();
}

// Apply a saved preset's settings to the live controls. If something is
// currently being read aloud, restart it from the current word so the
// new voice/rate/etc. take effect immediately rather than waiting for
// the next Play press.
export function applyPreset(id) {
  const p = state.presets.find((x) => x.id === id);
  if (!p) return;
  state.rate = p.rate;
  state.pitch = p.pitch;
  state.volume = p.volume;
  state.voiceURI = p.voiceURI;
  state.dyslexia = p.dyslexia;
  state.highlight = p.highlight;
  state.autoLang = p.autoLang;

  syncControlsFromState();
  persistSettings();
  if (state.isSpeaking) restartFromCurrent();
}

// Remove a preset by id and persist the updated list.
export function deletePreset(id) {
  state.presets = state.presets.filter((p) => p.id !== id);
  persistPresets();
  renderPresetsList();
}

// One-click shortcut behind the "Tune for dyslexia" button: turns on
// dyslexia mode + highlighting and slows the reading rate slightly,
// without needing the user to save/apply a preset for it.
export function applyDyslexiaPreset() {
  state.dyslexia = true;
  state.rate = 0.85;
  state.pitch = 1;
  state.highlight = true;

  syncControlsFromState();
  persistSettings();
  if (state.isSpeaking) restartFromCurrent();
}

// Re-render the presets list, wiring each row's Apply/Delete buttons to
// the functions above. Exported so main.js can call it once at startup.
export function renderPresetsList() {
  renderPresets({ onApply: applyPreset, onDelete: deletePreset });
}
