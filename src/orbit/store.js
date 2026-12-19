const KEY = 'orbit.state.v1';

function blankState() {
  return {
    profile: { name: '', goal: '' },
    papers: [],
    notes: [],
    roadmap: null,
    completions: {},
    graph: { nodes: [], edges: [], updatedAt: null },
    assessments: [],
    automations: [],
    approvals: [],
    tasks: [],
    audit: [],
    settings: { openalexEmail: '', openalexKey: '', autoTick: true, autopilot: true, killSwitch: false },
    autopilot: { cursor: 0, total: 0, runs: [] },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    const parsed = JSON.parse(raw);
    const base = blankState();
    // Retired: old builds saved a "general foundation" filler roadmap when nothing matched the goal.
    // Drop it so the user only ever sees courses that matched their search.
    const roadmap = parsed.roadmap && parsed.roadmap.matched === false ? null : parsed.roadmap;
    return {
      ...base,
      ...parsed,
      roadmap,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
      autopilot: { ...base.autopilot, ...(parsed.autopilot || {}), runs: parsed.autopilot?.runs || [] },
    };
  } catch {
    return blankState();
  }
}

let state = load();
const listeners = new Set();
let saveTimer = 0;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked — session still works in memory */
    }
  }, 120);
}

export const store = {
  get state() {
    return state;
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  update(mutator, meta = {}) {
    mutator(state);
    persist();
    for (const fn of listeners) fn(meta);
  },
  replace(next, meta = {}) {
    state = { ...blankState(), ...next };
    persist();
    for (const fn of listeners) fn(meta);
  },
  exportJSON() {
    return JSON.stringify(state, null, 2);
  },
  reset() {
    state = blankState();
    persist();
    for (const fn of listeners) fn({ type: 'reset' });
  },
};

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function audit(actor, action, detail = '', taskId = null) {
  store.update(
    (s) => {
      s.audit.unshift({ id: uid('log'), t: Date.now(), actor, action, detail, taskId });
      if (s.audit.length > 400) s.audit.length = 400;
    },
    { type: 'audit' }
  );
}

export function timeAgo(ts) {
  if (!ts) return '—';
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function fmtTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
