/* Probatio cursor haptics — coral dot, orbit ring with a spinning accent arc,
   target brackets on interactive elements, and a tap ripple. */

const INTERACTIVE = 'button, a, [role="button"], button[data-view], [data-focus], summary, select, input[type="checkbox"], input[type="radio"], label.toggle, .tab, .pick, .swipe-row';
const TEXTY = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, [contenteditable="true"]';

export function initCursor() {
  const fine = window.matchMedia?.('(pointer: fine)');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (!fine?.matches || reduced?.matches) return;

  const root = document.documentElement;
  root.classList.add('orbit-cursor');

  const wrap = document.createElement('div');
  wrap.className = 'oc-layer';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = `
    <div class="oc-ripples"></div>
    <div class="oc-ring">
      <i class="oc-brk tl"></i><i class="oc-brk tr"></i><i class="oc-brk bl"></i><i class="oc-brk br"></i>
      <span class="oc-sat"></span>
      <span class="oc-tag"></span>
    </div>
    <div class="oc-dot"></div>`;
  document.body.appendChild(wrap);
  const ring = wrap.querySelector('.oc-ring');
  const dot = wrap.querySelector('.oc-dot');
  const tag = wrap.querySelector('.oc-tag');
  const ripples = wrap.querySelector('.oc-ripples');

  let x = -100;
  let y = -100;
  let rx = -100;
  let ry = -100;
  let visible = false;
  let locked = false;
  let texty = false;
  let label = '';

  const show = (on) => {
    visible = on;
    dot.style.opacity = on ? '1' : '0';
    ring.style.opacity = on ? '1' : '0';
  };

  const classify = (t) => {
    const el = t instanceof Element ? t : null;
    if (el?.closest(TEXTY)) return { lock: false, text: true, label: '' };
    const lab = el?.closest('[data-cursor-label]')?.getAttribute('data-cursor-label');
    if (lab) return { lock: true, text: false, label: lab };
    if (el?.closest(INTERACTIVE)) return { lock: true, text: false, label: 'tap' };
    if (el?.closest('#scene')) return { lock: true, text: false, label: 'orbit' };
    return { lock: false, text: false, label: '' };
  };

  const apply = (t) => {
    const c = classify(t);
    if (c.lock !== locked) {
      locked = c.lock;
      ring.classList.toggle('is-lock', locked);
    }
    if (c.text !== texty) {
      texty = c.text;
      ring.classList.toggle('is-text', texty);
      dot.classList.toggle('is-text', texty);
    }
    if (c.label !== label) {
      label = c.label;
      tag.textContent = label;
    }
  };

  const ripple = (px, py) => {
    const r = document.createElement('span');
    r.className = 'oc-rip';
    r.style.left = `${px}px`;
    r.style.top = `${py}px`;
    ripples.appendChild(r);
    const kill = () => r.remove();
    r.addEventListener('animationend', kill, { once: true });
    setTimeout(kill, 900);
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      x = e.clientX;
      y = e.clientY;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (!visible) {
        rx = x;
        ry = y;
        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
        show(true);
      }
      apply(e.target);
    },
    { passive: true }
  );

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      x = e.clientX;
      y = e.clientY;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (!visible) {
        rx = x;
        ry = y;
        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
        show(true);
      }
      apply(e.target);
      if (e.button !== 0) return;
      ring.classList.add('is-down');
      ripple(x, y);
    },
    { passive: true }
  );

  const release = () => ring.classList.remove('is-down');
  window.addEventListener('pointerup', release, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('blur', release);

  root.addEventListener('pointerleave', () => show(false));
  root.addEventListener('pointerenter', () => {
    if (x > -50) show(true);
  });

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.064, Math.max(0.001, (now - last) / 1000));
    last = now;
    // ~12 ms time constant: the ring stays with the pointer instead of trailing behind
    const k = 1 - Math.exp(-dt / 0.012);
    rx += (x - rx) * k;
    ry += (y - ry) * k;
    if (Math.abs(x - rx) < 0.05) rx = x;
    if (Math.abs(y - ry) < 0.05) ry = y;
    ring.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0)`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
