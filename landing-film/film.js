/* PROBATIO — landing film. Deterministic 1920x1080 timeline @60fps: window.__film.seek(t). */
const FPS = 60;
const DUR = 32.0;

const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const iv = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  outExpo: (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
  inCubic: (k) => k * k * k,
  outCubic: (k) => 1 - Math.pow(1 - k, 3),
  inOutCubic: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  outQuint: (k) => 1 - Math.pow(1 - k, 5),
  inQuad: (k) => k * k,
  inOutSine: (k) => -(Math.cos(Math.PI * k) - 1) / 2,
  outBack: (k) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  },
};
const tf = (el, o) => {
  el.style.opacity = o.o;
  el.style.transform = `translate(${(o.x || 0).toFixed(2)}px, ${(o.y || 0).toFixed(2)}px) scale(${(o.s ?? 1).toFixed(4)}) rotate(${(o.r || 0).toFixed(3)}deg)`;
};
const setO = (el, o) => {
  el.style.opacity = o;
};

/* ---------------- timeline ---------------- */
const TL = {
  irisA: 3.28,
  irisB: 4.1,
  whipA: 8.02,
  whipB: 8.56,
  cutBrain: 12.3,
  cutShelf: 14.0,
  workIn: 15.48,
  chStart: [15.62, 18.34, 21.06, 23.78],
  chEnd: [18.34, 21.06, 23.78, 26.42],
  workOut: 26.4,
  mCut: [26.4, 26.85, 27.3, 27.75],
  montEnd: 28.2,
  end: 32.0,
};
const FLASHES = [
  { t: 4.08, a: 0.5, d: 0.12 },
  { t: 8.56, a: 0.4, d: 0.1 },
  { t: 12.3, a: 0.38, d: 0.1 },
  { t: 14.0, a: 0.38, d: 0.1 },
  { t: 26.4, a: 0.5, d: 0.09 },
  { t: 26.85, a: 0.5, d: 0.09 },
  { t: 27.3, a: 0.5, d: 0.09 },
  { t: 27.75, a: 0.5, d: 0.09 },
  { t: 28.2, a: 0.95, d: 0.16 },
];

/* ---------------- DOM builders ---------------- */
const CH = [
  {
    n: '01',
    kicker: '01 — Research Lab',
    accent: '#e0613e',
    lines: ['Real papers.', 'Verified.'],
    body: 'Live OpenAlex + Crossref search, extractive summaries, DOI verification and retraction checks — saved with citations.',
    chips: [
      ['Live sources', '#e0613e'],
      ['Extractive only', '#3b6bff'],
      ['Cited brief', '#1fa055'],
    ],
    url: 'orbit.local/research',
    side: 'right',
  },
  {
    n: '02',
    kicker: '02 — Knowledge Vault',
    accent: '#7c5cff',
    lines: ['A living', 'concept graph.'],
    body: 'Every saved paper, roadmap course and note tag rebuilds the graph — click any concept to see the real sources behind it.',
    chips: [
      ['Real concepts', '#7c5cff'],
      ['Co-occurrence links', '#e0613e'],
      ['Click to inspect', '#3b6bff'],
    ],
    url: 'orbit.local/knowledge',
    side: 'left',
  },
  {
    n: '03',
    kicker: '03 — Learning Hub',
    accent: '#3b6bff',
    lines: ['Roadmaps that', 'track progress.'],
    body: 'A personalised path from real courses. You confirm every completion — Probatio never certifies on your behalf.',
    chips: [
      ['Real courses', '#3b6bff'],
      ['Your progress', '#1fa055'],
      ['Quizzes from sources', '#e2568b'],
    ],
    url: 'orbit.local/learning',
    side: 'right',
  },
  {
    n: '04',
    kicker: '04 — Automation & Audit',
    accent: '#d99a12',
    lines: ['Autopilot,', 'with a kill switch.'],
    body: 'Scheduled monitors run visible tasks. External actions pause for your approval, and every move is written to the audit log.',
    chips: [
      ['Scheduled watch', '#d99a12'],
      ['Human approval', '#e0613e'],
      ['Kill switch', '#d1432f'],
    ],
    url: 'orbit.local/automation',
    side: 'left',
  },
];
const WIN_W = 820;
const WIN_H = 544;
const winPos = (side) => (side === 'right' ? { x: 1000, y: 452 } : { x: 100, y: 452 });

function chipHtml(c) {
  return `<span class="chip" style="--c:${c[1]}"><i></i>${c[0]}</span>`;
}
function wchipHtml(c) {
  return `<span class="wchip" style="--c:${c[1]}"><i></i>${c[0]}</span>`;
}
function words(el, parts, cls = '') {
  el.innerHTML = parts.map((p) => `<span class="word"><span class="${p.em ? 'it' : cls}">${p.t}</span></span>`).join(' ');
  return [...el.querySelectorAll('.word > span')];
}

