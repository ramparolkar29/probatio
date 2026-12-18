import { store, uid, audit } from './store.js';
import { AGENT_BY_ID, COURSE_BY_ID, COURSES } from './catalog.js';
import { searchWorks } from './api.js';
import { summarizeAbstract, keyPhrases } from './text.js';
import { verifyPaper } from './verify.js';
import { addPaperToLibrary, addNote, rebuildGraph } from './knowledge.js';
import { buildRoadmap } from './learning.js';
import { generateQuiz } from './assess.js';
import { computeNext, dueAutomations } from './automation.js';

const listeners = new Set();
let seq = 0;

function emit(type, task) {
  for (const fn of listeners) fn({ type, task });
}

class Cancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'Cancelled';
  }
}

function updateStore(meta) {
  store.update(() => {}, meta);
}

function saveTask(task, phase) {
  updateStore({ type: 'task', phase, task });
  emit('task', task);
}

function touchTask(task, phase = 'progress') {
  updateStore({ type: 'task', phase, task });
  emit('task', task);
}

async function runTask(agentId, objective, input, work, { parentId = null, permission = 'automatic' } = {}) {
  const agent = AGENT_BY_ID[agentId];
  if (killEngaged()) {
    const blocked = {
      id: uid('task'),
      seq: ++seq,
      agentId,
      agentName: agent?.name || agentId,
      objective,
      input: input ?? null,
      permission,
      status: 'cancelled',
      createdAt: Date.now(),
      startedAt: Date.now(),
      endedAt: Date.now(),
      progress: { done: 0, total: 1, label: 'Blocked' },
      log: 'Blocked — kill switch engaged',
      output: null,
      verification: null,
      error: null,
      parentId,
      blockedByKill: true,
    };
    store.update((s) => {
      s.tasks.unshift(blocked);
      if (s.tasks.length > 80) s.tasks.length = 80;
    }, { type: 'task', phase: 'done', task: blocked });
    emit('task', blocked);
    audit('Kill switch', 'task.blocked', objective, blocked.id);
    return blocked;
  }
  const task = {
    id: uid('task'),
    seq: ++seq,
    agentId,
    agentName: agent?.name || agentId,
    objective,
    input: input ?? null,
    permission,
    status: 'running',
    createdAt: Date.now(),
    startedAt: Date.now(),
    endedAt: null,
    progress: { done: 0, total: 1, label: 'Starting' },
    log: 'Starting',
    output: null,
    verification: null,
    error: null,
    parentId,
  };
  store.update((s) => {
    s.tasks.unshift(task);
    if (s.tasks.length > 80) s.tasks.length = 80;
  }, { type: 'task', phase: 'start', task });
  emit('task', task);
  audit(agent?.name || agentId, 'task.started', objective, task.id);

  const ctx = {
    task,
    log: (msg) => {
      task.log = msg;
      touchTask(task, 'progress');
    },
    progress: (done, total, label) => {
      task.progress = { done, total, label };
      if (label) task.log = label;
      touchTask(task, 'progress');
    },
    check: () => {
      if (task.status === 'cancelled' || killEngaged()) throw new Cancelled();
    },
  };

  try {
    const result = await work(ctx);
    ctx.check();
    task.output = result?.output ?? result ?? null;
    task.verification = result?.verification ?? null;
    task.status = 'completed';
    task.log = 'Task complete';
    task.progress = { done: 1, total: 1, label: 'Task complete' };
  } catch (e) {
    if (e instanceof Cancelled || task.status === 'cancelled') {
      task.status = 'cancelled';
      task.log = 'Cancelled';
    } else {
      task.status = 'failed';
      task.error = e?.message || String(e);
      task.log = `Failed: ${task.error}`;
    }
  }
  task.endedAt = Date.now();
  saveTask(task, 'done');
  audit(agent?.name || agentId, `task.${task.status}`, task.error || objective, task.id);
  return task;
}

function cancelled(task) {
  return task.status !== 'completed';
}

async function summarizePapers(papers, ctx) {
  const out = [];
  for (let i = 0; i < papers.length; i++) {
    ctx.check();
    const p = papers[i];
    ctx.progress(i, papers.length, `Reading abstract ${i + 1}/${papers.length}`);
    const summary = summarizeAbstract(p.abstract, p.title, 2);
    out.push({
      ...p,
      summary,
      summaryNote: summary ? 'Extractive summary from the paper abstract (2 sentences).' : 'Abstract unavailable — no summary generated.',
      keyPhrases: keyPhrases(`${p.title} ${p.abstract || ''}`, 4),
    });
  }
  return out;
}

