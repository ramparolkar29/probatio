/* Theme pull-cord — a hanging thread with a coral knob. Drag it down (the
   thread stretches, sways and ratchets); release past the threshold and the
   theme toggles while the cord snaps back up on a damped spring. */

import { switchTheme, currentTheme } from './views/fx.js';
import { sfx } from './audio.js';

const MAX_PULL = 150;
const THRESHOLD = 68;

export function initCord() {
  const hook = document.getElementById('cordHook');
  const cord = document.getElementById('cord');
  const btn = document.getElementById('themeBtn');
  const knob = document.getElementById('cordKnob');
  const thread = document.getElementById('cordThread');
  const threadHi = document.getElementById('cordThreadHi');
  const threadShadow = document.getElementById('cordShadow');
  const tag = document.getElementById('cordTag');
  if (!hook || !cord || !btn || !knob || !thread) return;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const cordReduced = () => Boolean(reduced?.matches);

  let ax = 0;
  let ay = 0;
  let len = 104;

  let pull = 0;
  let vel = 0;
  let dx = 0;
  let velX = 0;
  let targetPull = 0;
  let targetDx = 0;

  let dragging = false;
  let hovered = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let movedPx = 0;
  let armed = false;
  let lastStep = 0;
  let lastTick = 0;
  let swayK = 1;
  let idleT = 1.2;
  let sweepT = 0;

  let raf = 0;
  let lastT = 0;

  let swallowClick = false;
  let swallowTimer = 0;

  const measure = () => {
    const r = hook.getBoundingClientRect();
    ax = r.left + r.width / 2;
    ay = r.top + r.height / 2;
    len = window.innerWidth < 860 ? 76 : 104;
  };

  const render = () => {
    const L = Math.max(46, len + pull);
    const theta = Math.sin(idleT) * 0.045 * swayK + Math.sin(idleT * 0.53 + 1.1) * 0.016 * swayK;
    const kx = ax + dx + Math.sin(theta) * L;
    const ky = ay + Math.cos(theta) * L;
    const ex = kx;
    const ey = ky - 19;
    const ddx = ex - ax;
    const D = Math.max(12, ey - ay);
    const slack = Math.max(0, len - L);
    const bend = ddx * 0.02 + slack * 0.55 * Math.sin(idleT * 1.7) * swayK;
    const c1x = ax + ddx * 0.05 + bend;
    const c1y = ay + D * 0.42;
    const c2x = kx - ddx * 0.04 + bend * 0.7;
    const c2y = ey - D * 0.34;
    const d = `M ${ax.toFixed(2)} ${ay.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${ex.toFixed(2)} ${ey.toFixed(2)}`;
    thread.setAttribute('d', d);
    if (threadHi) threadHi.setAttribute('d', d);
    if (threadShadow) threadShadow.setAttribute('d', d);
    knob.style.transform = `translate3d(${kx.toFixed(2)}px, ${ky.toFixed(2)}px, 0) translate(-50%, -50%)`;
    const stretch = Math.max(0, Math.min(1, pull / MAX_PULL));
    cord.style.setProperty('--stretch', stretch.toFixed(3));
    thread.style.strokeWidth = (2.5 - stretch * 0.95).toFixed(2);
    if (threadHi) threadHi.style.strokeWidth = (1.15 - stretch * 0.35).toFixed(2);
  };

  const step = (now) => {
    raf = 0;
    const dt = Math.min(0.033, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if (dragging) {
      pull += (targetPull - pull) * Math.min(1, dt * 28);
      dx += (targetDx - dx) * Math.min(1, dt * 24);
    } else if (cordReduced()) {
      pull = 0;
      vel = 0;
      dx = 0;
      velX = 0;
    } else {
      const a = -190 * pull - 11 * vel;
      vel += a * dt;
      pull += vel * dt;
      if (pull < -15) {
        pull = -15;
        vel *= -0.35;
      }
      const aX = -120 * dx - 13 * velX;
      velX += aX * dt;
      dx += velX * dt;
      if (Math.abs(pull) < 0.2 && Math.abs(vel) < 0.5) {
        pull = 0;
        vel = 0;
      }
      if (Math.abs(dx) < 0.15 && Math.abs(velX) < 0.6) {
        dx = 0;
        velX = 0;
      }
    }
    swayK += (((dragging || hovered) ? 0 : 1) - swayK) * Math.min(1, dt * 9);
    idleT += dt * 1.3;
    sweepT = Math.max(0, sweepT - dt);
    render();

    const settled = !dragging && pull === 0 && vel === 0 && dx === 0 && velX === 0;
    if (dragging || !cordReduced() || !settled) {
      raf = requestAnimationFrame(step);
    }
  };

  const kick = () => {
    if (raf) return;
    lastT = performance.now();
    raf = requestAnimationFrame(step);
  };

  const setTag = (text) => {
    if (tag && tag.textContent !== text) tag.textContent = text;
  };

  const clearArmed = () => {
    armed = false;
    cord.classList.remove('is-armed');
    setTag('pull');
  };

  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    measure();
    dragging = true;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    movedPx = 0;
    armed = false;
    lastStep = 0;
    lastTick = 0;
    targetPull = 0;
    targetDx = 0;
    vel = 0;
    velX = 0;
    swallowClick = false;
    clearTimeout(swallowTimer);
    btn.dataset.cordDrag = '0';
    cord.classList.add('is-dragging');
    setTag('pull');
    sfx.unlock();
    kick();
  };

  const onMove = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dy = e.clientY - startY;
    const mx = e.clientX - startX;
    movedPx = Math.max(movedPx, Math.hypot(mx, dy));
    if (movedPx > 8) {
      btn.dataset.cordDrag = '1';
      window.getSelection?.()?.removeAllRanges?.();
    }
    targetPull = Math.max(-14, Math.min(MAX_PULL, dy));
    targetDx = Math.max(-48, Math.min(48, mx * 0.55));

    if (targetPull >= THRESHOLD && !armed) {
      armed = true;
      cord.classList.add('is-armed');
      setTag('release');
      sfx.cordTick(1);
    } else if (armed && targetPull < THRESHOLD - 12) {
      armed = false;
      cord.classList.remove('is-armed');
      setTag('pull');
    }
    const now = performance.now();
    const stepIdx = Math.floor(targetPull / 20);
    if (stepIdx !== lastStep && now - lastTick > 45) {
      lastStep = stepIdx;
      lastTick = now;
      sfx.cordTick(targetPull / MAX_PULL);
    }
  };

  const finishDrag = (e, cancelled) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    cord.classList.remove('is-dragging');
    const wasArmed = armed;
    clearArmed();
    const dragged = movedPx > 8;
    if (dragged || wasArmed) {
      btn.dataset.cordDrag = '1';
      swallowClick = true;
      clearTimeout(swallowTimer);
      swallowTimer = setTimeout(() => {
        btn.dataset.cordDrag = '0';
        swallowClick = false;
      }, 90);
    }
    if (cordReduced()) {
      pull = 0;
      vel = 0;
      dx = 0;
      velX = 0;
    } else {
      /* flick upward on release so the thread visibly recoils */
      vel = -(180 + pull * 4.2);
      velX *= 0.4;
    }
    if (!cancelled && targetPull >= THRESHOLD) {
      const next = currentTheme() === 'dark' ? 'light' : 'dark';
      switchTheme(btn);
      sfx.cordSnap();
      setTimeout(() => sfx.theme(next === 'dark'), 70);
    } else if (movedPx > 3) {
      sfx.cordSnap();
    }
    kick();
  };

  knob.addEventListener('pointerdown', onDown);
  knob.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    hovered = true;
    kick();
  });
  knob.addEventListener('pointerleave', () => {
    hovered = false;
    kick();
  });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', (e) => finishDrag(e, false));
  window.addEventListener('pointercancel', (e) => finishDrag(e, true));
  window.addEventListener('blur', () => {
    if (!dragging) return;
    dragging = false;
    pointerId = null;
    cord.classList.remove('is-dragging');
    clearArmed();
    vel = -(180 + pull * 4.2);
    kick();
  });

  /* plain click / keyboard activation → initTheme's own click handler toggles
     the theme; add the cord snap and chime on top. */
  btn.addEventListener('click', () => {
    if (swallowClick) {
      swallowClick = false;
      return;
    }
    if (movedPx > 8) return;
    if (!cordReduced()) {
      pull = 22;
      vel = -260;
    }
    setTimeout(() => {
      const dark = currentTheme() === 'dark';
      sfx.cordSnap();
      setTimeout(() => sfx.theme(dark), 40);
    }, 80);
    kick();
  });

  window.addEventListener('resize', () => {
    measure();
    render();
    kick();
  });
  window.addEventListener('orientationchange', () => setTimeout(measure, 120));
  document.fonts?.ready?.then?.(() => {
    measure();
    render();
  });
  setTimeout(() => {
    measure();
    render();
  }, 350);

  measure();
  render();
  kick();
}
