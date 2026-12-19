import { store, esc, audit } from '../orbit/store.js';
import { addNote, rebuildGraph } from '../orbit/knowledge.js';
import { buildRoadmap } from '../orbit/learning.js';
import { COURSE_BY_ID } from '../orbit/catalog.js';
import { tokens } from '../orbit/text.js';
import { toast } from './helpers.js';

const THEME_KEY = 'orbit.theme';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ============================================================
   01 · animated theme switching (view-transition circular reveal)
   ============================================================ */

export function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#14120e' : '#f4f2ec');
  const btn = document.getElementById('themeBtn');
  if (btn) {
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    btn.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
  }
  try {
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  } catch {
    /* storage blocked — theme still applies for this session */
  }
}

export function switchTheme(origin) {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  if (origin) {
    origin.classList.remove('theme-pop');
    void origin.offsetWidth;
    origin.classList.add('theme-pop');
  }
  const rect = origin?.getBoundingClientRect?.() || { left: innerWidth / 2, top: 28, width: 0, height: 0 };
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const tr = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.style.setProperty('--tx', `${x}px`);
  root.style.setProperty('--ty', `${y}px`);
  root.style.setProperty('--tr', `${tr}px`);
  if (typeof document.startViewTransition === 'function' && !reduced()) {
    root.classList.add('theme-vt');
    try {
      const vt = document.startViewTransition(() => applyTheme(next));
      vt.finished.finally(() => root.classList.remove('theme-vt'));
      vt.ready.catch(() => {});
      return;
    } catch {
      root.classList.remove('theme-vt');
    }
  }
  root.classList.add('theme-fade');
  applyTheme(next);
  setTimeout(() => root.classList.remove('theme-fade'), 520);
}

export function initTheme() {
  let saved = 'light';
  try {
    saved = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    /* default light paper */
  }
  applyTheme(saved);
  document.getElementById('themeBtn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.cordDrag === '1') {
      btn.dataset.cordDrag = '0';
      return;
    }
    switchTheme(btn);
  });
}

/* ============================================================
   09 · particle burst feedback
   ============================================================ */

function fxLayer() {
  let layer = document.getElementById('fxLayer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'fxLayer';
    layer.setAttribute('aria-hidden', 'true');
    (document.getElementById('app') || document.body).appendChild(layer);
  }
  return layer;
}