async function verifyPapers(papers, ctx) {
  const out = [];
  for (let i = 0; i < papers.length; i++) {
    ctx.check();
    ctx.progress(i, papers.length, `Verifying source ${i + 1}/${papers.length}`);
    const verification = await verifyPaper(papers[i], store.state);
    out.push({ ...papers[i], verification });
  }
  return out;
}

function indexPapers(papers, ctx) {
  let added = 0;
  store.update((s) => {
    for (const p of papers) {
      const res = addPaperToLibrary(s, p, {
        summary: p.summary ?? null,
        summaryNote: p.summaryNote ?? null,
        verification: p.verification ?? null,
      });
      if (res.added) added++;
    }
    rebuildGraph(s);
  }, { type: 'data' });
  ctx.progress(1, 1, `Indexed ${added} new papers · graph rebuilt`);
  return { added, nodes: store.state.graph.nodes.length };
}

/* ------------------------------------------------------------------ */
/* Workflows                                                           */
/* ------------------------------------------------------------------ */

export async function researchBrief({ query, perPage = 6, yearFrom = null, openAccess = false, onResults = null }) {
  if (killEngaged()) return { cancelled: true, halted: true, error: null, tasks: [] };
  const clean = String(query || '').trim();
  if (!clean) throw new Error('Enter a research query first.');
  const email = store.state.settings.openalexEmail || '';
  const apiKey = store.state.settings.openalexKey || '';

  const researchTask = await runTask('research', `Search & summarize: “${clean}”`, { query: clean, perPage, yearFrom, openAccess }, async (ctx) => {
    ctx.progress(0, 3, 'Querying OpenAlex index');
    const res = await searchWorks(clean, { perPage, yearFrom, openAccess, email, apiKey });
    ctx.check();
    const { papers, total, provider, fallbackReason } = res;
    if (provider === 'Crossref') ctx.log(`OpenAlex unavailable (${fallbackReason || 'rate-limited'}) — fetched real results from Crossref instead`);
    ctx.progress(1, 3, `${provider} returned ${total} works · analysing top ${papers.length}`);
    if (onResults) onResults({ papers, total, verified: false, provider, fallbackReason: fallbackReason || null, openAccessDropped: !!res.openAccessDropped });
    const summarised = await summarizePapers(papers, ctx);
    ctx.progress(2, 3, 'Summaries ready');
    return { output: { total, papers: summarised, provider, fallbackReason: fallbackReason || null, openAccessDropped: !!res.openAccessDropped } };
  });
  if (cancelled(researchTask)) return { cancelled: true, error: researchTask.error, tasks: [researchTask.id] };

  const summarised = researchTask.output?.papers || [];
  const provider = researchTask.output?.provider || 'OpenAlex';
  const fallbackReason = researchTask.output?.fallbackReason || null;

  const verifyTask = await runTask('monitoring', `Verify sources for: “${clean}”`, { query: clean, count: summarised.length }, async (ctx) => {
    const verified = await verifyPapers(summarised, ctx);
    store.update(() => {}, { type: 'data' });
    return {
      output: { papers: verified },
      verification: {
        status: 'checked',
        verified: verified.filter((p) => p.verification?.status === 'verified').length,
        flagged: verified.filter((p) => p.verification?.status === 'flagged' || p.verification?.status === 'retracted').length,
        unverified: verified.filter((p) => p.verification?.status === 'unverified').length,
      },
    };
  }, { parentId: researchTask.id });
  if (cancelled(verifyTask)) return { cancelled: true, error: verifyTask.error, tasks: [researchTask.id, verifyTask.id] };

  const verified = verifyTask.output?.papers || [];

  const knowledgeTask = await runTask('knowledge', `Index & connect: “${clean}”`, { query: clean }, async (ctx) => {
    ctx.progress(0, 2, 'Saving verified sources to library');
    const indexed = indexPapers(verified, ctx);
    const topic = verified[0]?.primaryTopic || clean;
    const lines = verified.map(
      (p, i) =>
        `${i + 1}. ${p.title} (${p.year || 'n.d.'}) — ${p.venue || 'Unknown venue'}. ${p.doi ? `https://doi.org/${p.doi}` : 'No DOI'} · Verification: ${p.verification?.status || 'unverified'}`
    );
    const note = addNote(store.state, {
      title: `Research brief: ${clean}`,
      body: `Query: ${clean}\nIndex: ${provider}${fallbackReason ? ` (OpenAlex unavailable: ${fallbackReason})` : ''}\nTopic cluster: ${topic}\nSources reviewed: ${verified.length}\n\n${lines.join('\n')}`,
      tags: [...new Set([topic, ...(verified[0]?.topics || []).slice(0, 2)].filter(Boolean))],
      source: 'research-brief',
    });
    store.update((s) => {
      rebuildGraph(s);
    }, { type: 'data' });
    ctx.progress(2, 2, `Saved ${indexed.added} new papers · brief note created`);
    return { output: { ...indexed, noteId: note.id } };
  }, { parentId: researchTask.id });

  updateStore({ type: 'data' });
  return {
    cancelled: false,
    query: clean,
    total: researchTask.output?.total ?? verified.length,
    papers: verified,
    tasks: [researchTask.id, verifyTask.id, knowledgeTask.id],
    noteId: knowledgeTask.output?.noteId || null,
    provider,
    fallbackReason,
    openAccessDropped: !!researchTask.output?.openAccessDropped,
  };
}

