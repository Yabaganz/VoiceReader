// ui.js — all DOM rendering. Pure-ish: reads from `state`, writes to `el`.
// No event listeners live here (those are wired in main.js) and no
// speechSynthesis calls (those live in speech.js). Keeping rendering
// separate from event-wiring and playback logic means any of the three
// can change without touching the other two.

import { el } from './dom.js';
import { state } from './state.js';
import { detectLang } from './lang-detect.js';

// Escape user-provided text before injecting it into innerHTML, so a
// pasted/uploaded document containing "<" or "&" can't break the markup
// (or, worse, inject HTML).
export function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Render either the plain textarea (idle / not highlighting) or the
// read-only highlighted preview (while speaking with highlighting on).
// Swapping the whole element rather than mutating the textarea's value
// lets us safely render a <mark> around the current word.
export function renderText() {
  el.charCount.textContent = state.text.length.toLocaleString();

  if (state.isSpeaking && state.highlight && state.highlightRange) {
    el.previewBox.style.display = 'block';
    el.textInput.style.display = 'none';
    el.previewBox.style.fontSize = state.fontSize + 'px';
    const { start, end } = state.highlightRange;
    const before = escapeHtml(state.text.slice(0, start));
    const mid = escapeHtml(state.text.slice(start, end));
    const after = escapeHtml(state.text.slice(end));
    el.previewBox.innerHTML = before + '<mark>' + mid + '</mark>' + after;
  } else {
    el.previewBox.style.display = 'none';
    el.textInput.style.display = 'block';
  }
}

// Sync the Play/Pause/Stop buttons and the status dot/text with
// state.isSpeaking / state.isPaused. Called by speech.js after every
// playback state change.
export function renderPlayback() {
  el.playBtn.disabled = !state.supported || !state.text.trim();
  el.pauseBtn.disabled = !state.isSpeaking;
  el.stopBtn.disabled = !state.isSpeaking;
  el.playLabel.textContent = state.isSpeaking ? 'Restart' : 'Play';
  el.pauseLabel.textContent = state.isPaused ? 'Resume' : 'Pause';

  el.statusDot.className = 'dot' + (state.isSpeaking ? (state.isPaused ? ' paused' : ' speaking') : '');
  el.statusText.textContent = state.isSpeaking ? (state.isPaused ? 'Paused' : 'Speaking') : 'Idle';
}

// Rebuild the presets <ul> from state.presets.
// `handlers` = { onApply(id), onDelete(id) } — passed in by presets.js so
// this module never has to import presets.js directly (avoids a circular
// dependency and keeps ui.js purely about rendering).
export function renderPresets(handlers) {
  if (state.presets.length === 0) {
    el.presetList.style.display = 'none';
    el.presetEmpty.style.display = 'block';
    return;
  }
  el.presetEmpty.style.display = 'none';
  el.presetList.style.display = 'block';
  el.presetList.innerHTML = '';

  state.presets.forEach((p) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="li-main">
        <div class="li-title">${escapeHtml(p.name)}</div>
        <div class="li-meta">${p.rate.toFixed(1)}\u00d7 speed \u00b7 pitch ${p.pitch.toFixed(1)} \u00b7 vol ${Math.round(
          p.volume * 100,
        )}%${p.dyslexia ? ' \u00b7 dyslexia' : ''}${p.autoLang ? ' \u00b7 auto-lang' : ''}</div>
      </div>
      <div class="li-actions">
        <button class="btn-secondary btn-sm" data-act="apply">Apply</button>
        <button class="btn-ghost icon-btn" data-act="del" aria-label="Delete preset">
          <svg class="ic" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>`;
    li.querySelector('[data-act="apply"]').addEventListener('click', () => handlers.onApply(p.id));
    li.querySelector('[data-act="del"]').addEventListener('click', () => handlers.onDelete(p.id));
    el.presetList.appendChild(li);
  });
}

// Rebuild the history <ul> from state.history.
// `handlers` = { onLoad(id), onDelete(id) } — same pattern as renderPresets.
export function renderHistory(handlers) {
  el.historyCount.textContent = state.history.length;
  el.clearHistoryBtn.style.display = state.history.length ? 'inline-flex' : 'none';

  if (state.history.length === 0) {
    el.historyList.style.display = 'none';
    el.historyEmpty.style.display = 'block';
    return;
  }
  el.historyEmpty.style.display = 'none';
  el.historyList.style.display = 'block';
  el.historyList.innerHTML = '';

  state.history.forEach((h) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="li-main">
        <div class="li-title">${escapeHtml(h.preview)}</div>
        <div class="li-meta">${new Date(h.at).toLocaleString()} \u00b7 ${h.chars.toLocaleString()} chars${
          h.lang ? ' \u00b7 ' + h.lang : ''
        }</div>
      </div>
      <div class="li-actions">
        <button class="btn-secondary btn-sm" data-act="load">Load</button>
        <button class="btn-ghost icon-btn" data-act="del" aria-label="Delete history item">
          <svg class="ic" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>`;
    li.querySelector('[data-act="load"]').addEventListener('click', () => handlers.onLoad(h.id));
    li.querySelector('[data-act="del"]').addEventListener('click', () => handlers.onDelete(h.id));
    el.historyList.appendChild(li);
  });
}