export function burst(x, y, { count = 16, colors = ['#e0613e', '#f2b23a', '#e2568b', '#1fa055', '#3b6bff'], spread = 96 } = {}) {
  if (reduced()) return;
  const layer = fxLayer();
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = 'fx-p';
    const size = 4 + Math.random() * 6;
    const c = colors[i % colors.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const dist = spread * (0.42 + Math.random() * 0.78);
    p.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;background:${c};border-radius:${Math.random() > 0.45 ? '50%' : '2px'}`;
    layer.appendChild(p);
    if (typeof p.animate !== 'function') {
      p.remove();
      continue;
    }
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 26;
    const rot = (Math.random() - 0.5) * 340;
    const anim = p.animate(
      [
        { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(0.6) rotate(0deg)', opacity: 1 },
        { transform: `translate(-50%, -50%) translate(${(dx * 0.7).toFixed(1)}px, ${(dy * 0.7).toFixed(1)}px) scale(1) rotate(${(rot * 0.6).toFixed(0)}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${(dy + 30).toFixed(1)}px) scale(0.35) rotate(${rot.toFixed(0)}deg)`, opacity: 0 },
      ],
      { duration: 620 + Math.random() * 380, easing: 'cubic-bezier(0.16, 0.84, 0.36, 1)', fill: 'forwards' }
    );
    anim.finished.catch(() => {}).finally(() => p.remove());
  }
}

export function burstFromEl(el, opts = {}) {
  if (!el?.getBoundingClientRect) return;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return;
  burst(r.left + r.width / 2, r.top + r.height / 2, opts);
}

/* ============================================================
   07 · hold-to-confirm (pointer + keyboard press & hold)
   ============================================================ */

export function holdToConfirm(el, { duration = 700, onConfirm } = {}) {
  if (!el) return null;
  let raf = 0;
  let start = 0;
  let holding = false;
  let done = false;
  let completedAt = 0;
  const setP = (p) => el.style.setProperty('--hold', String(Math.max(0, Math.min(1, p))));

  const stop = (fire) => {
    if (!holding) return;
    holding = false;
    cancelAnimationFrame(raf);
    el.classList.remove('holding');
    if (fire && !done) {
      done = true;
      completedAt = performance.now();
      setP(1);
      el.classList.add('done');
      burstFromEl(el, { colors: ['#d1432f', '#e0613e', '#f2b23a'], count: 18, spread: 84 });
      try {
        navigator.vibrate?.(30);
      } catch {
        /* vibration unsupported */
      }
      onConfirm?.();
      setTimeout(() => {
        el.classList.remove('done');
        setP(0);
        done = false;
      }, 560);
    } else if (!done) {
      setP(0);
    }
  };

  const tick = () => {
    if (!holding) return;
    const p = Math.min(1, (performance.now() - start) / duration);
    setP(p);
    if (p >= 1) {
      stop(true);
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  const begin = (e) => {
    if (e.type === 'pointerdown') {
      if (e.button !== 0) return;
      e.preventDefault();
    } else if (e.type === 'keydown') {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (e.repeat) return;
    }
    if (holding || done) return;
    holding = true;
    start = performance.now();
    el.classList.add('holding');
    setP(0);
    raf = requestAnimationFrame(tick);
  };

  el.addEventListener('pointerdown', begin);
  el.addEventListener('pointerup', () => stop(false));
  el.addEventListener('pointerleave', () => stop(false));
  el.addEventListener('pointercancel', () => stop(false));
  el.addEventListener('keydown', begin);
  el.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      stop(false);
    }
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // a plain click must never confirm — only a completed hold does
  el.addEventListener('click', (e) => {
    e.preventDefault();
    if (performance.now() - completedAt < 450) return;
  });
  return { cancel: () => stop(false) };
}

/* ============================================================
   06 · swipe-to-action (list rows reveal a destructive action)
   ============================================================ */

const SWIPE_W = 94;

function closeSwipeRow(li) {
  if (typeof li._swipeClose === 'function') li._swipeClose();
}

export function enhanceSwipe(li, { label = 'Remove', actionSelector = '[data-remove]', variant = 'lib' } = {}) {
  if (!li || li.dataset.swipeReady) return;
  li.dataset.swipeReady = '1';
  li.classList.add('swipe-row');
  if (variant === 'notes') li.classList.add('swipe-notes');
  const inner = document.createElement('div');
  inner.className = 'swipe-inner';
  while (li.firstChild) inner.appendChild(li.firstChild);
  const bg = document.createElement('div');
  bg.className = 'swipe-bg';
  bg.innerHTML = `<button type="button" class="swipe-act" aria-label="${esc(label)} item">${esc(label)}</button>`;
  li.append(bg, inner);

  const act = bg.querySelector('.swipe-act');
  act.addEventListener('click', (e) => {
    e.stopPropagation();
    const btn = li.querySelector(actionSelector);
    if (btn) btn.click();
  });

  let open = false;
  let pid = null;
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dragging = false;
  let moved = false;

  const setX = (x, animate = false) => {
    inner.style.transition = animate ? 'transform 0.36s cubic-bezier(0.22, 1.25, 0.36, 1)' : 'none';
    inner.style.transform = `translateX(${x.toFixed(2)}px)`;
    li.classList.toggle('swipe-open', x <= -SWIPE_W + 2);
    bg.style.opacity = String(Math.min(1, Math.abs(x) / SWIPE_W));
  };
  li._swipeClose = () => {
    open = false;
    pid = null;
    dragging = false;
    setX(0, true);
  };

  inner.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button, a, input, select, textarea, label, .pick')) return;
    if (li.classList.contains('selected')) return;
    pid = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    dx = open ? -SWIPE_W : 0;
    dragging = false;
    moved = false;
  });

  inner.addEventListener('pointermove', (e) => {
    if (pid !== e.pointerId) return;
    const ax = e.clientX - startX;
    const ay = e.clientY - startY;
    if (!dragging) {
      if (Math.abs(ay) > 10 && Math.abs(ay) > Math.abs(ax)) {
        pid = null;
        return;
      }
      if (Math.abs(ax) < 8 || Math.abs(ax) < Math.abs(ay)) return;
      dragging = true;
      moved = true;
      try {
        inner.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointer */
      }
    }
    const base = open ? -SWIPE_W : 0;
    let next = Math.max(-SWIPE_W - 18, Math.min(0, base + ax));
    if (next < -SWIPE_W) next = -SWIPE_W + (next + SWIPE_W) * 0.35;
    dx = next;
    setX(dx);
    if (e.cancelable) e.preventDefault();
  });

  const end = (e) => {
    if (pid !== e.pointerId) return;
    const wasDrag = dragging;
    pid = null;
    dragging = false;
    if (!wasDrag) return;
    open = dx < -SWIPE_W * 0.42;
    setX(open ? -SWIPE_W : 0, true);
    setTimeout(() => {
      moved = false;
    }, 60);
  };
  inner.addEventListener('pointerup', end);
  inner.addEventListener('pointercancel', end);
  inner.addEventListener(
    'click',
    (e) => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true
  );
}

/* ============================================================
   11 · animated empty-state exit helper
   ============================================================ */

export function transitionOut(el, fn, ms = 260) {
  if (!el || reduced()) {
    fn();
    return;
  }
  let done = false;
  const onEnd = (e) => {
    if (e.target === el) go();
  };
  const go = () => {
    if (done) return;
    done = true;
    el.removeEventListener('animationend', onEnd);
    fn();
  };
  el.addEventListener('animationend', onEnd);
  el.classList.add('empty-out');
  setTimeout(go, ms + 140);
}

/* ============================================================
   08 · selection-aware floating toolbar
   ============================================================ */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* clipboard API blocked — fall back to execCommand */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

let hideSelectionBar = () => {};

function initSelectionToolbar({ product, app, navigate }) {
  const bar = document.createElement('div');
  bar.id = 'selBar';
  bar.className = 'sel-toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Selection actions');
  bar.hidden = true;
  const ico = (d) =>
    `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  bar.innerHTML = `<button type="button" data-sel-act="copy" title="Copy selected text">${ico('M5.5 5.5h7v7h-7zM3.5 10.5v-7h7')}Copy</button>
    <span class="sel-sep" aria-hidden="true"></span>
    <button type="button" data-sel-act="note" title="Save this selection as a note in the Knowledge Vault">${ico('M8 3v10M3 8h10')}Save note</button>
    <button type="button" data-sel-act="research" title="Open the Research Lab with this text as the query">${ico('M4 12l8-8M6 4h6v6')}Research</button>`;
  app.appendChild(bar);
  const selBar = bar;

  let selectedText = '';
  let checkTimer = 0;

  const hide = () => {
    if (selBar.hidden) return;
    selBar.classList.remove('show');
    selBar.hidden = true;
    selectedText = '';
  };
  hideSelectionBar = hide;

  const show = (text, rect) => {
    selectedText = text;
    selBar.hidden = false;
    const bw = selBar.offsetWidth || 260;
    const bh = selBar.offsetHeight || 38;
    let left = rect.left + rect.width / 2;
    left = Math.max(bw / 2 + 10, Math.min(window.innerWidth - bw / 2 - 10, left));
    let top = rect.top - bh - 10;
    if (top < 66) top = rect.bottom + 10;
    if (top + bh > window.innerHeight - 10) top = window.innerHeight - bh - 10;
    selBar.style.left = `${left.toFixed(1)}px`;
    selBar.style.top = `${top.toFixed(1)}px`;
    selBar.classList.remove('show');
    void selBar.offsetWidth;
    selBar.classList.add('show');
  };

  const check = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) {
      hide();
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 2) {
      hide();
      return;
    }
    const range = sel.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || !el.closest('#product .view')) {
      hide();
      return;
    }
    if (el.closest('input, textarea, select, [contenteditable="true"]')) {
      hide();
      return;
    }
    const rects = range.getClientRects();
    const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) {
      hide();
      return;
    }
    show(text, rect);
  };

  const scheduleCheck = () => {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(check, 10);
  };

  document.addEventListener('mouseup', (e) => {
    if (e.target.closest?.('#selBar')) return;
    scheduleCheck();
  });
  document.addEventListener('keyup', (e) => {
    if (e.shiftKey || e.key === 'Shift') scheduleCheck();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('#selBar')) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  product.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);
  // re-render replaces the selected nodes — hide the toolbar with them
  new MutationObserver(() => hide()).observe(product, { childList: true });

  bar.addEventListener('pointerdown', (e) => e.preventDefault());
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  bar.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-sel-act]');
    if (!btn) return;
    const text = selectedText;
    if (!text) return;
    const act = btn.dataset.selAct;
    if (act === 'copy') {
      const ok = await copyText(text);
      toast(ok ? `Copied ${text.length} characters` : 'Copy blocked by the browser — press Ctrl/Cmd+C', ok ? 'ok' : 'warn');
      hide();
    } else if (act === 'note') {
      const picked = text.split(/\s+/).slice(0, 7).join(' ');
      const title = picked.length > 64 ? `${picked.slice(0, 62)}…` : picked;
      const freq = {};
      for (const w of tokens(text)) if (w.length >= 4) freq[w] = (freq[w] || 0) + 1;
      const tags = Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([w]) => w);
      store.update(
        (st) => {
          addNote(st, { title, body: text, tags, source: 'selection' });
          rebuildGraph(st);
        },
        { type: 'data' }
      );
      audit(store.state.profile.name || 'You', 'note.created', `${title} (from selection)`);
      burstFromEl(btn, { colors: ['#e2568b', '#e0613e', '#f2b23a', '#1fa055'], count: 14 });
      toast(`Selection saved as note${tags.length ? ` · ${tags.length} concept${tags.length > 1 ? 's' : ''} linked` : ''}`, 'ok');
      window.getSelection()?.removeAllRanges();
      hide();
    } else if (act === 'research') {
      const q = text.length > 200 ? text.slice(0, 200) : text;
      window.getSelection()?.removeAllRanges();
      hide();
      navigate('research');
      const input = document.getElementById('rq-query');
      if (input) {
        input.value = q;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: 'center', behavior: 'smooth' });
        toast('Selection moved to Research Lab — run a quick search or full brief', 'info');
      }
    }
  });
}

