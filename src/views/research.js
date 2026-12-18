import { store, esc, audit, timeAgo } from '../orbit/store.js';
import { searchWorks } from '../orbit/api.js';
import { summarizeAbstract, keyPhrases } from '../orbit/text.js';
import { addPaperToLibrary, rebuildGraph } from '../orbit/knowledge.js';
import { orchestrator } from '../orbit/orchestrator.js';
import { sectionHead, emptyState, safeUrl, verificationPill, downloadFile, toast, paperAuthors, fieldFb, skeletonPaper } from './helpers.js';
import { burstFromEl, enhanceSwipe, transitionOut } from './fx.js';

const ui = {
  query: '',
  perPage: '6',
  yearFrom: '',
  openAccess: false,
  busy: false,
  busyKind: null,
  papers: [],
  total: 0,
  source: null,
  provider: 'OpenAlex',
  fallback: '',
  lastOpenAccess: false,
  noteId: null,
  error: '',
  verifying: {},
  exporting: false,
  picked: new Set(),
  lastPick: null,
};

function inLibrary(s, p) {
  return s.papers.find((x) => x.id === p.id || (x.doi && p.doi && x.doi.toLowerCase() === p.doi.toLowerCase()));
}

function checksBlock(p) {
  const v = p.verification;
  if (!v) return '';
  const failed = v.checks.filter((c) => !c.ok).length;
  return `<details class="checks">
    <summary>${checksBlockSummary(v, failed)}</summary>
    <ul>${v.checks
      .map((c) => `<li class="${c.ok ? 'ok' : 'bad'}"><span>${c.ok ? '✓' : '✕'}</span><div><b>${esc(c.name)}</b> — ${esc(c.detail)}</div></li>`)
      .join('')}</ul>
    <div class="muted small">Checked ${esc(timeAgo(v.verifiedAt))} against live source records (OpenAlex / Crossref).</div>
  </details>`;
}

function checksBlockSummary(v, failed) {
  const n = v.checks.length;
  return `${n} check${n > 1 ? 's' : ''} · ${n - failed} passed${failed ? ` · ${failed} failed` : ''}`;
}

function paperCard(p, i, s) {
  const saved = inLibrary(s, p);
  const url = safeUrl(p.url) || (p.doi ? `https://doi.org/${esc(p.doi)}` : '');
  const oa = safeUrl(p.oaUrl);
  const busyVerify = ui.verifying[p.id];
  const src = p.source || 'OpenAlex';
  return `<article class="card paper">
    <div class="paper-top">
      <div class="paper-meta">
        <span class="src-pill">${esc(src.toUpperCase())}</span>
        <span class="muted small">${esc(p.year || 'n.d.')} · ${esc(p.venue || 'Venue not listed')} · ${esc(p.type || 'work')}</span>
        ${p.isRetracted ? '<span class="pill pill-retracted">Retracted</span>' : ''}
        ${p.oaUrl ? '<span class="pill pill-oa">Open access</span>' : ''}
        ${saved ? verificationPill(saved.verification?.status) : ''}
      </div>
      <div class="paper-actions">
        ${
          saved
            ? `<span class="in-lib">✓ In library</span>
               <button class="btn sm ghost" data-reverify="${esc(p.id)}" ${busyVerify ? 'disabled' : ''}>${busyVerify ? 'Verifying…' : 'Re-verify'}</button>`
            : `<button class="btn sm primary" data-save="${i}">Save to library</button>`
        }
      </div>
    </div>
    <h4>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>` : esc(p.title)}</h4>
    <div class="paper-authors">${paperAuthors(p)}${(p.authors || []).length >= 6 ? ' et al.' : ''}</div>
    <div class="paper-facts">
      <span title="Citation count reported by ${esc(src)}">Cited by ${esc(String(p.citedBy ?? 0))} (${esc(src)})</span>
      ${p.doi ? `<span>DOI: <code>${esc(p.doi)}</code></span>` : '<span>No DOI on record</span>'}
      ${oa ? `<a href="${esc(oa)}" target="_blank" rel="noopener noreferrer">Full text ↗</a>` : ''}
    </div>
    ${p.topics?.length ? `<div class="chips">${p.topics.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
    ${
      p.summary
        ? `<blockquote class="summary">
            <div class="sum-label">EXTRACTIVE SUMMARY · verbatim sentences from the abstract</div>
            ${esc(p.summary)}
            ${p.keyPhrases?.length ? `<div class="chips sum-keys">${p.keyPhrases.map((k) => `<span class="tag">${esc(k)}</span>`).join('')}</div>` : ''}
          </blockquote>`
        : p.verification
          ? `<div class="muted small no-abs">No abstract available from ${esc(src)} — no summary was generated for this work.</div>`
          : ''
    }
    ${checksBlock(p)}
  </article>`;
}

