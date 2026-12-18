/* Probatio sound layer — synthesized WebAudio taps, marimba pings and
   ping-pong echoes. No audio files: every sound is generated live. */

const SOUND_KEY = 'orbit.sound';
let enabled = true;
try {
  enabled = localStorage.getItem(SOUND_KEY) !== 'off';
} catch {
  /* storage blocked — default on */
}

let ctx = null;
let master = null;
let dryBus = null;
let revBus = null;
let ppBus = null;
const subs = new Set();

const MARIMBA = [
  [1, 1],
  [3.98, 0.13],
  [9.9, 0.04],
];
const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export function onSoundChange(fn) {
  subs.add(fn);
  fn(enabled);
  return () => subs.delete(fn);
}

function emit() {
  for (const fn of subs) fn(enabled);
}

function makeImpulse(ac, seconds, decay) {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 200 ? i / 200 : 1);
    }
  }
  return buf;
}

function panNode(p) {
  if (ctx.createStereoPanner) {
    const n = ctx.createStereoPanner();
    n.pan.value = Math.max(-1, Math.min(1, p));
    return n;
  }
  return ctx.createGain();
}

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC({ latencyHint: 'interactive' });
  } catch {
    ctx = new AC();
  }
  master = ctx.createGain();
  master.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 24;
  comp.ratio.value = 3.2;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  master.connect(comp);
  comp.connect(ctx.destination);

  dryBus = ctx.createGain();
  dryBus.gain.value = 0.85;
  dryBus.connect(master);

  revBus = ctx.createGain();
  revBus.gain.value = 1;
  const conv = ctx.createConvolver();
  conv.buffer = makeImpulse(ctx, 2.2, 3.2);
  const revOut = ctx.createGain();
  revOut.gain.value = 0.5;
  revBus.connect(conv);
  conv.connect(revOut);
  revOut.connect(master);

  /* ping-pong delay: echo bounces left → right → left … */
  ppBus = ctx.createGain();
  ppBus.gain.value = 1;
  const dL = ctx.createDelay(1);
  dL.delayTime.value = 0.17;
  const dR = ctx.createDelay(1);
  dR.delayTime.value = 0.17;
  const fb = ctx.createGain();
  fb.gain.value = 0.36;
  const pL = panNode(-0.85);
  const pR = panNode(0.85);
  const ppOut = ctx.createGain();
  ppOut.gain.value = 0.5;
  ppBus.connect(dL);
  dL.connect(pL);
  pL.connect(ppOut);
  dL.connect(dR);
  dR.connect(pR);
  pR.connect(ppOut);
  dR.connect(fb);
  fb.connect(dL);
  ppOut.connect(master);
  return ctx;
}

function tone({ freq, at = 0, dur = 0.5, gain = 0.15, pan = 0, wet = 0.28, ping = 0, type = 'sine', partials = MARIMBA, glide = 0 }) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + Math.max(0, at);
  const out = c.createGain();
  out.gain.value = 1;
  const p = panNode(pan);
  out.connect(p);
  p.connect(dryBus);
  if (wet > 0) {
    const s = c.createGain();
    s.gain.value = wet;
    p.connect(s);
    s.connect(revBus);
  }
  if (ping > 0) {
    const s = c.createGain();
    s.gain.value = ping;
    p.connect(s);
    s.connect(ppBus);
  }
  for (const [mult, amp] of partials) {
    const o = c.createOscillator();
    o.type = type;
    const f = freq * mult;
    o.frequency.setValueAtTime(f, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * glide), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain * amp), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(out);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
  }
}

function noise({ at = 0, dur = 0.08, gain = 0.06, type = 'bandpass', freq = 1600, freqTo = 0, q = 0.9, pan = 0 }) {
  const c = ensure();
  if (!c) return;
  const t0 = c.currentTime + Math.max(0, at);
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  f.Q.value = q;
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const p = panNode(pan);
  src.connect(f);
  f.connect(g);
  g.connect(p);
  p.connect(dryBus);
  const s = c.createGain();
  s.gain.value = 0.2;
  p.connect(s);
  s.connect(revBus);
  src.start(t0);
  src.stop(t0 + dur + 0.03);
}

