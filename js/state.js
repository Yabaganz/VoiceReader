// state.js — single shared mutable state object plus load/save helpers.
// Every other module imports `state` from here rather than holding its
// own copy, so there's exactly one source of truth.

import { KEYS, readJSON, writeJSON, removeKey } from './storage.js';

const SAMPLE =
  'Welcome to VoiceReader. Paste or type any text here, choose a voice, then press Play. ' +
  'Adjust the speed and pitch sliders to find what feels most comfortable to listen to.';

export const state = {
  // The text currently in the editor / being read aloud.
  text: SAMPLE,

  // Voice + playback controls. `voices` is populated from
  // speechSynthesis.getVoices() once the browser reports them.
  voices: [],
  voiceURI: '', // selected voice's unique URI (SpeechSynthesisVoice.voiceURI)
  rate: 1, // 0.5 - 2
  pitch: 1, // 0 - 2
  volume: 1, // 0 - 1
  fontSize: 16, // px, applies to textarea + highlighted preview

  // Live playback status, reflected in the status dot/text and button labels.
  isSpeaking: false,
  isPaused: false,
  supported: true, // false if the browser has no Web Speech API at all

  // Accessibility / behavior toggles.
  highlight: true, // word-by-word highlighting while speaking
  dyslexia: false, // dyslexia-friendly font + spacing + background
  autoLang: true, // auto-pick a voice matching the detected language
  contrast: 'normal', // normal | high | inverted — cycled by the header button

  detectedLang: null, // best-guess language tag from lang-detect.js, e.g. "en"
  highlightRange: null, // { start, end } character range currently highlighted, or null

  // Persisted collections (see storage.js / loadPersisted below).
  presets: [],
  history: [],
  extracting: false, // true while a file upload is being parsed

  // ---- Playback-engine bookkeeping (read/written by speech.js only) ----
  utter: null, // the SpeechSynthesisUtterance currently playing
  isRestarting: false, // true during a deliberate cancel+restart, so the
  // utterance's onend/onerror handlers know to ignore that particular
  // "end" event rather than treating it as playback finishing naturally
  spokenOffset: 0, // absolute char offset of the last word boundary reached
  baseOffset: 0, // absolute char offset where the *current chunk* starts
  pendingAutoPlay: false, // set by upload.js when a new upload should
  // auto-play as soon as its extracted text lands in `state.text`
  chunks: [], // queued text chunks for the current reading (see speech.js
  // for why long text is split into chunks before being spoken)
  chunkIndex: 0, // index of the chunk currently playing
};

// Load everything persisted from a previous session into `state`.
// Called once on startup (see main.js). Each field is type-checked
// before being applied so a corrupted/old localStorage value can't put
// the app into a broken state.
export function loadPersisted() {
  state.presets = readJSON(KEYS.PRESETS, []);
  state.history = readJSON(KEYS.HISTORY, []);

  const s = readJSON(KEYS.SETTINGS, null);
  if (s) {
    if (typeof s.rate === 'number') state.rate = s.rate;
    if (typeof s.pitch === 'number') state.pitch = s.pitch;
    if (typeof s.volume === 'number') state.volume = s.volume;
    if (typeof s.voiceURI === 'string') state.voiceURI = s.voiceURI;
    if (typeof s.dyslexia === 'boolean') state.dyslexia = s.dyslexia;
    if (typeof s.highlight === 'boolean') state.highlight = s.highlight;
    if (typeof s.autoLang === 'boolean') state.autoLang = s.autoLang;
    if (typeof s.fontSize === 'number') state.fontSize = s.fontSize;
    if (['normal', 'high', 'inverted'].includes(s.contrast)) state.contrast = s.contrast;
  }
}

// Save the current control settings. Called after every settings change
// (sliders, toggles, voice selection, contrast) so a reload picks up
// right where the user left off.
export function persistSettings() {
  writeJSON(KEYS.SETTINGS, {
    rate: state.rate,
    pitch: state.pitch,
    volume: state.volume,
    voiceURI: state.voiceURI,
    dyslexia: state.dyslexia,
    highlight: state.highlight,
    autoLang: state.autoLang,
    fontSize: state.fontSize,
    contrast: state.contrast,
  });
}

// Save the current list of saved presets (see presets.js).
export function persistPresets() {
  writeJSON(KEYS.PRESETS, state.presets);
}

// Save the current reading history (see history.js).
export function persistHistory() {
  writeJSON(KEYS.HISTORY, state.history);
}

// Wipe history from localStorage entirely (used by "Clear all").
export function clearHistoryStorage() {
  removeKey(KEYS.HISTORY);
}
