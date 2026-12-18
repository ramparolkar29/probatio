const STOP = new Set(
  'a an the and or of to in on for with by from as at is are was were be been being this that these those it its into than then so such we our you your they their can could may might will would should not no but if about over under between within across using used use based new novel approach method methods results paper study show shows propose proposed present presents'.split(
    ' '
  )
);

export function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

export function sentences(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30);
}

export function reconstructAbstract(inv) {
  if (!inv) return '';
  const words = [];
  for (const [word, positions] of Object.entries(inv)) {
    for (const p of positions) words[p] = word;
  }
  return words.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

// Extractive summary: ranks real sentences of the abstract by keyword density
// and lead position. Never invents content — if there is no abstract, returns null.
export function summarizeAbstract(abstract, title = '', maxSentences = 2) {
  const sents = sentences(abstract);
  if (!sents.length) return null;
  const freq = {};
  for (const w of tokens(`${title} ${abstract}`)) freq[w] = (freq[w] || 0) + 1;
  const scored = sents.map((s, i) => {
    const words = tokens(s);
    const score = words.reduce((acc, w) => acc + (freq[w] || 0), 0) / Math.max(6, words.length);
    return { s, i, score: score * (i === 0 ? 1.35 : 1) };
  });
  const picked = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
  return picked.join(' ');
}

export function keyPhrases(text, limit = 5) {
  const words = tokens(text);
  const freq = {};
  for (const w of words) if (w.length > 3) freq[w] = (freq[w] || 0) + 1;
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

export function overlapScore(queryTokens, targetText) {
  const target = new Set(tokens(targetText));
  let hits = 0;
  for (const q of new Set(queryTokens)) if (target.has(q)) hits++;
  return hits;
}

export function titleCase(s) {
  return String(s || '').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function pct(n, d) {
  if (!d) return 0;
  return Math.round((n / d) * 100);
}
