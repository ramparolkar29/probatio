import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildWorld } from './world.js';
import { buildUI } from './ui.js';
import { store, esc } from './orbit/store.js';
import { AGENT_BY_ID } from './orbit/catalog.js';
import { orchestrator } from './orbit/orchestrator.js';
import { sanitizeAssessments } from './orbit/assess.js';
import { toast } from './views/helpers.js';
import { render as renderOverview } from './views/overview.js';
import { render as renderLearning } from './views/learning.js';
import { render as renderResearch } from './views/research.js';
import { render as renderKnowledge } from './views/knowledge.js';
import { render as renderAssessments } from './views/assessments.js';
import { render as renderAutomation } from './views/automation.js';
import { renderAudit, renderSettings } from './views/audit.js';
import { initTheme, initMicroFX, holdToConfirm, refreshInputFeedback } from './views/fx.js';
import { sfx, initSound } from './audio.js';
import { initCursor } from './cursor.js';
import { initCord } from './cord.js';
import { initIntro, introIsActive } from './intro.js';

const VIEWS = {
  overview: { render: renderOverview },
  learning: { render: renderLearning },
  research: { render: renderResearch },
  knowledge: { render: renderKnowledge },
  assessments: { render: renderAssessments },
  automation: { render: renderAutomation },
  audit: { render: renderAudit },
  settings: { render: renderSettings },
};

