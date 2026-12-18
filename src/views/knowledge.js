import { store, esc, audit, timeAgo } from '../orbit/store.js';
import { addNote, rebuildGraph, relatedTo, searchKnowledge } from '../orbit/knowledge.js';
import { sectionHead, emptyState, toast, fieldFb } from './helpers.js';
import { burstFromEl, enhanceSwipe, transitionOut } from './fx.js';

const ui = { q: '', selected: null, noteTitle: '', noteBody: '', noteTags: '', noteError: '', noteSaving: false };

const KIND_COLORS = { paper: '#e0613e', course: '#3b6bff', note: '#e2568b' };
const MIXED = '#7c5cff';
const GRAPH_LEGEND = [
  { label: 'papers', color: KIND_COLORS.paper },
  { label: 'courses', color: KIND_COLORS.course },
  { label: 'notes', color: KIND_COLORS.note },
  { label: 'mixed', color: MIXED },
];

const VIEW_W = 840;
const VIEW_H = 540;

function layout(nodes) {
  const pos = new Map();
  const cx = VIEW_W / 2;
  const cy = 268;
  const n = nodes.length;
  const R = 205;
  nodes.forEach((node, i) => {
    const t = n === 1 ? 0 : Math.sqrt((i + 0.5) / n);
    const r = t * R;
    const a = i * 2.399963 + 0.4;
    pos.set(node.id, { x: cx + Math.cos(a) * r * 1.6, y: cy + Math.sin(a) * r * 0.98 });
  });
  return pos;
}

function kindOf(n) {
  const kinds = Object.entries(n.kinds || {}).sort((a, b) => b[1] - a[1]);
  if (kinds.length !== 1) return { key: 'mixed', color: MIXED };
  const k = kinds[0][0];
  return KIND_COLORS[k] ? { key: k, color: KIND_COLORS[k] } : { key: 'mixed', color: MIXED };
}