export async function learningWorkflow(goal) {
  if (killEngaged()) return { cancelled: true, halted: true, error: null };
  const clean = String(goal || '').trim();
  if (!clean) throw new Error('Describe your learning goal first.');
  const learningTask = await runTask('learning', `Build roadmap: “${clean}”`, { goal: clean }, async (ctx) => {
    ctx.progress(0, 2, 'Matching goal against curated catalog');
    await new Promise((r) => setTimeout(r, 280));
    ctx.check();
    const roadmap = buildRoadmap(clean);
    if (roadmap.error) throw new Error(roadmap.error);
    ctx.progress(1, 2, `Selected ${roadmap.items.length} courses · checking prerequisites`);
    store.update((s) => {
      s.roadmap = roadmap;
      s.profile.goal = clean;
    }, { type: 'data' });
    return { output: { roadmapId: roadmap.id, items: roadmap.items.length, matched: roadmap.matched } };
  });
  if (cancelled(learningTask)) return { cancelled: true, error: learningTask.error };

  const knowledgeTask = await runTask('knowledge', `Index roadmap topics`, { roadmapId: store.state.roadmap.id }, async (ctx) => {
    ctx.progress(0, 1, 'Linking course topics into graph');
    store.update((s) => {
      rebuildGraph(s);
    }, { type: 'data' });
    return { output: { nodes: store.state.graph.nodes.length } };
  }, { parentId: learningTask.id });
  updateStore({ type: 'data' });
  return { cancelled: false, roadmap: store.state.roadmap, tasks: [learningTask.id, knowledgeTask.id] };
}

export async function assessmentWorkflow() {
  if (killEngaged()) return { task: null, quiz: null, halted: true };
  const task = await runTask('assessment', 'Generate quiz from library & roadmap', {}, async (ctx) => {
    ctx.progress(0, 2, 'Collecting source material');
    await new Promise((r) => setTimeout(r, 220));
    ctx.check();
    const { quiz, error } = generateQuiz(store.state);
    if (error) throw new Error(error);
    ctx.progress(1, 2, `Drafted ${quiz.questions.length} questions from real sources`);
    store.update((s) => {
      s.assessments.unshift(quiz);
      if (s.assessments.length > 30) s.assessments.length = 30;
    }, { type: 'data' });
    return { output: { quizId: quiz.id, questions: quiz.questions.length } };
  });
  updateStore({ type: 'data' });
  return { task, quiz: task.status === 'completed' ? store.state.assessments[0] : null };
}

export async function automationWorkflow(autoId, { manual = false } = {}) {
  if (killEngaged()) return { task: null, newCount: 0, halted: true };
  const auto = store.state.automations.find((a) => a.id === autoId);
  if (!auto) throw new Error('Automation not found.');
  const email = store.state.settings.openalexEmail || '';
  const apiKey = store.state.settings.openalexKey || '';
  const autoTask = await runTask(
    'automation',
    `${manual ? 'Manual' : 'Scheduled'} check: “${auto.name}”`,
    { automationId: auto.id, query: auto.query, cadence: auto.cadence },
    async (ctx) => {
      ctx.progress(0, 4, 'Checking OpenAlex for new publications');
      const res = await searchWorks(auto.query, { perPage: auto.perPage, sort: 'publication_date:desc', email, apiKey });
      ctx.check();
      const { papers, total, provider, fallbackReason } = res;
      if (provider === 'Crossref') ctx.log(`OpenAlex unavailable (${fallbackReason || 'rate-limited'}) — checked Crossref instead`);
      const known = new Set([...(auto.seenIds || []), ...store.state.papers.map((p) => p.id)]);
      const knownDois = new Set(store.state.papers.map((p) => p.doi).filter(Boolean).map((d) => d.toLowerCase()));
      const fresh = papers.filter((p) => !known.has(p.id) && !(p.doi && knownDois.has(p.doi.toLowerCase())));
      ctx.progress(1, 4, `${provider} returned ${papers.length} recent works · ${fresh.length} new`);
      if (!fresh.length) {
        store.update((s) => {
          const a = s.automations.find((x) => x.id === auto.id);
          a.lastRunAt = Date.now();
          a.nextRunAt = computeNext(a.cadence);
          a.lastResult = { at: Date.now(), newCount: 0, provider, message: `${provider} returned no new publications since last run.` };
        }, { type: 'data' });
        return { output: { newCount: 0, total, provider, fallbackReason: fallbackReason || null } };
      }
      const summarised = await summarizePapers(fresh, ctx);
      const verified = await verifyPapers(summarised, ctx);
      ctx.progress(3, 4, 'Adding verified papers to library');
      const indexed = indexPapers(verified, { progress: () => {} });
      store.update((s) => {
        const a = s.automations.find((x) => x.id === auto.id);
        a.seenIds = [...new Set([...(a.seenIds || []), ...fresh.map((p) => p.id)])].slice(-80);
        a.lastRunAt = Date.now();
        a.nextRunAt = computeNext(a.cadence);
        a.lastResult = {
          at: Date.now(),
          newCount: fresh.length,
          provider,
          message: `${fresh.length} new paper(s) added via ${provider} · ${indexed.added} saved to library`,
          paperIds: fresh.map((p) => p.id),
        };
      }, { type: 'data' });
      return { output: { newCount: fresh.length, provider, fallbackReason: fallbackReason || null, papers: verified.map((p) => ({ title: p.title, year: p.year, status: p.verification?.status })) } };
    },
    { permission: 'automatic' }
  );
  updateStore({ type: 'data' });
  return { task: autoTask, newCount: autoTask.output?.newCount ?? 0 };
}