export function render(root, ctx) {
  const s = store.state;
  const runAgents = ['research', 'monitoring', 'knowledge'];
  const running = s.tasks.filter((t) => t.status === 'running' && runAgents.includes(t.agentId));
  const runningIds = new Set(running.map((t) => t.agentId));
  const firstBusy = runAgents.findIndex((id) => runningIds.has(id));
  const stepState = (id, i) => {
    if (runningIds.has(id)) return 'busy';
    if (ui.busy && ui.busyKind === 'brief' && firstBusy >= 0 && i < firstBusy) return 'done';
    if (!ui.busy && ui.source === 'brief' && ui.papers.length) return 'done';
    return 'idle';
  };
  const stepLabels = [
    ['research', 'Research Agent', 'OpenAlex / Crossref search · extractive summaries'],
    ['monitoring', 'Monitoring Agent', 'Crossref DOI · retraction · duplicate checks'],
    ['knowledge', 'Knowledge Agent', 'library save · brief note · concept graph'],
  ];
  const pipeline = `<div class="pipeline">${stepLabels
    .map(([id, name, desc], i) => {
      const st = stepState(id, i);
      const next = i < stepLabels.length - 1 ? stepState(stepLabels[i + 1][0], i + 1) : '';
      const link =
        i < stepLabels.length - 1
          ? `<span class="pipe-link ${st !== 'idle' ? 'lit' : ''} ${next !== 'idle' ? 'flow' : ''}" aria-hidden="true"></span>`
          : '';
      return `<div class="pipe-step ${st}"><span class="pipe-dot" aria-hidden="true"></span><div class="pipe-txt"><b>${esc(name)}</b><span>${esc(desc)}</span></div></div>${link}`;
    })
    .join('')}</div>`;
  const pendingApproval = s.approvals.find((a) => a.status === 'pending' && a.kind === 'export');
  const email = s.settings.openalexEmail || '';
  const apiKey = s.settings.openalexKey || '';

  const form = `<form class="search-form" id="rq-form">
      <input id="rq-query" type="text" placeholder="Research topic, question or keywords…" value="${esc(ui.query)}" maxlength="200" autocomplete="off" data-feedback="query" />
      <select id="rq-perpage" aria-label="Results per search">
        ${[5, 6, 8, 10].map((n) => `<option value="${n}" ${String(n) === String(ui.perPage) ? 'selected' : ''}>Top ${n}</option>`).join('')}
      </select>
      <input id="rq-year" type="number" inputmode="numeric" min="1900" max="2100" placeholder="Year from" value="${esc(ui.yearFrom)}" aria-label="Published from year" />
      <label class="check"><input id="rq-oa" type="checkbox" ${ui.openAccess ? 'checked' : ''} /><span>Open access only</span></label>
      <button class="btn primary" type="submit" id="rq-quick" ${ui.busy ? 'disabled' : ''}>Quick search</button>
      <button class="btn" type="button" id="rq-brief" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Agents working…' : 'Run full brief (agents)'}</button>
    </form>`;

  let live = '';
  if (ui.busy) {
    live =
      running.length > 0
        ? `<div class="live-tasks">${running
            .map((t) => {
              const pct = t.progress.total ? Math.round((t.progress.done / t.progress.total) * 100) : 0;
              return `<div class="card live-task"><span class="spinner"></span><div class="lt-body"><div class="lt-top"><b>${esc(t.agentName)}</b><span>${esc(t.objective)}</span><span class="lt-pct">${pct}%</span></div><div class="lt-log">${esc(t.log || 'Starting…')}</div><div class="lt-bar"><span style="width:${pct}%"></span></div></div></div>`;
            })
            .join('')}</div>`
        : `<div class="card running-note"><span class="spinner"></span> ${ui.busyKind === 'quick' ? 'Querying OpenAlex…' : 'Dispatching agents…'}</div>`;
  }
  const errorBox = ui.error ? `<div class="alert error">${esc(ui.error)}</div>` : '';
  const skBefore =
    ui.busy && !ui.papers.length ? `<div class="sk-list" aria-hidden="true" data-skeleton>${skeletonPaper(3)}</div>` : '';

  const approvalBox = pendingApproval
    ? `<section class="card approval-card">
        <div class="kicker">APPROVAL REQUIRED · EXTERNAL ACTION</div>
        <h3>${esc(pendingApproval.title)}</h3>
        <p class="muted">${esc(pendingApproval.detail)}</p>
        <div class="row">
          <button class="btn primary" id="rq-approve">Approve &amp; download .md</button>
          <button class="btn ghost" id="rq-reject">Reject</button>
        </div>
      </section>`
    : '';

  let results = '';
  if (ui.papers.length) {
    const prov = ui.provider || 'OpenAlex';
    const fallbackNote = ui.fallback
      ? `<p class="muted small">OpenAlex was unavailable (${esc(ui.fallback)}) — these results were fetched live from Crossref instead${ui.lastOpenAccess ? '; Crossref does not honour the open-access-only filter' : ''}.</p>`
      : '';
    results = `<section class="results">
      <div class="results-head">
        <div>
          <div class="kicker">${ui.source === 'brief' ? 'RESEARCH BRIEF · VERIFIED & INDEXED' : 'QUICK SEARCH · NOT SAVED YET'}</div>
          <h3>${ui.papers.length} of ${ui.total} matching works</h3>
          <p class="muted small">${
            ui.source === 'brief'
              ? `Found by the Research Agent (${esc(prov)}), verified by the Monitoring Agent, indexed by the Knowledge Agent.`
              : `Raw ${esc(prov)} results. Run a full brief to summarise, verify and save them with citations.`
          }</p>
          ${fallbackNote}
        </div>
        ${
          ui.source === 'brief'
            ? `<div class="row">
                <span class="pill pill-verified">${ui.papers.filter((p) => p.verification?.status === 'verified').length} verified</span>
                <span class="pill pill-flagged">${ui.papers.filter((p) => ['flagged', 'retracted'].includes(p.verification?.status)).length} flagged</span>
                <span class="pill">${ui.papers.filter((p) => p.verification?.status === 'unverified').length} unverified</span>
              </div>`
            : ''
        }
      </div>
      <div class="paper-list">${ui.papers.map((p, i) => paperCard(p, i, s)).join('')}</div>
      ${ui.busy ? `<div class="sk-list" aria-hidden="true" data-skeleton>${skeletonPaper(1)}</div>` : ''}
    </section>`;
  }

  const exportBtn = `<button class="btn" id="rq-export" ${ui.exporting || !s.papers.length ? 'disabled' : ''}>${ui.exporting ? 'Drafting…' : 'Draft evidence brief → approval'}</button>`;

  const display = s.papers.slice(0, 30);
  const displayIdsArr = display.map((p) => p.id);
  const displayIds = new Set(displayIdsArr);
  for (const id of [...ui.picked]) if (!displayIds.has(id)) ui.picked.delete(id);
  const pickedCount = ui.picked.size;

  const library = s.papers.length
    ? `<ul class="lib-list">${display
        .map((p) => {
          const busyVerify = ui.verifying[p.id];
          const url = safeUrl(p.url) || (p.doi ? `https://doi.org/${p.doi}` : '');
          const picked = ui.picked.has(p.id);
          return `<li class="${picked ? 'selected' : ''}" data-lib-id="${esc(p.id)}">
            <button type="button" class="pick" data-pick="${esc(p.id)}" aria-pressed="${picked ? 'true' : 'false'}" title="${picked ? 'Deselect' : 'Select'} source (Shift-click selects a range)" aria-label="Select ${esc(p.title)}"><span aria-hidden="true"></span></button>
            <div class="lib-main">
              <div class="lib-title">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>` : esc(p.title)}</div>
              <div class="muted small">${esc(p.source || 'OpenAlex')} · ${esc(p.year || 'n.d.')} · ${esc(p.venue || 'Venue not listed')} · ${esc(paperAuthors(p))}${p.summary ? ' · has extractive summary' : ' · no abstract'}</div>
              ${p.relatedCourses?.length ? `<div class="chips">${p.relatedCourses.map((c) => `<span class="tag">Course: ${esc(c)}</span>`).join('')}</div>` : ''}
            </div>
            <div class="row">
              ${verificationPill(p.verification?.status)}
              <button class="btn sm ghost" data-reverify="${esc(p.id)}" ${busyVerify ? 'disabled' : ''}>${busyVerify ? 'Verifying…' : 'Re-verify'}</button>
              <button class="btn sm ghost danger" data-remove="${esc(p.id)}">Remove</button>
            </div>
          </li>`;
        })
        .join('')}</ul>
      ${s.papers.length > 30 ? `<p class="muted small">Showing the newest 30 of ${s.papers.length} saved sources.</p>` : ''}`
    : emptyState('Library is empty', 'Run a full research brief or save a quick-search result — saved papers feed the Knowledge Vault graph, Assessments and Automation.');

  const pickedPapers = display.filter((p) => ui.picked.has(p.id));
  const stackChips = pickedPapers
    .slice(0, 4)
    .map((p, i) => `<span class="sel-chip" style="--i:${i}" title="${esc(p.title)}">${esc((p.title || '?').trim().charAt(0).toUpperCase() || '?')}</span>`)
    .join('');
  const moreChips = pickedCount > 4 ? `<span class="sel-chip more" style="--i:4">+${pickedCount - 4}</span>` : '';
  const selBar = `<div id="libSelBar" class="sel-bar ${pickedCount ? 'show' : ''}" aria-hidden="${pickedCount ? 'false' : 'true'}" aria-label="Selected sources">
    <div class="sel-stack">${stackChips}${moreChips}</div>
    <span class="sel-count">${pickedCount} selected</span>
    <div class="sel-acts">
      <button type="button" class="btn sm" id="sel-verify" title="Re-verify every selected source live">Re-verify</button>
      <button type="button" class="btn sm ghost danger" id="sel-remove" title="Remove selected sources from the library">Remove</button>
      <button type="button" class="btn sm ghost" id="sel-clear">Clear</button>
    </div>
  </div>`;

  root.innerHTML = `<div class="view view-research">
    ${sectionHead('RESEARCH AGENT + MONITORING AGENT + KNOWLEDGE AGENT', 'Research Lab', 'Search the live OpenAlex index (automatic real Crossref fallback when OpenAlex is rate-limited), then let three agents summarise (extractively), verify (Crossref DOI + retraction + duplicates) and index with citations.', '')}
    <section class="card search-card">
      ${form}
      ${fieldFb('rq-query')}
      ${pipeline}
    </section>
    ${errorBox}
    ${live}
    ${skBefore}
    ${approvalBox}
    ${results}
    <section class="card library">
      ${sectionHead('TRACEABLE LIBRARY', `Saved sources · ${s.papers.length}`, 'Everything here carries a live OpenAlex or Crossref record ID, DOI (when available) and verification status.', exportBtn)}
      ${library}
    </section>
  </div>${selBar}`;

  /* -------- form state sync -------- */
  const qEl = root.querySelector('#rq-query');
  const ppEl = root.querySelector('#rq-perpage');
  const yrEl = root.querySelector('#rq-year');
  const oaEl = root.querySelector('#rq-oa');
  qEl?.addEventListener('input', () => {
    ui.query = qEl.value;
  });
  ppEl?.addEventListener('change', () => {
    ui.perPage = ppEl.value;
  });
  yrEl?.addEventListener('input', () => {
    ui.yearFrom = yrEl.value;
  });
  oaEl?.addEventListener('change', () => {
    ui.openAccess = oaEl.checked;
  });

  const opts = () => {
    const y = parseInt(ui.yearFrom, 10);
    return {
      perPage: Math.min(10, Math.max(1, parseInt(ui.perPage, 10) || 6)),
      yearFrom: Number.isFinite(y) && y > 1800 ? y : null,
      openAccess: !!ui.openAccess,
    };
  };

  const runQuick = async () => {
    const query = ui.query.trim();
    if (!query) {
      ui.error = 'Enter a research query first.';
      ctx.rerender();
      return;
    }
    ui.busy = true;
    ui.busyKind = 'quick';
    ui.error = '';
    ctx.rerender();
    try {
      const { papers, total, provider, fallbackReason } = await searchWorks(query, { ...opts(), email, apiKey });
      ui.papers = papers.map((p) => ({ ...p, summary: null, keyPhrases: keyPhrases(`${p.title} ${p.abstract || ''}`, 4), previewAbstract: p.abstract }));
      ui.total = total;
      ui.source = 'quick';
      ui.provider = provider || 'OpenAlex';
      ui.fallback = fallbackReason || '';
      ui.lastOpenAccess = !!ui.openAccess;
      ui.noteId = null;
      if (!papers.length) ui.error = `${ui.provider} returned no works for “${query}”${ui.yearFrom ? ` since ${ui.yearFrom}` : ''}${ui.openAccess && ui.provider === 'OpenAlex' ? ' (open access only)' : ''}. Try broader keywords or relax filters.`;
    } catch (e) {
      ui.error = `Search failed: ${e?.message || e}. Check your connection and try again.`;
    }
    ui.busy = false;
    ctx.rerender();
  };

  const runBrief = async () => {
    const query = ui.query.trim();
    if (!query) {
      ui.error = 'Enter a research query first.';
      ctx.rerender();
      return;
    }
    ui.busy = true;
    ui.busyKind = 'brief';
    ui.error = '';
    ui.papers = [];
    ui.total = 0;
    ui.source = 'brief';
    ui.fallback = '';
    ui.lastOpenAccess = !!ui.openAccess;
    ctx.rerender();
    try {
      const res = await orchestrator.researchBrief({
        query,
        ...opts(),
        onResults: ({ papers, total, provider, fallbackReason }) => {
          ui.papers = papers.map((p) => ({ ...p, summary: summarizeAbstract(p.abstract, p.title, 2), keyPhrases: keyPhrases(`${p.title} ${p.abstract || ''}`, 4) }));
          ui.total = total;
          ui.provider = provider || 'OpenAlex';
          ui.fallback = fallbackReason || '';
          ctx.rerender();
        },
      });
      if (res.cancelled) {
        ui.error = res.error ? `Research brief failed: ${res.error}` : 'Research brief cancelled — no further steps were run.';
      } else {
        ui.papers = res.papers;
        ui.total = res.total;
        ui.source = 'brief';
        ui.provider = res.provider || 'OpenAlex';
        ui.fallback = res.fallbackReason || '';
        ui.noteId = res.noteId;
        toast(`Brief complete · ${res.papers.length} sources verified & indexed`, 'ok');
      }
    } catch (e) {
      ui.error = e?.message || String(e);
    }
    ui.busy = false;
    ctx.rerender();
  };

  root.querySelector('#rq-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runQuick();
  });
  root.querySelector('#rq-brief')?.addEventListener('click', runBrief);

  /* -------- result actions -------- */
  root.querySelectorAll('[data-save]').forEach((b) =>
    b.addEventListener('click', () => {
      const p = ui.papers[Number(b.dataset.save)];
      if (!p) return;
      const emptyEl = store.state.papers.length === 0 ? root.querySelector('.library .empty') : null;
      burstFromEl(b, { colors: ['#1fa055', '#e0613e', '#f2b23a'] });
      const commit = () => {
        let added = false;
        store.update((st) => {
          const res = addPaperToLibrary(st, p, { summary: p.summary ?? null });
          added = res.added;
          rebuildGraph(st);
        }, { type: 'data' });
        audit(store.state.profile.name || 'You', 'paper.saved', p.title);
        toast(added ? 'Saved to library · concept graph rebuilt' : 'Already in library — entry refreshed', 'ok');
        ctx.rerender();
      };
      if (emptyEl) transitionOut(emptyEl, commit);
      else commit();
    })
  );

  const reverify = async (id) => {
    if (!id || ui.verifying[id]) return;
    ui.verifying[id] = true;
    ctx.rerender();
    try {
      const res = await orchestrator.verifySavedPaper(id);
      if (res.task?.status === 'completed') {
        toast(`Verification: ${res.task.output?.status || res.paper?.verification?.status || 'updated'}`, res.task.output?.status === 'verified' ? 'ok' : 'warn');
        const mine = ui.papers.find((p) => p.id === id);
        if (mine && res.paper) mine.verification = res.paper.verification;
      } else {
        ui.error = res.task?.error ? `Verification failed: ${res.task.error}` : 'Verification cancelled.';
      }
    } catch (e) {
      ui.error = e?.message || String(e);
    }
    delete ui.verifying[id];
    ctx.rerender();
  };
  root.querySelectorAll('[data-reverify]').forEach((b) => b.addEventListener('click', () => reverify(b.dataset.reverify)));

  root.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.remove;
      const p = store.state.papers.find((x) => x.id === id);
      if (!p) return;
      store.update((st) => {
        st.papers = st.papers.filter((x) => x.id !== id);
        rebuildGraph(st);
      }, { type: 'data' });
      audit(store.state.profile.name || 'You', 'paper.removed', p.title);
      ui.picked.delete(id);
      if (ui.lastPick === id) ui.lastPick = null;
      ui.papers = ui.papers.map((x) => (x.id === id ? { ...x, verification: null } : x));
      toast('Removed from library · graph rebuilt', 'info');
      ctx.rerender();
    })
  );

  /* -------- library multi-select + stacking bar -------- */
  const togglePick = (id, shift) => {
    if (shift && ui.lastPick && displayIdsArr.includes(ui.lastPick)) {
      const a = displayIdsArr.indexOf(ui.lastPick);
      const b = displayIdsArr.indexOf(id);
      const [lo, hi] = a < b ? [a, b] : [b, a];
      const makeActive = !ui.picked.has(id);
      for (let i = lo; i <= hi; i++) {
        if (makeActive) ui.picked.add(displayIdsArr[i]);
        else ui.picked.delete(displayIdsArr[i]);
      }
    } else if (ui.picked.has(id)) {
      ui.picked.delete(id);
    } else {
      ui.picked.add(id);
    }
    ui.lastPick = id;
    ctx.rerender();
  };
  root.querySelectorAll('[data-pick]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      togglePick(b.dataset.pick, e.shiftKey);
    })
  );
  root.querySelector('#sel-clear')?.addEventListener('click', () => {
    ui.picked.clear();
    ui.lastPick = null;
    ctx.rerender();
  });
  root.querySelector('#sel-remove')?.addEventListener('click', (e) => {
    const ids = [...ui.picked];
    if (!ids.length) return;
    burstFromEl(e.currentTarget, { colors: ['#d1432f', '#e0613e', '#f2b23a'], count: 16 });
    const removed = store.state.papers.filter((p) => ids.includes(p.id));
    store.update((st) => {
      st.papers = st.papers.filter((x) => !ids.includes(x.id));
      rebuildGraph(st);
    }, { type: 'data' });
    const who = store.state.profile.name || 'You';
    for (const p of removed) audit(who, 'paper.removed', p.title);
    ui.papers = ui.papers.map((x) => (ids.includes(x.id) ? { ...x, verification: null } : x));
    ui.picked.clear();
    ui.lastPick = null;
    toast(`Removed ${removed.length} source${removed.length === 1 ? '' : 's'} · graph rebuilt`, 'info');
    ctx.rerender();
  });
  root.querySelector('#sel-verify')?.addEventListener('click', async (e) => {
    const ids = displayIdsArr.filter((id) => ui.picked.has(id));
    if (!ids.length) return;
    burstFromEl(e.currentTarget, { colors: ['#1fa055', '#e0613e', '#f2b23a'], count: 14 });
    for (const id of ids) {
      if (!store.state.papers.some((p) => p.id === id)) continue;
      await reverify(id);
    }
  });
  root.querySelectorAll('.library .lib-list li').forEach((li) => enhanceSwipe(li, { label: 'Remove', actionSelector: '[data-remove]' }));

  /* -------- export approval -------- */
  root.querySelector('#rq-export')?.addEventListener('click', async () => {
    if (ui.exporting) return;
    ui.exporting = true;
    ui.error = '';
    ctx.rerender();
    try {
      const res = await orchestrator.exportBriefWorkflow();
      if (res.approval) toast('Draft ready — waiting for your approval', 'ok');
      else ui.error = res.task?.error ? `Export draft failed: ${res.task.error}` : 'Export draft cancelled.';
    } catch (e) {
      ui.error = e?.message || String(e);
    }
    ui.exporting = false;
    ctx.rerender();
  });
  root.querySelector('#rq-approve')?.addEventListener('click', (e) => {
    if (!pendingApproval) return;
    burstFromEl(e.currentTarget, { colors: ['#1fa055', '#e0613e', '#f2b23a'], count: 16 });
    const a = orchestrator.approve(pendingApproval.id);
    if (a?.payload?.markdown) {
      downloadFile(a.payload.filename || 'orbit-evidence-brief.md', a.payload.markdown);
      toast('Approved — download started', 'ok');
    }
    ctx.rerender();
  });
  root.querySelector('#rq-reject')?.addEventListener('click', () => {
    if (!pendingApproval) return;
    orchestrator.reject(pendingApproval.id);
    toast('Export rejected — nothing left the browser', 'info');
    ctx.rerender();
  });
}
