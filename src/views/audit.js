import { store, esc, audit, timeAgo, fmtTime } from '../orbit/store.js';
import { orchestrator } from '../orbit/orchestrator.js';
import { COURSES } from '../orbit/catalog.js';
import { sanitizeAssessments } from '../orbit/assess.js';
import { sectionHead, emptyState, taskPill, fmtDur, downloadFile, toast, fieldFb } from './helpers.js';
import { burstFromEl } from './fx.js';

const ui = { filter: 'all', confirmReset: false };

function outputSummary(t) {
  const o = t.output;
  if (!o) return '';
  if (Array.isArray(o.papers)) return `${o.papers.length} paper(s) processed`;
  if (typeof o.newCount === 'number') return `${o.newCount} new paper(s)`;
  if (typeof o.questions === 'number') return `${o.questions} question(s) drafted`;
  if (Array.isArray(o.items)) return `${o.items.length} roadmap item(s)`;
  if (typeof o.added === 'number') return `${o.added} new paper(s) indexed · graph ${o.nodes} nodes`;
  if (o.status) return `status: ${o.status}`;
  if (o.roadmapId) return 'roadmap saved';
  if (o.quizId) return 'quiz saved';
  if (o.noteId) return 'brief note created';
  if (o.chars) return `${o.chars} chars drafted`;
  const raw = JSON.stringify(o);
  return raw.length > 90 ? `${raw.slice(0, 88)}…` : raw;
}

function approvalCard(a, pending) {
  const isExport = a.kind === 'export' && a.payload?.markdown;
  return `<article class="card approval-item ${pending ? 'pending' : 'decided'}">
    <div class="apv-main">
      <div class="apv-top">
        <span class="pill ${pending ? 'pill-flagged' : a.status === 'approved' ? 'pill-verified' : 'pill-retracted'}">${pending ? 'Awaiting approval' : a.status === 'approved' ? 'Approved' : 'Rejected'}</span>
        <span class="muted small">${esc(fmtTime(a.createdAt))}${a.decidedAt ? ` · decided ${esc(timeAgo(a.decidedAt))} by ${esc(a.decisionBy || 'You')}` : ''}</span>
      </div>
      <h4>${esc(a.title)}</h4>
      <p class="muted">${esc(a.detail)}</p>
      ${isExport ? `<details class="preview-md"><summary>Preview draft (${esc(a.payload.filename)})</summary><pre>${esc(a.payload.markdown.slice(0, 1800))}${a.payload.markdown.length > 1800 ? '\n…' : ''}</pre></details>` : ''}
    </div>
    ${
      pending
        ? `<div class="apv-act">
            <button class="btn primary sm" data-approve="${esc(a.id)}">Approve${isExport ? ' & download' : ''}</button>
            <button class="btn ghost sm" data-reject="${esc(a.id)}">Reject</button>
          </div>`
        : ''
    }
  </article>`;
}