export function composeEvidenceBrief() {
  const s = store.state;
  if (!s.papers.length) throw new Error('Library is empty — run a research brief or save papers first.');
  const lines = [];
  lines.push(`# Probatio — Evidence Brief`);
  lines.push('');
  lines.push(`Generated: ${new Date().toLocaleString()}`);
  if (s.roadmap?.goal) lines.push(`Learning goal: ${s.roadmap.goal}`);
  lines.push('');
  lines.push(`## Sources (${s.papers.length})`);
  lines.push('');
  s.papers.forEach((p, i) => {
    lines.push(`### ${i + 1}. ${p.title}`);
    lines.push(`- Authors: ${(p.authors || []).join(', ') || 'Not listed'}`);
    lines.push(`- Year: ${p.year || 'n.d.'} · Venue: ${p.venue || 'Unknown'}`);
    lines.push(`- DOI: ${p.doi ? `https://doi.org/${p.doi}` : 'None'} · ${p.source || 'OpenAlex'} ID: ${p.id}`);
    lines.push(`- Verification: ${p.verification?.status || 'not verified yet'}`);
    if (p.summary) lines.push(`- Extractive summary: ${p.summary}`);
    lines.push('');
  });
  if (s.notes.length) {
    lines.push(`## Notes`);
    s.notes.slice(0, 10).forEach((n) => lines.push(`- **${n.title}**: ${n.body.slice(0, 280)}${n.body.length > 280 ? '…' : ''}`));
    lines.push('');
  }
  lines.push(`---`);
  lines.push(`Every claim above links to a traceable source record. Summaries are extractive (verbatim sentences from abstracts), not generated claims.`);
  return lines.join('\n');
}

export async function exportBriefWorkflow() {
  if (killEngaged()) return { task: null, approval: null, halted: true };
  const task = await runTask(
    'research',
    'Draft literature review export',
    { sources: store.state.papers.length },
    async (ctx) => {
      ctx.progress(0, 2, 'Composing evidence brief with citations');
      await new Promise((r) => setTimeout(r, 260));
      ctx.check();
      let markdown;
      try {
        markdown = composeEvidenceBrief();
      } catch (e) {
        throw new Error(e.message);
      }
      ctx.progress(2, 2, 'Draft ready — external export requires your approval');
      return { output: { chars: markdown.length, markdown } };
    },
    { permission: 'approval_required' }
  );
  if (task.status !== 'completed') return { task, approval: null };
  const approval = {
    id: uid('apr'),
    kind: 'export',
    title: 'Export evidence brief (.md)',
    detail: 'Publishing or exporting a literature review is an external action. Probatio waits for your approval before releasing the draft.',
    payload: { filename: `orbit-evidence-brief-${new Date().toISOString().slice(0, 10)}.md`, markdown: task.output.markdown },
    status: 'pending',
    createdAt: Date.now(),
    taskId: task.id,
  };
  store.update((s) => {
    s.approvals.unshift(approval);
  }, { type: 'data' });
  audit('Research Agent', 'approval.requested', approval.title, task.id);
  return { task, approval };
}

export async function verifySavedPaper(paperId) {
  if (killEngaged()) return { task: null, paper: null, halted: true };
  const paper = store.state.papers.find((p) => p.id === paperId);
  if (!paper) throw new Error('Paper not found in library.');
  const task = await runTask('monitoring', `Re-verify: “${paper.title.slice(0, 64)}”`, { paperId }, async (ctx) => {
    ctx.progress(0, 1, 'Checking Crossref · retraction · duplicates');
    const verification = await verifyPaper(paper, store.state);
    ctx.check();
    store.update((s) => {
      const p = s.papers.find((x) => x.id === paperId);
      if (p) p.verification = verification;
    }, { type: 'data' });
    return { output: { status: verification.status }, verification };
  });
  updateStore({ type: 'data' });
  return { task, paper: store.state.papers.find((p) => p.id === paperId) };
}

export function approve(id) {
  let result = null;
  store.update((s) => {
    const a = s.approvals.find((x) => x.id === id);
    if (!a || a.status !== 'pending') return;
    a.status = 'approved';
    a.decidedAt = Date.now();
    a.decisionBy = s.profile.name || 'You';
    result = a;
  }, { type: 'data' });
  if (result) audit(result.decisionBy, 'approval.approved', result.title);
  return result;
}

export function reject(id) {
  store.update((s) => {
    const a = s.approvals.find((x) => x.id === id);
    if (!a || a.status !== 'pending') return;
    a.status = 'rejected';
    a.decidedAt = Date.now();
    a.decisionBy = s.profile.name || 'You';
  }, { type: 'data' });
  audit(store.state.profile.name || 'You', 'approval.rejected', 'Approval request rejected');
}

export function cancelTask(id) {
  const t = store.state.tasks.find((x) => x.id === id);
  if (!t || t.status !== 'running') return false;
  t.status = 'cancelled';
  t.log = 'Cancelled by user';
  t.endedAt = Date.now();
  saveTask(t, 'done');
  audit(store.state.profile.name || 'You', 'task.cancelled', t.objective, t.id);
  return true;
}

export function killEngaged() {
  return store.state.settings?.killSwitch === true;
}

/* Global emergency latch. Engaging it cancels every running task, freezes the
   scheduler and autopilot, and makes every workflow entry point refuse to
   start new work until releaseKill() is called. Persisted in state so a reload
   stays shut down. */
export function engageKill() {
  const already = killEngaged();
  const name = store.state.profile.name || 'You';
  store.update((s) => {
    if (!s.settings) s.settings = {};
    s.settings.killSwitch = true;
  }, { type: 'data' });
  const running = store.state.tasks.filter((t) => t.status === 'running');
  for (const t of running) {
    t.status = 'cancelled';
    t.log = 'Halted by kill switch — system shut down';
    t.endedAt = Date.now();
    saveTask(t, 'done');
  }
  audit(name, 'kill_switch', `KILL SWITCH ENGAGED — system halted · ${running.length} running task(s) stopped · agents, workflows, monitors and autopilot frozen${already ? ' (already engaged)' : ''}`, running[0]?.id);
  return { stopped: running.length };
}

export function releaseKill() {
  if (!killEngaged()) return false;
  store.update((s) => {
    if (!s.settings) s.settings = {};
    s.settings.killSwitch = false;
  }, { type: 'data' });
  lastCycleAt = 0;
  lastCycleErrorAt = 0;
  audit(store.state.profile.name || 'You', 'kill_switch.released', 'Kill switch disengaged — agents and scheduler released');
  if (schedulerStarted) setTimeout(() => schedulerTick().catch(() => {}), 900);
  return true;
}

export function stopAll() {
  const running = store.state.tasks.filter((t) => t.status === 'running');
  for (const t of running) {
    t.status = 'cancelled';
    t.log = 'Stopped by kill switch';
    t.endedAt = Date.now();
    saveTask(t, 'done');
  }
  if (running.length) audit(store.state.profile.name || 'You', 'kill_switch', `Stopped ${running.length} running task(s)`);
  return running.length;
}

export function activeTask(agentId) {
  return store.state.tasks.find((t) => t.agentId === agentId && t.status === 'running') || null;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ------------------------------------------------------------------ */
/* Continuous autopilot                                                */
/* ------------------------------------------------------------------ */

const AUTOPILOT_TOPICS = [
  'machine learning',
  'large language models',
  'retrieval augmented generation',
  'graph neural networks',
  'federated learning',
  'human computer interaction',
];

function autopilotPool(state) {
  const pool = [];
  const add = (q) => {
    const clean = String(q || '').trim();
    if (!clean || clean.length > 90) return;
    const key = clean.toLowerCase();
    if (!pool.some((x) => x.key === key)) pool.push({ key, q: clean });
  };
  add(state.profile.goal);
  for (const item of state.roadmap?.items || []) {
    const c = COURSE_BY_ID[item.courseId];
    if (c) add(c.topics[0]);
  }
  for (const a of state.automations || []) add(a.query);
  for (const t of AUTOPILOT_TOPICS) add(t);
  return pool;
}

let autopilotRunning = false;
let lastCycleAt = 0;
let lastCycleErrorAt = 0;

export async function autopilotCycle() {
  if (killEngaged()) return { cancelled: true, halted: true, newCount: 0, added: 0, linked: 0, tasks: [] };
  if (autopilotRunning) return null;
  autopilotRunning = true;
  try {
    const res = await runAutopilotCycle();
    if (res?.error) lastCycleErrorAt = Date.now();
    return res;
  } catch (e) {
    lastCycleErrorAt = Date.now();
    throw e;
  } finally {
    autopilotRunning = false;
    lastCycleAt = Date.now();
  }
}

async function runAutopilotCycle() {
  const s0 = store.state;
  const pool = autopilotPool(s0);
  const cursor = Number.isInteger(s0.autopilot?.cursor) ? s0.autopilot.cursor % pool.length : 0;
  const query = pool[cursor].q;
  const cycleNo = (s0.autopilot?.total || 0) + 1;
  const email = s0.settings.openalexEmail || '';
  const apiKey = s0.settings.openalexKey || '';
  const taskIds = [];
  let provider = 'OpenAlex';
  let fallback = null;
  const stopInfo = (t) => ({ cancelled: t.status === 'cancelled', error: t.error || null });
  const record = (partial) => {
    store.update((st) => {
      if (!st.autopilot) st.autopilot = { cursor: 0, total: 0, runs: [] };
      st.autopilot.cursor = (cursor + 1) % pool.length;
      st.autopilot.total = cycleNo;
      st.autopilot.lastRunAt = Date.now();
      st.autopilot.runs.unshift({
        id: uid('run'),
        at: Date.now(),
        cycle: cycleNo,
        query,
        provider,
        fallback,
        newCount: 0,
        added: 0,
        verified: 0,
        flagged: 0,
        linked: 0,
        quizId: null,
        cancelled: false,
        error: null,
        taskIds,
        ...partial,
      });
      if (st.autopilot.runs.length > 40) st.autopilot.runs.length = 40;
    }, { type: 'data' });
  };

  // 1 · Automation — watch the live indexes for the newest real works on the rotated topic
  const input = { autopilot: true, cycle: cycleNo, query };
  const watch = await runTask('automation', `Autopilot watch: “${query}”`, input, async (ctx) => {
    ctx.progress(0, 3, `Querying OpenAlex · recent works on “${query}”`);
    const yearFrom = new Date().getFullYear() - 1;
    const res = await searchWorks(query, { perPage: 4, yearFrom, hasAbstract: true, email, apiKey });
    ctx.check();
    const { papers, total, provider: via, fallbackReason } = res;
    if (via === 'Crossref') ctx.log(`OpenAlex unavailable (${fallbackReason || 'rate-limited'}) — fetched real results from Crossref instead`);
    const knownIds = new Set(store.state.papers.map((p) => p.id));
    const knownDois = new Set(store.state.papers.map((p) => p.doi).filter(Boolean).map((d) => d.toLowerCase()));
    const fresh = papers.filter((p) => !knownIds.has(p.id) && !(p.doi && knownDois.has(p.doi.toLowerCase())));
    ctx.progress(2, 3, `${via} returned ${papers.length} recent · ${fresh.length} not yet in library`);
    return { output: { total, fresh, provider: via, fallbackReason: fallbackReason || null } };
  });
  taskIds.push(watch.id);
  if (!cancelled(watch)) {
    provider = watch.output?.provider || provider;
    fallback = watch.output?.fallbackReason || null;
  }
  if (cancelled(watch)) {
    record({ ...stopInfo(watch) });
    if (watch.status === 'failed') audit('Orchestrator', 'autopilot.error', `${query} · ${watch.error || 'watch failed'}`, watch.id);
    return { cycle: cycleNo, query, cancelled: watch.status === 'cancelled', error: watch.error, newCount: 0, added: 0, tasks: taskIds };
  }
  const fresh = watch.output?.fresh || [];
  if (!fresh.length) {
    record({});
    audit('Orchestrator', 'autopilot.cycle', `${query} · ${provider} checked — nothing new yet`, watch.id);
    return { cycle: cycleNo, query, cancelled: false, newCount: 0, added: 0, tasks: taskIds };
  }

  // 2 · Research — extractive summaries of the fresh abstracts
  const research = await runTask('research', `Summarise ${fresh.length} new work(s) on “${query}”`, input, async (ctx) => {
    ctx.progress(0, fresh.length, `Reading ${fresh.length} abstract(s)`);
    const summarised = await summarizePapers(fresh, ctx);
    ctx.progress(fresh.length, fresh.length, 'Extractive summaries ready');
    return { output: { papers: summarised } };
  }, { parentId: watch.id });
  taskIds.push(research.id);
  if (cancelled(research)) {
    record({ ...stopInfo(research), newCount: fresh.length });
    return { cycle: cycleNo, query, cancelled: research.status === 'cancelled', error: research.error, newCount: fresh.length, added: 0, tasks: taskIds };
  }
  const summarised = research.output?.papers || [];

  // 3 · Monitoring — real Crossref / retraction / duplicate verification
  const verifyTask = await runTask('monitoring', `Verify ${summarised.length} new source(s) on “${query}”`, input, async (ctx) => {
    const verified = await verifyPapers(summarised, ctx);
    return { output: { papers: verified } };
  }, { parentId: watch.id });
  taskIds.push(verifyTask.id);
  if (cancelled(verifyTask)) {
    record({ ...stopInfo(verifyTask), newCount: fresh.length });
    return { cycle: cycleNo, query, cancelled: verifyTask.status === 'cancelled', error: verifyTask.error, newCount: fresh.length, added: 0, tasks: taskIds };
  }
  const verified = verifyTask.output?.papers || [];
  const verifiedCount = verified.filter((p) => p.verification?.status === 'verified').length;
  const flaggedCount = verified.filter((p) => p.verification?.status === 'flagged' || p.verification?.status === 'retracted').length;

  // 4 · Knowledge — index into the library, write the source-backed note, rebuild the graph
  let noteId = null;
  const knowTask = await runTask('knowledge', `Index & connect: “${query}”`, input, async (ctx) => {
    ctx.progress(0, 2, 'Saving verified sources to library');
    const indexed = indexPapers(verified, ctx);
    const topic = verified[0]?.primaryTopic || query;
    const lines = verified.map(
      (p, i) => `${i + 1}. ${p.title} (${p.year || 'n.d.'}) — ${p.venue || 'Unknown venue'}. ${p.doi ? `https://doi.org/${p.doi}` : 'No DOI'} · Verification: ${p.verification?.status || 'unverified'}`
    );
    const note = addNote(store.state, {
      title: `Autopilot note: ${query}`,
      body: `Autonomous cycle #${cycleNo} · topic: ${query}\nIndex: ${provider}${fallback ? ` (OpenAlex unavailable: ${fallback})` : ''}\nTopic cluster: ${topic}\nNew sources: ${verified.length}\n\n${lines.join('\n')}`,
      tags: [...new Set([topic, ...(verified[0]?.topics || []).slice(0, 2)].filter(Boolean))],
      source: 'autopilot',
    });
    noteId = note.id;
    store.update((st) => {
      rebuildGraph(st);
    }, { type: 'data' });
    ctx.progress(2, 2, `Saved ${indexed.added} new paper(s) · graph rebuilt`);
    return { output: { ...indexed, noteId: note.id } };
  }, { parentId: watch.id });
  taskIds.push(knowTask.id);
  if (cancelled(knowTask)) {
    record({ ...stopInfo(knowTask), newCount: fresh.length, verified: verifiedCount, flagged: flaggedCount });
    return { cycle: cycleNo, query, cancelled: knowTask.status === 'cancelled', error: knowTask.error, newCount: fresh.length, added: 0, tasks: taskIds };
  }
  const added = knowTask.output?.added ?? 0;

  // 5 · Learning — link the new sources to real courses whose topics appear in the query, titles, abstracts or topics
  let linked = [];
  const learn = await runTask('learning', `Link new sources to learning goal: “${s0.profile.goal || query}”`, input, async (ctx) => {
    ctx.progress(0, 2, 'Matching new sources against course topics');
    const st = store.state;
    const roadmapItems = st.roadmap?.items || [];
    const source = roadmapItems.length ? 'roadmap' : 'catalog';
    const candidates = roadmapItems.length
      ? roadmapItems.map((it) => COURSE_BY_ID[it.courseId]).filter(Boolean)
      : COURSES;
    const paperText = Object.fromEntries(
      fresh.map((p) => [p.id, `${p.title} ${p.primaryTopic || ''} ${(p.topics || []).join(' ')}`.toLowerCase()])
    );
    const hit = (term, text) => {
      const t = String(term || '').toLowerCase().trim();
      if (!t) return false;
      if (t.length < 4) return new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s)?([^a-z0-9]|$)`).test(text);
      return text.includes(t);
    };
    const queryLc = query.toLowerCase();
    const matched = [];
    const paperCourses = new Map();
    for (const c of candidates) {
      const evidence = [];
      for (const ct of c.topics) {
        const inQuery = hit(ct, queryLc);
        const paperHits = fresh.filter((p) => hit(ct, paperText[p.id]));
        if (inQuery || paperHits.length) {
          evidence.push(ct);
          for (const p of paperHits) {
            if (!paperCourses.has(p.id)) paperCourses.set(p.id, []);
            if (!paperCourses.get(p.id).includes(c.title)) paperCourses.get(p.id).push(c.title);
          }
          if (inQuery) {
            for (const p of fresh) {
              if (!paperCourses.has(p.id)) paperCourses.set(p.id, []);
              if (!paperCourses.get(p.id).includes(c.title)) paperCourses.get(p.id).push(c.title);
            }
          }
        }
      }
      if (evidence.length) matched.push({ courseId: c.id, course: c.title, overlap: evidence.slice(0, 3) });
    }
    ctx.check();
    ctx.progress(1, 2, matched.length ? `${matched.length} course(s) linked by topic evidence` : 'No topic overlap with current curriculum');
    store.update((s) => {
      for (const p of s.papers) {
        if (paperCourses.has(p.id)) p.relatedCourses = paperCourses.get(p.id);
      }
    }, { type: 'data' });
    linked = matched;
    return { output: { source, matched, goal: st.profile.goal || null } };
  }, { parentId: watch.id });
  taskIds.push(learn.id);
  if (cancelled(learn)) {
    record({ ...stopInfo(learn), newCount: fresh.length, added, verified: verifiedCount, flagged: flaggedCount, noteId });
    return { cycle: cycleNo, query, cancelled: learn.status === 'cancelled', error: learn.error, newCount: fresh.length, added, tasks: taskIds };
  }

  // 6 · Assessment — every third cycle, build a quiz from the real library material
  let quizId = null;
  if (cycleNo % 3 === 0 && store.state.papers.length + store.state.notes.length >= 2) {
    const quizTask = await runTask('assessment', `Build quiz from library (autopilot cycle #${cycleNo})`, input, async (ctx) => {
      ctx.progress(0, 2, 'Collecting real source material');
      const { quiz, error } = generateQuiz(store.state);
      ctx.check();
      if (error) return { output: { skipped: error } };
      ctx.progress(1, 2, `Drafted ${quiz.questions.length} questions from cited sources`);
      store.update((s) => {
        s.assessments.unshift(quiz);
        if (s.assessments.length > 30) s.assessments.length = 30;
      }, { type: 'data' });
      quizId = quiz.id;
      return { output: { quizId: quiz.id, questions: quiz.questions.length } };
    }, { parentId: watch.id });
    taskIds.push(quizTask.id);
  }

  record({
    newCount: fresh.length,
    added,
    verified: verifiedCount,
    flagged: flaggedCount,
    linked: linked.length,
    noteId,
    quizId,
  });
  audit('Orchestrator', 'autopilot.cycle', `${query} · ${provider}${fallback ? ' (fallback)' : ''} · ${fresh.length} new · ${added} indexed · ${linked.length} course link(s)`, watch.id);
  return { cycle: cycleNo, query, cancelled: false, newCount: fresh.length, added, linked: linked.length, quizId, tasks: taskIds };
}

/* ------------------------------------------------------------------ */
/* Scheduler — due monitors first, then the never-ending autopilot     */
/* ------------------------------------------------------------------ */

let autoTimer = 0;
let bootTimer = 0;
let tickBusy = false;
let schedulerStarted = false;

async function schedulerTick() {
  if (tickBusy) return;
  if (killEngaged()) return;
  const s = store.state;
  if (!s.settings.autoTick) return;
  if (s.tasks.some((t) => t.status === 'running')) return;
  const due = dueAutomations(s);
  if (due.length) {
    tickBusy = true;
    try {
      await automationWorkflow(due[0].id, { manual: false });
    } catch {
      /* monitor failure is recorded on its own task; autopilot still resumes next tick */
    } finally {
      tickBusy = false;
    }
    return;
  }
  if (s.settings.autopilot === false) return;
  if (autopilotRunning || Date.now() - lastCycleAt < 1500 || Date.now() - lastCycleErrorAt < 20000) return;
  tickBusy = true;
  try {
    await autopilotCycle();
  } catch (e) {
    audit('Orchestrator', 'autopilot.error', e?.message || String(e));
  } finally {
    tickBusy = false;
  }
}

export function startScheduler() {
  schedulerStarted = true;
  clearTimeout(bootTimer);
  clearInterval(autoTimer);
  bootTimer = setTimeout(() => {
    schedulerTick().catch(() => {});
  }, 2400);
  autoTimer = setInterval(() => {
    schedulerTick().catch(() => {});
  }, 6000);
}

export const orchestrator = {
  subscribe,
  researchBrief,
  learningWorkflow,
  assessmentWorkflow,
  automationWorkflow,
  exportBriefWorkflow,
  verifySavedPaper,
  approve,
  reject,
  cancelTask,
  stopAll,
  killEngaged,
  engageKill,
  releaseKill,
  activeTask,
  autopilotCycle,
  startScheduler,
};