function edgePath(a, b, e) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  let h = 0;
  for (const ch of `${e.source}|${e.target}`) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const bend = (h % 2 ? 1 : -1) * Math.min(30, d * 0.14);
  const mx = (a.x + b.x) / 2 - (dy / d) * bend;
  const my = (a.y + b.y) / 2 + (dx / d) * bend;
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function graphSvg(g, selectedId) {
  const nodes = g.nodes;
  const pos = layout(nodes);
  const maxW = Math.max(...nodes.map((n) => n.weight), 1);
  const neighborIds = selectedId ? new Set([selectedId, ...relatedTo(store.state, selectedId, 12).map((r) => r.id)]) : null;
  const radiusOf = (n) => 5 + Math.min(11, (n.weight / maxW) * 11);
  const labelOf = (n) => (n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label);

  /* heaviest labels first; hide any that would overlap (hover / selection still reveals them) */
  const shownLabels = new Set();
  const placed = [];
  for (const nd of [...nodes].sort((a, b) => b.weight - a.weight)) {
    if (selectedId && !neighborIds.has(nd.id)) continue;
    const p = pos.get(nd.id);
    const txt = labelOf(nd);
    const w = txt.length * 5.9 + 8;
    const x0 = Math.max(4, Math.min(VIEW_W - w - 4, p.x - w / 2));
    const y0 = p.y + radiusOf(nd) + 1;
    const box = { x0: x0 - 3, y0: y0 - 1, x1: x0 + w + 3, y1: y0 + 14 };
    const clash = placed.some((q) => !(box.x1 < q.x0 || box.x0 > q.x1 || box.y1 < q.y0 || box.y0 > q.y1));
    if (nd.id === selectedId || !clash) {
      placed.push(box);
      shownLabels.add(nd.id);
    }
  }

  const defs = `<defs>${GRAPH_LEGEND.map((l) => `<radialGradient id="gh-${l.label}"><stop offset="0" stop-color="${l.color}" stop-opacity="0.34" /><stop offset="0.5" stop-color="${l.color}" stop-opacity="0.12" /><stop offset="1" stop-color="${l.color}" stop-opacity="0" /></radialGradient>`).join('')}</defs>`;

  const edges = g.edges
    .map((e) => {
      const a = pos.get(e.source);
      const b = pos.get(e.target);
      if (!a || !b) return '';
      const hot = selectedId && (e.source === selectedId || e.target === selectedId);
      const dim = selectedId && !hot;
      const op = hot ? 0.9 : dim ? 0.05 : Math.min(0.55, 0.16 + e.weight * 0.07);
      return `<path d="${edgePath(a, b, e)}" fill="none" stroke="${hot ? '#e0613e' : 'var(--graph-edge, #17150f)'}" stroke-width="${hot ? 2 : 1}" stroke-opacity="${op}" stroke-linecap="round" />`;
    })
    .join('');

  const order = [...nodes].sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));
  const circles = order
    .map((n) => {
      const p = pos.get(n.id);
      const r = radiusOf(n);
      const { key, color: col } = kindOf(n);
      const selected = selectedId === n.id;
      const dim = neighborIds && !neighborIds.has(n.id);
      const kinds = Object.entries(n.kinds || {})
        .map(([k, v]) => `${v} ${k}`)
        .join(' · ');
      return `<g class="gnode ${selected ? 'sel' : ''}" data-node="${esc(n.id)}" style="opacity:${dim ? 0.25 : 1}">
        <title>${esc(n.label)} — ${esc(kinds)} · weight ${n.weight}</title>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${Math.max(r + 6, 14).toFixed(1)}" fill="transparent" />
        <circle class="gnode-halo" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r * 2.4).toFixed(1)}" fill="url(#gh-${key})" />
        ${selected ? `<circle class="gnode-ring" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(r + 7).toFixed(1)}" fill="none" stroke="#e0613e" stroke-opacity="0.55" stroke-width="1.5" />` : ''}
        <circle class="gnode-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="0.92" stroke="rgba(255,255,255,0.95)" stroke-width="1.5" />
        <text x="${p.x.toFixed(1)}" y="${(p.y + r + 13).toFixed(1)}" text-anchor="middle" class="gnode-label ${selected ? 'sel' : ''} ${shownLabels.has(n.id) ? '' : 'off'}">${esc(labelOf(n))}</text>
      </g>`;
    })
    .join('');

  return `<svg class="graph-svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" role="img" aria-label="Concept graph built from saved papers, roadmap courses and note tags">
    ${defs}
    <g class="gedges">${edges}</g>
    <g class="gnodes">${circles}</g>
  </svg>`;
}

function graphLegend() {
  return `<div class="graph-legend" aria-hidden="true">${GRAPH_LEGEND.map((l) => `<span><i style="--c:${l.color}"></i>${esc(l.label)}</span>`).join('')}</div>`;
}

export function render(root, ctx) {
  const s = store.state;
  const g = s.graph;
  const selected = ui.selected ? g.nodes.find((n) => n.id === ui.selected) : null;

  let inspector = '';
  if (selected) {
    const rel = relatedTo(s, selected.id, 8);
    inspector = `<div class="card g-inspect">
      <div class="gi-head">
        <div>
          <div class="kicker">CONCEPT</div>
          <h3>${esc(selected.label)}</h3>
          <div class="muted small">${Object.entries(selected.kinds)
            .map(([k, v]) => `${v} ${k}${v > 1 ? 's' : ''}`)
            .join(' · ')} · weight ${selected.weight}</div>
        </div>
        <button class="btn sm ghost" id="kv-unselect">Clear</button>
      </div>
      ${selected.items?.length ? `<div class="gi-block"><label>Appears in</label><ul>${selected.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul></div>` : ''}
      <div class="gi-block"><label>Related concepts</label>
        <div class="chips">${rel.length ? rel.map((r) => `<button class="chip-btn" data-node="${esc(r.id)}">${esc(r.node.label)} <span class="w">${r.weight}</span></button>`).join('') : '<span class="muted small">No co-occurring concepts yet.</span>'}</div>
      </div>
    </div>`;
  }

  const graphBox = g.nodes.length
    ? `<div class="graph-wrap ${selected ? 'has-sel' : ''}">${graphSvg(g, ui.selected)}</div>
       ${graphLegend()}
       ${inspector || '<p class="footnote">Click any node to inspect the real sources behind it. Built only from real topics, tags and course topics — never seeded.</p>'}`
    : `<div class="card">${emptyState(
        'The vault is empty',
        'The concept graph is built from real topics of saved papers, roadmap courses and note tags. Run a research brief or build a roadmap, then come back.',
        `<div class="row center"><button class="btn" data-nav="research">Open Research Lab</button><button class="btn" data-nav="learning">Open Learning Hub</button></div>`
      )}</div>`;

  const searchResults = ui.q.trim() ? `<div id="kv-results" class="kv-results">${renderSearch(s, ui.q)}</div>` : `<div id="kv-results" class="kv-results"></div>`;

  const notesList = s.notes.length
    ? `<ul class="notes-list">${s.notes
        .slice(0, 30)
        .map(
          (n) => `<li>
            <div class="note-head">
              <b>${esc(n.title)}</b>
              <span class="muted small">${esc(timeAgo(n.createdAt))} · ${esc(n.source || 'manual')}</span>
              <button class="btn sm ghost danger" data-del-note="${esc(n.id)}">Delete</button>
            </div>
            <div class="chips">${(n.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
            <pre class="note-body">${esc(n.body)}</pre>
          </li>`
        )
        .join('')}</ul>`
    : emptyState('No notes yet', 'Notes you write (or research briefs the Knowledge Agent saves) are tagged, searchable and feed the concept graph + Assessments.');

  root.innerHTML = `<div class="view view-knowledge">
    ${sectionHead('KNOWLEDGE AGENT', 'Knowledge Vault', 'A living concept graph, your notes and instant search across every paper, course and note — all derived from real records.', '')}

    <section class="card search-card">
      <div class="kv-search-row">
        <input id="kv-q" type="text" placeholder="Search your library: concepts, authors, titles, note text…" value="${esc(ui.q)}" maxlength="120" autocomplete="off" />
        <span class="muted small">${s.papers.length} papers · ${s.notes.length} notes · ${s.roadmap?.items?.length || 0} courses indexed</span>
      </div>
      ${searchResults}
    </section>

    <section class="card graph-card">
      ${sectionHead('CONCEPT GRAPH', `Graph · ${g.nodes.length} concepts · ${g.edges.length} links`, g.updatedAt ? `Last rebuilt ${timeAgo(g.updatedAt)} · co-occurrence of real topics` : 'Built from real topics only', '')}
      ${graphBox}
    </section>

    <div class="two-col">
      <section class="card">
        ${sectionHead('NOTES', 'Add a note', 'Tags become concepts in the graph and sources for quizzes.')}
        ${ui.noteError ? `<div class="alert error">${esc(ui.noteError)}</div>` : ''}
        <form id="kv-note-form" class="note-form">
          <input id="nt" type="text" placeholder="Note title" value="${esc(ui.noteTitle)}" maxlength="140" autocomplete="off" data-feedback="title" />
          ${fieldFb('nt')}
          <textarea id="nb" rows="4" placeholder="What did you learn? Cite the source paper where possible…" data-feedback="words">${esc(ui.noteBody)}</textarea>
          ${fieldFb('nb')}
          <input id="ntg" type="text" placeholder="Tags, comma separated — e.g. machine learning, transformers" value="${esc(ui.noteTags)}" autocomplete="off" data-feedback="tags" />
          ${fieldFb('ntg')}
          <button class="btn primary" type="submit" ${ui.noteSaving ? 'disabled' : ''}>Save note &amp; rebuild graph</button>
        </form>
      </section>
      <section class="card">
        ${sectionHead('ARCHIVE', `Notes · ${s.notes.length}`, '')}
        ${notesList}
      </section>
    </div>
  </div>`;

  /* -------- search -------- */
  const qEl = root.querySelector('#kv-q');
  qEl?.addEventListener('input', () => {
    ui.q = qEl.value;
    const box = root.querySelector('#kv-results');
    if (box) box.innerHTML = renderSearch(store.state, ui.q);
  });

  /* -------- graph clicks -------- */
  root.querySelectorAll('[data-node]').forEach((el) =>
    el.addEventListener('click', () => {
      const id = el.dataset.node;
      ui.selected = ui.selected === id ? null : id;
      ctx.rerender();
      if (ui.selected) root.querySelector('.graph-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    })
  );
  const graphWrapEl = root.querySelector('.graph-wrap');
  if (graphWrapEl && graphWrapEl.scrollWidth > graphWrapEl.clientWidth) {
    graphWrapEl.scrollLeft = (graphWrapEl.scrollWidth - graphWrapEl.clientWidth) / 2;
  }
  root.querySelector('#kv-unselect')?.addEventListener('click', () => {
    ui.selected = null;
    ctx.rerender();
  });

  /* -------- notes -------- */
  const tEl = root.querySelector('#nt');
  const bEl = root.querySelector('#nb');
  const gEl = root.querySelector('#ntg');
  tEl?.addEventListener('input', () => (ui.noteTitle = tEl.value));
  bEl?.addEventListener('input', () => (ui.noteBody = bEl.value));
  gEl?.addEventListener('input', () => (ui.noteTags = gEl.value));
  root.querySelector('#kv-note-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (ui.noteSaving) return;
    const body = (ui.noteBody || '').trim();
    if (!body) {
      ui.noteError = 'Write something in the note body first.';
      ctx.rerender();
      return;
    }
    const tags = (ui.noteTags || '')
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 6);
    const title = (ui.noteTitle || '').trim() || body.split(/\s+/).slice(0, 7).join(' ');
    const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
    burstFromEl(submitBtn, { colors: ['#e2568b', '#e0613e', '#f2b23a', '#1fa055'], count: 16 });
    const emptyEl = store.state.notes.length === 0 ? root.querySelector('.two-col .empty') : null;
    const commit = () => {
      ui.noteSaving = false;
      let id = null;
      store.update((st) => {
        const note = addNote(st, { title, body, tags, source: 'manual' });
        id = note.id;
        rebuildGraph(st);
      }, { type: 'data' });
      audit(store.state.profile.name || 'You', 'note.created', title);
      ui.noteTitle = '';
      ui.noteBody = '';
      ui.noteTags = '';
      ui.noteError = '';
      toast(`Note saved${tags.length ? ` · ${tags.length} concept${tags.length > 1 ? 's' : ''} linked` : ' · add tags to link concepts'}`, 'ok');
      void id;
      ctx.rerender();
    };
    if (emptyEl) {
      ui.noteSaving = true;
      transitionOut(emptyEl, commit);
    } else {
      commit();
    }
  });
  root.querySelectorAll('[data-del-note]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.delNote;
      const note = store.state.notes.find((n) => n.id === id);
      if (!note) return;
      burstFromEl(b, { colors: ['#d1432f', '#e0613e', '#f2b23a'], count: 12 });
      store.update((st) => {
        st.notes = st.notes.filter((n) => n.id !== id);
        rebuildGraph(st);
      }, { type: 'data' });
      audit(store.state.profile.name || 'You', 'note.deleted', note.title);
      ctx.rerender();
    })
  );
  root.querySelectorAll('.notes-list li').forEach((li) => enhanceSwipe(li, { label: 'Delete', actionSelector: '[data-del-note]', variant: 'notes' }));
  root.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.nav)));
}

function renderSearch(s, q) {
  const query = String(q || '').trim();
  if (!query) return '';
  const hits = searchKnowledge(s, query);
  if (!hits.length) return `<div class="muted small kv-no-hit">No matches for “${esc(query)}” in papers, notes or roadmap courses.</div>`;
  return `<ul class="kv-hits">${hits
    .map((h) => `<li><span class="pill kind-${esc(h.kind)}">${esc(h.kind)}</span><div><div class="kv-hit-title">${esc(h.title)}</div><div class="muted small">${esc(h.sub)}</div></div></li>`)
    .join('')}</ul>`;
}