export function renderAudit(root, ctx) {
  const s = store.state;
  const running = s.tasks.filter((t) => t.status === 'running');
  const pending = s.approvals.filter((a) => a.status === 'pending');
  const decided = s.approvals.filter((a) => a.status !== 'pending').slice(0, 10);
  const tasks = s.tasks.slice(0, 40);
  const logs = s.audit.filter((e) => {
    if (ui.filter === 'all') return true;
    if (ui.filter === 'task') return e.action.startsWith('task.');
    if (ui.filter === 'approval') return e.action.startsWith('approval.');
    return !e.action.startsWith('task.') && !e.action.startsWith('approval.');
  }).slice(0, 120);

  const halted = orchestrator.killEngaged();
  const kill = `<section class="card kill-card ${halted ? 'halted' : running.length ? 'hot' : ''}">
    <div>
      <div class="kicker">KILL SWITCH · EMERGENCY HALT</div>
      <h3>${halted ? 'System halted — all agents offline' : running.length ? `${running.length} task${running.length > 1 ? 's' : ''} running` : 'All agents idle'}</h3>
      <p class="muted">${halted ? 'Kill switch is engaged. Every agent, running workflow, monitor and the autopilot loop is frozen — nothing new starts until you disengage the kill switch.' : 'Engaging the kill switch immediately halts every running task, freezes all agents, and stops monitors, autopilot and new workflow dispatch until you turn it back on. Completed work, library entries and logs stay intact.'}</p>
    </div>
    ${halted ? `<button class="btn primary" id="ad-kill-resume">Disengage kill switch — resume system</button>` : `<button class="btn danger" id="ad-stopall">Engage kill switch</button>`}
  </section>`;

  const approvals = `<section>
    ${sectionHead('HUMAN-IN-THE-LOOP', `Approvals · ${pending.length} pending`, 'Autonomy policy: external actions (exports, publishing) require explicit approval before anything leaves the browser.')}
    ${pending.length ? pending.map((a) => approvalCard(a, true)).join('') : `<div class="card"><p class="muted">No approvals waiting. Draft an evidence brief in the Research Lab to see the approval gate in action.</p></div>`}
    ${decided.length ? `<h4 class="sub-h">Decided</h4>${decided.map((a) => approvalCard(a, false)).join('')}` : ''}
  </section>`;

  const taskRows = tasks.length
    ? `<ul class="task-list">${tasks
        .map((t) => {
          const dur = t.endedAt ? fmtDur(t.endedAt - t.startedAt) : fmtDur(Date.now() - t.startedAt);
          const v = t.verification?.status === 'checked' ? `verified ${t.verification.verified} · flagged ${t.verification.flagged} · unverified ${t.verification.unverified}` : '';
          const pct = t.progress?.total ? Math.round((t.progress.done / t.progress.total) * 100) : 0;
          return `<li class="task-row ${esc(t.status)}">
            <div class="tr-head">
              ${taskPill(t.status)}
              <b>${esc(t.agentName)}</b>
              <span class="tr-obj">${esc(t.objective)}</span>
              <span class="muted small tr-time">${esc(timeAgo(t.createdAt))} · ${esc(dur)}</span>
              ${t.status === 'running' ? `<button class="btn sm ghost danger" data-cancel="${esc(t.id)}">Cancel</button>` : ''}
            </div>
            <div class="tr-log">${esc(t.status === 'running' ? `${t.log || 'Working…'} (${pct}%)` : t.log || '')}</div>
            ${t.status === 'running' ? `<div class="lt-bar tr-bar"><span style="width:${pct}%"></span></div>` : ''}
            ${t.error ? `<div class="tr-err">Error: ${esc(t.error)}</div>` : ''}
            ${t.output ? `<div class="tr-out">Output: ${esc(outputSummary(t))}${v ? ` · ${esc(v)}` : ''}</div>` : t.verification && v ? `<div class="tr-out">Verification: ${esc(v)}</div>` : ''}
            <div class="tr-id">${esc(t.id)}${t.permission === 'approval_required' ? ' · permission: approval_required' : ''}</div>
          </li>`;
        })
        .join('')}</ul>`
    : emptyState('No agent tasks yet', 'Tasks appear here the moment an agent is dispatched from any workspace.');

  const auditRows = logs.length
    ? `<div class="log-table"><table>
        <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead>
        <tbody>${logs
          .map((e) => `<tr><td class="nowrap">${esc(fmtTime(e.t))}</td><td>${esc(e.actor)}</td><td><code>${esc(e.action)}</code></td><td>${esc(e.detail || '')}</td></tr>`)
          .join('')}</tbody>
      </table></div>`
    : emptyState('Audit trail is empty', 'Every task start/finish, approval decision, kill switch use and data change is written here.');

  root.innerHTML = `<div class="view view-audit">
    ${sectionHead('ACTIVITY & AUDIT', 'Activity & Audit', 'Complete operational memory: task contracts, approval gates, kill switch and an append-only audit log.', '')}
    ${kill}
    ${approvals}
    <section class="card">
      ${sectionHead('TASK CONTRACTS', `Agent tasks · ${s.tasks.length}`, 'Each task records: ID, assigned agent, objective, input, permission scope, status, output and verification.')}
      ${taskRows}
    </section>
    <section class="card">
      ${sectionHead('AUDIT LOG', `Audit trail · ${s.audit.length}`, 'Newest first · capped at 400 entries.')}
      <div class="row filter-row">
        ${[
          ['all', 'All'],
          ['task', 'Tasks'],
          ['approval', 'Approvals'],
          ['gov', 'Governance & data'],
        ]
          .map(([k, label]) => `<button class="chip-btn ${ui.filter === k ? 'active' : ''}" data-filter="${k}">${label}</button>`)
          .join('')}
      </div>
      ${auditRows}
    </section>
  </div>`;

  root.querySelector('#ad-stopall')?.addEventListener('click', () => {
    const { stopped } = orchestrator.engageKill();
    toast(stopped ? `Kill switch engaged — system halted · ${stopped} task(s) stopped` : 'Kill switch engaged — all agents & workflows halted', 'warn');
    ctx.rerender();
  });
  root.querySelector('#ad-kill-resume')?.addEventListener('click', () => {
    orchestrator.releaseKill();
    toast('Kill switch disengaged — system resumed', 'ok');
    ctx.rerender();
  });

  root.querySelectorAll('[data-approve]').forEach((b) =>
    b.addEventListener('click', () => {
      burstFromEl(b, { colors: ['#1fa055', '#e0613e', '#f2b23a'], count: 16 });
      const a = orchestrator.approve(b.dataset.approve);
      if (a?.payload?.markdown) {
        downloadFile(a.payload.filename || 'orbit-evidence-brief.md', a.payload.markdown);
        toast('Approved — download started', 'ok');
      } else if (a) {
        toast('Approved', 'ok');
      }
      ctx.rerender();
    })
  );
  root.querySelectorAll('[data-reject]').forEach((b) =>
    b.addEventListener('click', () => {
      orchestrator.reject(b.dataset.reject);
      toast('Rejected — nothing left the browser', 'info');
      ctx.rerender();
    })
  );
  root.querySelectorAll('[data-cancel]').forEach((b) =>
    b.addEventListener('click', () => {
      orchestrator.cancelTask(b.dataset.cancel);
      ctx.rerender();
    })
  );
  root.querySelectorAll('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      ui.filter = b.dataset.filter;
      ctx.rerender();
    })
  );
}

