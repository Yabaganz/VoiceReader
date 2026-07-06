// main.js — entry point. Wires DOM events to the feature modules and
// kicks off the initial render. Loaded as <script type="module"> from
// index.html, so it runs after the other modules are available but
// before the page is necessarily fully parsed — hence the
// DOMContentLoaded listener at the bottom.
//
// This file intentionally contains *only* event wiring + startup
// sequencing. Anything stateful or reusable belongs in one of the
// feature modules (state/ui/speech/presets/history/upload) instead.

import { state, loadPersisted, persistSettings } from './state.js';
import { el } from './dom.js';
import {
  renderText,
  renderPlayback,
  syncControlsFromState,
  applyContrastUI,
  refreshDetectedLang,
  showUnsupported,
} from './ui.js';
import {
  loadVoices,
  speak,
  togglePause,
  stop,
  liveRestartIfSpeaking,
  initSpeechSupportCheck,
} from './speech.js';
import { savePreset, applyDyslexiaPreset, renderPresetsList } from './presets.js';
import { addHistory, clearHistory, renderHistoryList } from './history.js';
import { handleFileUpload } from './upload.js';

// Header button: Normal contrast -> High contrast -> Inverted -> Normal...
function cycleContrast() {
  state.contrast = state.contrast === 'normal' ? 'high' : state.contrast === 'high' ? 'inverted' : 'normal';
  applyContrastUI();
  persistSettings();
}

// Attach every DOM event listener the app needs. Called once from init().
function wireEvents() {
  // ---- Text editor ----
  el.textInput.addEventListener('input', () => {
    state.text = el.textInput.value;
    renderText();
    refreshDetectedLang();
  });

  // ---- Speed / Pitch / Volume sliders ----
  // `input` fires continuously while dragging — update state + the
  // numeric readout live. `change` (drag-release or a discrete keyboard
  // step) triggers a live restart of speech if currently playing, so the
  // new value is heard immediately rather than only applying on the
  // *next* Play press. (Deliberately not on `focus` — just tabbing to or
  // clicking a slider isn't a value change, and restarting speech from
  // that alone was surprising, especially while paused.)
  el.speedRange.addEventListener('input', () => {
    state.rate = parseFloat(el.speedRange.value);
    el.speedVal.textContent = state.rate.toFixed(1) + '\u00d7';
    persistSettings();
  });
  el.speedRange.addEventListener('change', liveRestartIfSpeaking);

  el.pitchRange.addEventListener('input', () => {
    state.pitch = parseFloat(el.pitchRange.value);
    el.pitchVal.textContent = state.pitch.toFixed(1);
    persistSettings();
  });
  el.pitchRange.addEventListener('change', liveRestartIfSpeaking);

  el.volRange.addEventListener('input', () => {
    state.volume = parseFloat(el.volRange.value);
    el.volVal.textContent = Math.round(state.volume * 100) + '%';
    persistSettings();
  });
  el.volRange.addEventListener('change', liveRestartIfSpeaking);

  // ---- Font size slider ----
  // Purely visual — doesn't affect playback, so no live-restart needed.
  el.fontRange.addEventListener('input', () => {
    state.fontSize = parseInt(el.fontRange.value, 10);
    el.fontVal.textContent = state.fontSize + 'px';
    el.textInput.style.fontSize = state.fontSize + 'px';
    el.previewBox.style.fontSize = state.fontSize + 'px';
    persistSettings();
  });

  // ---- Voice select ----
  el.voiceSelect.addEventListener('change', () => {
    state.voiceURI = el.voiceSelect.value;
    persistSettings();
    liveRestartIfSpeaking();
  });

  // ---- Accessibility toggles ----
  el.highlightToggle.addEventListener('change', () => {
    state.highlight = el.highlightToggle.checked;
    persistSettings();
    if (!state.highlight) {
      // Turning highlighting off mid-speech: drop the highlight range
      // immediately so renderText() falls back to the plain textarea.
      state.highlightRange = null;
      renderText();
    }
  });

  el.dyslexiaToggle.addEventListener('change', () => {
    state.dyslexia = el.dyslexiaToggle.checked;
    document.body.setAttribute('data-dyslexia', state.dyslexia);
    el.mainCard.classList.toggle('dyslexia-card', state.dyslexia);
    persistSettings();
  });

  el.autoLangToggle.addEventListener('change', () => {
    state.autoLang = el.autoLangToggle.checked;
    el.voiceSelect.disabled = state.autoLang; // manual voice picking only makes sense when auto-match is off
    el.autoLangNote.style.display = state.autoLang ? 'block' : 'none';
    refreshDetectedLang();
    persistSettings();
    liveRestartIfSpeaking();
  });

  // ---- Playback transport ----
  el.playBtn.addEventListener('click', () => speak(addHistory));
  el.pauseBtn.addEventListener('click', togglePause);
  el.stopBtn.addEventListener('click', stop);

  // ---- Presets / history / contrast ----
  el.savePresetBtn.addEventListener('click', savePreset);
  el.tuneDyslexiaBtn.addEventListener('click', applyDyslexiaPreset);
  el.clearHistoryBtn.addEventListener('click', clearHistory);

  el.contrastBtn.addEventListener('click', cycleContrast);

  // ---- File upload ----
  // The visible "Upload file" button just proxies a click onto the
  // hidden native <input type="file">, which gives us the OS file
  // picker for free while letting us style our own button.
  el.uploadBtn.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleFileUpload(f);
    el.fileInput.value = ''; // reset so selecting the *same* file again still fires "change"
  });
}

// App startup sequence: load persisted data, paint the initial UI, then
// check for Web Speech API support before wiring events.
function init() {
  loadPersisted();
  el.textInput.value = state.text;

  syncControlsFromState();
  renderText();
  renderPlayback();
  renderPresetsList();
  renderHistoryList();
  refreshDetectedLang();

  const ok = initSpeechSupportCheck();
  if (!ok) {
    // No Web Speech API at all (very old/unusual browser) — show the
    // warning card and leave playback controls disabled.
    showUnsupported();
    renderPlayback();
  } else {
    loadVoices();
    // Chrome (and others) sometimes report an empty voice list on the
    // very first call and only populate it asynchronously shortly after,
    // even though `onvoiceschanged` doesn't always fire reliably for
    // that initial population. A short delayed retry covers that gap.
    setTimeout(loadVoices, 150);
  }

  wireEvents();
}

document.addEventListener('DOMContentLoaded', init);
