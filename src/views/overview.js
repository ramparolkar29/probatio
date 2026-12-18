import { store, esc, timeAgo, fmtTime, audit } from '../orbit/store.js';
import { AGENTS, VIEW_TITLES } from '../orbit/catalog.js';
import { roadmapProgress } from '../orbit/learning.js';
import { sectionHead, emptyState, fieldFb } from './helpers.js';

function statCard(label, value, sub, accent = '') {
  return `<div class="stat-card ${accent}">
    <div class="stat-label">${esc(label)}</div>
    <div class="stat-value">${esc(value)}</div>
    <div class="stat-sub">${esc(sub)}</div>
  </div>`;
}

function latestTaskFor(state, agentId) {
  return state.tasks.find((t) => t.agentId === agentId) || null;
}

/* Landing film card — created once and re-attached after every overview render so
   playback survives the store-driven re-renders. */
let filmNode = null;
let filmPlayIntent = true;
let filmSound = false;

function fmtTC(s) {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function ensureFilm() {
  if (filmNode) return filmNode;
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduced) filmPlayIntent = false;
  const wrap = document.createElement('div');
  wrap.className = 'film-card';
  wrap.id = 'ovFilm';
  wrap.innerHTML = `<div class="film-top">
      <span class="film-kicker"><i></i>Probatio — Landing Film</span>
      <span class="film-tc mono" id="ovFilmTc">00:00 / 00:32</span>
    </div>
    <div class="film-frame">
      <video id="ov-film" muted loop playsinline preload="metadata" poster="./media/orbit-landing-poster.jpg" aria-label="Probatio landing film">
        <source src="./media/orbit-landing.mp4" type="video/mp4" />
      </video>
      <div class="film-shade"></div>
      <button class="film-big" id="ovFilmBig" type="button" aria-label="Play landing film">
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.2v13.6L19.5 12z" fill="currentColor"/></svg>
      </button>
    </div>
    <div class="film-foot">
      <div class="film-track">
        <span class="film-fill" id="ovFilmFill"></span>
        <i style="left: 12.8%"></i><i style="left: 26.8%"></i><i style="left: 48.8%"></i><i style="left: 82.5%"></i><i style="left: 88.1%"></i>
      </div>
      <div class="film-ctrl">
        <button class="film-btn" id="ovFilmPlay" type="button">Pause</button>
        <button class="film-btn" id="ovFilmSound" type="button">Sound on</button>
        <button class="film-btn" id="ovFilmReplay" type="button">Replay</button>
        <span class="film-note mono">Real app footage · 6 acts · 32s</span>
      </div>
    </div>`;
  const el = wrap.querySelector('#ov-film');
  const big = wrap.querySelector('#ovFilmBig');
  const playBtn = wrap.querySelector('#ovFilmPlay');
  const soundBtn = wrap.querySelector('#ovFilmSound');
  const replayBtn = wrap.querySelector('#ovFilmReplay');
  const fill = wrap.querySelector('#ovFilmFill');
  const tc = wrap.querySelector('#ovFilmTc');
  const sync = () => {
    const playing = filmPlayIntent && !el.paused && !el.ended;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    big.classList.toggle('hide', playing);
    soundBtn.textContent = filmSound ? 'Sound off' : 'Sound on';
    soundBtn.classList.toggle('on', filmSound);
  };
  const start = () => {
    filmPlayIntent = true;
    el.play().catch(() => sync());
  };
  const toggle = () => {
    if (el.paused) start();
    else {
      filmPlayIntent = false;
      el.pause();
    }
  };
  playBtn.addEventListener('click', toggle);
  big.addEventListener('click', start);
  el.addEventListener('click', toggle);
  replayBtn.addEventListener('click', () => {
    try {
      el.currentTime = 0;
    } catch {
      /* ignore */
    }
    start();
  });
  soundBtn.addEventListener('click', () => {
    filmSound = !filmSound;
    el.muted = !filmSound;
    if (filmSound) {
      el.volume = 0.9;
      if (el.paused && filmPlayIntent) start();
    }
    sync();
  });
  el.addEventListener('play', sync);
  el.addEventListener('pause', sync);
  el.addEventListener('loadedmetadata', () => {
    if (filmPlayIntent && !reduced && el.paused) el.play().catch(() => sync());
    sync();
  });
  const tick = () => {
    if (el.isConnected) {
      if (filmPlayIntent && !reduced && el.paused && el.readyState >= 2) el.play().catch(() => {});
      const d = isFinite(el.duration) && el.duration > 0 ? el.duration : 32;
      const ct = el.currentTime || 0;
      fill.style.transform = `scaleX(${Math.min(1, ct / d).toFixed(4)})`;
      tc.textContent = `${fmtTC(ct)} / ${fmtTC(d)}`;
    } else if (!el.paused) {
      el.pause();
    }
    requestAnimationFrame(tick);
  };
  el.muted = !filmSound;
  if (!reduced && filmPlayIntent) el.play().catch(() => sync());
  sync();
  requestAnimationFrame(tick);
  filmNode = wrap;
  return wrap;
}

