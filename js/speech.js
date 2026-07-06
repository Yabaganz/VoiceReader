// speech.js — everything that talks to window.speechSynthesis.
// Mutates `state` directly and calls back into ui.js to re-render after
// each state change, so callers (main.js, presets.js, history.js) just
// call speak()/stop()/etc. without re-implementing playback logic.
//
// IMPORTANT: most browser TTS engines (notably Chrome) silently fail to
// speak an utterance once its text passes a certain length — no error
// event, nothing audible, it just never starts. There's no official
// limit to check against; it varies by browser/OS/voice. To sidestep
// it entirely, long text is split into small chunks (breaking at
// sentence/whitespace boundaries) and spoken back-to-back as a queue,
// chained via `onend`. This is invisible to the listener and to every
// caller of speak()/speakFrom() — they still just get one continuous
// reading with working pause/resume/stop/highlight.

import { state } from './state.js';
import { el } from './dom.js';
import { renderPlayback, renderText, renderVoiceSelect } from './ui.js';

// Conservative chunk size — comfortably under every known browser/OS
// utterance-length limit while still being long enough that the seam
// between chunks isn't perceptible.
const MAX_CHUNK_LEN = 220;

export function loadVoices() {
  if (!('speechSynthesis' in window)) {
    state.supported = false;
    return;
  }
  const list = window.speechSynthesis.getVoices();
  if (!list.length) return;

  state.voices = list;
  if (!(state.voiceURI && state.voices.some((v) => v.voiceURI === state.voiceURI))) {
    const en = state.voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    state.voiceURI = (en || state.voices[0]).voiceURI;
  }
  renderVoiceSelect();
}

function pickVoiceForLang(lang) {
  const lc = lang.toLowerCase();
  return (
    state.voices.find((v) => v.lang.toLowerCase().startsWith(lc) && v.default) ||
    state.voices.find((v) => v.lang.toLowerCase().startsWith(lc + '-')) ||
    state.voices.find((v) => v.lang.toLowerCase().startsWith(lc))
  );
}

/**
 * Split `text` (starting at `startOffset`) into small chunks safe for
 * speechSynthesis, preferring to break at sentence ends, then at
 * whitespace, so words are never split mid-way. Each chunk records its
 * absolute offset into the original text so highlighting still works
 * seamlessly across chunk boundaries.
 */
function buildChunks(text, startOffset) {
  const chunks = [];
  const len = text.length;
  let i = Math.max(0, Math.min(startOffset, len));

  while (i < len) {
    while (i < len && /\s/.test(text[i])) i++; // skip leading whitespace
    if (i >= len) break;

    let end = Math.min(i + MAX_CHUNK_LEN, len);
    if (end < len) {
      let cut = -1;
      // Prefer breaking right after sentence-ending punctuation.
      for (let j = end; j > i; j--) {
        if (/[.!?]/.test(text[j - 1]) && /\s/.test(text[j] || ' ')) {
          cut = j;
          break;
        }
      }
      // Otherwise break at the nearest whitespace.
      if (cut === -1) {
        for (let j = end; j > i; j--) {
          if (/\s/.test(text[j])) {
            cut = j;
            break;
          }
        }
      }
      if (cut > i) end = cut;
    }

    chunks.push({ text: text.slice(i, end), offset: i });
    i = end;
  }
  return chunks;
}

function finishPlayback() {
  state.isSpeaking = false;
  state.isPaused = false;
  state.highlightRange = null;
  renderPlayback();
  renderText();
}

