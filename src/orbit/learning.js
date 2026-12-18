import { COURSES, COURSE_BY_ID, SYNONYMS } from './catalog.js';
import { tokens, titleCase } from './text.js';
import { uid } from './store.js';

const LEVEL_ORDER = { beginner: 0, intermediate: 1, advanced: 2 };
const LEVEL_LABEL = ['Foundations', 'Core skills', 'Advanced practice'];

function expandGoal(goal) {
  const lower = String(goal || '').toLowerCase();
  const extra = [];
  for (const [alias, words] of Object.entries(SYNONYMS)) {
    if (lower.includes(alias)) extra.push(words);
  }
  return `${goal} ${extra.join(' ')}`;
}

function scoreCourse(course, lowerGoal, goalTokens) {
  let score = 0;
  for (const topic of course.topics) {
    if (lowerGoal.includes(topic)) score += 4;
    else if (goalTokens.has(topic.split(' ')[0])) score += 1.5;
  }
  if (lowerGoal.includes('certification') || lowerGoal.includes('certificate')) {
    if (/Specialization|Training|Skill Builder|CS50|Deep Learning/.test(course.title)) score += 1;
  }
  if (course.title.toLowerCase().split(/\s+/).some((w) => goalTokens.has(w))) score += 1;
  return score;
}

export function buildRoadmap(goal) {
  const cleanGoal = String(goal || '').trim();
  if (!cleanGoal) return { error: 'Describe your learning goal first.' };
  const lowerGoal = expandGoal(cleanGoal).toLowerCase();
  const goalTokens = new Set(tokens(lowerGoal));

  const scored = COURSES.map((c) => ({ c, score: scoreCourse(c, lowerGoal, goalTokens) })).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);

  const chosen = new Map();
  const addWithPrereqs = (id, reason) => {
    const c = COURSE_BY_ID[id];
    if (!c) return;
    for (const p of c.prereq) if (!chosen.has(p)) addWithPrereqs(p, 'Prerequisite for later courses');
    if (!chosen.has(id)) chosen.set(id, reason);
  };

  if (scored.length) {
    const top = scored.slice(0, 6);
    const cutoff = Math.max(2, top[0].score * 0.3);
    for (const { c, score } of top) {
      if (score < cutoff && chosen.size >= 3) break;
      addWithPrereqs(c.id, `Matches your goal: ${c.topics.slice(0, 3).join(', ')}`);
    }
  } else {
    for (const id of ['kaggle-python', 'kaggle-ml', 'openlearn-research']) addWithPrereqs(id, 'General foundation');
  }

  const list = [...chosen.entries()].map(([id, reason]) => ({ course: COURSE_BY_ID[id], reason }));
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
    matched: scored.length > 0,
    note: scored.length
      ? 'Roadmap built from Probatio’s curated catalog of official open courses. Progress is confirmed manually — Probatio never claims a certification on your behalf.'
      : 'No direct catalog match for this goal yet — starting with a general foundation path. You can still attach papers and notes from the Research Lab.',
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
