// lang-detect.js — lightweight heuristic language detector.
// Script-based detection first (CJK, Cyrillic, Arabic, etc.), then a
// common-word frequency heuristic for Latin-script languages.
// Not a substitute for a real NLP model, but enough to pick a reasonable
// matching system voice for short/medium passages of text.

// Unicode ranges that uniquely identify a script — checked first because
// they're far more reliable than word-frequency matching and don't need
// a word list at all.
const SCRIPT_PATTERNS = [
  [/[\u3040-\u30ff]/, 'ja'], // Hiragana/Katakana
  [/[\uac00-\ud7af]/, 'ko'], // Hangul
  [/[\u4e00-\u9fff]/, 'zh'], // CJK Unified Ideographs
  [/[\u0600-\u06ff]/, 'ar'], // Arabic
  [/[\u0400-\u04ff]/, 'ru'], // Cyrillic
  [/[\u0590-\u05ff]/, 'he'], // Hebrew
  [/[\u0900-\u097f]/, 'hi'], // Devanagari
  [/[\u0e00-\u0e7f]/, 'th'], // Thai
];

// Latin-script languages can't be told apart by Unicode range alone, so
// for these we fall back to counting how often common short "stop
// words" (articles, conjunctions, prepositions) appear.
const WORD_LISTS = {
  en: ['the', 'and', 'is', 'of', 'to', 'in', 'that', 'it', 'you', 'for'],
  es: ['el', 'la', 'los', 'las', 'y', 'de', 'que', 'es', 'en', 'un', 'una', 'por'],
  fr: ['le', 'la', 'les', 'et', 'de', 'que', 'est', 'un', 'une', 'pour', 'dans'],
  de: ['der', 'die', 'das', 'und', 'ist', 'ein', 'eine', 'nicht', 'mit', 'von', 'den'],
  it: ['il', 'la', 'che', 'di', 'e', 'un', 'una', 'per', 'con', 'non', 'sono'],
  pt: ['o', 'a', 'os', 'as', 'que', 'de', 'e', 'um', 'uma', 'para', 'com', 'não'],
  nl: ['de', 'het', 'een', 'en', 'is', 'van', 'dat', 'niet', 'met', 'voor'],
};

/**
 * Detect the approximate language of a string.
 * @param {string} text
 * @returns {string|null} BCP-47-ish language tag prefix (e.g. "en"), or null
 */
export function detectLang(text) {
  const t = (text || '').trim();
  if (!t) return null;

  for (const [pattern, lang] of SCRIPT_PATTERNS) {
    if (pattern.test(t)) return lang;
  }

  // Only sample the first 600 chars — language doesn't change partway
  // through a document, and capping the sample keeps this fast even on
  // very long uploaded text.
  const sample = ' ' + t.toLowerCase().slice(0, 600) + ' ';
  let best = null;
  let bestScore = 1; // require at least 2 hits before picking a language over "unknown"

  for (const [lang, words] of Object.entries(WORD_LISTS)) {
    let score = 0;
    for (const w of words) {
      const re = new RegExp('\\s' + w + '\\s', 'g');
      const m = sample.match(re);
      if (m) score += m.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = lang;
    }
  }
  return best;
}
