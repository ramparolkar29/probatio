import { uid } from './store.js';

export function computeNext(cadence, from = Date.now()) {
  const d = new Date(from);
  const next = new Date(d);
  next.setHours(9, 0, 0, 0);
  if (cadence === 'weekly') {
    const daysUntilMon = (8 - d.getDay()) % 7 || 7;
    next.setDate(next.getDate() + daysUntilMon);
    if (daysUntilMon === 7 && d.getHours() < 9 && d.getDay() === 1) next.setDate(next.getDate() - 7);
  } else {
    if (next.getTime() <= from) next.setDate(next.getDate() + 1);
  }
  return next.getTime();
}

export function createAutomation(state, { name, query, cadence = 'daily', perPage = 5 }) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { error: 'Enter a research topic to monitor.' };
  const auto = {
    id: uid('auto'),
    name: String(name || '').trim() || `New papers on “${cleanQuery}”`,
    query: cleanQuery,
    cadence: cadence === 'weekly' ? 'weekly' : 'daily',
    perPage: Math.min(10, Math.max(1, Number(perPage) || 5)),
    enabled: true,
    createdAt: Date.now(),
    lastRunAt: null,
    nextRunAt: computeNext(cadence),
    lastResult: null,
    seenIds: [],
  };
  state.automations.unshift(auto);
  return { auto };
}

export function dueAutomations(state, now = Date.now()) {
  return (state.automations || []).filter((a) => a.enabled && a.nextRunAt && a.nextRunAt <= now);
}

export function describeCadence(auto) {
  const t = new Date(auto.nextRunAt).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return `${auto.cadence === 'weekly' ? 'Every Monday' : 'Daily'} · next ${auto.enabled ? t : 'paused'}`;
}