export function render(root, ctx) {
  const s = store.state;
  const verified = s.papers.filter((p) => p.verification?.status === 'verified').length;
  const flagged = s.papers.filter((p) => ['flagged', 'retracted'].includes(p.verification?.status)).length;
  const rp = roadmapProgress(s);
  const running = s.tasks.filter((t) => t.status === 'running').length;
  const completed = s.tasks.filter((t) => t.status === 'completed').length;
  const failed = s.tasks.filter((t) => t.status === 'failed').length;
  const pendingApprovals = s.approvals.filter((a) => a.status === 'pending');
  const approvedCount = s.approvals.filter((a) => a.status === 'approved').length;
  const activeAutos = s.automations.filter((a) => a.enabled).length;
  const lastQuiz = s.assessments.find((a) => a.result);
  const nextAuto = s.automations.filter((a) => a.enabled && a.nextRunAt).sort((a, b) => a.nextRunAt - b.nextRunAt)[0];

  const hero = `<section class="hero">
    <div class="hero-grid">
      <div class="hero-copy">
        <div class="kicker">Probatio · AUTONOMOUS LEARNING &amp; RESEARCH INTELLIGENCE</div>
        <h1>One Intelligence.<br><em>Two Worlds.</em></h1>
        <p class="hero-sub">Learn. Discover. Connect. Execute. Six specialized agents under one orchestrator — every paper, roadmap, quiz and alert traces back to a real source, a real task and a real audit entry.</p>
        <div class="hero-actions">
          <button class="btn primary" data-nav="command">Enter Command Center</button>
          <button class="btn" data-nav="research">Run a research brief</button>
          <button class="btn" data-nav="learning">Build a learning roadmap</button>
        </div>
      </div>
      <div id="ov-film-slot"></div>
    </div>
  </section>`;

  const onboarding = s.profile.name
    ? ''
    : `<section class="card onboard">
        <div>
          <h3>Name your workspace</h3>
          <p class="muted">Local-first: everything stays in this browser. Your name signs approvals and audit entries.</p>
        </div>
        <div class="onboard-field">
          <div class="row">
            <input id="ov-name" type="text" placeholder="Your name" maxlength="40" autocomplete="off" data-feedback="name" />
            <button class="btn primary" id="ov-save">Enter Probatio</button>
          </div>
          ${fieldFb('ov-name')}
        </div>
      </section>`;

  const stats = `<section class="stats">
    ${statCard('Sources in library', String(s.papers.length), s.papers.length ? `${verified} verified · ${flagged} flagged` : 'No papers saved yet', 'violet')}
    ${statCard('Learning roadmap', s.roadmap ? `${rp.done}/${rp.total}` : '—', s.roadmap ? `courses confirmed · ${s.roadmap.goal}` : 'No roadmap built yet', 'indigo')}
    ${statCard('Concept graph', `${s.graph.nodes.length}`, `${s.graph.edges.length} links${s.graph.updatedAt ? ` · updated ${timeAgo(s.graph.updatedAt)}` : ''}`, 'blue')}
    ${statCard('Notes', String(s.notes.length), s.notes.length ? 'In the Knowledge Vault' : 'No notes yet', 'blue')}
    ${statCard('Assessments', String(s.assessments.length), lastQuiz ? `Last score ${lastQuiz.result.score}%` : 'No quiz graded yet', 'pink')}
    ${statCard('Automations', String(activeAutos), nextAuto ? `Next: ${fmtTime(nextAuto.nextRunAt)}` : s.automations.length ? 'All paused' : 'None configured', 'pink')}
    ${statCard('Agent tasks', String(completed), `${running} running · ${failed} failed`, 'amber')}
    ${statCard('Approvals', String(pendingApprovals.length), `${approvedCount} approved · external actions wait for you`, 'amber')}
  </section>`;

  const roster = `<section>
    ${sectionHead('AGENT ROSTER', 'One orchestrator. Six specialists.', 'State is read live from the task engine — nothing here is simulated.')}
    <div class="roster">
      ${AGENTS.map((a) => {
        const t = latestTaskFor(s, a.id);
        const isRunning = t?.status === 'running';
        const state = isRunning ? 'Working' : 'Standby';
        const sub = isRunning ? t.log || t.objective : t ? `Last task: ${t.status} · ${timeAgo(t.endedAt || t.createdAt)}` : 'No tasks yet';
        return `<div class="agent-card ${isRunning ? 'busy' : ''}" style="--accent:${a.accentCss}">
          <div class="ac-head">
            <span class="ac-dot"></span>
            <span class="ac-zone">${esc(a.zone)}</span>
            <span class="ac-state ${isRunning ? 'on' : ''}">${state}</span>
          </div>
          <h3>${esc(a.name)}</h3>
          <div class="ac-role">${esc(a.role)}</div>
          <p class="ac-outs">${esc(a.outputs)}</p>
          <p class="ac-live">${esc(sub)}</p>
          <div class="ac-actions">
            <button class="btn sm" data-nav="${esc(a.view)}">Open workspace</button>
            ${a.station ? `<button class="btn sm ghost" data-locate="${a.id}">Locate in 3D</button>` : `<button class="btn sm ghost" data-nav="command">Command Center</button>`}
          </div>
        </div>`;
      }).join('')}
    </div>
  </section>`;

  const activity = s.audit.length
    ? `<ul class="feed">${s.audit
        .slice(0, 8)
        .map(
          (e) =>
            `<li><span class="feed-dot"></span><div><div class="feed-main"><b>${esc(e.actor)}</b> ${esc(e.action)}</div><div class="feed-sub">${esc(e.detail || '')}</div></div><time>${esc(timeAgo(e.t))}</time></li>`
        )
        .join('')}</ul>`
    : emptyState('No activity yet', 'Start in the Research Lab or Learning Hub — every agent action is logged here.');

  const approvalsBox = pendingApprovals.length
    ? `<div class="card approval-inline">
        <div><h3>${pendingApprovals.length} approval${pendingApprovals.length > 1 ? 's' : ''} waiting</h3><p class="muted">${esc(pendingApprovals[0].title)} — external actions pause until you decide.</p></div>
        <button class="btn primary sm" data-nav="audit">Review approvals</button>
      </div>`
    : '';

  root.innerHTML = `<div class="view view-overview">
    ${hero}
    ${onboarding}
    ${approvalsBox}
    ${stats}
    ${roster}
    <section class="two-col">
      <div class="card">
        ${sectionHead('AUDIT TRAIL', 'Recent activity', '')}
        ${activity}
      </div>
      <div class="card honesty">
        ${sectionHead('GROUND RULES', 'What Probatio will never do', '')}
        <ul class="rules">
          <li>Never invent papers, metrics, progress or agent activity — empty states stay empty until real data exists.</li>
          <li>Never write generative claims: summaries are verbatim sentences extracted from abstracts.</li>
          <li>Never publish or export externally without your explicit approval.</li>
          <li>Never claim a course completion or certification on your behalf — you confirm progress yourself.</li>
          <li>Never run hidden automation: every scheduled check appears in the audit log.</li>
        </ul>
      </div>
    </section>
  </div>`;

  const filmSlot = root.querySelector('#ov-film-slot');
  if (filmSlot) filmSlot.replaceWith(ensureFilm());

  const nameInput = root.querySelector('#ov-name');
  const saveProfile = () => {
    const name = (nameInput?.value || '').trim() || 'Founder';
    store.update((st) => {
      st.profile.name = name;
    }, { type: 'data' });
    audit(name, 'profile.created', 'Workspace initialised');
    ctx.rerender();
  };
  root.querySelector('#ov-save')?.addEventListener('click', saveProfile);
  nameInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveProfile();
  });

  root.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.nav)));
  root.querySelectorAll('[data-locate]').forEach((b) => b.addEventListener('click', () => ctx.locateAgent(b.dataset.locate)));
}