/* ============================================================
   04 · real-time input feedback
   ============================================================ */

function feedbackFor(el) {
  return document.querySelector(`.field-fb[data-fb-for="${el.id}"]`);
}

function updateFeedback(el) {
  const out = feedbackFor(el);
  if (!out) return;
  const mode = el.dataset.feedback;
  const raw = el.value || '';
  const val = raw.trim();
  let text = '';
  let state = '';
  if (mode === 'goal') {
    if (!val) {
      text = 'Type a goal — matching catalog courses preview appears as you type.';
    } else {
      const res = buildRoadmap(val);
      const items = res.items || [];
      if (items.length) {
        const titles = items.map((it) => COURSE_BY_ID[it.courseId]?.title).filter(Boolean);
        text = `Matching ${items.length} course${items.length === 1 ? '' : 's'} · ${titles.slice(0, 2).join(' · ')}${titles.length > 2 ? ` +${titles.length - 2} more` : ''} · ~${res.totalHours}h`;
        state = 'ok';
      } else {
        text = `No course matches “${val}” — try java, python, go, rust, typescript, mern, sql, machine learning or research paper.`;
        state = 'warn';
      }
    }
  } else if (mode === 'query') {
    if (!val) text = 'Enter a topic, question or keywords — live OpenAlex / Crossref search.';
    else {
      const words = val.split(/\s+/).length;
      text = `Ready · ${words} word${words === 1 ? '' : 's'} · ${val.length}${el.maxLength > 0 ? `/${el.maxLength}` : ''} chars · Enter runs a quick search`;
      state = 'ok';
    }
  } else if (mode === 'monitor') {
    if (!val) text = 'Topic to watch — the Automation Agent will query OpenAlex for it on each check.';
    else {
      const words = val.split(/\s+/).length;
      text = `Ready · ${words} word${words === 1 ? '' : 's'} · ${val.length}${el.maxLength > 0 ? `/${el.maxLength}` : ''} chars · new works are searched on every check`;
      state = 'ok';
    }
  } else if (mode === 'words') {
    if (!val) text = 'Write the note body — its text, tags and sources stay searchable in the vault.';
    else {
      const words = val.split(/\s+/).length;
      text = `${words} word${words === 1 ? '' : 's'} · ${val.length} chars${tagsFromForm() ? ' · will feed the concept graph' : ''}`;
      state = 'ok';
    }
  } else if (mode === 'title') {
    if (!val) text = 'Optional title — defaults to the first words of the body.';
    else {
      text = `${val.length}${el.maxLength > 0 ? `/${el.maxLength}` : ''} chars`;
      state = 'ok';
    }
  } else if (mode === 'tags') {
    const tags = [...new Set(val.toLowerCase().split(',').map((t) => t.trim()).filter(Boolean))];
    if (!tags.length) text = 'Optional · comma-separated tags become concepts in the graph.';
    else {
      text = `${tags.length} tag${tags.length === 1 ? '' : 's'} → ${tags.slice(0, 4).join(', ')}${tags.length > 4 ? '…' : ''}`;
      state = 'ok';
    }
  } else if (mode === 'name') {
    if (!val) text = 'Signs your approvals and audit entries.';
    else {
      text = `${val.length}${el.maxLength > 0 ? `/${el.maxLength}` : ''} chars · signs your approvals & audit entries`;
      state = 'ok';
    }
  }
  if (out.textContent !== text) {
    out.textContent = text;
    out.classList.remove('pulse');
    void out.offsetWidth;
    if (text) out.classList.add('pulse');
  }
  out.classList.toggle('ok', state === 'ok');
  out.classList.toggle('warn', state === 'warn');
  el.classList.toggle('fb-ok', state === 'ok');
  el.classList.toggle('fb-warn', state === 'warn');
}

