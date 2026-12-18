import { COURSES } from './catalog.js';
import { titleCase } from './text.js';
import { uid } from './store.js';

const BLANK = '_____';
const STRUCTURED_NOTE = /^(autopilot note:|research brief:)/i;
const LOG_LINE = /autonomous cycle #\d+|sources reviewed:\s*\d+|verification:\s*(verified|flagged|retracted|unverified)/i;

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termRe(term, flags = 'i') {
  return new RegExp(`(?<![A-Za-z0-9])${escapeRe(term)}(?![A-Za-z0-9])`, flags);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clozeFrom(text, term) {
  if (!termRe(term).test(text)) return null;
  return text.replace(termRe(term, 'gi'), BLANK);
}

function splitSentences(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/* A cloze is only useful if enough real context surrounds the blank. */
function hasContext(prompt) {
  const context = String(prompt || '')
    .replace(/[_＿]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return context.length >= 12 && /[A-Za-z]{3,}/.test(context);
}

/* Autopilot cycles and research runs write structured brief notes (query,
   cluster, numbered source list). Those are logs, not prose — they must never
   become cloze questions. */
function isStructuredNote(n) {
  if (!n) return true;
  if (n.source === 'autopilot' || n.source === 'research-brief') return true;
  if (STRUCTURED_NOTE.test(String(n.title || '').trim())) return true;
  return LOG_LINE.test(String(n.body || ''));
}

function pickDistractors(poolArr, related, term) {
  const seen = new Set([String(term || '').toLowerCase()]);
  const out = [];
  for (const cand of [...shuffle(related || []), ...shuffle(poolArr)]) {
    const key = String(cand || '').toLowerCase();
    if (!cand || cand.length <= 3 || seen.has(key)) continue;
    seen.add(key);
    out.push(cand);
    if (out.length >= 3) break;
  }
  return out;
}

function collectClozeCandidates(state) {
  const out = [];
  const pool = new Set();
  for (const p of state.papers) {
    for (const t of p.topics || []) pool.add(t);
    if (p.primaryTopic) pool.add(p.primaryTopic);
  }
  for (const item of state.roadmap?.items || []) {
    const c = COURSES.find((x) => x.id === item.courseId);
    if (c) for (const t of c.topics) pool.add(t);
  }
  for (const n of state.notes) for (const t of n.tags || []) pool.add(t);

  const poolArr = [...new Set([...pool].filter((t) => t && t.length > 3).map(titleCase))];

  for (const p of state.papers) {
    if (!p.abstract || p.abstract.length < 120) continue;
    const terms = [...new Set([...(p.topics || []), p.primaryTopic].filter(Boolean))];
    const sents = splitSentences(p.abstract).filter((s) => s.length > 60 && s.length < 320);
    for (const term of terms) {
      const sent = sents.find((s) => termRe(term).test(s));
      if (!sent) continue;
      const prompt = clozeFrom(sent, term);
      if (!prompt || !hasContext(prompt)) continue;
      const answer = titleCase(term);
      const related = [...(p.topics || []), p.primaryTopic].filter(Boolean).map(titleCase);
      const distractors = pickDistractors(poolArr, related, answer);
      if (distractors.length < 3) continue;
      out.push({
        topic: p.primaryTopic || p.topics?.[0] || 'Research',
        prompt,
        stem: `Complete this excerpt from “${p.title}” (${p.year || 'n.d.'}):`,
        options: shuffle([answer, ...distractors]),
        answer,
        source: `${p.title}${p.doi ? ` · doi:${p.doi}` : ''}`,
        sourceKind: 'paper',
      });
      break;
    }
  }

  for (const n of state.notes) {
    if (isStructuredNote(n)) continue;
    const body = String(n.body || '').trim();
    if (body.length < 60) continue;
    const tags = [...new Set((n.tags || []).map((t) => String(t || '').trim()).filter(Boolean))];
    if (!tags.length) continue;
    const sents = splitSentences(body).filter((s) => s.length > 40 && s.length < 300);
    for (const term of tags) {
      const sent = sents.find((s) => termRe(term).test(s) && s.length > 40);
      if (!sent) continue;
      const prompt = clozeFrom(sent, term);
      if (!prompt || !hasContext(prompt)) continue;
      const answer = titleCase(term);
      const distractors = pickDistractors(poolArr, tags.map(titleCase), answer);
      if (distractors.length < 3) continue;
      out.push({
        topic: answer,
        prompt,
        stem: `From your note “${n.title}”:`,
        options: shuffle([answer, ...distractors]),
        answer,
        source: `Note: ${n.title}`,
        sourceKind: 'note',
      });
      break;
    }
  }

  for (const item of state.roadmap?.items || []) {
    const c = COURSES.find((x) => x.id === item.courseId);
    if (!c) continue;
    const providers = shuffle([...new Set(COURSES.map((x) => x.provider).filter((p) => p !== c.provider))]).slice(0, 3);
    out.push({
      topic: titleCase(c.topics[0] || 'Learning'),
      prompt: `Which provider publishes “${c.title}”?`,
      stem: 'Learning Hub check:',
      options: shuffle([c.provider, ...providers]),
      answer: c.provider,
      source: `${c.url}`,
      sourceKind: 'course',
    });
  }

  return out;
}

export function generateQuiz(state, maxQuestions = 6) {
  const candidates = collectClozeCandidates(state);
  if (!candidates.length) {
    return {
      error:
        'Not enough material yet. Save at least one paper with an abstract in the Research Lab, or add a note with tags in the Knowledge Vault — Probatio builds questions only from real content.',
    };
  }
  const byTopic = new Map();
  const picked = [];
  const kindRank = { paper: 0, note: 1, course: 2 };
  const ordered = shuffle(candidates).sort((a, b) => kindRank[a.sourceKind] - kindRank[b.sourceKind]);
  for (const c of ordered) {
    const n = byTopic.get(c.topic) || 0;
    if (n >= 2) continue;
    byTopic.set(c.topic, n + 1);
    picked.push(c);
    if (picked.length >= maxQuestions) break;
  }
  const questions = picked.map((c, i) => ({
    id: `q${i + 1}`,
    topic: c.topic,
    stem: c.stem,
    prompt: c.prompt,
    options: c.options,
    answer: c.answer,
    source: c.source,
    sourceKind: c.sourceKind,
  }));
  return {
    quiz: {
      id: uid('quiz'),
      createdAt: Date.now(),
      questions,
      result: null,
    },
  };
}

function questionIsSound(q) {
  if (!q || !q.answer || !Array.isArray(q.options) || q.options.length < 2) return false;
  const prompt = String(q.prompt || '').trim();
  if (!prompt || !hasContext(prompt)) return false;
  const answer = String(q.answer).trim();
  if (!q.options.some((o) => String(o) === answer)) return false;
  if (/[_＿]{3,}/.test(prompt) && termRe(answer).test(prompt)) return false;
  if (LOG_LINE.test(prompt)) return false;
  const src = String(q.source || '').replace(/^Note:\s*/i, '');
  if (STRUCTURED_NOTE.test(src)) return false;
  return true;
}

/* Older builds could turn structured brief/log notes into broken questions.
   Drop any stored quiz that no longer passes the generator's own rules. */
export function sanitizeAssessments(state) {
  const list = Array.isArray(state.assessments) ? state.assessments : [];
  const kept = list.filter((quiz) => Array.isArray(quiz?.questions) && quiz.questions.length > 0 && quiz.questions.every(questionIsSound));
  const changed = kept.length !== list.length;
  state.assessments = kept;
  return changed;
}

export function gradeQuiz(quiz, answers) {
  const byTopic = {};
  let correct = 0;
  const detail = quiz.questions.map((q) => {
    const picked = answers[q.id];
    const ok = picked === q.answer;
    if (ok) correct++;
    byTopic[q.topic] = byTopic[q.topic] || { correct: 0, total: 0 };
    byTopic[q.topic].total++;
    if (ok) byTopic[q.topic].correct++;
    return { id: q.id, picked, answer: q.answer, ok };
  });
  const weakTopics = Object.entries(byTopic)
    .filter(([, v]) => v.correct / v.total < 0.7)
    .map(([k]) => k);
  return {
    correct,
    total: quiz.questions.length,
    score: Math.round((correct / quiz.questions.length) * 100),
    byTopic,
    weakTopics,
    detail,
    at: Date.now(),
  };
}

export function quizTopics(state) {
  const set = new Set();
  for (const p of state.papers) for (const t of p.topics || []) set.add(t);
  return [...set].slice(0, 8);
}