// Re-run language detection on the current text and show/hide the
// "Detected: xx" badge accordingly. Called whenever the text changes
// (typing, upload, loading from history) and whenever auto-lang is
// toggled.
export function refreshDetectedLang() {
  state.detectedLang = detectLang(state.text);
  if (state.autoLang && state.detectedLang) {
    el.detectedPill.style.display = 'inline-block';
    el.detectedPill.textContent = 'Detected: ' + state.detectedLang;
  } else {
    el.detectedPill.style.display = 'none';
  }
}

// Group the available SpeechSynthesisVoice list by language tag, sorted
// alphabetically — used to render <optgroup>s in the voice <select>.
export function groupedVoices() {
  const map = new Map();
  for (const v of state.voices) {
    const lang = v.lang || 'other';
    if (!map.has(lang)) map.set(lang, []);
    map.get(lang).push(v);
  }
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

// Rebuild the voice <select> options from state.voices. Called whenever
// the browser reports a (possibly updated) voice list.
export function renderVoiceSelect() {
  el.voiceSelect.innerHTML = '';
  for (const [lang, vs] of groupedVoices()) {
    const group = document.createElement('optgroup');
    group.label = lang;
    for (const v of vs) {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = v.name;
      group.appendChild(opt);
    }
    el.voiceSelect.appendChild(group);
  }
  el.voiceSelect.value = state.voiceURI;
  el.voiceSelect.disabled = state.autoLang;
}

// Push every value in `state` back onto its corresponding control.
// Needed after bulk state changes that don't go through individual
// input events — e.g. applying a preset, loading persisted settings on
// startup, or the "tune for dyslexia" shortcut.
export function syncControlsFromState() {
  el.speedRange.value = state.rate;
  el.speedVal.textContent = state.rate.toFixed(1) + '\u00d7';
  el.pitchRange.value = state.pitch;
  el.pitchVal.textContent = state.pitch.toFixed(1);
  el.volRange.value = state.volume;
  el.volVal.textContent = Math.round(state.volume * 100) + '%';
  el.fontRange.value = state.fontSize;
  el.fontVal.textContent = state.fontSize + 'px';

  el.highlightToggle.checked = state.highlight;
  el.dyslexiaToggle.checked = state.dyslexia;
  el.autoLangToggle.checked = state.autoLang;

  el.voiceSelect.value = state.voiceURI;
  el.voiceSelect.disabled = state.autoLang;
  el.autoLangNote.style.display = state.autoLang ? 'block' : 'none';

  document.body.setAttribute('data-dyslexia', state.dyslexia);
  el.mainCard.classList.toggle('dyslexia-card', state.dyslexia);
  el.textInput.style.fontSize = state.fontSize + 'px';

  applyContrastUI();
}

// Apply the current contrast mode to <body> (normal/high/inverted — see
// the [data-contrast] CSS rules in styles.css) and update the header
// button's label.
export function applyContrastUI() {
  document.body.setAttribute('data-contrast', state.contrast);
  el.contrastLabel.textContent =
    state.contrast === 'high' ? 'High contrast' : state.contrast === 'inverted' ? 'Inverted' : 'Normal contrast';
}

// Reveal the "your browser doesn't support the Web Speech API" warning
// card. Called once at startup if speechSynthesis isn't available.
export function showUnsupported() {
  el.unsupportedCard.style.display = 'block';
}