function tagsFromForm() {
  const g = document.getElementById('ntg');
  return g ? !!g.value.trim() : false;
}

export function refreshInputFeedback(root = document) {
  root.querySelectorAll?.('[data-feedback]').forEach(updateFeedback);
}

function initInputFeedback() {
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el?.matches?.('[data-feedback]')) updateFeedback(el);
    else if (el?.id === 'ntg') {
      const body = document.getElementById('nb');
      if (body?.matches?.('[data-feedback]')) updateFeedback(body);
    }
  });
}

/* ============================================================
   05 · elastic overscroll on the product scroller
   ============================================================ */

function initElasticScroll(scroller) {
  const MAX = 68;
  let acc = 0;
  let active = false;
  let resetTimer = 0;
  const viewEl = () => scroller.querySelector(':scope > .view');

  const rubber = (v) => Math.sign(v) * MAX * (1 - Math.exp(-Math.abs(v) / MAX));

  const render = () => {
    const v = viewEl();
    if (!v) return;
    const o = rubber(acc);
    v.style.transition = 'none';
    v.style.transform = `translate3d(0, ${o.toFixed(2)}px, 0) scale(${(1 - Math.min(0.02, Math.abs(o) * 0.00028)).toFixed(4)})`;
    scroller.classList.add('overscrolling');
    scroller.dataset.pull = o > 0 ? 'top' : 'bottom';
  };

  const release = () => {
    clearTimeout(resetTimer);
    if (!active && !acc) return;
    const v = viewEl();
    acc = 0;
    active = false;
    scroller.classList.remove('overscrolling');
    delete scroller.dataset.pull;
    if (v) {
      v.style.transition = 'transform 0.64s cubic-bezier(0.22, 1.4, 0.36, 1)';
      v.style.transform = '';
    }
    setTimeout(() => {
      const vv = viewEl();
      if (vv && !active) {
        vv.style.transition = '';
        vv.style.transform = '';
      }
    }, 660);
  };

  scroller.addEventListener(
    'wheel',
    (e) => {
      if (scroller.classList.contains('hidden')) return;
      if (e.ctrlKey && Math.abs(e.deltaY) < 8) return;
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1.5;
      const pullTop = atTop && e.deltaY < 0;
      const pullBottom = atBottom && e.deltaY > 0;
      if (!pullTop && !pullBottom) {
        if (active) release();
        return;
      }
      e.preventDefault();
      if (!active) {
        active = true;
        acc = 0;
      }
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? scroller.clientHeight : 1;
      acc += -e.deltaY * unit * 0.42;
      acc = Math.max(-MAX * 3.4, Math.min(MAX * 3.4, acc));
      render();
      clearTimeout(resetTimer);
      resetTimer = setTimeout(release, 150);
    },
    { passive: false }
  );

  let tStartY = 0;
  let tActive = false;
  scroller.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      tStartY = e.touches[0].clientY;
      tActive = true;
    },
    { passive: true }
  );
  scroller.addEventListener(
    'touchmove',
    (e) => {
      if (!tActive || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - tStartY;
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1.5;
      if ((atTop && dy > 0) || (atBottom && dy < 0)) {
        if (e.cancelable) e.preventDefault();
        active = true;
        acc = Math.max(-MAX * 3.4, Math.min(MAX * 3.4, -dy * 0.75));
        render();
      }
    },
    { passive: false }
  );
  const endTouch = () => {
    if (!tActive) return;
    tActive = false;
    if (active) {
      clearTimeout(resetTimer);
      resetTimer = setTimeout(release, 40);
    }
  };
  scroller.addEventListener('touchend', endTouch);
  scroller.addEventListener('touchcancel', endTouch);
  scroller.addEventListener('scroll', () => {
    if (active) release();
  }, { passive: true });
}

/* ============================================================
   boot
   ============================================================ */

export function initMicroFX({ product, app, navigate }) {
  initElasticScroll(product);
  initInputFeedback();
  initSelectionToolbar({ product, app, navigate });

  document.addEventListener('click', (e) => {
    if (e.target.closest?.('#selBar')) return;
    document.querySelectorAll('.swipe-row.swipe-open').forEach((li) => {
      if (!li.contains(e.target)) closeSwipeRow(li);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.swipe-row.swipe-open').forEach(closeSwipeRow);
    }
  });
}