export const sfx = {
  unlock() {
    if (enabled) ensure();
  },
  tap(pan = 0) {
    if (!enabled) return;
    tone({ freq: 540, dur: 0.085, gain: 0.085, pan, wet: 0.16, glide: 0.62, partials: [[1, 1], [2, 0.18]] });
    noise({ dur: 0.032, gain: 0.03, freq: 2400, q: 1.4, pan });
  },
  tick(pan = 0) {
    if (!enabled) return;
    tone({ freq: 1320, dur: 0.045, gain: 0.026, pan, wet: 0.1, partials: [[1, 1], [2.4, 0.2]] });
  },
  nav() {
    if (!enabled) return;
    noise({ dur: 0.22, gain: 0.028, type: 'bandpass', freq: 700, freqTo: 1900, q: 0.7 });
  },
  focus() {
    if (!enabled) return;
    tone({ freq: 392, dur: 0.3, gain: 0.07, pan: -0.25, ping: 0.3 });
    tone({ freq: 587.33, at: 0.07, dur: 0.36, gain: 0.072, pan: 0.25, ping: 0.34 });
  },
  ping(i = 0) {
    if (!enabled) return;
    const f = PENTA[((Math.floor(i) % 6) + 6) % 6];
    tone({ freq: f, dur: 0.5, gain: 0.14, pan: -0.3, ping: 0.42, wet: 0.32 });
    tone({ freq: f * 1.5, at: 0.1, dur: 0.62, gain: 0.09, pan: 0.38, ping: 0.46, wet: 0.36 });
  },
  start() {
    if (!enabled) return;
    tone({ freq: 329.63, dur: 0.3, gain: 0.068, pan: -0.15, wet: 0.25, ping: 0.2 });
    tone({ freq: 493.88, at: 0.08, dur: 0.34, gain: 0.072, pan: 0.15, wet: 0.25, ping: 0.24 });
  },
  done() {
    if (!enabled) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, k) =>
      tone({ freq: f, at: k * 0.085, dur: 0.6, gain: 0.105, pan: k % 2 ? 0.35 : -0.35, ping: 0.34, wet: 0.34 })
    );
  },
  fail() {
    if (!enabled) return;
    tone({ freq: 233.08, dur: 0.32, gain: 0.095, type: 'triangle', partials: [[1, 1], [2, 0.15]], wet: 0.25 });
    tone({ freq: 174.61, at: 0.13, dur: 0.42, gain: 0.085, type: 'triangle', partials: [[1, 1], [2, 0.12]], wet: 0.25 });
  },
  halt() {
    if (!enabled) return;
    noise({ dur: 0.12, gain: 0.06, type: 'lowpass', freq: 320, q: 0.6 });
    tone({ freq: 196, dur: 0.26, gain: 0.1, glide: 0.72, partials: [[1, 1], [2, 0.2]], wet: 0.22 });
    tone({ freq: 146.83, at: 0.12, dur: 0.38, gain: 0.08, partials: [[1, 1], [2, 0.15]], wet: 0.26, ping: 0.2 });
  },
  cordTick(level = 0) {
    if (!enabled) return;
    const f = 640 + Math.max(0, Math.min(1, level)) * 520;
    tone({ freq: f, dur: 0.035, gain: 0.032, wet: 0.06, partials: [[1, 1], [3, 0.22]], glide: 0.82 });
  },
  cordSnap() {
    if (!enabled) return;
    noise({ dur: 0.045, gain: 0.055, freq: 1200, freqTo: 3200, type: 'bandpass', q: 1.1 });
  },
  theme(dark) {
    if (!enabled) return;
    noise({ dur: 0.16, gain: 0.075, type: 'lowpass', freq: 260, q: 0.7 });
    tone({ freq: 98, dur: 0.22, gain: 0.15, glide: 0.6, partials: [[1, 1], [2, 0.22]], wet: 0.12 });
    const notes = dark ? [440, 329.63, 261.63] : [523.25, 659.25, 783.99];
    notes.forEach((f, k) =>
      tone({ freq: f, at: 0.07 + k * 0.085, dur: dark ? 0.85 : 0.7, gain: 0.092, pan: k % 2 ? 0.34 : -0.34, ping: 0.4, wet: 0.42 })
    );
  },
  toggleOn() {
    if (!enabled) return;
    [523.25, 783.99].forEach((f, k) => tone({ freq: f, at: k * 0.09, dur: 0.42, gain: 0.09, ping: 0.3, wet: 0.3 }));
  },
  toggleOff() {
    if (!enabled) return;
    tone({ freq: 392, dur: 0.26, gain: 0.075, glide: 0.7, wet: 0.2 });
  },
};

export function initSound() {
  const btn = document.getElementById('soundBtn');
  const sync = (on) => {
    if (!btn) return;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Mute sound' : 'Unmute sound');
    btn.title = on ? 'Sound on — click to mute' : 'Sound off — click to unmute';
  };
  onSoundChange(sync);

  btn?.addEventListener('click', () => {
    if (enabled) {
      sfx.toggleOff();
      enabled = false;
    } else {
      enabled = true;
      ensure();
      sfx.toggleOn();
    }
    try {
      localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    emit();
  });

  const INTERACTIVE = 'button, a, [role="button"], [data-view], [data-focus], summary, select, input[type="checkbox"], input[type="radio"], label.toggle, .tab, .pick';
  const OWN = '#themeBtn, #cordKnob, #soundBtn, #killSwitch, [data-nosound]';
  const FIELD = 'input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]';

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!enabled || e.button !== 0) return;
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      if (t.closest(OWN)) return;
      const own = t.closest('#scene');
      if (own) return;
      if (t.closest(FIELD)) {
        ensure();
        sfx.tick();
        return;
      }
      if (t.closest(INTERACTIVE)) {
        ensure();
        sfx.tap();
      }
    },
    true
  );

  let lastHover = 0;
  window.addEventListener(
    'pointerover',
    (e) => {
      if (!enabled || e.pointerType !== 'mouse') return;
      if (!ctx || ctx.state !== 'running') return;
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      const el = t.closest(INTERACTIVE);
      if (!el || el.closest(OWN) || el.closest(FIELD)) return;
      const now = performance.now();
      if (now - lastHover < 80) return;
      lastHover = now;
      sfx.tick();
    },
    true
  );

  window.addEventListener(
    'keydown',
    (e) => {
      if (!enabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        const t = e.target instanceof Element ? e.target : null;
        if (t && t.closest(INTERACTIVE) && !t.closest(OWN) && !t.closest(FIELD)) {
          ensure();
          sfx.tap();
        }
      }
    },
    true
  );
}
