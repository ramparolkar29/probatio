import { store, esc, audit, timeAgo, fmtTime } from '../orbit/store.js';
import { createAutomation, describeCadence } from '../orbit/automation.js';
import { orchestrator } from '../orbit/orchestrator.js';
import { sectionHead, emptyState, toast, fieldFb } from './helpers.js';
import { burstFromEl, transitionOut } from './fx.js';

const ui = { name: '', query: '', cadence: 'daily', perPage: '5', error: '', errorId: 0 };
const CHAIN = [
  ['automation', 'Automation', 'watch OpenAlex'],
  ['research', 'Research', 'summarise abstracts'],
  ['monitoring', 'Monitoring', 'verify via Crossref'],
  ['knowledge', 'Knowledge', 'index → Probatio brain'],
  ['learning', 'Learning', 'link topics to courses'],
  ['assessment', 'Assessment', 'quiz every 3rd cycle'],
];
const SUGGESTIONS = ['federated learning', 'retrieval augmented generation', 'quantum machine learning', 'graph neural networks'];

export function render(root, ctx) {
  const s = store.state;
  const runningAuto = s.tasks.find((t) => t.agentId === 'automation' && t.status === 'running');

  const form = `<form class="auto-form" id="au-form">
      <input id="au-name" type="text" placeholder="Monitor name (optional)" value="${esc(ui.name)}" maxlength="80" autocomplete="off" />
      <input id="au-query" type="text" placeholder="Topic to watch — e.g. federated learning" value="${esc(ui.query)}" maxlength="160" autocomplete="off" data-feedback="monitor" />
      <select id="au-cadence" aria-label="Cadence">
        <option value="daily" ${ui.cadence === 'daily' ? 'selected' : ''}>Daily at 09:00</option>
        <option value="weekly" ${ui.cadence === 'weekly' ? 'selected' : ''}>Weekly · Mondays 09:00</option>
      </select>
      <select id="au-perpage" aria-label="Papers per check">
        ${[3, 5, 8, 10].map((n) => `<option value="${n}" ${String(n) === String(ui.perPage) ? 'selected' : ''}>Top ${n} / check</option>`).join('')}
      </select>
      <button class="btn primary" type="submit">Create monitor</button>
    </form>`;

  const apRuns = s.autopilot?.runs || [];
  const apPaused = s.settings.autopilot === false;
  const apOn = s.settings.autoTick && !apPaused;
  const apBusy = s.tasks.find((t) => t.status === 'running' && t.input?.autopilot) || null;
  const apLast = apRuns[0] || null;

  const busyIdx = CHAIN.findIndex(([id]) => apBusy && apBusy.agentId === id);
  const chainStates = CHAIN.map(([id], i) => {
    const busy = apBusy && apBusy.agentId === id;
    const done = apLast && (apLast.taskIds || []).some((tid) => s.tasks.find((t) => t.id === tid && t.agentId === id));
    if (busy) return 'busy';
    if (apBusy && busyIdx >= 0 && i < busyIdx) return 'done';
    return done ? 'hit' : '';
  });
  const completedCount = chainStates.filter((x) => x === 'hit' || x === 'done').length;
  const railPct = apBusy && busyIdx >= 0 ? Math.round(((busyIdx + 0.5) / CHAIN.length) * 100) : Math.round((completedCount / CHAIN.length) * 100);

  const apChain = CHAIN.map(([id, label, sub], i) => {
    const st = chainStates[i];
    const node = `<div class="al-node ${st === 'busy' ? 'busy' : st ? 'hit' : ''}">
      <span class="al-dot"></span>
      <div><b>${esc(label)}</b><span>${esc(sub)}</span></div>
    </div>`;
    if (i === CHAIN.length - 1) return node;
    const lit = st ? 'lit' : '';
    const flow = chainStates[i + 1] === 'busy' ? 'flow' : '';
    return `${node}<span class="al-arrow ${lit} ${flow}" aria-hidden="true">→</span>`;
  }).join('');

  const apRail = `<div class="al-rail" role="progressbar" aria-label="Autopilot chain progress" aria-valuemin="0" aria-valuemax="${CHAIN.length}" aria-valuenow="${completedCount}">
    <span class="al-rail-fill ${apBusy ? 'flowing' : ''}" style="width:${railPct}%"></span>
    ${CHAIN.map((_, i) => `<span class="al-tick ${chainStates[i] ? 'on' : ''}" style="left:${(((i + 0.5) / CHAIN.length) * 100).toFixed(2)}%"></span>`).join('')}
  </div>`;

  const apLastLine = apBusy
    ? `<div class="al-now"><span class="spinner"></span><div><b>${esc(apBusy.agentName)}</b> · ${esc(apBusy.objective)}<div class="lt-log">${esc(apBusy.log || 'Working…')}</div></div></div>`
    : apLast
      ? (() => {
          const bits = [];
          const via = apLast.provider === 'Crossref' ? 'Crossref' : 'OpenAlex';
          if (apLast.error) bits.push(`failed: ${esc(apLast.error)}`);
          else if (apLast.cancelled) bits.push('cycle stopped');
          else if (apLast.newCount === 0) bits.push(`${via} returned nothing new yet`);
          else {
            bits.push(`${via}${apLast.fallback ? ' (OpenAlex rate-limited)' : ''}`);
            bits.push(`${apLast.newCount} new work(s) found`);
            bits.push(`${apLast.added} indexed`);
            if (apLast.verified) bits.push(`${apLast.verified} verified`);
            if (apLast.flagged) bits.push(`${apLast.flagged} flagged`);
            if (apLast.linked) bits.push(`${apLast.linked} course link(s)`);
            if (apLast.quizId) bits.push('quiz drafted');
          }
          return `<div class="al-last">Last cycle <b>#${apLast.cycle}</b> · <code>${esc(apLast.query)}</code> · ${bits.join(' · ')} <span class="muted">· ${esc(timeAgo(apLast.at))}</span></div>`;
        })()
      : '<div class="al-last muted">No cycle completed yet — the first one fires a few seconds after boot.</div>';

  const apHistory = apRuns.length
    ? `<ul class="al-runs">${apRuns
        .slice(0, 6)
        .map(
          (r) => `<li><span class="al-run-no">#${r.cycle}</span><code>${esc(r.query)}</code><span class="muted">${
            r.error ? `failed · ${esc(r.error)}` : r.cancelled ? 'stopped' : `${r.newCount} new · ${r.added} indexed · ${r.linked} linked`
          } · ${esc(timeAgo(r.at))}</span></li>`
        )
        .join('')}</ul>`
    : '';

  const apBlock = `<section class="card auto-loop">
    <div class="al-head">
      <div>
        <div class="kicker">CONTINUOUS AUTOPILOT</div>
        <h3>Agent loop ${apOn ? '<span class="al-live">● running</span>' : '<span class="al-off">paused</span>'}</h3>
        <div class="muted small">Every cycle is real work chained through the agents: the Automation Agent checks OpenAlex (or Crossref automatically when OpenAlex is rate-limited), Research summarises the abstracts, Monitoring verifies each DOI, Knowledge indexes them into the vault and Probatio Core, Learning links the new topics to your courses — and the newest verified paper is delivered to the media wall. Nothing runs when there is nothing real to fetch.</div>
      </div>
      <button class="btn sm ${apOn ? 'ghost' : 'primary'}" id="au-autopilot">${apOn ? 'Pause autopilot' : 'Resume autopilot'}</button>
    </div>
    <div class="al-chain">${apChain}</div>
    ${apRail}
    ${apLastLine}
    ${apHistory}
  </section>`;

  const liveAutoPct = runningAuto?.progress.total ? Math.round((runningAuto.progress.done / runningAuto.progress.total) * 100) : 0;
  const liveBlock = runningAuto
    ? `<div class="card live-task"><span class="spinner"></span><div class="lt-body"><div class="lt-top"><b>${esc(runningAuto.agentName)}</b><span>${esc(runningAuto.objective)}</span><span class="lt-pct">${liveAutoPct}%</span></div><div class="lt-log">${esc(runningAuto.log || 'Starting…')}</div><div class="lt-bar"><span style="width:${liveAutoPct}%"></span></div></div></div>`
    : '';

  const list = s.automations.length
    ? `<div class="auto-list">${s.automations
        .map((a) => {
          const busy = runningAuto && runningAuto.input?.automationId === a.id;
          return `<article class="card auto-card ${a.enabled ? '' : 'paused'}">
            <div class="auto-main">
              <div class="auto-top">
                <span class="pill ${a.enabled ? 'pill-verified' : ''}">${a.enabled ? 'Active' : 'Paused'}</span>
                <span class="muted small">${esc(describeCadence(a))}</span>
              </div>
              <h4>${esc(a.name)}</h4>
              <div class="auto-query">Query: <code>${esc(a.query)}</code> · top ${a.perPage} newest works per check</div>
              <div class="auto-last">${
                a.lastResult
                  ? `${esc(a.lastResult.message)} <span class="muted">· ${esc(timeAgo(a.lastResult.at))}</span>${a.lastResult.newCount > 0 ? ' · <a href="#" data-nav="research">view in Research Lab →</a>' : ''}`
                  : '<span class="muted">Never run yet — run it now or wait for the scheduler.</span>'
              }</div>
              <div class="muted small">Created ${esc(fmtTime(a.createdAt))} · ${(a.seenIds || []).length} known paper ID(s) remembered</div>
            </div>
            <div class="auto-act">
              <button class="btn sm primary" data-run="${esc(a.id)}" ${busy ? 'disabled' : ''}>${busy ? 'Checking…' : 'Run now'}</button>
              <button class="btn sm ghost" data-toggle-auto="${esc(a.id)}">${a.enabled ? 'Pause' : 'Resume'}</button>
              <button class="btn sm ghost danger" data-del-auto="${esc(a.id)}">Delete</button>
            </div>
          </article>`;
        })
        .join('')}</div>`
    : `<div class="card">${emptyState(
        'No monitors configured',
        'Create a monitor to have the Automation Agent check OpenAlex for new publications and index fresh, verified papers into your library.',
        `<div class="chips center">${SUGGESTIONS.map((q) => `<button class="chip-btn" data-suggest="${esc(q)}">${esc(q)}</button>`).join('')}</div>`
      )}</div>`;

  root.innerHTML = `<div class="view view-automation">
    ${sectionHead('AUTOMATION AGENT', 'Automation Studio', 'Recurring monitors for new publications. Every run is a real agent task: search → dedupe → summarise → verify → index → audit.', '')}
    <section class="card search-card">
      ${form}
      ${fieldFb('au-query')}
      <div class="sched-row">
        <span class="sched-state ${s.settings.autoTick ? 'on' : ''}"><span class="dot"></span> ${s.settings.autoTick ? 'Scheduler armed — monitors and the autopilot run continuously while this tab is open (6s tick).' : 'Auto-run is paused — monitors only run when you press “Run now”.'}</span>
        <button class="btn sm ghost" id="au-tick">${s.settings.autoTick ? 'Pause auto-run' : 'Enable auto-run'}</button>
      </div>
      ${ui.error ? `<div class="alert error">${esc(ui.error)}</div>` : ''}
    </section>
    ${apBlock}
    ${liveBlock}
    <section>
      ${sectionHead('MONITORS', `Scheduled research · ${s.automations.length}`, '')}
      ${list}
    </section>
    <p class="footnote">Scheduling is local to this static prototype: the loop runs only while the Probatio tab is open — there is no server-side cron. Each autopilot cycle rotates through your goal, roadmap topics, monitor queries and a short list of AI/CS topics; it queries the newest OpenAlex works (falling back to the live Crossref index when OpenAlex is rate-limited), skips anything already in the library, then summarises, verifies, indexes and links only what is genuinely new. Empty checks are reported as empty.</p>
  </div>`;

  const nameEl = root.querySelector('#au-name');
  const queryEl = root.querySelector('#au-query');
  const cadEl = root.querySelector('#au-cadence');
  const ppEl = root.querySelector('#au-perpage');
  nameEl?.addEventListener('input', () => (ui.name = nameEl.value));
  queryEl?.addEventListener('input', () => (ui.query = queryEl.value));
  cadEl?.addEventListener('change', () => (ui.cadence = cadEl.value));
  ppEl?.addEventListener('change', () => (ui.perPage = ppEl.value));

  root.querySelector('#au-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const who = store.state.profile.name || 'You';
    const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
    const hasQuery = !!(ui.query || '').trim();
    const emptyEl = hasQuery && store.state.automations.length === 0 ? root.querySelector('.view-automation .empty') : null;
    if (hasQuery) burstFromEl(submitBtn, { colors: ['#1fa055', '#e0613e', '#f2b23a'], count: 14 });
    const commit = () => {
      let err = '';
      let created = null;
      store.update((st) => {
        const res = createAutomation(st, { name: ui.name, query: ui.query, cadence: ui.cadence, perPage: Number(ui.perPage) });
        err = res.error || '';
        created = res.auto || null;
      }, err ? { type: 'noop' } : { type: 'data' });
      if (err) {
        ui.error = err;
        ctx.rerender();
        return;
      }
      audit(who, 'automation.created', created.name);
      ui.name = '';
      ui.query = '';
      ui.error = '';
      toast(`Monitor created · ${describeCadence(created)}`, 'ok');
      ctx.rerender();
    };
    if (emptyEl) transitionOut(emptyEl, commit);
    else commit();
  });

  root.querySelector('#au-autopilot')?.addEventListener('click', () => {
    const next = store.state.settings.autopilot === false;
    store.update((st) => {
      st.settings.autopilot = next;
    }, { type: 'data' });
    audit(store.state.profile.name || 'You', next ? 'autopilot.resumed' : 'autopilot.paused', 'Continuous agent loop toggle');
    ctx.rerender();
  });

  root.querySelector('#au-tick')?.addEventListener('click', () => {
    const next = !store.state.settings.autoTick;
    store.update((st) => {
      st.settings.autoTick = next;
    }, { type: 'data' });
    audit(store.state.profile.name || 'You', next ? 'scheduler.enabled' : 'scheduler.paused', 'Local scheduler toggle');
    ctx.rerender();
  });

  root.querySelectorAll('[data-suggest]').forEach((b) =>
    b.addEventListener('click', () => {
      ui.query = b.dataset.suggest;
      const el = root.querySelector('#au-query');
      if (el) {
        el.value = ui.query;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.focus();
      }
    })
  );

  root.querySelectorAll('[data-run]').forEach((b) =>
    b.addEventListener('click', async () => {
      const id = b.dataset.run;
      ui.error = '';
      b.disabled = true;
      b.textContent = 'Checking…';
      try {
        const res = await orchestrator.automationWorkflow(id, { manual: true });
        const t = res.task;
        if (t.status === 'completed') {
          toast(res.newCount ? `${res.newCount} new paper(s) added & verified` : 'No new publications since last run', res.newCount ? 'ok' : 'info');
          if (res.newCount) burstFromEl(b, { colors: ['#1fa055', '#e0613e', '#f2b23a'], count: 18 });
        } else if (t.status === 'failed') {
          ui.error = `Monitor run failed: ${t.error || 'unknown error'}`;
        } else {
          ui.error = 'Monitor run cancelled.';
        }
      } catch (err) {
        ui.error = err?.message || String(err);
      }
      ctx.rerender();
    })
  );

  root.querySelectorAll('[data-toggle-auto]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.toggleAuto;
      let name = '';
      let enabled = false;
      store.update((st) => {
        const a = st.automations.find((x) => x.id === id);
        if (!a) return;
        a.enabled = !a.enabled;
        name = a.name;
        enabled = a.enabled;
      }, { type: 'data' });
      audit(store.state.profile.name || 'You', enabled ? 'automation.resumed' : 'automation.paused', name);
      ctx.rerender();
    })
  );

  root.querySelectorAll('[data-del-auto]').forEach((b) =>
    b.addEventListener('click', () => {
      const id = b.dataset.delAuto;
      const a = store.state.automations.find((x) => x.id === id);
      if (!a) return;
      burstFromEl(b, { colors: ['#d1432f', '#e0613e', '#f2b23a'], count: 12 });
      store.update((st) => {
        st.automations = st.automations.filter((x) => x.id !== id);
      }, { type: 'data' });
      audit(store.state.profile.name || 'You', 'automation.deleted', a.name);
      ctx.rerender();
    })
  );

  root.querySelectorAll('[data-nav]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      ctx.navigate(b.dataset.nav);
    })
  );
}