function buildDom() {
  /* cold word */
  $('coldWord').innerHTML = [...'PROBATIO'].map((ch) => `<span>${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
  /* title words */
  const l1 = words($('tL1'), [{ t: 'One' }, { t: 'Intelligence.' }]);
  const l2 = words($('tL2'), [{ t: 'Two' }, { t: 'Worlds.' }]);
  window.__w = { l1, l2 };
  $('tChips').innerHTML = [
    ['Six specialist agents', '#e0613e'],
    ['One orchestrator', '#3b6bff'],
    ['Real sources · real audit', '#1fa055'],
  ]
    .map(chipHtml)
    .join('');

  /* world shots */
  window.__w.cmdT = words($('wCmdTitle'), [{ t: 'The' }, { t: 'Command' }, { t: 'Center.', em: true }]);
  window.__w.cmdChips = $('wCmdChips').innerHTML = [
    ['Learning', '#3b6bff'],
    ['Research', '#e0613e'],
    ['Knowledge', '#e2568b'],
    ['Automation', '#f2b23a'],
  ]
    .map(wchipHtml)
    .join('');
  $('wCmdSub').textContent = 'Six specialist agents, one orchestrator — working in the open.';

  window.__w.brainT = words($('wBrainTitle'), [{ t: 'One' }, { t: 'orchestrator.', em: true }]);
  $('wBrainChips').innerHTML = [
    ['Task routing', '#3b6bff'],
    ['Approvals', '#e2568b'],
    ['Memory', '#f2b23a'],
    ['Kill switch', '#d1432f'],
  ]
    .map(wchipHtml)
    .join('');
  $('wBrainSub').textContent = 'Routes every task, holds the kill switch, and shows its work.';

  window.__w.shelfT = words($('wShelfTitle'), [{ t: 'Every' }, { t: 'paper' }, { t: 'lands.', em: true }]);
  $('wShelfChips').innerHTML = [
    ['Floor wire', '#e0613e'],
    ['Live shelf', '#1fa055'],
    ['DOI verified', '#3b6bff'],
  ]
    .map(wchipHtml)
    .join('');
  $('wShelfSub').textContent = 'Verified sources ride the floor wire into the library shelf — live.';

  /* chapters */
  const chWrap = $('chapters');
  chWrap.innerHTML = CH.map((c, i) => {
    const side = c.side;
    const pos = winPos(side);
    const textStyle = side === 'right' ? 'left:106px;width:690px' : 'left:1074px;width:690px';
    const ghostStyle = side === 'right' ? 'left:1178px;top:18px' : 'left:238px;top:18px';
    let winBody = '';
    if (i === 0) {
      winBody = `<video id="c0-results" class="win-vid" muted playsinline preload="auto"></video>
                 <video id="c0-run" class="win-vid" muted playsinline preload="auto" style="opacity:0"></video>`;
    } else if (i === 1) {
      winBody = `<video id="c1-vid" class="win-vid" muted playsinline preload="auto"></video>`;
    } else if (i === 2) {
      winBody = `<video id="c2-vid" class="win-vid" muted playsinline preload="auto"></video>`;
    } else {
      winBody = `<video id="c3-vid" class="win-vid" muted playsinline preload="auto"></video>`;
    }
    let pip = '';
    if (i === 3) {
      pip = `<div class="pip" id="c3-pip">
        <div class="win-bar"><i style="background:#e0613e"></i><i style="background:#f2b23a"></i><i style="background:#1fa055"></i><span class="win-url">orbit.local/audit</span></div>
        <div class="win-body"><video id="c3-audit" class="win-vid" muted playsinline preload="auto"></video></div>
      </div>`;
    }
    return `<div class="chapter" id="ch${i}">
      <div class="cghost sg" id="cg${i}" style="${ghostStyle}">${c.n}</div>
      <div class="ctext" id="ct${i}" style="${textStyle};--ac:${c.accent}">
        <div class="ckick mono" id="ck${i}">${c.kicker}</div>
        <div class="ctitle" id="${'cttl' + i}"></div>
        <div class="cbody" id="cb${i}">${c.body}</div>
        <div class="cchips" id="cc${i}">${c.chips.map(chipHtml).join('')}</div>
      </div>
      <div class="win" id="cw${i}" style="left:0;top:0;width:${WIN_W}px">
        <div class="win-bar"><i style="background:#e0613e"></i><i style="background:#f2b23a"></i><i style="background:#1fa055"></i><span class="win-url">${c.url}</span></div>
        <div class="win-body">${winBody}</div>
      </div>
      ${pip}
    </div>`;
  }).join('');
  // chapter title words
  CH.forEach((c, i) => {
    const el = $(`cttl${i}`);
    el.innerHTML = c.lines.map((l) => `<span class="word"><span>${l}</span></span>`).join('');
  });
  window.__w.chTitle = CH.map((_, i) => [...$(`cttl${i}`).querySelectorAll('.word > span')]);
  window.__w.chKick = CH.map((_, i) => $(`ck${i}`));
  window.__w.chBody = CH.map((_, i) => $(`cb${i}`));
  window.__w.chChips = CH.map((_, i) => [...$(`cc${i}`).children]);
  window.__w.chGhost = CH.map((_, i) => $(`cg${i}`));
  window.__w.chWin = CH.map((_, i) => $(`cw${i}`));
  window.__w.chText = CH.map((_, i) => $(`ct${i}`));
  window.__w.chEl = CH.map((_, i) => $(`ch${i}`));

  /* rail */
  $('rail').innerHTML = CH.map((c, i) => `<span id="rl${i}"><b>${c.n}</b>${c.kicker.split('— ')[1]}<em id="rle${i}"></em></span>`).join('');
  window.__w.rail = CH.map((_, i) => $(`rl${i}`));
  window.__w.railEm = CH.map((_, i) => $(`rle${i}`));

  /* finale */
  $('finWord').innerHTML = [...'PROBATIO'].map((ch) => `<span>${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
  window.__w.finWord = [...$('finWord').querySelectorAll('span')];
  $('finTag').innerHTML = `One Intelligence. <em>Two Worlds.</em>`;
  $('finPills').innerHTML = [
    ['Six agents', '#e0613e'],
    ['One orchestrator', '#3b6bff'],
    ['Real sources · real audit', '#1fa055'],
  ]
    .map(chipHtml)
    .join('');
  window.__w.finPills = [...$('finPills').children];

  /* finale floating dots */
  const dotCols = ['#e0613e', '#3b6bff', '#e2568b', '#1fa055', '#f2b23a'];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const dots = [];
  const dWrap = $('finDots');
  for (let i = 0; i < 18; i++) {
    const d = document.createElement('div');
    d.className = 'fdot';
    const size = 8 + rnd() * 16;
    d.style.width = d.style.height = `${size}px`;
    d.style.background = dotCols[i % dotCols.length];
    d.style.opacity = '0';
    dWrap.appendChild(d);
    const left = rnd() < 0.5;
    const bx = left ? 60 + rnd() * 380 : 1460 + rnd() * 340;
    const by = 70 + rnd() * 880;
    d.style.left = `${bx.toFixed(1)}px`;
    d.style.top = `${by.toFixed(1)}px`;
    dots.push({ el: d, bx, by, amp: 14 + rnd() * 26, ph: rnd() * 6.28, sp: 0.25 + rnd() * 0.4, size });
  }
  window.__w.finDots = dots;

  /* cold line lengths */
  const rectL = $('clRect').getTotalLength();
  const ellL = $('clEll').getTotalLength();
  $('clRect').style.strokeDasharray = rectL;
  $('clRect').style.strokeDashoffset = rectL;
  $('clEll').style.strokeDasharray = ellL;
  $('clEll').style.strokeDashoffset = ellL;
  window.__w.rectL = rectL;
  window.__w.ellL = ellL;
  const ringLens = ['cr1', 'cr2', 'cr3'].map((id) => {
    const el = $(id);
    const L = el.getTotalLength();
    el.style.strokeDasharray = L;
    el.style.strokeDashoffset = L;
    return L;
  });
  window.__w.ringLens = ringLens;
  const underL = $('tUnderP').getTotalLength();
  $('tUnderP').style.strokeDasharray = underL;
  $('tUnderP').style.strokeDashoffset = underL;
  window.__w.underL = underL;

  /* grain */
  const gc = document.createElement('canvas');
  gc.width = gc.height = 180;
  const gx = gc.getContext('2d');
  const img = gx.createImageData(180, 180);
  let s2 = 133;
  for (let i = 0; i < img.data.length; i += 4) {
    s2 = (s2 * 16807) % 2147483647;
    const v = s2 & 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 26;
  }
  gx.putImageData(img, 0, 0);
  $('grain').style.backgroundImage = `url(${gc.toDataURL()})`;
}

/* ---------------- video clip windows ---------------- */
const CLIPS = {
  command: {
    el: 'v-command',
    at: (t) => (t >= 8.45 && t < TL.cutBrain ? 0.42 + (t - 8.45) : null),
  },
  brain: {
    el: 'v-brain',
    at: (t) => (t >= TL.cutBrain && t < TL.cutShelf ? 0.32 + (t - TL.cutBrain) : null),
  },
  shelf: {
    el: 'v-shelf',
    at: (t) => (t >= TL.cutShelf && t < 15.85 ? 2.45 + (t - TL.cutShelf) : null),
  },
  results: {
    el: 'c0-results',
    at: (t) => {
      const u = t - TL.chStart[0];
      return u >= -0.05 && u < 1.6 ? 0.3 + Math.max(0, u) : null;
    },
  },
  research: {
    el: 'c0-run',
    at: (t) => {
      const u = t - TL.chStart[0];
      return u >= 1.15 && u < 2.95 ? 0.55 + (u - 1.2) : null;
    },
  },
  knowledge: {
    el: 'c1-vid',
    at: (t) => {
      const u = t - TL.chStart[1];
      return u >= -0.05 && u < 2.95 ? 0.95 + Math.max(0, u) : null;
    },
  },
  learning: {
    el: 'c2-vid',
    at: (t) => {
      const u = t - TL.chStart[2];
      return u >= -0.05 && u < 2.95 ? 1.0 + Math.max(0, u) : null;
    },
  },
  auto: {
    el: 'c3-vid',
    at: (t) => {
      const u = t - TL.chStart[3];
      return u >= -0.05 && u < 2.8 ? 0.22 + Math.max(0, u) : null;
    },
  },
  audit: {
    el: 'c3-audit',
    at: (t) => {
      const u = t - TL.chStart[3];
      return u >= 1.45 && u < 2.8 ? 0.45 + (u - 1.5) : null;
    },
  },
  mBrain: {
    el: 'v-m-brain',
    at: (t) => (t >= 26.4 && t < 26.87 ? 4.4 + (t - 26.4) : null),
  },
  mShelf: {
    el: 'v-m-shelf',
    at: (t) => (t >= 26.85 && t < 27.32 ? 4.1 + (t - 26.85) : null),
  },
  mKnow: {
    el: 'v-m-know',
    at: (t) => (t >= 27.3 && t < 27.77 ? 2.4 + (t - 27.3) : null),
  },
  mOver: {
    el: 'v-m-over',
    at: (t) => (t >= 27.75 && t < 28.24 ? 1.0 + (t - 27.75) : null),
  },
};
const VIDEO_SRC = {
  'v-command': 'clips/command.mp4',
  'v-brain': 'clips/brain.mp4',
  'v-shelf': 'clips/shelf.mp4',
  'v-m-brain': 'clips/brain.mp4',
  'v-m-shelf': 'clips/shelf.mp4',
  'v-m-know': 'clips/knowledge.mp4',
  'v-m-over': 'clips/overview.mp4',
  'c0-results': 'clips/research-results.mp4',
  'c0-run': 'clips/research-run.mp4',
  'c1-vid': 'clips/knowledge.mp4',
  'c2-vid': 'clips/learning.mp4',
  'c3-vid': 'clips/automation-run.mp4',
  'c3-audit': 'clips/audit.mp4',
};

/* ---------------- ACT 1 · COLD OPEN ---------------- */
function ellPoint(rx, ry, rotDeg, ang) {
  const x = Math.cos(ang) * rx;
  const y = Math.sin(ang) * ry;
  const r = (rotDeg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
}
function rCold(t) {
  const cold = $('cold');
  if (t >= TL.irisB) {
    cold.style.display = 'none';
    return;
  }
  cold.style.display = 'block';
  const R = lerp(1600, 0, E.inCubic(iv(t, TL.irisA, TL.irisB)));
  cold.style.clipPath = t < TL.irisA ? 'none' : `circle(${R.toFixed(1)}px at 960px 452px)`;

  const zoom = 1 + 1.9 * E.inCubic(iv(t, 3.12, 4.08));
  $('coldCenter').style.transform = `scale(${zoom})`;
  $('coldCenter').style.opacity = 1 - iv(t, 3.78, 4.04);

  $('coldGlow').style.opacity = 0.55 + 0.35 * Math.sin(t * 2.2) * iv(t, 0.2, 1.2);

  // heart dot
  const dotK = E.outBack(iv(t, 0.1, 0.5));
  $('clDot').setAttribute('r', (1.75 * dotK).toFixed(3));
  // pulses
  for (let k = 0; k < 2; k++) {
    const el = $('coldPulse' + (k + 1));
    const cyc = (t - 0.4 - k * 0.475) / 0.95;
    if (cyc > 0 && t < 3.5) {
      const f = cyc % 1;
      el.style.opacity = ((1 - f) * 0.75 * iv(t, 0.35, 0.7) * (1 - iv(t, 3.05, 3.45))).toFixed(3);
      el.style.transform = `scale(${(1 + f * 3.6).toFixed(3)})`;
    } else el.style.opacity = 0;
  }
  // rings draw
  const ringEls = ['cr1', 'cr2', 'cr3'];
  ringEls.forEach((id, k) => {
    const L = window.__w.ringLens[k];
    const kk = E.outCubic(iv(t, 0.42 + k * 0.22, 1.75 + k * 0.22));
    $(id).style.strokeDashoffset = (L * (1 - kk)).toFixed(1);
  });
  // logo strokes
  const rk = E.outCubic(iv(t, 0.55, 1.75));
  $('clRect').style.strokeDashoffset = (window.__w.rectL * (1 - rk)).toFixed(1);
  const ek = E.outCubic(iv(t, 0.95, 2.0));
  $('clEll').style.strokeDashoffset = (window.__w.ellL * (1 - ek)).toFixed(1);
  // satellite orbits
  const sa = 1.35 + t * 0.75;
  const [sx, sy] = ellPoint(7.2, 3.2, -24, sa);
  $('clSat').setAttribute('cx', (12 + sx).toFixed(3));
  $('clSat').setAttribute('cy', (12.6 + sy).toFixed(3));
  $('clSat').setAttribute('r', (1.0 * E.outBack(iv(t, 1.5, 1.9))).toFixed(3));

  // wordmark letters
  const letters = $('coldWord').children;
  for (let i = 0; i < letters.length; i++) {
    const a = 1.02 + i * 0.07;
    const k = E.outExpo(iv(t, a, a + 0.55));
    letters[i].style.opacity = k;
    letters[i].style.transform = `translateY(${(1 - k) * 64}px)`;
  }
  // kicker
  const kk = iv(t, 1.95, 2.5);
  $('coldKick').style.opacity = kk * 0.95;
  $('coldKick').style.letterSpacing = `${lerp(0.72, 0.5, E.outCubic(kk)).toFixed(3)}em`;
  // meta items
  [...$('coldMeta').children].forEach((el, i) => {
    const a = 2.25 + i * 0.11;
    el.style.opacity = E.outCubic(iv(t, a, a + 0.4)) * (i % 2 === 1 ? 0.4 : 0.8);
  });
  // scan line
  const sk = iv(t, 2.45, 4.05);
  $('coldScan').style.opacity = Math.sin(Math.PI * sk) * 0.9;
  $('coldScan').style.transform = `translateX(${lerp(-700, 2000, E.inOutSine(sk)).toFixed(1)}px)`;
}

/* ---------------- ACT 2 · TITLE ---------------- */
function rTitle(t) {
  const el = $('title');
  if (t < 3.05 || t >= TL.whipB + 0.06) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';

  // orbit satellites (ambient)
  const a1 = 0.5 + t * 0.42;
  const [x1, y1] = ellPoint(430, 176, -24, a1);
  $('toSat1').setAttribute('cx', x1.toFixed(1));
  $('toSat1').setAttribute('cy', y1.toFixed(1));
  const [x2, y2] = ellPoint(300, 300, 0, 2.2 - t * 0.3);
  $('toSat2').setAttribute('cx', x2.toFixed(1));
  $('toSat2').setAttribute('cy', y2.toFixed(1));
  const [x3, y3] = ellPoint(356, 206, 30, 4.0 + t * 0.36);
  $('toSat3').setAttribute('cx', x3.toFixed(1));
  $('toSat3').setAttribute('cy', y3.toFixed(1));

  // kicker
  const kk = E.outExpo(iv(t, 4.14, 4.66));
  setO($('tKick'), iv(t, 4.14, 4.42));
  $('tKick').style.transform = `translateX(${(1 - kk) * -26}px)`;

  // headline lines
  const { l1, l2 } = window.__w;
  l1.forEach((w, i) => {
    const k = E.outExpo(iv(t, 4.24 + i * 0.11, 4.98 + i * 0.11));
    w.style.transform = `translateY(${(1 - k) * 116}%) rotate(${(1 - k) * 3}deg)`;
    w.style.transformOrigin = '0 100%';
  });
  l2.forEach((w, i) => {
    const k = E.outExpo(iv(t, 4.86 + i * 0.11, 5.62 + i * 0.11));
    w.style.transform = `translateY(${(1 - k) * 116}%) rotate(${(1 - k) * 3}deg)`;
    w.style.transformOrigin = '0 100%';
  });
  // underline draw
  $('tUnderP').style.strokeDashoffset = (window.__w.underL * (1 - E.outCubic(iv(t, 5.5, 6.15)))).toFixed(1);
  // sub + para
  const sk = E.outExpo(iv(t, 5.96, 6.5));
  setO($('tSub'), iv(t, 5.96, 6.28));
  $('tSub').style.transform = `translateY(${(1 - sk) * 26}px)`;
  const pk = E.outCubic(iv(t, 6.16, 6.68));
  setO($('tPara'), iv(t, 6.16, 6.5));
  $('tPara').style.transform = `translateY(${(1 - pk) * 20}px)`;
  // chips
  [...$('tChips').children].forEach((c, i) => {
    const a = 6.12 + i * 0.14;
    const k = iv(t, a, a + 0.34);
    c.style.opacity = k;
    c.style.transform = `scale(${lerp(0.72, 1, E.outBack(k)).toFixed(4)}) translateY(${(1 - E.outCubic(k)) * 14}px)`;
  });
  setO($('tSide'), iv(t, 4.5, 5.1) * 0.9);

  // whip: push + slide left
  const wk = E.inCubic(iv(t, TL.whipA, TL.whipB));
  const push = 1 + 0.035 * iv(t, 6.9, 8.56);
  $('tInner').style.transform = `translateX(${(-2040 * wk).toFixed(1)}px) scale(${push.toFixed(4)})`;
  $('tInner').style.transformOrigin = '40% 50%';
}

/* ---------------- ACT 3 · WORLD ---------------- */
function rWorld(t) {
  const el = $('world');
  const vis = t >= TL.whipA + 0.03 && t < 16.1;
  el.style.display = vis ? 'block' : 'none';
  if (!vis) return;
  const inK = E.outExpo(iv(t, TL.whipA + 0.06, TL.whipB + 0.08));
  el.style.transform = `translateX(${((1 - inK) * 1920).toFixed(1)}px)`;

  const shots = ['wCmd', 'wBrain', 'wShelf'];
  const active = t < TL.cutBrain ? 0 : t < TL.cutShelf ? 1 : 2;
  shots.forEach((id, i) => {
    $(id).style.display = i === active ? 'block' : 'none';
  });

  /* --- cmd --- */
  const c = $('v-command');
  const p0 = iv(t, 8.5, TL.cutBrain);
  const punch0 = 1 + 0.11 * (1 - E.outExpo(iv(t, 8.5, 8.95)));
  c.style.transform = `scale(${(lerp(1.06, 1.0, E.outCubic(p0)) * punch0).toFixed(4)})`;
  const t0 = 8.5;
  const tagK = E.outExpo(iv(t, t0 + 0.34, t0 + 0.78));
  setO($('wCmdTag'), iv(t, t0 + 0.34, t0 + 0.62));
  $('wCmdTag').style.transform = `translateY(${(1 - tagK) * -28}px)`;
  setO($('wCmdIdx'), iv(t, t0 + 0.36, t0 + 0.7));
  window.__w.cmdT.forEach((w, i) => {
    const k = E.outExpo(iv(t, t0 + 0.8 + i * 0.09, t0 + 1.5 + i * 0.09));
    w.style.transform = `translateY(${(1 - k) * 116}%) rotate(${(1 - k) * 2.5}deg)`;
    w.style.transformOrigin = '0 100%';
  });
  const sk0 = E.outExpo(iv(t, t0 + 1.36, t0 + 1.86));
  setO($('wCmdSub'), iv(t, t0 + 1.36, t0 + 1.66));
  $('wCmdSub').style.transform = `translateY(${(1 - sk0) * 22}px)`;
  [...$('wCmdChips').children].forEach((ch, i) => {
    const a = t0 + 1.5 + i * 0.11;
    const k = iv(t, a, a + 0.36);
    ch.style.opacity = k;
    ch.style.transform = `translateY(${(1 - E.outBack(k)) * 18}px) scale(${lerp(0.8, 1, E.outBack(k)).toFixed(3)})`;
  });

  /* --- brain --- */
  if (active === 1) {
    const b = $('v-brain');
    const p = iv(t, TL.cutBrain, TL.cutShelf);
    const punch = 1 + 0.1 * (1 - E.outExpo(iv(t, TL.cutBrain, TL.cutBrain + 0.42)));
    b.style.transform = `scale(${(lerp(1.1, 1.02, E.outCubic(p)) * punch).toFixed(4)})`;
    const ts = TL.cutBrain;
    const k1 = E.outExpo(iv(t, ts + 0.14, ts + 0.56));
    setO($('wBrainTag'), iv(t, ts + 0.14, ts + 0.4));
    $('wBrainTag').style.transform = `translateY(${(1 - k1) * -28}px)`;
    setO($('wBrainIdx'), iv(t, ts + 0.16, ts + 0.48));
    window.__w.brainT.forEach((w, i) => {
      const k = E.outExpo(iv(t, ts + 0.24 + i * 0.09, ts + 0.9 + i * 0.09));
      w.style.transform = `translateY(${(1 - k) * 116}%) rotate(${(1 - k) * 2.5}deg)`;
      w.style.transformOrigin = '0 100%';
    });
    const k2 = E.outExpo(iv(t, ts + 0.68, ts + 1.14));
    setO($('wBrainSub'), iv(t, ts + 0.68, ts + 0.94));
    $('wBrainSub').style.transform = `translateY(${(1 - k2) * 22}px)`;
    [...$('wBrainChips').children].forEach((ch, i) => {
      const a = ts + 0.76 + i * 0.08;
      const k = iv(t, a, a + 0.32);
      ch.style.opacity = k;
      ch.style.transform = `translateY(${(1 - E.outBack(k)) * 16}px) scale(${lerp(0.8, 1, E.outBack(k)).toFixed(3)})`;
    });
  }

  /* --- shelf --- */
  if (active === 2) {
    const s = $('v-shelf');
    const p = iv(t, TL.cutShelf, 15.6);
    const punch = 1 + 0.1 * (1 - E.outExpo(iv(t, TL.cutShelf, TL.cutShelf + 0.42)));
    s.style.transform = `scale(${(lerp(1.1, 1.03, E.outCubic(p)) * punch).toFixed(4)})`;
    const ts = TL.cutShelf;
    const k1 = E.outExpo(iv(t, ts + 0.12, ts + 0.52));
    setO($('wShelfTag'), iv(t, ts + 0.12, ts + 0.38));
    $('wShelfTag').style.transform = `translateY(${(1 - k1) * -28}px)`;
    setO($('wShelfIdx'), iv(t, ts + 0.14, ts + 0.46));
    window.__w.shelfT.forEach((w, i) => {
      const k = E.outExpo(iv(t, ts + 0.2 + i * 0.08, ts + 0.82 + i * 0.08));
      w.style.transform = `translateY(${(1 - k) * 116}%) rotate(${(1 - k) * 2.5}deg)`;
      w.style.transformOrigin = '0 100%';
    });
    const k2 = E.outExpo(iv(t, ts + 0.56, ts + 1.0));
    setO($('wShelfSub'), iv(t, ts + 0.56, ts + 0.8));
    $('wShelfSub').style.transform = `translateY(${(1 - k2) * 22}px)`;
    [...$('wShelfChips').children].forEach((ch, i) => {
      const a = ts + 0.64 + i * 0.08;
      const k = iv(t, a, a + 0.3);
      ch.style.opacity = k;
      ch.style.transform = `translateY(${(1 - E.outBack(k)) * 16}px) scale(${lerp(0.8, 1, E.outBack(k)).toFixed(3)})`;
    });
  }
}

/* ---------------- ACT 4 · WORK ---------------- */
function rWork(t) {
  const el = $('work');
  const vis = t >= TL.workIn && t < TL.workOut + 0.06;
  el.style.display = vis ? 'block' : 'none';
  if (!vis) return;
  const slide = E.outExpo(iv(t, TL.workIn, TL.workIn + 0.54));
  $('workInner').style.transform = `translateY(${((1 - slide) * 1086).toFixed(1)}px)`;

  let activeCh = -1;
  CH.forEach((c, i) => {
    const start = TL.chStart[i];
    const end = TL.chEnd[i];
    const dur = end - start;
    const u = t - start;
    const chEl = window.__w.chEl[i];
    const on = u >= 0 && u < dur + 0.001 && t < TL.workOut + 0.02;
    chEl.style.display = on ? 'block' : 'none';
    if (!on) return;
    activeCh = i;
    const ex = iv(u, dur - 0.26, dur);
    chEl.style.opacity = (1 - ex).toFixed(3);
    const exShift = -30 * E.inQuad(ex);
    const side = c.side;

    // text
    const kickEl = window.__w.chKick[i];
    const kk = E.outExpo(iv(u, 0.05, 0.42));
    setO(kickEl, iv(u, 0.05, 0.3));
    kickEl.style.transform = `translate(${exShift.toFixed(1)}px, ${(14 * (1 - kk)).toFixed(1)}px)`;
    window.__w.chTitle[i].forEach((w, j) => {
      const k = E.outExpo(iv(u, 0.11 + j * 0.07, 0.62 + j * 0.07));
      w.style.transform = `translateY(${(1 - k) * 116}%) rotate(${(1 - k) * 2.5}deg)`;
      w.style.transformOrigin = '0 100%';
    });
    const bodyEl = window.__w.chBody[i];
    const bk = E.outCubic(iv(u, 0.34, 0.66));
    setO(bodyEl, iv(u, 0.34, 0.62));
    bodyEl.style.transform = `translate(${exShift.toFixed(1)}px, ${(18 * (1 - bk)).toFixed(1)}px)`;
    setO(window.__w.chText[i], 1);
    window.__w.chChips[i].forEach((ch, j) => {
      const a = 0.44 + j * 0.08;
      const k = iv(u, a, a + 0.26);
      ch.style.opacity = k;
      ch.style.transform = `scale(${lerp(0.75, 1, E.outBack(k)).toFixed(4)}) translateY(${(1 - E.outCubic(k)) * 10}px)`;
    });

    // ghost number
    const gEl = window.__w.chGhost[i];
    const gk = E.outExpo(iv(u, 0.04, 0.72));
    const ent = side === 'right' ? 130 : -130;
    gEl.style.opacity = 0.95 * iv(u, 0.04, 0.35);
    gEl.style.transform = `translate(${(ent * (1 - gk) + lerp(0, side === 'right' ? -26 : 26, clamp(u / dur))).toFixed(1)}px, ${(lerp(10, -8, clamp(u / dur))).toFixed(1)}px)`;

    // window card
    const win = window.__w.chWin[i];
    const base = winPos(side);
    const baseRot = side === 'right' ? -1.6 : 1.5;
    const entX = side === 'right' ? 170 : -170;
    const entRot = side === 'right' ? -6 : 6;
    const wk = E.outExpo(iv(u, 0.02, 0.64));
    const drift = lerp(0, side === 'right' ? -16 : 16, clamp(u / dur));
    const wx = base.x + entX * (1 - wk) + drift + exShift;
    const wy = base.y + 18 * (1 - wk);
    const wr = lerp(entRot, baseRot, wk);
    const ws = lerp(0.94, 1, wk);
    tf(win, { x: wx, y: wy, s: ws, r: wr, o: 1 });

    // video push inside the window
    const vp = clamp(u / dur);
    if (i === 0) {
      const vA = $('c0-results');
      const vB = $('c0-run');
      const sw = iv(u, 1.22, 1.5);
      vA.style.transform = `scale(${lerp(1.06, 1.13, vp).toFixed(4)}) translateX(${(-42 * E.outCubic(sw)).toFixed(1)}px)`;
      vA.style.opacity = (1 - sw).toFixed(3);
      vB.style.opacity = sw.toFixed(3);
      vB.style.transform = `scale(${lerp(1.12, 1.07, iv(u, 1.22, dur)).toFixed(4)}) translateX(${(42 * (1 - E.outExpo(sw))).toFixed(1)}px)`;
    } else if (i === 1) {
      $('c1-vid').style.transform = `scale(${lerp(1.07, 1.14, vp).toFixed(4)}) translateY(${lerp(0, -8, vp).toFixed(1)}px)`;
    } else if (i === 2) {
      $('c2-vid').style.transform = `scale(${lerp(1.06, 1.13, vp).toFixed(4)})`;
    } else {
      $('c3-vid').style.transform = `scale(${lerp(1.06, 1.12, vp).toFixed(4)})`;
      const pip = $('c3-pip');
      const pk = E.outExpo(iv(u, 1.18, 1.76));
      pip.style.opacity = iv(u, 1.18, 1.42);
      pip.style.transform = `translate(${(-18 * (1 - pk) + drift * 0.4).toFixed(1)}px, ${(74 * (1 - pk)).toFixed(1)}px) rotate(${lerp(7, 2.6, pk).toFixed(2)}deg) scale(${lerp(0.86, 1, pk).toFixed(4)})`;
      $('c3-audit').style.transform = `scale(${lerp(1.05, 1.15, clamp(iv(u, 1.5, dur))).toFixed(4)})`;
    }
  });

  // rail
  window.__w.rail.forEach((el, i) => {
    el.classList.toggle('on', i === activeCh);
    const pr = activeCh === i ? clamp((t - TL.chStart[i]) / (TL.chEnd[i] - TL.chStart[i])) : 0;
    window.__w.railEm[i].style.transform = `scaleX(${pr.toFixed(4)})`;
  });
  setO($('rail'), iv(t, 16.05, 16.45));
}

/* ---------------- ACT 5 · MONTAGE ---------------- */
function rMontage(t) {
  const el = $('montage');
  const vis = t >= 26.39 && t < 28.22;
  el.style.display = vis ? 'block' : 'none';
  if (!vis) return;
  const cuts = TL.mCut;
  let idx = 0;
  for (let i = 0; i < cuts.length; i++) if (t >= cuts[i]) idx = i;
  for (let i = 0; i < 4; i++) $(`m${i}`).style.display = i === idx ? 'block' : 'none';
  const cut = cuts[idx];
  const nextCut = idx < 3 ? cuts[idx + 1] : TL.montEnd;
  const u = iv(t, cut, nextCut);
  const punch = 1 + 0.1 * (1 - E.outExpo(iv(t, cut, cut + 0.24)));
  const vids = ['v-m-brain', 'v-m-shelf', 'v-m-know', 'v-m-over'];
  const v = $(vids[idx]);
  let sc = 1;
  let tx = 0;
  if (idx === 0) sc = lerp(1.12, 1.24, u);
  else if (idx === 1) sc = lerp(1.3, 1.14, u);
  else if (idx === 2) {
    sc = lerp(1.2, 1.36, u);
    tx = lerp(-30, -66, u);
  } else sc = lerp(1.1, 1.2, u);
  v.style.transform = `scale(${(sc * punch).toFixed(4)}) translateX(${tx.toFixed(1)}px)`;
  const tag = $(`m${idx}`).querySelector('.mtag');
  const k = E.outExpo(iv(t, cut + 0.04, cut + 0.26));
  tag.style.opacity = iv(t, cut + 0.04, cut + 0.16);
  tag.style.transform = `translateY(${(1 - k) * 20}px)`;
}

/* ---------------- ACT 6 · FINALE ---------------- */
function rFinale(t) {
  const el = $('finale');
  if (t < 28.12) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'block';
  const fade = 1 - E.inOutCubic(iv(t, 31.3, 31.98));
  el.style.opacity = fade.toFixed(3);

  // rings + satellites
  const a1 = 0.4 + t * 0.28;
  const [x1, y1] = ellPoint(760, 330, 8, a1);
  $('frSat1').setAttribute('cx', x1.toFixed(1));
  $('frSat1').setAttribute('cy', y1.toFixed(1));
  const [x2, y2] = ellPoint(640, 250, -12, 2.6 - t * 0.3);
  $('frSat2').setAttribute('cx', x2.toFixed(1));
  $('frSat2').setAttribute('cy', y2.toFixed(1));
  $('finRings').style.opacity = iv(t, 28.24, 28.95) * 0.95;
  $('finRings').style.transform = `rotate(${((t - 28.2) * 1.6).toFixed(2)}deg)`;

  // floating dots
  window.__w.finDots.forEach((d, i) => {
    const k = iv(t, 28.3 + i * 0.035, 28.85 + i * 0.035);
    const x = d.bx + Math.sin(t * d.sp + d.ph) * d.amp;
    const y = d.by + Math.cos(t * d.sp * 0.8 + d.ph) * d.amp * 0.8;
    d.el.style.opacity = (k * 0.85).toFixed(3);
    d.el.style.transform = `translate(${(x - d.bx).toFixed(1)}px, ${(y - d.by).toFixed(1)}px) scale(${lerp(0.3, 1, E.outBack(k)).toFixed(3)})`;
  });

  // logo + wordmark
  const lk = iv(t, 28.2, 28.66);
  const lscale = lerp(0.2, 1, E.outBack(lk));
  const lrot = lerp(-16, 0, E.outExpo(lk));
  $('finLogo').style.opacity = iv(t, 28.2, 28.38);
  $('finLogo').style.transform = `scale(${lscale.toFixed(4)}) rotate(${lrot.toFixed(2)}deg)`;
  window.__w.finWord.forEach((ch, i) => {
    const a = 28.3 + i * 0.045;
    const k = E.outExpo(iv(t, a, a + 0.6));
    ch.style.transform = `translateY(${(1 - k) * 112}%)`;
    ch.style.opacity = k;
  });

  // tagline
  const tk = E.outExpo(iv(t, 28.74, 29.34));
  setO($('finTag'), iv(t, 28.74, 29.08));
  $('finTag').style.transform = `translateY(${(1 - tk) * 44}px) scale(${lerp(0.97, 1, tk).toFixed(4)})`;

  // sub
  const sk = E.outCubic(iv(t, 29.2, 29.6));
  setO($('finSub'), iv(t, 29.2, 29.5));
  $('finSub').style.transform = `translateY(${(1 - sk) * 18}px)`;

  // pills
  window.__w.finPills.forEach((p, i) => {
    const a = 29.32 + i * 0.1;
    const k = iv(t, a, a + 0.34);
    p.style.opacity = k;
    p.style.transform = `scale(${lerp(0.72, 1, E.outBack(k)).toFixed(4)}) translateY(${(1 - E.outCubic(k)) * 12}px)`;
  });

  // cta
  const ck = iv(t, 29.52, 29.92);
  const breathe = 1 + 0.014 * Math.sin((t - 29.9) * 2.4) * (t > 29.9 ? 1 : 0);
  $('finCta').style.opacity = iv(t, 29.52, 29.76);
  $('finCta').style.transform = `translate(-50%, ${(28 * (1 - E.outExpo(ck))).toFixed(1)}px) scale(${(lerp(0.68, 1, E.outBack(ck)) * breathe).toFixed(4)})`;

  // rule + footers
  $('finRule').style.transform = `scaleX(${E.outCubic(iv(t, 29.3, 29.86)).toFixed(4)})`;
  setO($('finFootL'), iv(t, 29.55, 29.9) * 0.95);
  setO($('finFootR'), iv(t, 29.62, 29.97) * 0.95);
}

/* ---------------- global overlays ---------------- */
const VIG = [
  [0, 0.45],
  [3.4, 0.45],
  [4.2, 0.16],
  [8.0, 0.16],
  [8.6, 0.5],
  [15.4, 0.5],
  [16.0, 0.14],
  [26.35, 0.14],
  [26.4, 0.5],
  [28.15, 0.5],
  [28.25, 0.12],
  [32, 0.12],
];
function rOverlays(t) {
  // flash
  let f = 0;
  for (const e of FLASHES) {
    if (t >= e.t) f = Math.max(f, e.a * Math.exp(-(t - e.t) / e.d));
  }
  setO($('flash'), f.toFixed(3));
  // whip speed lines
  const wk = iv(t, TL.whipA - 0.06, TL.whipB);
  setO($('whip'), (Math.sin(Math.PI * wk) * 0.9).toFixed(3));
  // vignette
  let v = VIG[0][1];
  for (let i = 0; i < VIG.length - 1; i++) {
    if (t >= VIG[i][0] && t <= VIG[i + 1][0]) {
      v = lerp(VIG[i][1], VIG[i + 1][1], iv(t, VIG[i][0], VIG[i + 1][0]));
    }
  }
  setO($('vig'), v.toFixed(3));
}

/* ---------------- render + video sync ---------------- */
let lastT = -1;
function render(t) {
  rCold(t);
  rTitle(t);
  rWorld(t);
  rWork(t);
  rMontage(t);
  rFinale(t);
  rOverlays(t);
  lastT = t;
}

const videoEls = {};
function initVideos() {
  const waits = [];
  for (const id in VIDEO_SRC) {
    const v = $(id);
    if (!v) continue;
    v.muted = true;
    v.src = VIDEO_SRC[id];
    videoEls[id] = v;
    waits.push(
      new Promise((res) => {
        if (v.readyState >= 1) return res();
        const done = () => res();
        v.addEventListener('loadedmetadata', done, { once: true });
        v.addEventListener('error', done, { once: true });
        setTimeout(done, 8000);
      })
    );
  }
  return Promise.all(waits);
}

async function syncVideos(t) {
  const jobs = [];
  for (const key in CLIPS) {
    const c = CLIPS[key];
    const v = $(c.el);
    if (!v || !v.duration || !isFinite(v.duration)) continue;
    const ct = c.at(t);
    if (ct == null) continue;
    const target = Math.max(0, Math.min(v.duration - 0.05, ct));
    if (Math.abs(v.currentTime - target) > 0.0008) {
      jobs.push(
        new Promise((res) => {
          let done = false;
          const fin = () => {
            if (done) return;
            done = true;
            clearTimeout(to);
            v.removeEventListener('seeked', fin);
            res();
          };
          const to = setTimeout(fin, 3000);
          v.addEventListener('seeked', fin);
          try {
            v.currentTime = target;
          } catch {
            fin();
          }
        })
      );
    }
  }
  await Promise.all(jobs);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

const ready = (async () => {
  buildDom();
  render(0);
  await initVideos();
  await syncVideos(0);
  render(0);
  window.__film = {
    fps: FPS,
    duration: DUR,
    frames: Math.round(FPS * DUR),
    seek: async (t) => {
      const tt = clamp(t, 0, DUR);
      render(tt);
      await syncVideos(tt);
      return tt;
    },
    renderOnly: (t) => render(clamp(t, 0, DUR)),
  };
  const params = new URLSearchParams(location.search);
  window.__filmReady = true;
  if (!params.has('capture')) {
    // live preview: fit stage to window and loop
    const fit = () => {
      const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      const st = $('stage');
      st.style.transform = `scale(${s})`;
      st.style.left = `${(window.innerWidth - 1920 * s) / 2}px`;
      st.style.top = `${(window.innerHeight - 1080 * s) / 2}px`;
      st.style.position = 'absolute';
    };
    fit();
    window.addEventListener('resize', fit);
    const t0 = performance.now();
    let busy = false;
    const loop = async () => {
      if (!busy) {
        busy = true;
        const t = ((performance.now() - t0) / 1000) % DUR;
        await window.__film.seek(t);
        busy = false;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } else {
    // capture: scale the 1920x1080 stage to fill the render viewport (e.g. 2560x1440 = 2K)
    const W = window.innerWidth;
    const H = window.innerHeight;
    const z = Math.min(W / 1920, H / 1080);
    $('stage').style.cssText = `width:1920px;height:1080px;position:relative;overflow:hidden;transform:none;left:0;top:0;zoom:${z}`;
    const vp = $('viewport');
    vp.style.position = 'static';
    vp.style.display = 'block';
    vp.style.width = `${W}px`;
    vp.style.height = `${H}px`;
    document.documentElement.style.width = `${W}px`;
    document.documentElement.style.height = `${H}px`;
    document.body.style.width = `${W}px`;
    document.body.style.height = `${H}px`;
  }
})();