export function renderSettings(root, ctx) {
  const s = store.state;
  const nameEl = `<input id="st-name" type="text" placeholder="Your name" value="${esc(s.profile.name)}" maxlength="40" autocomplete="off" data-feedback="name" />
    ${fieldFb('st-name')}`;
  const goalEl = `<input id="st-goal" type="text" placeholder="e.g. machine learning, research methods" value="${esc(s.profile.goal || '')}" maxlength="120" autocomplete="off" data-feedback="goal" />
    ${fieldFb('st-goal')}`;
  const emailEl = `<input id="st-email" type="email" placeholder="you@example.com (optional)" value="${esc(s.settings.openalexEmail || '')}" maxlength="120" autocomplete="off" />`;
  const keyEl = `<input id="st-key" type="password" placeholder="OpenAlex API key (optional)" value="${esc(s.settings.openalexKey || '')}" maxlength="120" autocomplete="off" />`;

  root.innerHTML = `<div class="view view-settings">
    ${sectionHead('SETTINGS', 'Settings', 'Profile, research identity, local scheduler and your data. Everything is stored in this browser only.', '')}

    <div class="two-col">
      <section class="card">
        ${sectionHead('PROFILE', 'You', 'Your name signs approvals, audit entries and confirmed progress.')}
        <div class="form-stack">
          <label for="st-name">Display name</label>
          ${nameEl}
          <label for="st-goal">Learning goal</label>
          ${goalEl}
          <div><button class="btn primary" id="st-save-profile">Save profile</button></div>
        </div>
      </section>

      <section class="card">
        ${sectionHead('RESEARCH IDENTITY', 'OpenAlex polite pool', 'Optional email sent as the OpenAlex mailto parameter, and an optional OpenAlex API key for your own request budget. If OpenAlex is rate-limited, agents automatically query the live Crossref index instead. Stored locally, never sent anywhere else.')}
        <div class="form-stack">
          <label for="st-email">Email (optional)</label>
          ${emailEl}
          <label for="st-key">OpenAlex API key (optional)</label>
          ${keyEl}
          <div class="row"><button class="btn primary" id="st-save-email">Save email</button><button class="btn primary" id="st-save-key">Save key</button></div>
        </div>
        <div class="toggle-row">
          <div>
            <b>Local scheduler</b>
            <div class="muted small">Check due monitors and run the continuous agent loop every 6s while this tab is open.</div>
          </div>
          <label class="switch"><input id="st-tick" type="checkbox" ${s.settings.autoTick ? 'checked' : ''} /><span></span></label>
        </div>
        <div class="toggle-row">
          <div>
            <b>Continuous autopilot</b>
            <div class="muted small">Chain real work through the agents (watch → summarise → verify → index → link → quiz) without stopping.</div>
          </div>
          <label class="switch"><input id="st-autopilot" type="checkbox" ${s.settings.autopilot !== false ? 'checked' : ''} /><span></span></label>
        </div>
      </section>
    </div>

    <section class="card">
      ${sectionHead('DATA', 'Your workspace data', 'Export a JSON snapshot or wipe everything. Reset removes papers, notes, roadmap, tasks, approvals and audit history from this browser.')}
      <div class="row">
        <button class="btn" id="st-export">Export JSON snapshot</button>
        <button class="btn" id="st-import">Import JSON snapshot</button>
        <input id="st-import-file" type="file" accept="application/json,.json" hidden />
        <button class="btn ghost danger" id="st-reset">${ui.confirmReset ? 'Cancel reset' : 'Reset all data…'}</button>
      </div>
      ${
        ui.confirmReset
          ? `<div class="alert danger-box">
              <b>Delete everything?</b> This wipes the entire Probatio state in this browser and stops any running tasks. It cannot be undone.
              <div class="row" style="margin-top:10px">
                <button class="btn danger" id="st-reset-yes">Yes, delete everything</button>
                <button class="btn ghost" id="st-reset-no">Keep my data</button>
              </div>
            </div>`
          : ''
      }
    </section>

    <section class="card honesty">
      ${sectionHead('TRANSPARENCY', 'What is real in this build', '')}
      <ul class="rules">
        <li><b>OpenAlex REST API</b> — real searches, metadata, abstracts, retraction flags and citation counts fetched live from your browser.</li>
        <li><b>Crossref REST API</b> — real DOI resolution checks run by the Monitoring Agent for every paper with a DOI, and the automatic live search index used whenever OpenAlex is rate-limited.</li>
        <li><b>Local reasoning</b> — summaries are extractive (verbatim abstract sentences); quizzes are cloze/recall items built from your saved content; roadmaps come from a curated catalog of ${COURSES.length} real official courses.</li>
        <li><b>No backend, no telemetry</b> — state lives in this browser’s localStorage (key <code>orbit.state.v1</code>). An optional OpenAlex API key stays local. Scheduling runs only while the tab is open.</li>
        <li><b>Not connected</b> — sources without browser CORS support are not queried; there is no generative model writing claims, and no external export happens without an approval click.</li>
      </ul>
    </section>
  </div>`;

  root.querySelector('#st-save-profile')?.addEventListener('click', () => {
    const name = (root.querySelector('#st-name')?.value || '').trim() || 'Founder';
    const goal = (root.querySelector('#st-goal')?.value || '').trim();
    store.update((st) => {
      st.profile.name = name;
      st.profile.goal = goal;
    }, { type: 'data' });
    audit(name, 'profile.updated', goal ? `Goal: ${goal}` : 'Profile updated');
    toast('Profile saved', 'ok');
    ctx.rerender();
  });

  root.querySelector('#st-save-email')?.addEventListener('click', () => {
    const email = (root.querySelector('#st-email')?.value || '').trim();
    store.update((st) => {
      st.settings.openalexEmail = email;
    }, { type: 'data' });
    audit(store.state.profile.name || 'You', 'settings.updated', email ? 'OpenAlex mailto set' : 'OpenAlex mailto cleared');
    toast(email ? 'Email saved — used for OpenAlex polite pool' : 'Email cleared', 'ok');
    ctx.rerender();
  });

  root.querySelector('#st-save-key')?.addEventListener('click', () => {
    const key = (root.querySelector('#st-key')?.value || '').trim();
    store.update((st) => {
      st.settings.openalexKey = key;
    }, { type: 'data' });
    audit(store.state.profile.name || 'You', 'settings.updated', key ? 'OpenAlex API key set' : 'OpenAlex API key cleared');
    toast(key ? 'API key saved — used for your OpenAlex budget' : 'API key cleared', 'ok');
    ctx.rerender();
  });

  root.querySelector('#st-tick')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    store.update((st) => {
      st.settings.autoTick = on;
    }, { type: 'data' });
    audit(store.state.profile.name || 'You', on ? 'scheduler.enabled' : 'scheduler.paused', 'Local scheduler toggle');
    ctx.rerender();
  });

  root.querySelector('#st-autopilot')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    store.update((st) => {
      st.settings.autopilot = on;
    }, { type: 'data' });
    audit(store.state.profile.name || 'You', on ? 'autopilot.resumed' : 'autopilot.paused', 'Continuous agent loop toggle');
    ctx.rerender();
  });

  root.querySelector('#st-export')?.addEventListener('click', () => {
    downloadFile(`orbit-ai-state-${new Date().toISOString().slice(0, 10)}.json`, store.exportJSON(), 'application/json');
    toast('Snapshot downloaded', 'ok');
  });

  root.querySelector('#st-import')?.addEventListener('click', () => root.querySelector('#st-import-file')?.click());
  root.querySelector('#st-import-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.papers) || !Array.isArray(parsed.notes) || !Array.isArray(parsed.tasks)) {
        throw new Error('Not a Probatio state snapshot');
      }
      orchestrator.stopAll();
      for (const t of parsed.tasks) {
        if (t.status === 'running') {
          t.status = 'cancelled';
          t.log = 'Interrupted — snapshot imported';
          t.endedAt = Date.now();
        }
      }
      ui.confirmReset = false;
      sanitizeAssessments(parsed);
      store.replace(parsed, { type: 'reset' });
      audit(store.state.profile.name || 'You', 'data.imported', `Snapshot imported — ${store.state.papers.length} paper(s), ${store.state.notes.length} note(s), ${store.state.tasks.length} task(s)`);
      toast('Snapshot imported', 'ok');
      ctx.rerender();
    } catch (err) {
      toast(`Import failed: ${err.message || 'invalid JSON'}`, 'error');
    }
  });

  root.querySelector('#st-reset')?.addEventListener('click', () => {
    ui.confirmReset = !ui.confirmReset;
    ctx.rerender();
  });
  root.querySelector('#st-reset-yes')?.addEventListener('click', () => {
    orchestrator.stopAll();
    ui.confirmReset = false;
    store.reset();
    toast('Workspace reset', 'info');
    ctx.rerender();
  });
  root.querySelector('#st-reset-no')?.addEventListener('click', () => {
    ui.confirmReset = false;
    ctx.rerender();
  });
}
