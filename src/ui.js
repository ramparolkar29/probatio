import * as THREE from 'three';
import { AGENT_BY_ID, VIEW_TITLES } from './orbit/catalog.js';

export function buildUI(world, { onOpenWorkspace } = {}) {
  const labelsEl = document.getElementById('labels');
  const calloutsEl = document.getElementById('callouts');

  const chips = [];
  function addChip(anchor, text, cls = 'chip', robotId = null) {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    labelsEl.appendChild(el);
    chips.push({ anchor, el, robotId });
  }

  for (const r of world.robots) addChip(r.labelAnchor, r.name, 'chip', r.id);
  addChip(world.special.chief.floorTag, 'Central Orchestrator', 'chip station');
  addChip(world.special.brain.labelAnchor, '◆ Probatio Core', 'chip station');

  const panelEl = document.getElementById('agentPanel');
  const panelName = document.getElementById('apName');
  const panelZone = document.getElementById('apZone');
  const panelRole = document.getElementById('apRole');
  const panelState = document.getElementById('apState');
  const panelTask = document.getElementById('apTask');
  const panelFill = document.getElementById('apFill');
  const panelOut = document.getElementById('apOut');
  const panelOpen = document.getElementById('apOpen');
  let selected = null;

  function setAgent(robot) {
    selected = robot || null;
    for (const c of chips) {
      c.el.classList.toggle('selected', !!robot && c.robotId === robot.id);
    }
    if (!robot) {
      panelEl.classList.add('hidden');
      return;
    }
    const meta = AGENT_BY_ID[robot.id];
    panelName.textContent = robot.name;
    panelZone.textContent = robot.stationTitle;
    if (panelRole) panelRole.textContent = meta?.role || 'Specialist agent';
    panelOut.textContent = robot.outputs || meta?.outputs || '—';
    if (panelOpen) panelOpen.textContent = meta?.view ? `Open ${VIEW_TITLES[meta.view] || 'workspace'} →` : 'Open workspace →';
    panelEl.style.setProperty('--accent', robot.accentCss || '#e0613e');
    panelEl.classList.remove('hidden');
    lastState = '';
  }

  panelOpen?.addEventListener('click', () => {
    if (!selected) return;
    const meta = AGENT_BY_ID[selected.id];
    if (onOpenWorkspace) onOpenWorkspace(meta?.view || 'overview');
  });
  document.getElementById('agentClose').addEventListener('click', () => {
    world.selectAgent(null);
    setAgent(null);
  });

  const tmp = new THREE.Vector3();

  function project(anchor, camera) {
    anchor.getWorldPosition(tmp);
    tmp.project(camera);
    return {
      x: (tmp.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmp.y * 0.5 + 0.5) * window.innerHeight,
      behind: tmp.z > 1,
    };
  }

  const callouts = new Map();

  function showCallout(id, who, text, color = '#e0613e', duration = 4500) {
    let entry = callouts.get(id);
    if (!entry) {
      const el = document.createElement('div');
      el.className = 'callout';
      el.innerHTML = '<span class="cdot"></span><span class="who"></span><span class="msg"></span>';
      calloutsEl.appendChild(el);
      entry = { el, anchor: null, until: 0 };
      callouts.set(id, entry);
    }

    const robot = world.robotsById[id];
    entry.anchor =
      id === 'chief' || id === 'orchestrator'
        ? world.special.chief.labelAnchor
        : id === 'brain'
          ? world.special.brain.labelAnchor
          : robot?.labelAnchor || world.special.brain.labelAnchor;

    entry.el.querySelector('.who').textContent = who;
    entry.el.querySelector('.msg').textContent = `· ${text}`;
    const dot = entry.el.querySelector('.cdot');
    dot.style.background = color;
    dot.style.boxShadow = `0 0 8px ${color}`;

    entry.until = performance.now() + duration;
    entry.el.classList.add('visible');
  }

  let lastState = '';
  function updatePanel() {
    if (!selected) return;
    const working = selected.working > 0.02 || selected.external;
    const state = working ? 'Working' : 'Standby';
    if (state !== lastState) {
      lastState = state;
      panelState.textContent = state;
      panelState.classList.toggle('working', working);
      panelEl.classList.toggle('working', working);
    }
    panelTask.textContent = selected.task || 'Standby · awaiting dispatch';
    const p = selected.external ? selected.taskProgress || 0 : working ? 1 - selected.working / Math.max(selected.taskMax, 0.001) : 0;
    panelFill.style.transform = `scaleX(${THREE.MathUtils.clamp(p, 0, 1).toFixed(3)})`;
  }

  function update(camera, now) {
    for (const c of chips) {
      const p = project(c.anchor, camera);
      c.el.style.opacity = p.behind ? 0 : 1;
      c.el.style.left = `${p.x}px`;
      c.el.style.top = `${p.y}px`;
    }
    for (const entry of callouts.values()) {
      if (now > entry.until) entry.el.classList.remove('visible');
      if (!entry.anchor) continue;
      const p = project(entry.anchor, camera);
      const off = p.x < 30 || p.x > window.innerWidth - 30;
      entry.el.style.left = `${p.x}px`;
      entry.el.style.top = `${p.y}px`;
      entry.el.style.visibility = p.behind || off ? 'hidden' : 'visible';
    }
    updatePanel();
  }

  return { update, showCallout, setAgent };
}