function short(s, n = 48) {
  const t = String(s || '');
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

async function main() {
  initTheme();
  initIntro();
  initSound();
  initCord();
  initCursor();
  await Promise.all([
    document.fonts.load('500 14px Inter'),
    document.fonts.load('600 14px Inter'),
    document.fonts.load('italic 800 60px Inter'),
    document.fonts.load('800 30px "Space Grotesk"'),
  ]).catch(() => {});

  const app = document.getElementById('app');
  const product = document.getElementById('product');
  const cmdLive = document.getElementById('cmdLive');
  const navBadge = document.getElementById('navBadge');

  /* Older builds could store quizzes built from structured brief/log notes. */
  if (sanitizeAssessments(store.state)) store.update(() => {}, { type: 'data' });

  /* ------------- stale task recovery (real state only) ------------- */
  const stale = store.state.tasks.filter((t) => t.status === 'running');
  if (stale.length) {
    store.update(
      (s) => {
        for (const t of s.tasks) {
          if (t.status === 'running') {
            t.status = 'cancelled';
            t.log = 'Interrupted — page reloaded';
            t.endedAt = Date.now();
          }
        }
      },
      { type: 'task', phase: 'done' }
    );
  }

  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 220);

  const world = buildWorld(scene);
  const ui = buildUI(world, { onOpenWorkspace: (view) => setView(view) });

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 2.5));
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());

  /* ---------------- camera rig ---------------- */

  const rig = {
    yaw: 0,
    pitch: 0.92,
    dist: 40,
    target: new THREE.Vector3(0, 1.8, -1.2),
  };
  const goal = {
    yaw: 0,
    pitch: 0.92,
    dist: 40,
    target: new THREE.Vector3(0, 1.8, -1.2),
  };

  const tabs = [...document.querySelectorAll('#bottombar .tabs button')];
  const navBtns = [...document.querySelectorAll('#topbar [data-view]')];
  let currentFocus = 'overview';
  let currentView = 'command';
  let lastInteract = performance.now();
  let userMovedCam = false;
  let soundReady = false;
  const markInteract = () => {
    lastInteract = performance.now();
  };

  function setTab(name) {
    for (const b of tabs) b.classList.toggle('active', b.dataset.focus === name);
  }

  function focusTo(name) {
    const f = world.focus[name];
    if (!f) return;
    currentFocus = name;
    userMovedCam = false;
    ui.setAgent(null);
    world.selectAgent(null);
    const portrait = window.innerWidth / window.innerHeight < 0.85;
    if (name === 'overview' && portrait) {
      goal.yaw = f.yaw;
      goal.pitch = 1.0;
      goal.dist = 58;
      goal.target.set(2.2, 2.2, 0.5);
    } else {
      goal.yaw = f.yaw;
      goal.pitch = f.pitch;
      goal.dist = f.dist;
      goal.target.set(f.target[0], f.target[1], f.target[2]);
    }
    world.setActive(world.stations[name] ? name : null);
  }

  const agentPos = new THREE.Vector3();
  function focusAgent(robot) {
    robot.root.getWorldPosition(agentPos);
    const portrait = window.innerWidth / window.innerHeight < 0.85;
    goal.target.set(agentPos.x, agentPos.y + 0.85, agentPos.z + 0.1);
    goal.yaw = THREE.MathUtils.clamp(agentPos.x * 0.02, -0.22, 0.22);
    goal.pitch = 0.88;
    goal.dist = portrait ? 13.5 : 10.5;
    currentFocus = 'agent';
    world.selectAgent(robot.id);
    ui.setAgent(robot);
  }

  for (const b of tabs) {
    b.addEventListener('click', () => {
      markInteract();
      setTab(b.dataset.focus);
      focusTo(b.dataset.focus);
      sfx.focus();
    });
  }

  document.getElementById('reset').addEventListener('click', () => {
    markInteract();
    setTab(null);
    focusTo('overview');
    sfx.focus();
  });

  const zoomBy = (k) => {
    markInteract();
    goal.dist = THREE.MathUtils.clamp(goal.dist * k, 5, 72);
  };
  document.getElementById('zoom-in').addEventListener('click', () => {
    zoomBy(0.86);
    sfx.tick();
  });
  document.getElementById('zoom-out').addEventListener('click', () => {
    zoomBy(1.16);
    sfx.tick();
  });

  /* ---------------- view routing ---------------- */

  const ctx = {
    navigate: (view) => setView(view),
    rerender: () => {
      editPending = false;
      clearTimeout(renderTimer);
      renderProduct(true);
    },
    locateAgent: (agentId) => {
      setView('command');
      setTab(null);
      const robot = world.robotsById[agentId];
      if (robot) focusAgent(robot);
    },
    openStation: (stationId) => {
      setView('command');
      setTab(stationId);
      focusTo(stationId);
    },
  };

  initMicroFX({ product, app, navigate: (view) => setView(view) });

  let renderTimer = 0;
  let lastFocusId = null;
  let pointerHeld = false;
  let renderWhileHeld = false;
  let editPending = false;

  function renderProduct(force = false) {
    if (currentView === 'command') return;
    if (pointerHeld) {
      renderWhileHeld = true;
      return;
    }
    const ae = document.activeElement;
    const editing = ae && product.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
    if (editing && !force) {
      editPending = true;
      return;
    }
    const view = VIEWS[currentView];
    if (!view) return;
    const fid = ae && ae.id && product.contains(ae) ? ae.id : null;
    lastFocusId = fid;
    let selStart = null;
    let selEnd = null;
    if (fid && typeof ae.selectionStart === 'number') {
      selStart = ae.selectionStart;
      selEnd = ae.selectionEnd;
    }
    const scroll = product.scrollTop;
    view.render(product, ctx);
    refreshInputFeedback(product);
    product.scrollTop = scroll;
    if (fid) {
      const el = document.getElementById(fid);
      if (el) {
        try {
          el.focus({ preventScroll: true });
          if (selStart != null && typeof el.setSelectionRange === 'function') el.setSelectionRange(selStart, selEnd);
        } catch {
          /* focus restore is best-effort */
        }
      }
    }
  }

  function scheduleRender() {
    if (currentView === 'command') return;
    if (pointerHeld) {
      renderWhileHeld = true;
      return;
    }
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => renderProduct(), 160);
  }

  product.addEventListener(
    'pointerdown',
    () => {
      pointerHeld = true;
      renderWhileHeld = false;
      clearTimeout(renderTimer);
    },
    true
  );
  const releasePointer = () => {
    if (!pointerHeld) return;
    pointerHeld = false;
    if (renderWhileHeld) {
      renderWhileHeld = false;
      scheduleRender();
    }
  };
  window.addEventListener('pointerup', releasePointer, true);
  window.addEventListener('pointercancel', releasePointer, true);
  product.addEventListener(
    'focusout',
    () => {
      if (editPending) {
        editPending = false;
        scheduleRender();
      }
    },
    true
  );

  function setView(name) {
    if (name !== 'command' && !VIEWS[name]) name = 'overview';
    clearTimeout(renderTimer);
    currentView = name;
    app.dataset.view = name;
    for (const b of navBtns) b.classList.toggle('active', b.dataset.view === name);
    product.classList.toggle('hidden', name === 'command');
    if (name === 'command') {
      product.innerHTML = '';
      setTab(null);
      focusTo('overview');
    } else {
      ui.setAgent(null);
      world.selectAgent(null);
      product.scrollTop = 0;
      renderProduct();
    }
    try {
      history.replaceState(null, '', name === 'command' ? location.pathname + location.search : `#${name}`);
    } catch {
      /* file:// or sandboxed history — ignore */
    }
    if (soundReady) sfx.nav();
    markInteract();
    void lastFocusId;
  }

  for (const b of navBtns) {
    b.addEventListener('click', () => setView(b.dataset.view));
  }

  const killBtn = document.getElementById('killSwitch');
  const haltBanner = document.getElementById('haltBanner');
  const killTxt = killBtn?.querySelector('.ks-txt');
  let killHoldConfirmed = false;
  const resetKillHold = () => {
    killHoldConfirmed = false;
  };
  killBtn?.addEventListener('pointerdown', resetKillHold, true);
  killBtn?.addEventListener('keydown', resetKillHold, true);

  function syncHaltUI() {
    const halted = orchestrator.killEngaged();
    document.body.classList.toggle('system-halted', halted);
    if (killBtn) {
      killBtn.classList.toggle('engaged', halted);
      killBtn.setAttribute('aria-pressed', halted ? 'true' : 'false');
      if (killTxt) killTxt.textContent = halted ? 'Resume system' : 'Kill switch';
      killBtn.title = halted
        ? 'Kill switch engaged — click to release and resume the system'
        : 'Press and hold to engage the kill switch: halts every agent, workflow and monitor';
    }
    if (haltBanner) haltBanner.hidden = !halted;
    world.setHalted(halted);
  }

  function engageKillFromUI() {
    const { stopped } = orchestrator.engageKill();
    syncHaltUI();
    toast(stopped ? `Kill switch engaged — system halted · ${stopped} task(s) stopped` : 'Kill switch engaged — all agents & workflows halted', 'warn');
    ui.showCallout('chief', 'Orchestrator', 'KILL SWITCH — system shut down', '#d1432f', 4800);
    sfx.halt();
    renderCmdLive();
  }

  function releaseKillFromUI() {
    if (!orchestrator.releaseKill()) return;
    syncHaltUI();
    toast('Kill switch disengaged — system resumed', 'ok');
    ui.showCallout('chief', 'Orchestrator', 'System resumed — agents released', '#1fa055', 3400);
    sfx.focus();
    renderCmdLive();
  }

  holdToConfirm(killBtn, {
    duration: 700,
    onConfirm: () => {
      killHoldConfirmed = true;
      if (orchestrator.killEngaged()) releaseKillFromUI();
      else engageKillFromUI();
    },
  });
  killBtn?.addEventListener('click', () => {
    // swallow the click that follows releasing a completed hold, however long it was held
    if (killHoldConfirmed) {
      killHoldConfirmed = false;
      return;
    }
    if (orchestrator.killEngaged()) releaseKillFromUI();
  });
  document.getElementById('haltResume')?.addEventListener('click', releaseKillFromUI);
  syncHaltUI();

  /* ---------------- direct manipulation ---------------- */

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointers = new Map();
  const PAN_X = 17;
  const PAN_Z = [-16, 16];
  let dragMode = null;
  let lastX = 0;
  let lastY = 0;
  let moved = 0;
  let pinchDist = 0;
  let pinchMidX = 0;
  let pinchMidY = 0;

  const panBy = (dx, dy) => {
    const k = goal.dist * 0.0015;
    const sy = Math.sin(goal.yaw);
    const cy = Math.cos(goal.yaw);
    goal.target.x = THREE.MathUtils.clamp(goal.target.x - cy * dx * k - sy * dy * k, -PAN_X, PAN_X);
    goal.target.z = THREE.MathUtils.clamp(goal.target.z + sy * dx * k - cy * dy * k, PAN_Z[0], PAN_Z[1]);
  };

  const pinchMetrics = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  };

  canvas.title = 'Drag to orbit · Right-drag or Shift-drag to pan · Scroll / pinch to zoom';
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    markInteract();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer */
    }
    canvas.classList.add('dragging');
    if (pointers.size === 1) {
      dragMode = e.button === 2 || e.button === 1 || e.shiftKey ? 'pan' : 'orbit';
      moved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
    } else if (pointers.size === 2) {
      dragMode = 'pinch';
      moved = 99;
      const m = pinchMetrics();
      pinchDist = m.d;
      pinchMidX = m.mx;
      pinchMidY = m.my;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const m = pinchMetrics();
      zoomBy(pinchDist / m.d);
      panBy(m.mx - pinchMidX, m.my - pinchMidY);
      pinchDist = m.d;
      pinchMidX = m.mx;
      pinchMidY = m.my;
      userMovedCam = true;
      return;
    }
    if (pointers.size !== 1) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (dragMode === 'pan') {
      panBy(dx, dy);
    } else {
      goal.yaw -= dx * 0.0034;
      goal.pitch = THREE.MathUtils.clamp(goal.pitch + dy * 0.0022, 0.18, 1.48);
    }
    if (moved > 3) userMovedCam = true;
  });

  const endPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 1) {
      const rest = [...pointers.values()][0];
      lastX = rest.x;
      lastY = rest.y;
      dragMode = 'orbit';
      moved = 99;
      return;
    }
    if (pointers.size === 0) {
      const wasOrbit = dragMode === 'orbit';
      dragMode = null;
      canvas.classList.remove('dragging');
      if (wasOrbit && moved < 7 && e.type === 'pointerup' && currentView === 'command') pickStation(e);
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (currentView !== 'command') return;
      e.preventDefault();
      zoomBy(1 + e.deltaY * 0.0009);
    },
    { passive: false }
  );

  function pickStation(e) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(world.rays, false);
    if (hits.length) {
      const agentHit = hits.find((h) => h.object.userData.agentId);
      if (agentHit) {
        const robot = world.robotsById[agentHit.object.userData.agentId];
        if (robot) {
          markInteract();
          setTab(robot.station);
          focusAgent(robot);
          const idx = Object.keys(world.robotsById).indexOf(robot.id);
          sfx.ping(idx);
        }
        return;
      }
      const id = hits[0].object.userData.focusId;
      focusTo(id);
      setTab(id);
      sfx.focus();
    }
  }

  /* ---------------- command-center live task strip ---------------- */

  function renderCmdLive() {
    const running = store.state.tasks.filter((t) => t.status === 'running');
    if (!running.length) {
      cmdLive.innerHTML = '';
      return;
    }
    cmdLive.innerHTML = `<div class="cmd-live-inner">${running
      .map((t) => {
        const pct = t.progress?.total ? Math.round((t.progress.done / t.progress.total) * 100) : 0;
        return `<div class="cmd-task">
          <span class="spinner"></span>
          <div class="ct-body">
            <div class="ct-top"><b>${esc(t.agentName)}</b><span>${esc(short(t.objective, 54))}</span><span class="lt-pct">${pct}%</span></div>
            <div class="ct-log">${esc(t.log || 'Working…')}</div>
            <div class="lt-bar"><span style="width:${pct}%"></span></div>
          </div>
          <button class="cmd-stop" data-stop="${esc(t.id)}">Stop</button>
        </div>`;
      })
      .join('')}</div>`;
    cmdLive.querySelectorAll('[data-stop]').forEach((b) =>
      b.addEventListener('click', () => {
        orchestrator.cancelTask(b.dataset.stop);
        renderCmdLive();
      })
    );
  }

  function updateNavBadge() {
    const n = store.state.approvals.filter((a) => a.status === 'pending').length;
    navBadge.textContent = n ? String(n) : '';
    navBadge.classList.toggle('hidden', !n);
  }

  /* ---------------- orchestrator → world bridge (real state only) ---------------- */

  const announced = new Set();
  const finished = new Set();

  function onOrchEvent({ type, task }) {
    if (type !== 'task' || !task) return;
    const robot = world.robotsById[task.agentId];
    if (!robot) return;
    const accent = AGENT_BY_ID[task.agentId]?.accentCss || robot.accentCss || '#e0613e';
    if (task.status === 'running') {
      if (!announced.has(task.id)) {
        announced.add(task.id);
        const anotherRunning = store.state.tasks.some((t) => t.id !== task.id && t.status === 'running');
        world.setAgentBusy(robot.id, `Working: ${short(task.objective, 60)}`);
        world.pulseFlow(robot.id);
        ui.showCallout(robot.id, robot.name, `Working · ${short(task.objective, 40)}`, accent, 4200);
        if (!anotherRunning) {
          ui.showCallout('chief', 'Orchestrator', `Task assigned → ${robot.name}`, '#d99a12', 3400);
          sfx.start();
        }
      } else {
        const p = task.progress?.total ? task.progress.done / task.progress.total : 0;
        world.setAgentProgress(robot.id, p, task.log || task.objective);
      }
      renderCmdLive();
    } else if (!finished.has(task.id)) {
      finished.add(task.id);
      announced.delete(task.id);
      if (task.status === 'completed') {
        world.setAgentIdle(robot.id, '✓ Task complete', { pulse: true });
        world.pulseFlow(robot.id);
        ui.showCallout(robot.id, robot.name, 'Task complete', '#1fa055', 3200);
        sfx.done();
      } else if (task.status === 'failed') {
        world.setAgentIdle(robot.id, `▲ Failed: ${short(task.error || 'error', 48)}`, { pulse: false });
        ui.showCallout(robot.id, robot.name, `Failed · ${short(task.error || 'error', 38)}`, '#d1432f', 4200);
        sfx.fail();
      } else if (task.status === 'cancelled') {
        const killed = task.blockedByKill || orchestrator.killEngaged();
        world.setAgentIdle(robot.id, killed ? 'Halted — kill switch' : 'Cancelled', { pulse: false });
        if (!killed) {
          ui.showCallout(robot.id, robot.name, 'Cancelled', '#d99a12', 3000);
          sfx.halt();
        }
      }
      renderCmdLive();
    }
  }

  orchestrator.subscribe(onOrchEvent);

  let lastWallKey = '';
  let wallIds = new Set();
  function refreshWall() {
    const papers = store.state.papers.slice(0, 20);
    const key = papers.map((p) => `${p.id}:${p.verification?.status || ''}`).join('|');
    if (key === lastWallKey) return;
    const firstPaint = lastWallKey === '';
    lastWallKey = key;
    world.setWallPapers(papers);
    const fresh = papers.some((p) => !wallIds.has(p.id));
    wallIds = new Set(papers.map((p) => p.id));
    if (!firstPaint && fresh) {
      world.deliverToWall();
      ui.showCallout('brain', 'Probatio Core', 'New verified output → media wall', '#e0613e', 3600);
    }
  }

  store.subscribe((meta) => {
    if (meta.type === 'reset') {
      lastWallKey = '';
      wallIds = new Set();
      world.resetAgents();
      announced.clear();
      finished.clear();
      renderCmdLive();
    }
    if (meta.type === 'data' || meta.type === 'reset') {
      syncHaltUI();
      refreshWall();
      renderCmdLive();
    }
    if (meta.type !== 'task' || meta.phase !== 'progress') updateNavBadge();
    if (meta.type === 'task') renderCmdLive();
    scheduleRender();
  });

  refreshWall();
  renderCmdLive();
  updateNavBadge();

  /* ---------------- loop ---------------- */

  const clock = new THREE.Clock();
  const bootEl = document.getElementById('boot');
  let booted = false;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (currentView === 'command' && !introIsActive()) {
    world.update(t, dt);

    if (currentFocus === 'overview' && pointers.size === 0 && !userMovedCam && performance.now() - lastInteract > 9000) {
      goal.yaw = world.focus.overview.yaw + Math.sin(t * 0.05) * 0.045;
    }

    rig.yaw += (goal.yaw - rig.yaw) * 0.075;
    rig.pitch += (goal.pitch - rig.pitch) * 0.075;
    rig.dist += (goal.dist - rig.dist) * 0.075;
    rig.target.lerp(goal.target, 0.075);

    const cp = Math.cos(rig.pitch);
    camera.position.set(
      rig.target.x + Math.sin(rig.yaw) * cp * rig.dist,
      rig.target.y + Math.sin(rig.pitch) * rig.dist,
      rig.target.z + Math.cos(rig.yaw) * cp * rig.dist
    );
    camera.lookAt(rig.target);

    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    composer.render();

    ui.update(camera, performance.now());
    }

    if (!booted) {
      booted = true;
      soundReady = true;
      bootEl.classList.add('hidden');
      orchestrator.startScheduler();
      window.setTimeout(() => bootEl.remove(), 800);
    }
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  window.addEventListener('hashchange', () => {
    const name = location.hash.replace(/^#/, '') || 'command';
    if (name !== currentView) setView(name);
  });

  const initial = location.hash.replace(/^#/, '');
  if (initial && VIEWS[initial]) {
    setView(initial);
  } else {
    setView('command');
  }
  animate();

  // debug handle for verification tooling
  window.__orb = { world, rig, goal, camera, renderer, focusTo, focusAgent, ui, setView, orchestrator, store };
}

main();