function speakChunk() {
  const chunk = state.chunks[state.chunkIndex];
  if (!chunk) {
    finishPlayback();
    return;
  }

  const u = new SpeechSynthesisUtterance(chunk.text);

  let chosen = state.voices.find((v) => v.voiceURI === state.voiceURI);
  if (state.autoLang && state.detectedLang) {
    const match = pickVoiceForLang(state.detectedLang);
    if (match) chosen = match;
  }
  if (chosen) u.voice = chosen;
  u.rate = state.rate;
  u.pitch = state.pitch;
  u.volume = state.volume;

  state.baseOffset = chunk.offset;
  state.spokenOffset = chunk.offset;

  u.onstart = () => {
    state.isSpeaking = true;
    state.isPaused = false;
    renderPlayback();
  };
  u.onend = () => {
    if (state.isRestarting) return;
    state.chunkIndex += 1;
    if (state.chunkIndex < state.chunks.length) {
      speakChunk();
    } else {
      finishPlayback();
    }
  };
  u.onerror = () => {
    if (state.isRestarting) return;
    finishPlayback();
  };
  u.onboundary = (e) => {
    const localStart = e.charIndex || 0;
    const absStart = state.baseOffset + localStart;
    let localEnd = localStart + (e.charLength || 0);
    if (localEnd <= localStart) {
      const rest = chunk.text.slice(localStart);
      const m = rest.match(/\S+/);
      localEnd = localStart + (m ? m[0].length : 0);
    }
    state.spokenOffset = absStart;
    if (!state.highlight) return;
    if (e.name && e.name !== 'word') return;
    state.highlightRange = { start: absStart, end: state.baseOffset + localEnd };
    renderText();
  };

  state.utter = u;
  // A brief defer before calling speak(). This works around a known
  // Chrome quirk where speak() invoked in the same tick as a preceding
  // cancel() (as happens on every restart — see speakFrom) can silently
  // produce no audio at all, with no error event fired. The delay is
  // imperceptible for normal chunk-to-chunk queueing too.
  setTimeout(() => window.speechSynthesis.speak(u), 0);
}

/**
 * Speak `state.text` starting from a character offset.
 * @param {number} startOffset
 * @param {{ skipHistory?: boolean, onSpoken?: (text: string) => void }} [opts]
 */
export function speakFrom(startOffset, opts = {}) {
  if (!state.supported || !state.text.trim()) return;
  const clamped = Math.max(0, Math.min(startOffset, state.text.length));
  if (!state.text.slice(clamped).trim()) return;

  window.speechSynthesis.cancel();
  state.chunks = buildChunks(state.text, clamped);
  state.chunkIndex = 0;
  if (!state.chunks.length) return;

  if (!opts.skipHistory && opts.onSpoken) opts.onSpoken(state.text);
  speakChunk();
}

export function speak(onSpoken) {
  speakFrom(0, { onSpoken });
}

export function restartFromCurrent() {
  if (!state.isSpeaking) return;
  state.isRestarting = true;
  speakFrom(state.spokenOffset, { skipHistory: true });
  setTimeout(() => {
    state.isRestarting = false;
  }, 50);
}

export function liveRestartIfSpeaking() {
  // Only restart if actively speaking. If paused, do nothing — the new
  // value (rate/pitch/voice/etc.) will simply apply next time playback
  // resumes or restarts, rather than silently un-pausing the reader.
  if (!state.isSpeaking || state.isPaused) return;
  restartFromCurrent();
}

export function togglePause() {
  if (!state.isSpeaking) return;
  if (state.isPaused) {
    window.speechSynthesis.resume();
    state.isPaused = false;
  } else {
    window.speechSynthesis.pause();
    state.isPaused = true;
  }
  renderPlayback();
}

export function stop() {
  window.speechSynthesis.cancel();
  state.chunks = [];
  state.chunkIndex = 0;
  state.isSpeaking = false;
  state.isPaused = false;
  state.highlightRange = null;
  renderPlayback();
  renderText();
}

/**
 * Cancel any in-progress utterance and reset playback bookkeeping.
 * Used right before swapping in newly-uploaded text.
 */
export function interruptForUpload() {
  const wasSpeaking = state.isSpeaking;
  if (wasSpeaking) {
    window.speechSynthesis.cancel();
    state.chunks = [];
    state.chunkIndex = 0;
    state.isSpeaking = false;
    state.isPaused = false;
    state.highlightRange = null;
    state.spokenOffset = 0;
    state.baseOffset = 0;
    renderPlayback();
    renderText();
  }
  return wasSpeaking;
}

export function initSpeechSupportCheck() {
  if (!('speechSynthesis' in window)) {
    state.supported = false;
    return false;
  }
  window.speechSynthesis.onvoiceschanged = loadVoices;
  return true;
}
