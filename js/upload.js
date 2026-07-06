// upload.js — wires the upload button/input to extract-text.js, and
// implements "uploading while speaking interrupts and auto-plays" behavior:
// if the user uploads a new file while something is already being read,
// the current reading stops immediately (don't wait for extraction) and
// the newly extracted text starts playing automatically once it's ready.

import { state } from './state.js';
import { el } from './dom.js';
import { extractTextFromFile } from './extract-text.js';
import { renderText, refreshDetectedLang } from './ui.js';
import { interruptForUpload, speakFrom } from './speech.js';
import { addHistory } from './history.js';

const MAX_BYTES = 50 * 1024 * 1024; // 50MB

// Entry point called from main.js's file input "change" handler.
export async function handleFileUpload(file) {
  if (!file) return;
  if (file.size > MAX_BYTES) {
    alert('File too large. Please use a file under 50 MB.');
    return;
  }

  // If something is already being read aloud, stop it right away rather
  // than waiting for extraction (which can take a few seconds for large
  // PDFs or OCR) to finish first. `wasSpeaking` is remembered so we know
  // whether to auto-play the new text once it's extracted.
  const wasSpeaking = interruptForUpload();

  try {
    state.extracting = true;
    el.uploadLabel.textContent = 'Reading…';
    el.uploadBtn.disabled = true;

    const { text: extracted, note } = await extractTextFromFile(file);
    if (!extracted.trim()) {
      alert("Couldn't find any readable text in that file." + (note ? `\n\n${note}` : ''));
      return;
    }

    // Flag the pending auto-play *before* setting state.text, so if
    // anything else were listening for text changes it would see the
    // flag already set. (Here we just call speakFrom directly below,
    // but keeping this order matches the original React version's
    // "set ref, then update state" pattern that this app evolved from.)
    if (wasSpeaking) state.pendingAutoPlay = true;
    state.text = extracted;
    el.textInput.value = state.text;
    renderText();
    refreshDetectedLang();

    if (state.pendingAutoPlay) {
      state.pendingAutoPlay = false;
      speakFrom(0, { onSpoken: addHistory });
    }
  } catch (err) {
    alert(err && err.message ? err.message : 'Failed to read that file. Please try a different format.');
  } finally {
    state.extracting = false;
    el.uploadLabel.textContent = 'Upload file';
    el.uploadBtn.disabled = false;
  }
}
