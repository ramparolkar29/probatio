import { COURSES, COURSE_BY_ID, SYNONYMS } from './catalog.js';
import { tokens, titleCase } from './text.js';
import { uid } from './store.js';

const LEVEL_ORDER = { beginner: 0, intermediate: 1, advanced: 2 };
const LEVEL_LABEL = ['Foundations', 'Core skills', 'Advanced practice'];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasPhrase(text, phrase) {
  if (!phrase) return false;
  return new RegExp(`(^|[^a-z0-9.])${escapeRe(phrase)}([^a-z0-9.]|$)`).test(text);
}

function expandGoal(goal) {
  const lower = String(goal || '').toLowerCase();
  const extra = [];
  for (const [alias, words] of Object.entries(SYNONYMS)) {
    if (hasPhrase(lower, alias)) extra.push(words);
  }
  return `${goal} ${extra.join(' ')}`;
}

// Broad topics that appear across many courses — they still count, but far
// less than a specific topic, so a query like "python programming" never
// pulls in every course that merely teaches "programming".
const GENERIC_TOPICS = new Set(['programming', 'basics', 'data', 'models', 'design']);

function scoreCourse(course, goalText, goalTokens) {
  let score = 0;
  for (const topic of course.topics) {
    if (topic.length < 2 && goalText.trim() !== topic) continue;
    const generic = GENERIC_TOPICS.has(topic);
    const first = topic.split(' ')[0];
    if (hasPhrase(goalText, topic)) score += generic ? 1 : 4;
    else if (!GENERIC_TOPICS.has(first) && goalTokens.has(first)) score += generic ? 0.5 : 1.5;
  }
  if (goalText.includes('certification') || goalText.includes('certificate')) {
    if (/Specialization|Training|Skill Builder|CS50|Deep Learning|Professional Certificate/.test(course.title)) score += 1;
  }
  if (course.title.toLowerCase().split(/\s+/).some((w) => goalTokens.has(w.replace(/[^a-z0-9+#]/g, '')))) score += 1;
  return score;
}

export function buildRoadmap(goal) {
  const cleanGoal = String(goal || '').trim();
  if (!cleanGoal) return { error: 'Describe your learning goal first.' };
  const goalText = expandGoal(cleanGoal).toLowerCase();
  const goalTokens = new Set(tokens(goalText));

  // Strict match: only courses tied to the searched goal are returned — no
  // unrelated prerequisites, no filler fallback courses.
  const scored = COURSES.map((c) => ({ c, score: scoreCourse(c, goalText, goalTokens) })).filter((x) => x.score > 0);
  if (!scored.length) {
    return {
      error: `No catalog course matches “${cleanGoal}”. Try java, python, go, rust, typescript, mern stack, data structures, sql, machine learning, cybersecurity or research paper.`,
    };
  }
  scored.sort((a, b) => b.score - a.score);
  const cutoff = Math.max(2, scored[0].score * 0.5);
  const above = scored.filter((x) => x.score >= cutoff);
  const picked = (above.length ? above : scored).slice(0, 8);

  const list = picked.map(({ c }) => ({ course: c, reason: `Matches your goal: ${c.topics.slice(0, 3).join(', ')}` }));
  list.sort((a, b) => LEVEL_ORDER[a.course.level] - LEVEL_ORDER[b.course.level] || a.course.hours - b.course.hours);

  let cumulative = 0;
  const items = list.map(({ course, reason }) => {
    cumulative += course.hours;
    const week = Math.max(1, Math.ceil(cumulative / 8));
    return {
      courseId: course.id,
      stage: LEVEL_LABEL[LEVEL_ORDER[course.level]],
      reason,
      week,
    };
  });

  return {
    id: uid('roadmap'),
    goal: cleanGoal,
    createdAt: Date.now(),
    matched: true,
    note: 'Roadmap built from Probatio’s curated catalog of official open courses. Progress is confirmed manually — Probatio never claims a certification on your behalf.',
    totalHours: cumulative,
    items,
  };
}

export function roadmapProgress(state) {
  const items = state.roadmap?.items || [];
  const done = items.filter((it) => state.completions[it.courseId]?.done).length;
  return { done, total: items.length };
}

export function markCourse(state, courseId, done) {
  if (done) state.completions[courseId] = { done: true, at: Date.now() };
  else delete state.completions[courseId];
}

export function courseLabel(id) {
  return COURSE_BY_ID[id]?.title || titleCase(id);
}
