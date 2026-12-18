import { COURSE_BY_ID } from './catalog.js';
import { tokens, titleCase } from './text.js';
import { uid } from './store.js';

export function addPaperToLibrary(state, paper, extra = {}) {
  const existing = state.papers.find(
    (p) => (paper.doi && p.doi && p.doi.toLowerCase() === paper.doi.toLowerCase()) || p.title.toLowerCase() === paper.title.toLowerCase()
  );
  if (existing) {
    Object.assign(existing, extra);
    return { paper: existing, added: false };
  }
  const entry = { ...paper, ...extra, savedAt: Date.now() };
  state.papers.unshift(entry);
  if (state.papers.length > 120) state.papers.length = 120;
  return { paper: entry, added: true };
}

export function addNote(state, { title, body, tags = [], source = 'manual' }) {
  const note = {
    id: uid('note'),
    title: title || 'Untitled note',
    body: String(body || '').trim(),
    tags,
    source,
    createdAt: Date.now(),
  };
  state.notes.unshift(note);
  if (state.notes.length > 200) state.notes.length = 200;
  return note;
}

// Builds a concept graph from real topics of saved papers, roadmap courses and note tags.
export function rebuildGraph(state) {
  const nodes = new Map();
  const edges = new Map();

  const touch = (label, kind) => {
    const id = label.toLowerCase();
    if (!nodes.has(id)) nodes.set(id, { id, label: titleCase(label), weight: 0, kinds: {}, items: [] });
    const n = nodes.get(id);
    n.kinds[kind] = (n.kinds[kind] || 0) + 1;
    return n;
  };

  const link = (labels, kind, item) => {
    const uniq = [...new Set(labels.map((l) => l.toLowerCase()))].slice(0, 5);
    for (const l of uniq) {
      const n = nodes.get(l);
      if (n) {
        n.weight += 1;
        if (item && n.items.length < 4 && !n.items.includes(item)) n.items.push(item);
      }
    }
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const key = uniq[i] < uniq[j] ? `${uniq[i]}||${uniq[j]}` : `${uniq[j]}||${uniq[i]}`;
        if (!edges.has(key)) edges.set(key, { source: key.split('||')[0], target: key.split('||')[1], weight: 0 });
        edges.get(key).weight += 1;
      }
    }
    void kind;
  };

  for (const p of state.papers) {
    const labels = (p.topics?.length ? p.topics.slice(0, 3) : [p.primaryTopic]).filter(Boolean);
    if (!labels.length) continue;
    for (const l of labels) touch(l, 'paper');
    link(labels, 'paper', p.title);
  }

  for (const item of state.roadmap?.items || []) {
    const c = COURSE_BY_ID[item.courseId];
    if (!c) continue;
    const labels = c.topics.slice(0, 3);
    for (const l of labels) touch(l, 'course');
    link(labels, 'course', c.title);
  }

  for (const note of state.notes) {
    const labels = (note.tags || []).filter(Boolean).slice(0, 4);
    for (const l of labels) touch(l, 'note');
    link(labels, 'note', note.title);
  }

  const topNodes = [...nodes.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 36);
  const keep = new Set(topNodes.map((n) => n.id));
  const topEdges = [...edges.values()]
    .filter((e) => keep.has(e.source) && keep.has(e.target))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 70);

  state.graph = { nodes: topNodes, edges: topEdges, updatedAt: Date.now() };
  return state.graph;
}

export function relatedTo(state, conceptId, limit = 5) {
  const g = state.graph;
  const out = [];
  for (const e of g.edges) {
    if (e.source === conceptId) out.push({ id: e.target, weight: e.weight });
    else if (e.target === conceptId) out.push({ id: e.source, weight: e.weight });
  }
  return out
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .map((r) => ({ ...r, node: g.nodes.find((n) => n.id === r.id) }))
    .filter((r) => r.node);
}

export function searchKnowledge(state, query) {
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const hits = [];
  for (const p of state.papers) {
    const hay = `${p.title} ${p.abstract || ''} ${(p.topics || []).join(' ')} ${(p.authors || []).join(' ')}`;
    const set = new Set(tokens(hay));
    const score = q.reduce((a, w) => a + (set.has(w) ? 1 : 0), 0);
    if (set.has(p.title.toLowerCase())) score += 2;
    if (score) hits.push({ kind: 'paper', id: p.id, title: p.title, sub: `${p.year || 'n.d.'} · ${p.venue || 'Unknown venue'}`, score });
  }
  for (const n of state.notes) {
    const set = new Set(tokens(`${n.title} ${n.body} ${(n.tags || []).join(' ')}`));
    const score = q.reduce((a, w) => a + (set.has(w) ? 1 : 0), 0);
    if (score) hits.push({ kind: 'note', id: n.id, title: n.title, sub: n.tags?.join(', ') || 'note', score });
  }
  for (const item of state.roadmap?.items || []) {
    const c = COURSE_BY_ID[item.courseId];
    if (!c) continue;
    const set = new Set(tokens(`${c.title} ${c.provider} ${c.topics.join(' ')}`));
    const score = q.reduce((a, w) => a + (set.has(w) ? 1 : 0), 0);
    if (score) hits.push({ kind: 'course', id: c.id, title: c.title, sub: `${c.provider} · ${c.level}`, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 12);
}
