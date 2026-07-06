// extract-text.js — pulls readable text out of an uploaded File.
// Native text formats are handled with zero dependencies. Richer formats
// (PDF, DOCX, PPTX, images) lazy-load a CDN library on first use, mirroring
// the dynamic `import()` approach used in the original React app — the
// library is only downloaded the first time it's actually needed.

const TEXT_EXT = /\.(txt|md|csv|json|html?|xml|log|srt|vtt|rtf)$/i;
const PDF_EXT = /\.pdf$/i;
const DOCX_EXT = /\.docx$/i;
const PPTX_EXT = /\.pptx$/i;
const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i;

// Inject a classic <script> tag and resolve once it loads. Used instead
// of dynamic `import()` because these CDN libraries ship as
// browser-global UMD bundles, not ES modules.
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

// PDF text extraction via pdf.js.
//
// NOTE: pinned to v3.11.174 deliberately — newer pdf.js releases (4.x+)
// dropped the classic `pdf.min.js` / `pdf.worker.min.js` UMD build on
// cdnjs in favor of ES-module-only `.mjs` files, which a plain <script
// src> tag can't load. 3.11.174 is the latest version that still ships
// the classic build this loadScript() approach needs.
async function extractFromPdf(file) {
  if (!window.pdfjsLib) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  const buf = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    out += content.items.map((it) => it.str).join(' ') + '\n\n';
  }
  return { text: out.trim(), note: pdf.numPages > 1 ? `Extracted ${pdf.numPages} pages.` : undefined };
}

// Word (.docx) text extraction via mammoth.js. mammoth reads the raw
// paragraph text and discards styling — exactly what's needed here
// since the output is only ever going to be read aloud, not displayed
// with formatting.
async function extractFromDocx(file) {
  if (!window.mammoth) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js');
  }
  const buf = await file.arrayBuffer();
  const result = await window.mammoth.extractRawText({ arrayBuffer: buf });
  return { text: result.value };
}

// PowerPoint (.pptx) text extraction.
//
// A .pptx is just a zip archive containing one XML file per slide
// (ppt/slides/slide1.xml, slide2.xml, ...). There's no high-level JS
// library for this, so it's done manually: unzip with JSZip, find every
// slide XML file, sort them in slide order (zip entries aren't
// guaranteed to come back in numeric order — "slide10" can sort before
// "slide2" alphabetically), then regex out every <a:t>...</a:t> run of
// visible text from each slide.
// Decode the handful of XML entities that show up in slide text runs
// (raw <a:t> content is XML-escaped, e.g. "R&amp;D" for "R&D").
function decodeXmlEntities(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

async function extractFromPptx(file) {
  if (!window.JSZip) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
  }
  const buf = await file.arrayBuffer();
  const zip = await window.JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/(\d+)/)[1], 10);
      const nb = parseInt(b.match(/(\d+)/)[1], 10);
      return na - nb; // numeric sort, not the default lexicographic one
    });
  let out = '';
  for (const f of slideFiles) {
    const xml = await zip.files[f].async('text');
    const matches = xml.match(/<a:t>([^<]*)<\/a:t>/g) || [];
    out += matches.map((m) => decodeXmlEntities(m.replace(/<a:t>|<\/a:t>/g, ''))).join(' ') + '\n\n';
  }
  return { text: out.trim() };
}

// Image OCR via Tesseract.js. Slowest path by far (can take several
// seconds even for a single image) — the "Reading…" label on the
// upload button stays visible the whole time so it's clear something
// is happening.
async function extractFromImage(file) {
  if (!window.Tesseract) {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.0.4/tesseract.min.js');
  }
  const result = await window.Tesseract.recognize(file, 'eng');
  return { text: result.data.text, note: 'Extracted via OCR — accuracy may vary.' };
}

/**
 * Extract readable text from a File, dispatching to the right extractor
 * based on extension first, then MIME type as a fallback (some OSes/
 * browsers don't set a MIME type for less common extensions like .docx).
 * @param {File} file
 * @returns {Promise<{text: string, note?: string}>} extracted text, plus
 *   an optional human-readable note to surface to the user (e.g. page
 *   count, OCR accuracy disclaimer).
 */
export async function extractTextFromFile(file) {
  const name = file.name;
  const type = file.type;

  if (type.startsWith('text/') || TEXT_EXT.test(name)) {
    return { text: await file.text() };
  }
  if (PDF_EXT.test(name) || type === 'application/pdf') {
    return extractFromPdf(file);
  }
  if (DOCX_EXT.test(name)) {
    return extractFromDocx(file);
  }
  if (PPTX_EXT.test(name)) {
    return extractFromPptx(file);
  }
  if (IMG_EXT.test(name) || type.startsWith('image/')) {
    return extractFromImage(file);
  }

  // Unknown extension/type: try reading as plain text rather than
  // refusing outright — many unlisted-but-text-like formats (.yaml,
  // .ini, .conf, etc.) will still work fine this way.
  try {
    const t = await file.text();
    return { text: t, note: 'Read as plain text — formatting may be lost.' };
  } catch {
    throw new Error('Unsupported file type.');
  }
}
