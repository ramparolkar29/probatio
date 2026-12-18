import { esc } from '../orbit/store.js';

export function safeUrl(u) {
  const s = String(u || '');
  return /^https?:\/\//i.test(s) ? s : '';
}

export function toast(msg, kind = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `show ${kind}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.className = '';
  }, 3400);
}

export function downloadFile(filename, content, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function verificationPill(status) {
  const s = status || 'unchecked';
  const label = { verified: 'Verified', flagged: 'Flagged', retracted: 'Retracted', unverified: 'Unverified', unchecked: 'Not verified' }[s] || s;
  return `<span class="pill pill-${esc(s)}">${esc(label)}</span>`;
}

export function taskPill(status) {
  const label = { running: 'Running', completed: 'Completed', failed: 'Failed', cancelled: 'Cancelled', queued: 'Queued' }[status] || status;
  return `<span class="pill task-${esc(status)}">${esc(label)}</span>`;
}

export function fmtDur(ms) {
  if (!ms || ms < 0) return '—';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms / 60000)}m`;
}

export function emptyState(title, body, actions = '') {
  return `<div class="empty"><div class="empty-ring" aria-hidden="true"></div><h3>${esc(title)}</h3><p>${esc(body)}</p>${actions}</div>`;
}

export function sectionHead(kicker, title, sub = '', right = '') {
  return `<div class="sec-head">
    <div>
      <div class="kicker">${esc(kicker)}</div>
      <h2>${esc(title)}</h2>
      ${sub ? `<p class="sec-sub">${esc(sub)}</p>` : ''}
    </div>
    ${right ? `<div class="sec-right">${right}</div>` : ''}
  </div>`;
}

export function paperAuthors(p) {
  const a = p.authors || [];
  return a.length ? esc(a.join(', ')) : 'Authors not listed';
}

export function fieldFb(forId, hint = '') {
  return `<div class="field-fb" data-fb-for="${esc(forId)}" aria-live="polite">${esc(hint)}</div>`;
}

export function skeletonPaper(n = 3) {
  const one = `<div class="card sk-card sk-paper" aria-hidden="true">
    <div class="sk-top"><span class="sk-chip sm"></span><span class="sk-line w28"></span><span class="sk-chip sm"></span></div>
    <div class="sk-line w76 tall"></div>
    <div class="sk-line w44"></div>
    <div class="sk-line w62"></div>
    <div class="sk-row"><span class="sk-chip sm"></span><span class="sk-chip sm"></span><span class="sk-chip sm"></span></div>
  </div>`;
  return Array.from({ length: n }, () => one).join('');
}

export function skeletonQuiz(n = 2) {
  const one = `<div class="card sk-card" aria-hidden="true">
    <div class="sk-line w22"></div>
    <div class="sk-line w70 tall"></div>
    <div class="sk-opts"><span class="sk-opt"></span><span class="sk-opt"></span><span class="sk-opt"></span><span class="sk-opt"></span></div>
  </div>`;
  return `<div class="sk-list" aria-hidden="true">${Array.from({ length: n }, () => one).join('')}</div>`;
}

export function skeletonCourses(n = 2) {
  const one = `<div class="card sk-card" aria-hidden="true">
    <div class="sk-top"><span class="sk-chip sm"></span><span class="sk-line w32"></span></div>
    <div class="sk-line w58 tall"></div>
    <div class="sk-line w84"></div>
    <div class="sk-row"><span class="sk-chip sm"></span><span class="sk-chip sm"></span></div>
  </div>`;
  return `<div class="sk-list" aria-hidden="true">${Array.from({ length: n }, () => one).join('')}</div>`;
}
