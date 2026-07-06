# VoiceReader

A free, browser-based text-to-speech reader built for accessibility — word-by-word highlighting, a dyslexia-friendly mode, saved reading presets, automatic language detection, and rich file upload (PDF, Word, PowerPoint, and image OCR).

No build step, no backend, no framework. Just HTML, CSS, and vanilla JavaScript (ES modules) running entirely in the browser, using the [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API).

---

## Features

- **Text-to-speech** — Play / Pause / Resume / Stop, with adjustable speed, pitch, and volume
- **Word-by-word highlighting** while reading
- **Dyslexia-friendly mode** — warm background, dyslexia-friendly font, looser spacing, slower default rate
- **Font size control** and a **contrast cycle** (Normal → High contrast → Inverted)
- **Automatic language detection** (script-based for CJK/Arabic/Cyrillic/etc., word-frequency heuristic for Latin-script languages) with **automatic voice matching**
- **File upload**, with text extracted from:
  - Plain text formats (.txt, .md, .csv, .json, .html, .xml, .log, .srt, .vtt, .rtf) — no dependencies
  - PDF (via [pdf.js](https://mozilla.github.io/pdf.js/))
  - Word documents, .docx (via [mammoth.js](https://github.com/mwilliamson/mammoth.js))
  - PowerPoint, .pptx (via [JSZip](https://stuk.github.io/jszip/) + manual XML parsing)
  - Images, via OCR (.png/.jpg/.webp/.gif/.bmp/.tiff — via [Tesseract.js](https://tesseract.projectnaptha.com/))
  - 50MB max file size
  - **Uploading while something is already being read interrupts it immediately and auto-plays the new text** once extracted
- **Reading presets** — save/apply/delete named snapshots of voice + speed + pitch + volume + accessibility settings
- **Reading history** — every reading is logged locally (preview, full text, detected language, timestamp); load or delete any past entry
- Everything persists across reloads via `localStorage`

---

## Getting started

Because the app uses ES module imports (`import`/`export`), opening `index.html` directly from disk (`file://`) **will not work** — browsers block ES module imports over `file://` for security reasons. Serve the folder over `http://` instead:

```bash
cd voicereader
python3 -m http.server 8000
# then open http://localhost:8000 in your browser
```

Any other static file server works too (`npx serve`, VS Code's "Live Server" extension, etc.) — there's nothing to build or compile.

---

## Project structure

```
voicereader/
├── index.html              Markup only — no inline styles or scripts
├── css/
│   └── styles.css           All design tokens (colors, spacing) + layout
└── js/
    ├── main.js               Entry point: wires DOM events, runs startup sequence
    ├── dom.js                 Central lookup table of every element the app touches
    ├── state.js               Single shared app-state object + localStorage persistence
    ├── storage.js              Low-level localStorage get/set helpers
    ├── lang-detect.js         Heuristic language detection
    ├── extract-text.js        File → text extraction (txt/pdf/docx/pptx/image OCR)
    ├── speech.js               Web Speech API wrapper: play/pause/stop, chunked playback
    ├── ui.js                   All DOM rendering (no event listeners, no speechSynthesis calls)
    ├── presets.js              Save / apply / delete reading presets
    ├── history.js              Add / load / delete / clear reading history
    └── upload.js               File upload flow + "interrupt & autoplay" behavior
```

### Why split this way?

Each module owns exactly one concern, and (mostly) only talks to `state.js` and the modules below it:

```
main.js  →  wires events, calls into everything below
  ├── ui.js        (rendering)        ← state.js, lang-detect.js, dom.js
  ├── speech.js    (playback engine)  ← state.js, dom.js, ui.js
  ├── presets.js   (presets feature)  ← state.js, dom.js, ui.js, speech.js
  ├── history.js   (history feature)  ← state.js, dom.js, ui.js, lang-detect.js
  └── upload.js    (file upload)      ← state.js, dom.js, ui.js, speech.js,
                                          extract-text.js, history.js
state.js   ← storage.js
dom.js, storage.js, lang-detect.js, extract-text.js  (no dependencies on other app modules)
```

This means, for example, you can change every rendering detail in `ui.js` without touching how speech playback works, or swap out the file-extraction libraries in `extract-text.js` without anything else in the app needing to know.

---

## Notable implementation details

- **Long-text playback.** Most browsers (notably Chrome) silently fail to speak a `SpeechSynthesisUtterance` once its text passes a certain length — no error, nothing audible. `speech.js` works around this by splitting text into ~220-character chunks (breaking at sentence ends, then whitespace, so words are never split mid-way) and speaking them back-to-back as a queue. This is invisible to the listener — it sounds like one continuous reading — but means uploads of any length, not just short snippets, actually play.
- **Live control changes.** Adjusting voice, speed, pitch, or volume while something is being read restarts speech from the current word (not the beginning), using the same chunking logic.
- **PDF.js is pinned to v3.11.174.** Newer pdf.js releases (4.x+) dropped the classic `pdf.min.js` UMD build from their CDN distribution in favor of ES-module-only files, which can't be loaded with a plain `<script src>` tag. 3.11.174 is the latest version that still ships the classic build this project's `loadScript()` approach needs.
- **Voice list timing.** Some browsers report an empty voice list on the very first call to `speechSynthesis.getVoices()` and populate it asynchronously a moment later. `main.js` calls `loadVoices()` once immediately and once again after a short delay to cover this.

---

## Browser support

Requires the [Web Speech API](https://caniuse.com/speech-synthesis) (`window.speechSynthesis`). Works in current Chrome, Edge, Safari, and most modern Android browsers. The app detects unsupported browsers at startup and shows a clear warning instead of failing silently.

The exact voices available depend entirely on the user's OS/browser — there's no way to guarantee a specific voice or accent is present.

---

## Known limitations

- Language detection is a lightweight heuristic (Unicode script ranges + common-word frequency for Latin scripts), not a real NLP model — it can misfire on very short text or text mixing multiple languages.
- PDF/DOCX/PPTX/image extraction libraries are loaded from a CDN on first use, so the very first upload of each format requires an internet connection.
- OCR (image upload) is the slowest extraction path and accuracy varies with image quality.
- No server-side storage — presets and history are local to one browser on one device.
