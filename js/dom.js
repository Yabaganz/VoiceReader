// dom.js — central place that grabs every element the app touches.
// Other modules import `el` instead of re-querying the DOM, which keeps
// document.getElementById() calls in exactly one place and makes it easy
// to see, at a glance, every node the app depends on.

function $(id) {
  return document.getElementById(id);
}

export const el = {
  // Text editor + live highlighted preview shown while speaking
  textInput: $('textInput'),
  previewBox: $('previewBox'),
  charCount: $('charCount'),
  detectedPill: $('detectedPill'), // "Detected: en" badge

  // Voice picker + its "auto language match is on" helper note
  voiceSelect: $('voiceSelect'),
  autoLangNote: $('autoLangNote'),

  // Sliders (speed/pitch/volume/font size) and their numeric readouts
  speedRange: $('speedRange'),
  pitchRange: $('pitchRange'),
  volRange: $('volRange'),
  fontRange: $('fontRange'),
  speedVal: $('speedVal'),
  pitchVal: $('pitchVal'),
  volVal: $('volVal'),
  fontVal: $('fontVal'),

  // Accessibility toggles
  highlightToggle: $('highlightToggle'),
  dyslexiaToggle: $('dyslexiaToggle'),
  autoLangToggle: $('autoLangToggle'),

  // Playback transport controls + status indicator
  playBtn: $('playBtn'),
  pauseBtn: $('pauseBtn'),
  stopBtn: $('stopBtn'),
  playLabel: $('playLabel'), // text inside Play button ("Play" / "Restart")
  pauseLabel: $('pauseLabel'), // text inside Pause button ("Pause" / "Resume")
  statusDot: $('statusDot'), // colored dot: idle / speaking / paused
  statusText: $('statusText'),

  // Reading presets card
  presetName: $('presetName'),
  savePresetBtn: $('savePresetBtn'),
  presetList: $('presetList'),
  presetEmpty: $('presetEmpty'),

  // Reading history card
  historyList: $('historyList'),
  historyEmpty: $('historyEmpty'),
  historyCount: $('historyCount'),
  clearHistoryBtn: $('clearHistoryBtn'),

  // "Tune for dyslexia" one-click preset button
  tuneDyslexiaBtn: $('tuneDyslexiaBtn'),

  // Header contrast toggle (Normal -> High contrast -> Inverted)
  contrastBtn: $('contrastBtn'),
  contrastLabel: $('contrastLabel'),

  // File upload button + hidden native <input type="file">
  uploadBtn: $('uploadBtn'),
  uploadLabel: $('uploadLabel'), // "Upload file" / "Reading…"
  fileInput: $('fileInput'),

  // Fallback UI for browsers without the Web Speech API
  unsupportedCard: $('unsupportedCard'),
  mainCard: $('mainCard'), // the big card wrapping the text editor + controls
};
