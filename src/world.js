import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ------------------------------------------------------------------ */
/* palette                                                             */
/* ------------------------------------------------------------------ */

export const C = {
  bg: 0xf4f2ec,
  floor: 0xfaf8f3,
  platform: 0xffffff,
  neon: 0xe0613e,
  neonDeep: 0xc74e2f,
  neonSoft: 0x17150f,
  magenta: 0xe2568b,
  green: 0x1fa055,
  red: 0xd1432f,
  blue: 0x3b6bff,
  white: 0xffffff,
  robotBody: 0xe0613e,
  visor: 0x17150f,
  eye: 0x17150f,
};

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

export function canvasTex(w, h, draw, superSample = 2) {
  const cv = document.createElement('canvas');
  cv.width = w * superSample;
  cv.height = h * superSample;
  const ctx = cv.getContext('2d');
  ctx.scale(superSample, superSample);
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowTexture(inner = 'rgba(224,97,62,1)') {
  const m = /rgba?\(([^)]+)\)/.exec(inner);
  const parts = m ? m[1].split(',').map((v) => parseFloat(v)) : [224, 97, 62, 1];
  const rgb = parts.slice(0, 3).map((v) => Math.round(v)).join(',');
  const a = Number.isFinite(parts[3]) ? parts[3] : 1;
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, `rgba(${rgb},${(a * 0.45).toFixed(3)})`);
    g.addColorStop(0.7, `rgba(${rgb},${(a * 0.12).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function glowSprite(color = C.neon, size = 2, opacity = 0.6) {
  const tex = glowTexture(`rgba(${hexToRgb(color)},1)`);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.NormalBlending,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(size, size, 1);
  return sprite;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
}

function neonLine(points, color = C.neon, opacity = 0.5, dashed = false) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = dashed
    ? new THREE.LineDashedMaterial({
        color,
        transparent: true,
        opacity,
        dashSize: 0.34,
        gapSize: 0.28,
        depthWrite: false,
      })
    : new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      });
  const line = new THREE.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

function roundedRectShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function slab(w, d, r, h, mat) {
  const shape = roundedRectShape(w, d, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

function shapeOutline(w, d, r, y, color, opacity) {
  const pts = roundedRectShape(w, d, r).getPoints(64);
  const v = pts.map((p) => new THREE.Vector3(p.x, y, -p.y));
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(v),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
}

/* ------------------------------------------------------------------ */
/* laptop prop (station bots type on a real laptop at their desk)      */
/* ------------------------------------------------------------------ */

let _laptopScreenTex = null;
let _laptopKeyTex = null;

function laptopScreenTex() {
  if (_laptopScreenTex) return _laptopScreenTex;
  _laptopScreenTex = canvasTex(320, 200, (ctx, w, h) => {
    ctx.fillStyle = '#17150f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#221f19';
    ctx.fillRect(0, 0, w, 18);
    ['#e0613e', '#f2b23a', '#8fbf9f'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(12 + i * 11, 9, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,253,249,0.45)';
    ctx.fillRect(72, 6, 72, 6);
    const rnd = mulberry(97);
    const colors = ['#e0613e', '#f2b23a', '#8fbf9f', '#e8e2d4', '#b9b2a2'];
    let y = 32;
    while (y < h - 16) {
      const indent = Math.floor(rnd() * 3) * 14;
      const segs = 1 + Math.floor(rnd() * 2);
      let x = 12 + indent;
      for (let s = 0; s < segs && x < w - 40; s++) {
        const len = 26 + Math.floor(rnd() * 60);
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.globalAlpha = 0.92 - s * 0.25;
        ctx.fillRect(x, y, Math.min(len, w - 12 - x), 5);
        x += len + 8;
      }
      y += 11;
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#e0613e';
    ctx.fillRect(12, y - 11, 7, 7);
    ctx.fillStyle = 'rgba(255,253,249,0.14)';
    ctx.fillRect(0, h - 7, w, 7);
    ctx.fillStyle = 'rgba(224,97,62,0.9)';
    ctx.fillRect(0, h - 7, w * 0.62, 7);
  });
  return _laptopScreenTex;
}

function laptopKeyTex() {
  if (_laptopKeyTex) return _laptopKeyTex;
  _laptopKeyTex = canvasTex(256, 132, (ctx, w, h) => {
    ctx.fillStyle = '#1f1c17';
    ctx.fillRect(0, 0, w, h);
    const cols = 11;
    const rows = 4;
    const gap = 4;
    const kw = (w - 16 - gap * (cols - 1)) / cols;
    const kh = 20;
    const ky = (r) => 9 + r * (kh + 7);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1 && c > 2 && c < 8) continue;
        ctx.fillStyle = '#34302a';
        roundedRectPath(ctx, 8 + c * (kw + gap), ky(r), kw, kh, 3.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,253,249,0.10)';
        ctx.fillRect(8 + c * (kw + gap) + 2, ky(r) + 2, kw - 4, 3);
      }
    }
    const spW = (kw + gap) * 5 - gap;
    ctx.fillStyle = '#34302a';
    roundedRectPath(ctx, 8 + 3 * (kw + gap), ky(3), spW, kh, 3.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,253,249,0.10)';
    ctx.fillRect(8 + 3 * (kw + gap) + 2, ky(3) + 2, spW - 4, 3);
  });
  return _laptopKeyTex;
}

function makeLaptop() {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0x2b2721, roughness: 0.42, metalness: 0.34 });
  // base slab
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.03, 0.38, 3, 0.014), shell);
  base.position.y = 0.015;
  g.add(base);
  // keyboard deck (front edge toward the robot = -z)
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.24), new THREE.MeshBasicMaterial({ map: laptopKeyTex() }));
  keys.rotation.x = -Math.PI / 2;
  keys.position.set(0, 0.032, -0.045);
  g.add(keys);
  // hinge + lid tilted toward the robot
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.028, 0.19);
  hinge.rotation.x = -0.3;
  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.32, 0.022, 3, 0.012), shell);
  lid.position.y = 0.16;
  hinge.add(lid);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.26), new THREE.MeshBasicMaterial({ map: laptopScreenTex() }));
  screen.rotation.y = Math.PI;
  screen.position.set(0, 0.16, -0.0125);
  hinge.add(screen);
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20), new THREE.MeshBasicMaterial({ color: 0xf2b23a }));
  emblem.position.set(0, 0.175, 0.0125);
  hinge.add(emblem);
  g.add(hinge);
  // soft screen light spilling onto the robot
  const spill = glowSprite(0xffd9a8, 0.95, 0.22);
  spill.position.set(0, 0.16, -0.15);
  g.add(spill);
  return g;
}

/* ------------------------------------------------------------------ */
/* robot                                                               */
/* ------------------------------------------------------------------ */

function makeRobot({ scale = 1, chief = false, tipColor = 0x17150f, happy = false, laptop = false, laptopY = 0.612 } = {}) {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: C.robotBody,
    roughness: 0.46,
    metalness: 0.08,
    emissive: 0xb44625,
    emissiveIntensity: 0.22,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf9,
    roughness: 0.5,
    metalness: 0.02,
  });
  const earMat = new THREE.MeshStandardMaterial({
    color: 0x24211b,
    roughness: 0.5,
    metalness: 0.1,
    emissive: 0x17150f,
    emissiveIntensity: 0.15,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x17150f });
  const handMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2e8,
    roughness: 0.5,
    metalness: 0.02,
  });

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.02, 8, 48),
    new THREE.MeshBasicMaterial({
      color: C.neonSoft,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  root.add(ring);

  const body = new THREE.Group();
  body.position.y = 0.02;
  root.add(body);

  // feet
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), earMat);
    foot.position.set(s * 0.13, 0.055, 0.03);
    body.add(foot);
  }

  // torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.34, 6, 16), bodyMat);
  torso.position.y = 0.5;
  body.add(torso);

  // bright chest dot
  const chest = new THREE.Mesh(
    new THREE.CircleGeometry(0.075, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  chest.position.set(0, 0.53, 0.302);
  body.add(chest);

  // ball hands
  const hands = [];
  for (const s of [-1, 1]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), handMat);
    const base = laptop ? new THREE.Vector3(s * 0.3, laptopY + 0.138, 0.69) : new THREE.Vector3(s * 0.42, 0.5, 0.03);
    hand.position.copy(base);
    hand.userData.base = base;
    body.add(hand);
    hands.push(hand);
  }

  // laptop on the desk in front of the bot
  let laptopGroup = null;
  if (laptop) {
    laptopGroup = makeLaptop();
    laptopGroup.position.set(0, laptopY, 0.74);
    root.add(laptopGroup);
  }

  // head
  const head = new THREE.Group();
  head.position.y = 1.04;
  body.add(head);

  const skull = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.72, 0.62, 6, 0.28), headMat);
  head.add(skull);

  if (happy) {
    // closed smiling eyes ^ ^
    for (const s of [-1, 1]) {
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 16, Math.PI), eyeMat);
      lid.position.set(s * 0.17, -0.01, 0.315);
      head.add(lid);
    }
  } else {
    // big dark oval eyes
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 12), eyeMat);
      eye.position.set(s * 0.165, 0.02, 0.285);
      eye.scale.set(1, 1.32, 0.55);
      head.add(eye);
    }
  }

  // antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), earMat);
  antenna.position.y = 0.44;
  head.add(antenna);
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    new THREE.MeshBasicMaterial({ color: tipColor })
  );
  tip.position.y = 0.56;
  head.add(tip);

  // purple ear blocks
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.32, 0.36, 3, 0.05), earMat);
    ear.position.set(s * 0.48, -0.02, 0);
    head.add(ear);
  }

  // halo
  const halo = glowSprite(C.neon, 1.5, 0.32);
  halo.position.y = 1.15;
  body.add(halo);

  if (chief) {
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.02, 8, 40),
      new THREE.MeshBasicMaterial({
        color: 0xd99a12,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.42;
    head.add(crown);
    halo.material.opacity = 0.45;
  }

  root.scale.setScalar(scale);

  const labelAnchor = new THREE.Object3D();
  labelAnchor.position.set(0, chief ? 1.95 : 1.72, 0);
  root.add(labelAnchor);

  return {
    root,
    labelAnchor,
    parts: { body, head, ring, halo, torso, hands, laptop: laptopGroup, chest, tip, tipColor },
    phase: Math.random() * Math.PI * 2,
    working: 0,
  };
}

/* ------------------------------------------------------------------ */
/* holo panels                                                         */
/* ------------------------------------------------------------------ */

function panelTexture(kind) {
  return canvasTex(300, 380, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rnd = mulberry(kind.length * 53 + 17);
    const stroke = 'rgba(23,21,15,0.88)';
    const dim = 'rgba(23,21,15,0.22)';
    const accent = '#e0613e';

    // paper slab
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(255,255,255,0.97)');
    bg.addColorStop(1, 'rgba(252,250,246,0.95)');
    ctx.fillStyle = bg;
    roundedRectPath(ctx, 8, 8, w - 16, h - 16, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(23,21,15,0.8)';
    ctx.lineWidth = 2.5;
    roundedRectPath(ctx, 8, 8, w - 16, h - 16, 16);
    ctx.stroke();

    // window dots + header bar
    const dotCols = ['#e0613e', '#d99a12', '#1fa055'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = dotCols[i];
      ctx.beginPath();
      ctx.arc(30 + i * 13, 30, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(23,21,15,0.08)';
    roundedRectPath(ctx, 22, 46, w - 44, 12, 6);
    ctx.fill();

    const px = 26;
    const py = 78;
    const iw = w - 52;
    const ih = h - 104;

    if (kind === 'chart') {
      ctx.strokeStyle = dim;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(px, py + (ih / 4) * i);
        ctx.lineTo(px + iw, py + (ih / 4) * i);
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let lastY = py + ih * 0.5;
      for (let i = 0; i <= 18; i++) {
        const x = px + (iw / 18) * i;
        const y = py + ih * (0.28 + 0.42 * Math.abs(Math.sin(i * 0.5 + rnd() * 0.9)));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.quadraticCurveTo(x - iw / 36, lastY, x, y);
        lastY = y;
      }
      ctx.stroke();
      ctx.fillStyle = '#17150f';
      for (const [fx, fy] of [[0.3, 0.42], [0.62, 0.3], [0.9, 0.52]]) {
        ctx.beginPath();
        ctx.arc(px + iw * fx, py + ih * fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // baseline bars
      ctx.fillStyle = 'rgba(23,21,15,0.16)';
      for (let i = 0; i < 6; i++) {
        const bh = 10 + rnd() * 26;
        roundedRectPath(ctx, px + i * ((iw - 10) / 6) + 4, py + ih - bh, (iw - 10) / 6 - 14, bh, 4);
        ctx.fill();
      }
    } else if (kind === 'table') {
      const rows = 7;
      for (let i = 0; i < rows; i++) {
        const y = py + (ih / rows) * i + 6;
        ctx.fillStyle = `rgba(23,21,15,${0.05 + rnd() * 0.05})`;
        roundedRectPath(ctx, px, y, iw, ih / rows - 12, 6);
        ctx.fill();
        ctx.fillStyle = stroke;
        ctx.globalAlpha = 0.55 + rnd() * 0.4;
        roundedRectPath(ctx, px + 10, y + (ih / rows - 12) / 2 - 4, iw * (0.3 + rnd() * 0.45), 8, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (kind === 'list') {
      const rows = 5;
      for (let i = 0; i < rows; i++) {
        const cy = py + 24 + ((ih - 24) / rows) * i;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(px + 14, cy, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = stroke;
        ctx.globalAlpha = 0.5 + rnd() * 0.45;
        roundedRectPath(ctx, px + 38, cy - 7, iw - 46, 8, 4);
        ctx.fill();
        ctx.globalAlpha = 0.25;
        roundedRectPath(ctx, px + 38, cy + 5, (iw - 46) * (0.3 + rnd() * 0.4), 5, 3);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (kind === 'cards') {
      const cols = 4;
      const rows = 5;
      const cw = (iw - (cols - 1) * 8) / cols;
      const ch = (ih - (rows - 1) * 8) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const on = rnd() > 0.78;
          ctx.fillStyle = on ? '#e0613e' : 'rgba(23,21,15,0.14)';
          roundedRectPath(ctx, px + c * (cw + 8), py + r * (ch + 8), cw, ch, 5);
          ctx.fill();
        }
      }
    } else if (kind === 'network') {
      const nodes = [];
      for (let i = 0; i < 8; i++) {
        nodes.push([px + 12 + rnd() * (iw - 24), py + 12 + rnd() * (ih - 24)]);
      }
      ctx.strokeStyle = dim;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          if (Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]) < iw * 0.55) {
            ctx.beginPath();
            ctx.moveTo(nodes[i][0], nodes[i][1]);
            ctx.lineTo(nodes[j][0], nodes[j][1]);
            ctx.stroke();
          }
        }
      }
      for (const [nx, ny] of nodes) {
        ctx.fillStyle = stroke;
        ctx.beginPath();
        ctx.arc(nx, ny, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(nx, ny, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'chat') {
      const bubbles = [
        [px, py + 6, iw * 0.62, 46, false],
        [px + iw * 0.3, py + 68, iw * 0.7, 46, true],
        [px, py + 130, iw * 0.52, 46, false],
        [px + iw * 0.22, py + 192, iw * 0.78, 40, true],
      ];
      for (const [bx, by, bw, bh, right] of bubbles) {
        ctx.fillStyle = right ? 'rgba(224,97,62,0.14)' : 'rgba(23,21,15,0.05)';
        roundedRectPath(ctx, bx, by, bw, bh, 12);
        ctx.fill();
        ctx.strokeStyle = right ? 'rgba(224,97,62,0.65)' : 'rgba(23,21,15,0.35)';
        ctx.lineWidth = 2;
        roundedRectPath(ctx, bx, by, bw, bh, 12);
        ctx.stroke();
        ctx.fillStyle = right ? 'rgba(23,21,15,0.55)' : 'rgba(23,21,15,0.4)';
        roundedRectPath(ctx, bx + 14, by + bh / 2 - 4, bw * (0.4 + rnd() * 0.3), 8, 4);
        ctx.fill();
      }
      // paper plane
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(px + iw * 0.16, py + ih - 26);
      ctx.lineTo(px + iw * 0.9, py + ih - 76);
      ctx.lineTo(px + iw * 0.6, py + ih - 10);
      ctx.lineTo(px + iw * 0.48, py + ih - 44);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'bolt') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.56, py + 4);
      ctx.lineTo(w * 0.36, py + ih * 0.46);
      ctx.lineTo(w * 0.56, py + ih * 0.46);
      ctx.lineTo(w * 0.42, py + ih - 4);
      ctx.stroke();
      ctx.strokeStyle = dim;
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const x = px + (iw / 24) * i;
          const y = py + ih * 0.62 + Math.sin(i * 0.6 + k * 1.7) * ih * 0.12 + k * 22;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    } else {
      // stacked text bars
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = `rgba(23,21,15,${0.16 + rnd() * 0.5})`;
        roundedRectPath(ctx, px, py + 8 + i * 26, 30 + rnd() * (iw - 30), 9, 4);
        ctx.fill();
      }
    }
  });
}

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* floor text                                                          */
/* ------------------------------------------------------------------ */

function floorText(text, width) {
  const tex = canvasTex(1024, 150, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = '800 88px "Inter", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const chars = String(text).toUpperCase().split('');
    const gap = 26;
    let total = 0;
    for (const ch of chars) total += ctx.measureText(ch).width + gap;
    total -= gap;
    const k = Math.min(1, (w - 60) / Math.max(1, total));
    ctx.save();
    ctx.translate((w - total * k) / 2, h / 2 + 6);
    ctx.scale(k, k);
    let x = 0;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(23,21,15,0.82)';
    ctx.fillStyle = 'rgba(224,97,62,0.14)';
    for (const ch of chars) {
      const cw = ctx.measureText(ch).width;
      ctx.strokeText(ch, x, 0);
      ctx.fillText(ch, x, 0);
      x += cw + gap;
    }
    ctx.restore();
  });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * (150 / 1024)), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/* ------------------------------------------------------------------ */
/* media wall cards                                                    */
/* ------------------------------------------------------------------ */

const CARD_SPECS = [
  { t: 'LEARN.\nDISCOVER.\nCONNECT.\nEXECUTE.', pal: ['#1f1b16', '#151310'], dark: true, accent: '#f08a63', size: 34, kicker: 'Probatio', foot: 'ONE INTELLIGENCE' },
  { t: 'EVIDENCE\nOVER\nHYPE.', pal: ['#e9f6ef', '#d7eee2'], accent: '#1f7a50', size: 34, kicker: 'RESEARCH LAB', foot: 'TRACEABLE SOURCES' },
  { t: 'REAL\nSOURCES.\nREAL\nPROGRESS.', pal: ['#fff1ec', '#ffe2d9'], accent: '#c74e2f', size: 32, kicker: 'KNOWLEDGE VAULT', foot: 'NO MOCK DATA' },
  { t: 'ROADMAPS\nFROM REAL\nCOURSES', pal: ['#edf4fa', '#dbeaf5'], accent: '#2f6f9e', size: 32, kicker: 'LEARNING HUB', foot: 'CURATED CATALOG' },
  { t: 'OPENALEX\nLIVE INDEX', pal: ['#fbf4e3', '#f5e8cc'], accent: '#8a6212', size: 32, kicker: 'RESEARCH AGENT', foot: 'LIVE API' },
  { t: 'CROSSREF\nDOI CHECK', pal: ['#edf4fa', '#dbeaf5'], accent: '#2f6f9e', size: 32, kicker: 'MONITORING AGENT', foot: 'VERIFIED METADATA' },
  { t: 'EXTRACTIVE\nSUMMARIES\nONLY', pal: ['#f0edff', '#e2dcff'], accent: '#6a4ae0', size: 32, kicker: 'RESEARCH AGENT', foot: 'VERBATIM SENTENCES' },
  { t: 'QUIZZES\nFROM YOUR\nLIBRARY', pal: ['#fdeef3', '#f9dde7'], accent: '#c03d6f', size: 32, kicker: 'ASSESSMENT AGENT', foot: 'REAL CONTENT' },
  { t: 'DAILY\nWATCH ON\nNEW PAPERS', pal: ['#fbf4e3', '#f5e8cc'], accent: '#8a6212', size: 32, kicker: 'AUTOMATION STUDIO', foot: 'SCHEDULED CHECKS' },
  { t: 'HUMAN\nAPPROVAL\nBEFORE\nEXPORT', pal: ['#fff1ec', '#ffe2d9'], accent: '#c74e2f', size: 32, kicker: 'GOVERNANCE', foot: 'APPROVAL GATE' },
  { t: 'CONCEPT\nGRAPH FROM\nREAL TOPICS', pal: ['#f0edff', '#e2dcff'], accent: '#6a4ae0', size: 32, kicker: 'KNOWLEDGE VAULT', foot: 'CO-OCCURRENCE' },
  { t: 'AUDIT\nEVERY\nACTION', pal: ['#e9f6ef', '#d7eee2'], accent: '#1f7a50', size: 34, kicker: 'ACTIVITY & AUDIT', foot: 'TRACEABLE LOG' },
  { t: 'KILL\nSWITCH\nALWAYS\nREADY', pal: ['#fff1ec', '#ffdcd2'], accent: '#b93a26', size: 34, kicker: 'GOVERNANCE', foot: 'STOP ALL TASKS' },
  { t: 'ONE BRAIN.\nSIX AGENTS.\nONE WORLD.', pal: ['#1f1b16', '#151310'], dark: true, accent: '#f08a63', size: 28, kicker: 'Probatio', foot: 'COMMAND CORE' },
];

const PAPER_TINTS = [
  { pal: ['#fff1ec', '#ffe2d9'], accent: '#c74e2f' },
  { pal: ['#edf4fa', '#dbeaf5'], accent: '#2f6f9e' },
  { pal: ['#e9f6ef', '#d7eee2'], accent: '#1f7a50' },
  { pal: ['#fbf4e3', '#f5e8cc'], accent: '#8a6212' },
  { pal: ['#f0edff', '#e2dcff'], accent: '#6a4ae0' },
  { pal: ['#fdeef3', '#f9dde7'], accent: '#c03d6f' },
];

const STATUS_FOOT = {
  verified: 'DOI VERIFIED',
  flagged: 'FLAGGED',
  retracted: 'RETRACTED',
  unverified: 'UNVERIFIED',
};

function wrapTitle(title, maxChars = 15, maxLines = 3) {
  const words = String(title || 'Untitled')
    .toUpperCase()
    .replace(/[^A-Z0-9\s\-:.,]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w.length > maxChars ? w.slice(0, maxChars) : w;
      if (lines.length === maxLines) break;
    } else {
      cur = next;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 1) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, maxChars - 1) + '…';
  }
  return lines.join('\n') || 'UNTITLED';
}

function paperCardSpec(p, i) {
  const title = wrapTitle(p.title, 15, 3);
  const lineCount = title.split('\n').length;
  const tint = PAPER_TINTS[i % PAPER_TINTS.length];
  return {
    t: title,
    pal: tint.pal,
    accent: tint.accent,
    size: lineCount >= 3 ? 24 : lineCount === 2 ? 27 : 30,
    kicker: `${(p.source || 'OpenAlex').toUpperCase()} · ${p.year || 'N.D.'}`,
    foot: STATUS_FOOT[p.verification?.status] || 'IN LIBRARY',
  };
}

function cardTexture(spec, i) {
  const rnd = mulberry(i * 97 + 3);
  const dark = !!spec.dark;
  const accent = spec.accent || '#e0613e';
  const ink = dark ? '#f4efe4' : '#17150f';
  const pal = spec.pal || ['#fff1ec', '#ffe2d9'];
  return canvasTex(360, 470, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, pal[0]);
    g.addColorStop(1, pal[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // dot-grid paper texture
    ctx.fillStyle = dark ? 'rgba(244,239,228,0.06)' : 'rgba(23,21,15,0.07)';
    for (let y = 18; y < h; y += 22) {
      for (let x = 18; x < w; x += 22) {
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // orbit motif
    const cx = w / 2 + (rnd() - 0.5) * 22;
    const cy = 152;
    for (let k = 1; k <= 3; k++) {
      ctx.strokeStyle = dark ? `rgba(244,239,228,${0.3 - k * 0.06})` : `rgba(23,21,15,${0.34 - k * 0.07})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34 * k + 14, 12 * k + 5, -0.42, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 52, cy - 22, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // frame
    ctx.strokeStyle = dark ? 'rgba(244,239,228,0.2)' : 'rgba(23,21,15,0.18)';
    ctx.lineWidth = 2;
    roundedRectPath(ctx, 8, 8, w - 16, h - 16, 16);
    ctx.stroke();

    // kicker
    ctx.fillStyle = accent;
    ctx.font = '700 13px "Inter", Arial';
    ctx.textAlign = 'left';
    ctx.fillText(String(spec.kicker || 'Probatio').toUpperCase(), 18, 36);

    // headline
    const lines = spec.t.split('\n');
    const size = spec.size || 30;
    ctx.font = `800 ${size}px "Space Grotesk", Arial`;
    ctx.fillStyle = ink;
    const step = size + 4;
    const startY = h - 74 - (lines.length - 1) * step;
    lines.forEach((ln, k) => ctx.fillText(ln, 18, startY + k * step));

    // footer chip
    ctx.font = '600 13px "Inter", Arial';
    const foot = String(spec.foot || 'Probatio').toUpperCase();
    const pillW = 40 + ctx.measureText(foot).width;
    ctx.fillStyle = dark ? 'rgba(244,239,228,0.1)' : 'rgba(255,255,255,0.82)';
    roundedRectPath(ctx, 14, h - 46, pillW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(244,239,228,0.26)' : 'rgba(23,21,15,0.22)';
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, 14, h - 46, pillW, 30, 15);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(30, h - 31, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(foot, 41, h - 26);
  });
}

function repaintCard(mesh, spec, i) {
  if (mesh.material.map) mesh.material.map.dispose();
  mesh.material.map = cardTexture(spec, i);
  mesh.material.needsUpdate = true;
}

function makeCard(spec, i, scale = 1) {
  const group = new THREE.Group();
  const w = (1.95 + (i % 2) * 0.1) * scale;
  const h = (2.5 + ((i * 7) % 3) * 0.09) * scale;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: cardTexture(spec, i),
    })
  );
  group.add(mesh);

  // neon frame
  const hw = w / 2;
  const hh = h / 2;
  const pts = [
    new THREE.Vector3(-hw, -hh, 0.01),
    new THREE.Vector3(hw, -hh, 0.01),
    new THREE.Vector3(hw, hh, 0.01),
    new THREE.Vector3(-hw, hh, 0.01),
  ];
  const frame = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({
      color: 0x17150f,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    })
  );
  group.add(frame);

  // soft ink shadow behind
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.3, h * 1.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(23,21,15,0.5)'),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  glow.position.z = -0.02;
  group.add(glow);

  group.rotation.x = -0.05;
  return group;
}

function shelfBackTexture() {
  return canvasTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#ece3d3';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgba(23,21,15,0.035)';
      ctx.fillRect(x, 0, 32, h);
      ctx.strokeStyle = 'rgba(23,21,15,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 1.5, 0);
      ctx.lineTo(x + 1.5, h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(23,21,15,0.07)';
    for (let y = 16; y < h; y += 32) for (let x = 16; x < w; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function makeMediaWall() {
  const wall = new THREE.Group();
  const allCards = [];

  /* bookshelf / paper display rack against the left wall near the back corner */
  const shelf = new THREE.Group();
  const W = 5.8;
  const D = 0.95;
  const H = 5.5;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x241f19, roughness: 0.5, metalness: 0.16 });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0xcdb696, roughness: 0.62, metalness: 0.02 });
  const backMat = new THREE.MeshStandardMaterial({ map: shelfBackTexture(), roughness: 0.85 });
  const coralMat = new THREE.MeshStandardMaterial({
    color: 0xe0613e,
    roughness: 0.42,
    metalness: 0.15,
    emissive: 0xe0613e,
    emissiveIntensity: 0.4,
  });

  const addBox = (w, h, d, mat, x, y, z, cast = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    shelf.add(m);
    return m;
  };

  // back panel, side uprights, plinth and top cap
  addBox(W - 0.24, H - 0.34, 0.05, backMat, 0, H / 2 + 0.02, -D / 2 + 0.035, false);
  addBox(0.16, H, D, frameMat, -(W / 2 - 0.08), H / 2, 0);
  addBox(0.16, H, D, frameMat, W / 2 - 0.08, H / 2, 0);
  addBox(W + 0.08, 0.34, D + 0.08, frameMat, 0, 0.17, 0.02);
  addBox(W + 0.1, 0.18, D + 0.08, frameMat, 0, H - 0.09, 0.02);

  // display decks
  addBox(W - 0.3, 0.09, D - 0.14, plankMat, 0, 0.385, 0.02);
  addBox(W - 0.3, 0.11, D - 0.12, plankMat, 0, 2.79, 0.02);

  // coral reveal under the top cap + conduit strip the floor wire climbs
  addBox(W - 0.4, 0.035, 0.04, coralMat, 0, H - 0.205, D / 2 - 0.075, false);
  addBox(0.05, H - 0.62, 0.03, coralMat, -(W / 2 - 0.08), H / 2 + 0.02, D / 2 + 0.005, false);

  shelf.position.set(-14.72, 0, -2.0);
  shelf.rotation.y = Math.PI / 2;
  wall.add(shelf);

  // small brand plaque on the plinth
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.17),
    new THREE.MeshBasicMaterial({
      map: canvasTex(512, 60, (ctx, w, h) => {
        ctx.fillStyle = '#1b1814';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(244,239,228,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#f4efe4';
        ctx.font = '700 26px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('O R B I T  ·  L I B R A R Y', w / 2, h / 2 + 1);
      }),
    })
  );
  plaque.position.set(0, 0.17, D / 2 + 0.075);
  shelf.add(plaque);

  // the six cards stand on the two decks like displayed papers/books
  const slots = [
    [-1.84, 0.43],
    [0, 0.43],
    [1.84, 0.43],
    [-1.84, 2.845],
    [0, 2.845],
    [1.84, 2.845],
  ];
  const tilts = [-0.012, 0.008, -0.006, 0.01, -0.008, 0.014];
  for (let i = 0; i < 6; i++) {
    const spec = CARD_SPECS[i % CARD_SPECS.length];
    const card = makeCard(spec, i, 0.8);
    const cw = card.children[0].geometry.parameters.width;
    const ch = card.children[0].geometry.parameters.height;
    const [sx, floorY] = slots[i];
    card.position.set(sx, floorY + ch / 2 + 0.012, 0.03 + (i % 2) * 0.02);
    card.rotation.set(-0.07, (i % 2 ? -1 : 1) * 0.025, tilts[i]);
    shelf.add(card);
    allCards.push(card);

    if (i % 3 === 1) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshBasicMaterial({ color: C.green }));
      dot.position.set(cw / 2 - 0.1, ch / 2 - 0.1, 0.03);
      card.add(dot);
    }
  }

  // top display: stacked books, orbit paperweight, small plant
  const bookCols = [0xe0613e, 0xf1ebde, 0x3b6bff, 0x241f19];
  for (let i = 0; i < 4; i++) {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.95 - i * 0.08, 0.11, 0.66 - i * 0.04),
      new THREE.MeshStandardMaterial({ color: bookCols[i], roughness: 0.6 })
    );
    book.position.set(-1.85 + (i % 2 ? 0.06 : -0.04), H + 0.055 + i * 0.11, 0.02 + (i % 2 ? -0.03 : 0.02));
    book.rotation.y = (i % 2 ? 1 : -1) * 0.14;
    book.castShadow = true;
    book.receiveShadow = true;
    shelf.add(book);
  }

  const sculpt = new THREE.Group();
  const sb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 24), frameMat);
  sb.position.y = 0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 10), frameMat);
  stem.position.y = 0.2;
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0x241f19, roughness: 0.35, metalness: 0.3 })
  );
  orb.position.y = 0.49;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.032, 10, 36), coralMat);
  ring.position.y = 0.49;
  ring.rotation.set(1.15, 0.35, 0);
  const sat = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), coralMat);
  sat.position.set(0.27, 0.62, 0.12);
  sculpt.add(sb, stem, orb, ring, sat);
  sculpt.position.set(-0.15, H, 0.02);
  sculpt.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  shelf.add(sculpt);

  const plant = makePlant(0.46, 23);
  plant.position.set(1.95, H, 0);
  shelf.add(plant);

  // warm glow washed onto the wall behind the shelf
  const haze = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 8.5),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(224,97,62,0.4)'),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  haze.position.set(-15.228, 3.4, -2.0);
  haze.rotation.y = Math.PI / 2;
  wall.add(haze);

  // arrival flare behind the newest card — flashes when a real indexed paper lands here
  const flare = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.2),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(224,97,62,0.9)'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  wall.add(flare);

  return { wall, cards: allCards, flare };
}

/* ------------------------------------------------------------------ */
/* office walls — back, left and right only (front stays open)         */
/* ------------------------------------------------------------------ */

const OFFICE = {
  h: 8.0,
  t: 0.26,
  wainscot: 1.45,
  backZ: -8.55,
  leftX: -15.24,
  rightX: 18.24,
  sideEndZ: 8.8,
};

function tiledClone(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

/* framed artworks drawn on canvas — same warm ink / cream / coral family as the app */
const ART = {
  sunrise(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f9f0e1');
    g.addColorStop(0.62, '#f6dcc6');
    g.addColorStop(1, '#efb391');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const hz = h * 0.64;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, hz);
    ctx.clip();
    const sunR = Math.min(w * 0.3, hz * 0.6);
    const sun = ctx.createRadialGradient(w * 0.5, hz, sunR * 0.1, w * 0.5, hz, sunR * 1.4);
    sun.addColorStop(0, '#e0613e');
    sun.addColorStop(0.68, '#e0613e');
    sun.addColorStop(1, 'rgba(224,97,62,0)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(w * 0.5, hz, sunR * 1.4, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(23,21,15,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.5, hz, sunR * 1.34, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.fillStyle = '#17150f';
    ctx.beginPath();
    ctx.arc(w * 0.5 + Math.cos(-0.42) * sunR * 1.34, hz + Math.sin(-0.42) * sunR * 1.34, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#f3ecdf';
    ctx.fillRect(0, hz, w, h - hz);
    ctx.strokeStyle = '#17150f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, hz);
    ctx.lineTo(w, hz);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(23,21,15,0.4)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const yy = hz + 16 + i * ((h - hz - 30) / 6);
      const half = w * (0.17 + i * 0.04);
      ctx.beginPath();
      ctx.moveTo(w / 2 - half * (i % 2 ? 0.72 : 1), yy);
      ctx.lineTo(w / 2 + half * (i % 2 ? 1 : 0.72), yy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(224,97,62,0.8)';
    for (let i = 0; i < 4; i++) {
      const yy = hz + 12 + i * ((h - hz - 40) / 4);
      const hw = w * 0.07 + i * 7;
      ctx.fillRect(w / 2 - hw, yy, hw * 2, 3);
    }
    ctx.fillStyle = '#17150f';
    ctx.font = '600 16px Georgia, "Times New Roman", serif';
    ctx.fillText('FIRST LIGHT', 20, h - 16);
  },
  orbit(ctx, w, h) {
    ctx.fillStyle = '#f7f2e7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(23,21,15,0.12)';
    for (let y = 14; y < h; y += 26) for (let x = 14; x < w; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    const cx = w * 0.5;
    const cy = h * 0.38;
    const R = Math.min(w, h) * 0.25;
    ctx.strokeStyle = '#e0613e';
    ctx.lineWidth = Math.max(10, w * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy, R, -0.35, Math.PI * 1.45);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(23,21,15,0.35)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#17150f';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(-0.9) * R * 1.42, cy + Math.sin(-0.9) * R * 1.42, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b6bff';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(2.5) * R * 1.42, cy + Math.sin(2.5) * R * 1.42, w * 0.028, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17150f';
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7f2e7';
    ctx.beginPath();
    ctx.arc(cx - R * 0.08, cy - R * 0.06, R * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(23,21,15,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.72);
    ctx.lineTo(w * 0.92, h * 0.72);
    ctx.stroke();
    ctx.fillStyle = '#17150f';
    ctx.font = `800 ${Math.round(w * 0.15)}px Inter, Arial, sans-serif`;
    ctx.fillText('PROBATIO', w * 0.08, h * 0.845);
    ctx.fillStyle = '#c74e2f';
    ctx.font = `600 ${Math.round(w * 0.042)}px "Courier New", monospace`;
    ctx.fillText('ONE INTELLIGENCE', w * 0.085, h * 0.9);
    ctx.fillStyle = 'rgba(23,21,15,0.55)';
    ctx.font = `500 ${Math.round(w * 0.036)}px "Courier New", monospace`;
    ctx.fillText('TWO WORLDS / SIX AGENTS', w * 0.085, h * 0.94);
  },
  constellation(ctx, w, h) {
    ctx.fillStyle = '#f6f1e6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(23,21,15,0.08)';
    for (let y = 16; y < h; y += 28) for (let x = 16; x < w; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    let s = 42;
    const rr = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pts = [];
    for (let i = 0; i < 26; i++) {
      pts.push({
        x: w * (0.12 + rr() * 0.76),
        y: h * (0.14 + rr() * 0.66),
        c: ['#e0613e', '#3b6bff', '#e2568b', '#17150f', '#d99a12'][Math.floor(rr() * 5)],
        r: 3 + rr() * 5,
      });
    }
    ctx.strokeStyle = 'rgba(23,21,15,0.38)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < w * 0.22) {
        ctx.globalAlpha = 1 - d / (w * 0.22);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of pts) {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#17150f';
    ctx.font = `600 ${Math.round(w * 0.04)}px "Courier New", monospace`;
    ctx.fillText('COLLECTIVE INTELLIGENCE', w * 0.08, h * 0.94);
  },
  waves(ctx, w, h) {
    ctx.fillStyle = '#f7f2e8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d99a12';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.24, Math.min(w, h) * 0.09, 0, Math.PI * 2);
    ctx.fill();
    const cols = ['rgba(23,21,15,0.85)', 'rgba(23,21,15,0.45)', '#e0613e', 'rgba(23,21,15,0.3)', '#3b6bff', 'rgba(23,21,15,0.55)'];
    for (let i = 0; i < 6; i++) {
      const y0 = h * (0.36 + i * 0.095);
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = i === 2 ? 5 : 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = 0; x <= w; x += 6) {
        const y =
          y0 +
          Math.sin((x / w) * Math.PI * (2.2 + i * 0.25) + i * 0.9) * h * 0.045 * (1 - i * 0.06) +
          Math.sin((x / w) * 8 + i) * 3;
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#17150f';
    ctx.font = `600 ${Math.round(w * 0.042)}px "Courier New", monospace`;
    ctx.fillText('SIGNAL / NOISE', w * 0.08, h * 0.93);
  },
  bauhaus(ctx, w, h) {
    const s = Math.min(w, h);
    const ox = (w - s) / 2;
    const oy = (h - s) / 2;
    ctx.fillStyle = '#f5efe3';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#17150f';
    ctx.fillRect(ox + s * 0.1, oy + s * 0.12, s * 0.06, s * 0.76);
    ctx.fillRect(ox + s * 0.72, oy + s * 0.12, s * 0.06, s * 0.76);
    ctx.fillRect(ox + s * 0.22, oy + s * 0.7, s * 0.5, s * 0.05);
    ctx.fillStyle = '#e0613e';
    ctx.beginPath();
    ctx.arc(ox + s * 0.5, oy + s * 0.4, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b6bff';
    ctx.lineWidth = s * 0.055;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(ox + s * 0.78, oy + s * 0.24, s * 0.2, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#e2568b';
    ctx.beginPath();
    ctx.arc(ox + s * 0.34, oy + s * 0.27, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d99a12';
    ctx.beginPath();
    ctx.moveTo(ox + s * 0.62, oy + s * 0.64);
    ctx.lineTo(ox + s * 0.74, oy + s * 0.64);
    ctx.lineTo(ox + s * 0.68, oy + s * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#17150f';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 16, oy + 16, s - 32, s - 32);
  },
  cortex(ctx, w, h) {
    ctx.fillStyle = '#1b1712';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(244,239,228,0.10)';
    for (let y = 16; y < h; y += 28) for (let x = 16; x < w; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const cx = w * 0.5;
    const cy = h * 0.42;
    const base = Math.min(w, h) * 0.2;
    for (let i = 0; i < 6; i++) {
      const r = base + i * Math.min(w, h) * 0.052;
      ctx.strokeStyle = i % 2 ? '#e0613e' : '#f08a63';
      ctx.globalAlpha = 0.9 - i * 0.09;
      ctx.lineWidth = 6 - i * 0.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx - r * 0.22, cy, r, Math.PI * 0.55, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + r * 0.22, cy, r, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const orbitR = Math.min(w, h) * 0.36;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * (Math.PI / 3);
      const px = cx + Math.cos(a) * orbitR * 1.32;
      const py = cy + Math.sin(a) * orbitR * 0.9;
      ctx.strokeStyle = 'rgba(244,239,228,0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = ['#3b6bff', '#e0613e', '#e2568b', '#d99a12', '#1fa055', '#f4efe4'][i];
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(244,239,228,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.09, h * 0.74);
    ctx.lineTo(w * 0.91, h * 0.74);
    ctx.stroke();
    ctx.fillStyle = '#f4efe4';
    ctx.font = `700 ${Math.round(w * 0.075)}px Inter, Arial, sans-serif`;
    ctx.fillText('ONE BRAIN', w * 0.09, h * 0.815);
    ctx.fillStyle = '#f08a63';
    ctx.font = `600 ${Math.round(w * 0.04)}px "Courier New", monospace`;
    ctx.fillText('SIX AGENTS · ONE WORLD', w * 0.09, h * 0.87);
  },
};

function makePainting(kind, w, h, frameColor, sheenTex) {
  const g = new THREE.Group();
  const pw = 520;
  const ph = Math.round((pw * h) / w);
  const artTex = canvasTex(pw, ph, (ctx, cw, ch) => ART[kind](ctx, cw, ch), 2);

  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xf1ebde, roughness: 0.82 })
  );
  backing.position.z = 0.035;
  g.add(backing);

  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.42, metalness: 0.32 });
  const barT = 0.17;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.56, barT, 0.17), frameMat);
  top.position.set(0, h / 2 + 0.12 + barT / 2, 0.085);
  g.add(top);
  const bottom = top.clone();
  bottom.position.y = -(h / 2 + 0.12 + barT / 2);
  g.add(bottom);
  const left = new THREE.Mesh(new THREE.BoxGeometry(barT, h + 0.24, 0.17), frameMat);
  left.position.set(-(w / 2 + 0.12 + barT / 2), 0, 0.085);
  g.add(left);
  const right = left.clone();
  right.position.x = w / 2 + 0.12 + barT / 2;
  g.add(right);

  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.8, metalness: 0 })
  );
  art.position.z = 0.078;
  g.add(art);

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: sheenTex, transparent: true, opacity: 0.28, depthWrite: false })
  );
  glass.position.z = 0.082;
  g.add(glass);

  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

function makeWallRun(length, wallTex, wainTex) {
  const g = new THREE.Group();
  const { h: H, t: T, wainscot: W } = OFFICE;

  const wainMat = new THREE.MeshStandardMaterial({ map: tiledClone(wainTex, length / 3.4, 1), roughness: 0.88 });
  const paperMat = new THREE.MeshStandardMaterial({ map: tiledClone(wallTex, length / 4.2, (H - W) / 4.2), roughness: 0.92 });
  const wain = new THREE.Mesh(new THREE.BoxGeometry(length, W, T), wainMat);
  wain.position.set(0, W / 2, -T / 2);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(length, H - W, T), paperMat);
  paper.position.set(0, W + (H - W) / 2, -T / 2);
  g.add(wain, paper);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.55, metalness: 0.02 });
  const inkMat = new THREE.MeshStandardMaterial({ color: 0x1d1a15, roughness: 0.45, metalness: 0.12 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.34, 0.12), inkMat);
  base.position.set(0, 0.17, 0.05);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.13), trimMat);
  rail.position.set(0, W, 0.055);
  const railLine = new THREE.Mesh(new THREE.BoxGeometry(length, 0.035, 0.134), inkMat);
  railLine.position.set(0, W - 0.09, 0.057);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(length, 0.22, 0.16), inkMat);
  crown.position.set(0, H - 0.11, 0.07);
  const reveal = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.035, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xe0613e, roughness: 0.5 })
  );
  reveal.position.set(0, H - 0.24, 0.06);
  g.add(base, rail, railLine, crown, reveal);

  for (const m of [wain, paper, base, rail, railLine, crown]) {
    m.receiveShadow = true;
    if (m !== wain && m !== paper) m.castShadow = true;
  }
  return { group: g, trimMat, inkMat };
}

function makeWallClock() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let lastBucket = -1;

  function draw() {
    const d = new Date();
    const w = cv.width;
    const h = cv.height;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fbf8f1';
    ctx.beginPath();
    ctx.arc(cx, cy, 238, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(23,21,15,0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 220, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const r0 = major ? 188 : 202;
      ctx.strokeStyle = major ? '#17150f' : 'rgba(23,21,15,0.35)';
      ctx.lineWidth = major ? 7 : 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * 220, cy + Math.sin(a) * 220);
      ctx.stroke();
    }
    ctx.fillStyle = '#17150f';
    ctx.font = '800 30px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PROBATIO', cx, cy + 96);
    ctx.fillStyle = 'rgba(23,21,15,0.55)';
    ctx.font = '600 18px "Courier New", monospace';
    ctx.fillText('LOCAL TIME', cx, cy + 124);

    const sec = d.getSeconds() + d.getMilliseconds() / 1000;
    const min = d.getMinutes() + sec / 60;
    const hr = (d.getHours() % 12) + min / 60;
    const hand = (angle, len, width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(angle) * 18, cy - Math.sin(angle) * 18);
      ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
      ctx.stroke();
    };
    hand((hr / 12) * Math.PI * 2 - Math.PI / 2, 124, 15, '#17150f');
    hand((min / 60) * Math.PI * 2 - Math.PI / 2, 170, 10, '#17150f');
    hand((sec / 60) * Math.PI * 2 - Math.PI / 2, 186, 4, '#e0613e');
    ctx.fillStyle = '#e0613e';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbf8f1';
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    tex.needsUpdate = true;
  }
  draw();

  const g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.055, 12, 44),
    new THREE.MeshStandardMaterial({ color: 0x241f19, roughness: 0.4, metalness: 0.35 })
  );
  rim.castShadow = true;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 44),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 })
  );
  face.position.z = 0.014;
  g.add(rim, face);

  return {
    group: g,
    tick() {
      const bucket = Math.floor(Date.now() / 1000);
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        draw();
      }
    },
  };
}

function makePlant(scale = 1, seed = 3) {
  const g = new THREE.Group();
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const potMat = new THREE.MeshStandardMaterial({ color: 0xe9dfd0, roughness: 0.72 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.52, 28), potMat);
  pot.position.y = 0.26;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 10, 28), potMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.52;
  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(0.33, 24),
    new THREE.MeshStandardMaterial({ color: 0x2b2219, roughness: 1 })
  );
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.515;
  g.add(pot, lip, soil);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x33553c, roughness: 0.78 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x457350, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0x386244, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0x527f59, roughness: 0.72 }),
  ];
  const stems = 3;
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + 0.5;
    const leanX = Math.cos(a) * 0.28;
    const leanZ = Math.sin(a) * 0.28;
    const tipY = (1.35 + i * 0.28 + rnd() * 0.12) * scale;
    const stemH = tipY - 0.5;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, stemH, 8), stemMat);
    stem.position.set(leanX * 0.45, 0.52 + stemH / 2, leanZ * 0.45);
    stem.rotation.z = -leanX * 0.32;
    stem.rotation.x = leanZ * 0.32;
    g.add(stem);
    const leaves = 3;
    for (let j = 0; j < leaves; j++) {
      const t = 0.45 + j * 0.26;
      const la = a + j * 2.2 - 0.6;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), leafMats[(i + j) % leafMats.length]);
      leaf.scale.set(0.13 + j * 0.02, 0.022, 0.42 + j * 0.05);
      leaf.position.set(leanX * t * 1.25 + Math.cos(la) * 0.26, 0.52 + stemH * t, leanZ * t * 1.25 + Math.sin(la) * 0.26);
      leaf.rotation.y = -la;
      leaf.rotation.z = 0.42 + j * 0.08;
      leaf.castShadow = true;
      g.add(leaf);
    }
  }
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.scale.setScalar(scale);
  return g;
}

function makeOfficeWalls() {
  const group = new THREE.Group();
  const { h: H, backZ, leftX, rightX, sideEndZ } = OFFICE;

  /* wallpaper: editorial dot-lattice pinstripe on warm cream */
  const wallTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f4efe3';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 128) {
      ctx.fillStyle = 'rgba(23,21,15,0.024)';
      ctx.fillRect(x, 0, 64, h);
    }
    ctx.strokeStyle = 'rgba(23,21,15,0.075)';
    ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x + 1, 0);
      ctx.lineTo(x + 1, h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(23,21,15,0.11)';
    for (let y = 16; y < h; y += 32) for (let x = 16; x < w; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(224,97,62,0.18)';
    for (let y = 32; y < h; y += 64) for (let x = 32; x < w; x += 64) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
      ctx.restore();
    }
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = 'rgba(23,21,15,0.03)';
    for (let i = 0; i < 2400; i++) ctx.fillRect(rnd() * w, rnd() * h, 1.4, 1.4);
  });

  /* wainscot: four recessed cream panels per tile */
  const wainTex = canvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ebe3d5';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x0 = i * 128;
      ctx.fillStyle = i % 2 ? '#eee7da' : '#e9e1d2';
      ctx.fillRect(x0, 0, 128, h);
      ctx.strokeStyle = 'rgba(23,21,15,0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0 + 1.5, 0);
      ctx.lineTo(x0 + 1.5, h);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x0 + 4, 0);
      ctx.lineTo(x0 + 4, h);
      ctx.stroke();
      roundedRectPath(ctx, x0 + 22, 26, 84, h - 52, 6);
      ctx.strokeStyle = 'rgba(23,21,15,0.11)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });

  /* three wall runs: back, left, right — front stays open */
  const backLen = 34.0;
  const backCx = 1.5;
  const sideLen = sideEndZ - backZ;
  const sideCz = (backZ + sideEndZ) / 2;

  const back = makeWallRun(backLen, wallTex, wainTex);
  back.group.position.set(backCx, 0, backZ);
  group.add(back.group);

  const left = makeWallRun(sideLen, wallTex, wainTex);
  left.group.rotation.y = Math.PI / 2;
  left.group.position.set(leftX, 0, sideCz);
  group.add(left.group);

  const right = makeWallRun(sideLen, wallTex, wainTex);
  right.group.rotation.y = -Math.PI / 2;
  right.group.position.set(rightX, 0, sideCz);
  group.add(right.group);

  /* finished pilasters at the open front ends + back corners */
  const trimMat = back.trimMat;
  const inkMat = back.inkMat;
  for (const [px, pz] of [
    [leftX + 0.13, sideEndZ - 0.1],
    [rightX - 0.13, sideEndZ - 0.1],
    [leftX + 0.18, backZ + 0.18],
    [rightX - 0.18, backZ + 0.18],
  ]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.5, H, 0.5), trimMat);
    pil.position.set(px, H / 2, pz);
    pil.castShadow = true;
    pil.receiveShadow = true;
    group.add(pil);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.58), inkMat);
    foot.position.set(px, 0.17, pz);
    group.add(foot);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.6), inkMat);
    cap.position.set(px, H - 0.1, pz);
    group.add(cap);
  }

  /* gallery sheen for picture glass */
  const sheenTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.12)');
    g.addColorStop(0.55, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  /* hung artworks — back wall */
  const inks = [0x241f19, 0x2c2520, 0x3a2a1f];
  const hang = (kind, w, h, x, y, z, rotY, frame = inks[0]) => {
    const p = makePainting(kind, w, h, frame, sheenTex);
    p.position.set(x, y, z);
    p.rotation.y = rotY;
    group.add(p);
    return p;
  };
  const bz = backZ + 0.012;
  hang('sunrise', 4.4, 2.8, -5.2, 5.05, bz, 0, inks[1]);
  hang('orbit', 2.1, 2.9, -0.95, 5.2, bz, 0, inks[0]);
  hang('constellation', 1.75, 1.75, 1.85, 6.15, bz, 0, inks[2]);
  hang('waves', 2.4, 1.55, 1.85, 4.25, bz, 0, inks[0]);
  hang('bauhaus', 2.55, 2.55, 5.65, 5.15, bz, 0, inks[1]);
  hang('cortex', 2.2, 2.9, 9.05, 5.2, bz, 0, inks[0]);
  hang('sunrise', 2.9, 1.85, 13.75, 5.45, bz, 0, inks[2]);

  /* left wall (faces +x) */
  const lx = leftX + 0.012;
  hang('waves', 2.5, 1.6, lx, 4.9, 3.5, Math.PI / 2, inks[1]);
  hang('bauhaus', 2.15, 2.15, lx, 4.75, 6.35, Math.PI / 2, inks[0]);

  /* right wall (faces -x) */
  const rx = rightX - 0.012;
  hang('orbit', 2.15, 2.9, rx, 5.15, -2.4, -Math.PI / 2, inks[0]);
  hang('constellation', 2.2, 2.2, rx, 4.95, 0.9, -Math.PI / 2, inks[2]);
  hang('cortex', 2.1, 2.75, rx, 5.1, 4.25, -Math.PI / 2, inks[1]);

  /* real wall clock — hands follow the actual local time */
  const clock = makeWallClock();
  clock.group.position.set(11.55, 5.55, backZ + 0.06);
  group.add(clock.group);

  /* potted plants to soften the corners */
  const plantA = makePlant(1.0, 5);
  plantA.position.set(16.0, 0, -7.45);
  const plantB = makePlant(0.88, 11);
  plantB.position.set(-13.9, 0, -7.55);
  const plantC = makePlant(0.8, 19);
  plantC.position.set(-14.45, 0, 6.6);
  group.add(plantA, plantB, plantC);

  return {
    group,
    tick(t) {
      clock.tick(t);
    },
  };
}

/* ------------------------------------------------------------------ */
/* brain                                                               */
/* ------------------------------------------------------------------ */

function boltTexture() {
  return canvasTex(128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.shadowColor = 'rgba(23,21,15,0.35)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#c74e2f';
    ctx.beginPath();
    ctx.moveTo(w * 0.64, 6);
    ctx.lineTo(w * 0.24, h * 0.54);
    ctx.lineTo(w * 0.5, h * 0.54);
    ctx.lineTo(w * 0.34, h - 6);
    ctx.lineTo(w * 0.8, h * 0.44);
    ctx.lineTo(w * 0.54, h * 0.44);
    ctx.closePath();
    ctx.fill();
  });
}

function makeBrain() {
  const group = new THREE.Group();

  const brain = new THREE.Group();
  group.add(brain);

  const greyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2a58c,
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    iridescence: 0.15,
    iridescenceIOR: 1.5,
    emissive: 0x8a3a22,
    emissiveIntensity: 0.16,
  });
  const deepMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0613e,
    roughness: 0.4,
    metalness: 0.08,
    clearcoat: 0.3,
    clearcoatRoughness: 0.45,
    emissive: 0x9c3a20,
    emissiveIntensity: 0.2,
  });

  // layered sinusoid fields approximate cortical gyri / sulci folds
  function foldsAt(nx, ny, nz, seed) {
    return (
      Math.sin(nx * 8.6 + ny * 4.2 + seed) * Math.sin(ny * 7.1 + nz * 5.3 - seed) * 0.55 +
      Math.sin(nz * 11.4 + nx * 6.9 + seed * 1.7) * Math.cos(ny * 9.3 - nz * 4.1) * 0.3 +
      Math.sin((nx + nz) * 15.6 + ny * 5.8 + seed * 2.3) * 0.16
    );
  }

  function lobeGeometry(sx, sy, sz, seed, segW = 84, segH = 60, innerThr = null) {
    const geo = new THREE.SphereGeometry(1, segW, segH);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const r = 1 + foldsAt(v.x * 1.2, v.y * 1.3, v.z * 1.1, seed) * 0.125;
      let x = v.x * r * sx;
      let y = v.y * r * sy;
      let z = v.z * r * sz;
      if (y < -sy * 0.52) y = -sy * 0.52 + (y + sy * 0.52) * 0.42;
      if (innerThr !== null && (innerThr > 0 ? x > innerThr : x < innerThr)) {
        x = innerThr + (x - innerThr) * 0.28;
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // cerebral hemispheres with a flattened midline wall
  for (const s of [-1, 1]) {
    const sx = 0.64;
    const geo = lobeGeometry(sx, 0.88, 0.98, s * 2.1, 96, 72, -s * sx * 0.45);
    const hemi = new THREE.Mesh(geo, greyMat);
    hemi.position.x = s * 0.42;
    brain.add(hemi);

    const halo = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0xe0613e,
        transparent: true,
        opacity: 0.1,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(1.065);
    halo.position.copy(hemi.position);
    brain.add(halo);
  }

  // cerebellum lobes + brain stem
  for (const s of [-1, 1]) {
    const cb = new THREE.Mesh(lobeGeometry(0.36, 0.27, 0.32, 5.4 + s, 48, 36), deepMat);
    cb.position.set(s * 0.32, -0.68, -0.46);
    brain.add(cb);
  }
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 6, 12), greyMat);
  stem.position.set(0, -0.92, -0.34);
  stem.rotation.x = 0.3;
  brain.add(stem);

  // stem / sparks
  const sparks = new THREE.Group();
  const sparkRnd = mulberry(7);
  for (let i = 0; i < 48; i++) {
    const p = new THREE.Vector3(
      (sparkRnd() - 0.5) * 2.8,
      (sparkRnd() - 0.5) * 2.0,
      (sparkRnd() - 0.5) * 1.9
    );
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.018 + sparkRnd() * 0.026, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x17150f })
    );
    dot.position.copy(p);
    sparks.add(dot);
  }
  brain.add(sparks);

  const glow = glowSprite(C.neon, 10, 0.18);
  glow.position.y = -0.1;
  brain.add(glow);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0xffe0d2,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    })
  );
  core.position.y = -0.1;
  brain.add(core);

  // lightning bolts flickering in front of the cloud
  const bolts = [];
  const boltTex = boltTexture();
  for (const [bx, by, bz, sc, tilt, ry] of [
    [0.55, 0.05, 0.95, 0.9, -0.12, -0.25],
    [-0.65, 0.3, 0.8, 0.62, 0.18, 0.3],
    [1.25, -0.25, 0.45, 0.5, 0.1, -0.6],
  ]) {
    const bolt = new THREE.Mesh(
      new THREE.PlaneGeometry(sc, sc * 1.55),
      new THREE.MeshBasicMaterial({
        map: boltTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    bolt.position.set(bx, by, bz);
    bolt.rotation.set(0, ry, tilt);
    brain.add(bolt);
    bolts.push(bolt);
  }

  const labelAnchor = new THREE.Object3D();
  labelAnchor.position.set(0, 1.5, 0);
  group.add(labelAnchor);

  return { group, brain, sparks, glow, bolts, labelAnchor, plinth: null };
}

/* ------------------------------------------------------------------ */
/* chief dais                                                          */
/* ------------------------------------------------------------------ */

let _stripTex = null;
function deskStripTexture() {
  if (_stripTex) return _stripTex;
  _stripTex = canvasTex(256, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#d9563a');
    g.addColorStop(0.3, '#ee8a5a');
    g.addColorStop(0.62, '#e9a23d');
    g.addColorStop(1, '#d9563a');
    ctx.shadowColor = 'rgba(224,97,62,0.45)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = g;
    roundedRectPath(ctx, 16, 20, w - 32, h - 40, 15);
    ctx.fill();
    ctx.shadowBlur = 12;
    const hl = ctx.createLinearGradient(0, 20, 0, 34);
    hl.addColorStop(0, 'rgba(255,255,255,0.55)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    roundedRectPath(ctx, 24, 24, w - 48, 11, 5);
    ctx.fill();
  });
  return _stripTex;
}

function makeChief() {
  const group = new THREE.Group();

  const daisMat = new THREE.MeshStandardMaterial({
    color: 0x1b1814,
    roughness: 0.5,
    metalness: 0.25,
    emissive: 0x151310,
    emissiveIntensity: 0.2,
  });
  const dais = slab(2.5, 2.5, 0.7, 0.28, daisMat);
  group.add(dais);
  const rim = shapeOutline(2.5, 2.5, 0.7, 0.36, 0xf4f2ec, 0.95);
  group.add(rim);
  const rim2 = shapeOutline(1.9, 1.9, 0.5, 0.37, C.magenta, 0.65);
  group.add(rim2);
  const daisTop = 0.36;

  const robot = makeRobot({ scale: 1.26, chief: true, tipColor: 0xf2b23a, laptop: true, laptopY: 0.488 });
  robot.root.position.set(0, daisTop, 0.05);
  group.add(robot.root);

  // chief desk with glowing strip
  const desk = new THREE.Mesh(
    new RoundedBoxGeometry(2.3, 0.62, 0.95, 4, 0.15),
    new THREE.MeshStandardMaterial({
      color: 0x1f1b16,
      roughness: 0.45,
      metalness: 0.25,
      emissive: 0x151310,
      emissiveIntensity: 0.2,
    })
  );
  desk.position.set(0, daisTop + 0.31, 0.98);
  desk.castShadow = true;
  desk.receiveShadow = true;
  group.add(desk);

  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 0.58),
    new THREE.MeshBasicMaterial({
      map: deskStripTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, daisTop + 0.626, 0.98);
  group.add(strip);

  // command holo panel behind
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 2.15),
    new THREE.MeshBasicMaterial({
      map: panelTexture('bolt'),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  panel.position.set(0.95, daisTop + 1.25, -0.55);
  panel.rotation.y = -0.3;
  group.add(panel);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.98, 0.022, 8, 64),
    new THREE.MeshBasicMaterial({
      color: C.magenta,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 1.55, 0.05);
  group.add(ring);

  const floorTag = new THREE.Object3D();
  floorTag.position.set(0, 2.5, 0.05);
  group.add(floorTag);

  return { group, robot, ring, floorTag, labelAnchor: robot.labelAnchor };
}

/* ------------------------------------------------------------------ */
/* social icons + brand disc                                           */
/* ------------------------------------------------------------------ */

function sourceTexture(kind) {
  const looks = {
    oa: { bg: '#1fa055', ring: '#17150f', fg: '#ffffff', label: 'OA', size: 40 },
    cr: { bg: '#3b6bff', ring: '#17150f', fg: '#ffffff', label: 'CR', size: 40 },
    doi: { bg: '#e0613e', ring: '#17150f', fg: '#ffffff', label: 'DOI', size: 28 },
  };
  const look = looks[kind] || looks.oa;
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = look.bg;
    roundedRectPath(ctx, 10, 10, w - 20, h - 20, 26);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundedRectPath(ctx, 10, 10, w - 20, (h - 20) * 0.46, 26);
    ctx.fill();
    ctx.strokeStyle = look.ring;
    ctx.lineWidth = 4;
    roundedRectPath(ctx, 10, 10, w - 20, h - 20, 26);
    ctx.stroke();
    ctx.fillStyle = look.fg;
    ctx.font = `800 ${look.size}px "Space Grotesk", Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(look.label, w / 2, h / 2 + 2);
  });
}

function makeSocialIcons() {
  const group = new THREE.Group();
  const kinds = ['oa', 'cr', 'doi'];
  const glowColors = [0x1fa055, 0x3b6bff, 0xe0613e];
  const icons = [];
  kinds.forEach((kind, i) => {
    const tex = sourceTexture(kind);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    const baseY = 1.3 + Math.sin((i / 2) * Math.PI) * 0.12;
    const x = -1.15 + i * 1.15;
    sprite.position.set(x, baseY, 0);
    sprite.scale.set(1.3, 1.3, 1);
    sprite.userData.baseY = baseY;
    sprite.userData.phase = i * 0.8;

    const glow = glowSprite(glowColors[i], 1.7, 0.16);
    glow.position.set(x, baseY, -0.05);
    group.add(glow);

    group.add(sprite);
    icons.push(sprite);
  });
  return { group, icons };
}

function brandDiscTexture() {
  return canvasTex(160, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(70, 60, 8, 80, 80, 64);
    g.addColorStop(0, '#ee7a55');
    g.addColorStop(1, '#c74e2f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#17150f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 60.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,253,249,0.95)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(80, 82, 40, 17, -0.48, 0.25, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.arc(80, 82, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(111, 60, 6, 0, Math.PI * 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------ */
/* backdrop: glow, dust columns, ambient specks                        */
/* ------------------------------------------------------------------ */

function makeBackdrop() {
  const group = new THREE.Group();

  const glowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 44),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(224,97,62,0.35)'),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );
  glowPlane.position.set(0, 10, -22);
  group.add(glowPlane);

  // dotted light columns at the sides
  const rnd = mulberry(42);
  const colGeo = new THREE.BufferGeometry();
  const positions = [];
  const colors = [];
  const columns = 14;
  for (let c = 0; c < columns; c++) {
    const side = c % 2 === 0 ? -1 : 1;
    const x = side * (19 + rnd() * 9);
    const z = -14 + rnd() * 22;
    const dots = 34;
    for (let d = 0; d < dots; d++) {
      positions.push(x + (rnd() - 0.5) * 0.6, rnd() * 17, z + (rnd() - 0.5) * 0.6);
      const b = 0.25 + rnd() * 0.75;
      colors.push(0.09 * b, 0.082 * b, 0.06 * b);
    }
  }
  colGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  colGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const colMat = new THREE.PointsMaterial({
    size: 0.075,
    vertexColors: true,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const columnsPts = new THREE.Points(colGeo, colMat);
  group.add(columnsPts);

  // ambient specks
  const specks = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 420; i++) {
    sp.push((rnd() - 0.5) * 56, rnd() * 18, -14 + rnd() * 30);
  }
  specks.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const specksPts = new THREE.Points(
    specks,
    new THREE.PointsMaterial({
      size: 0.05,
      color: 0x6f6a5f,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  group.add(specksPts);

  return { group, columnsPts };
}

/* ------------------------------------------------------------------ */
/* station                                                             */
/* ------------------------------------------------------------------ */

function contactShadow(w, d, opacity = 0.5) {
  const tex = canvasTex(256, 256, (ctx, cw, ch) => {
    const g = ctx.createRadialGradient(cw / 2, ch / 2, 12, cw / 2, ch / 2, cw / 2);
    const o = opacity * 0.5;
    g.addColorStop(0, `rgba(23,21,15,${o})`);
    g.addColorStop(0.55, `rgba(23,21,15,${o * 0.5})`);
    g.addColorStop(1, 'rgba(23,21,15,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

const STATION_DEFS = [
  {
    id: 'learning',
    x: -5.0,
    z: -4.9,
    w: 8.4,
    d: 5.2,
    h: 0.36,
    accent: 0x3b6bff,
    accentCss: '#3b6bff',
    floorText: 'LEARNING',
    textX: -5.0,
    textZ: -1.7,
    textW: 5.4,
    agents: [
      { id: 'learning', name: 'Learning Agent', panel: 'chat', dx: -2.0, out: 'Roadmaps · study plans · progress' },
      { id: 'assessment', name: 'Assessment Agent', panel: 'table', dx: 2.0, out: 'Quizzes · weak-topic analysis' },
    ],
  },
  {
    id: 'research',
    x: 5.0,
    z: -4.9,
    w: 8.4,
    d: 5.2,
    h: 0.36,
    accent: 0xe0613e,
    accentCss: '#e0613e',
    floorText: 'RESEARCH',
    textX: 5.0,
    textZ: -1.7,
    textW: 5.6,
    agents: [
      { id: 'research', name: 'Research Agent', panel: 'chart', dx: -2.0, out: 'Papers · extractive briefs · citations' },
      { id: 'monitoring', name: 'Monitoring Agent', panel: 'list', dx: 2.0, happy: true, out: 'Citation checks · retraction flags' },
    ],
  },
  {
    id: 'knowledge',
    x: -4.5,
    z: 5.0,
    w: 6.2,
    d: 4.8,
    h: 0.32,
    accent: 0xe2568b,
    accentCss: '#e2568b',
    floorText: 'KNOWLEDGE',
    textX: -4.5,
    textZ: 8.15,
    textW: 5.2,
    agents: [
      { id: 'knowledge', name: 'Knowledge Agent', panel: 'network', dx: 0, out: 'Concept graph · notes · search' },
    ],
  },
  {
    id: 'automation',
    x: 4.5,
    z: 5.0,
    w: 6.2,
    d: 4.8,
    h: 0.32,
    accent: 0xd99a12,
    accentCss: '#d99a12',
    floorText: 'AUTOMATION',
    textX: 4.5,
    textZ: 8.15,
    textW: 5.0,
    agents: [
      { id: 'automation', name: 'Automation Agent', panel: 'cards', dx: 0, out: 'Scheduled research · recurring briefs' },
    ],
  },
];

function makeStation(def) {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);
  const surfY = def.h + 0.115;

  // grounded contact shadow
  const shadow = contactShadow(def.w + 3.0, def.d + 3.2, 0.5);
  shadow.position.y = 0.004;
  group.add(shadow);

  // lower skirt
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0xe9e5da,
    roughness: 0.6,
    metalness: 0.05,
  });
  const skirt = slab(def.w + 0.45, def.d + 0.45, 0.75, def.h * 0.5, skirtMat);
  group.add(skirt);

  // main bench body
  const platformMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.04,
    emissive: def.accent,
    emissiveIntensity: 0.05,
  });
  const terrace = slab(def.w, def.d, 0.6, def.h, platformMat);
  group.add(terrace);

  // inset top deck in the zone accent
  const topMat = new THREE.MeshStandardMaterial({
    color: 0xfaf8f3,
    roughness: 0.5,
    metalness: 0.03,
    emissive: def.accent,
    emissiveIntensity: 0.08,
  });
  const top = slab(def.w - 0.7, def.d - 0.7, 0.46, 0.06, topMat);
  top.position.y = def.h;
  group.add(top);

  // ink + accent outlines
  const edge = shapeOutline(def.w, def.d, 0.6, def.h + 0.105, 0x17150f, 0.85);
  group.add(edge);
  const edgeTop = shapeOutline(def.w - 0.7, def.d - 0.7, 0.46, def.h + 0.125, def.accent, 0.9);
  group.add(edgeTop);
  const edgeLow = shapeOutline(def.w + 0.45, def.d + 0.45, 0.75, def.h * 0.5 + 0.065, C.neonDeep, 0.5);
  group.add(edgeLow);

  const underGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(def.w * 1.55, def.d * 1.85),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(224,97,62,0.5)'),
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    })
  );
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.y = 0.02;
  group.add(underGlow);

  const robots = [];
  const stripTex = deskStripTexture();
  def.agents.forEach((agent) => {
    const rx = agent.dx;
    const rz = 0.05;
    const dz = rz + 0.95;

    // hover ring on bench top under the robot
    const padRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.018, 6, 36),
      new THREE.MeshBasicMaterial({
        color: C.neonSoft,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    padRim.rotation.x = Math.PI / 2;
    padRim.position.set(rx, surfY + 0.012, rz + 0.02);
    group.add(padRim);

    // completion pulse ring
    const pulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.022, 6, 40),
      new THREE.MeshBasicMaterial({
        color: C.green,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.set(rx, surfY + 0.016, rz + 0.02);
    pulseRing.visible = false;
    group.add(pulseRing);

    // the agent
    const r = makeRobot({ tipColor: def.accent, happy: !!agent.happy, laptop: true });
    r.root.scale.setScalar(0.98);
    r.root.position.set(rx, surfY + 0.01, rz);
    group.add(r.root);

    // rounded-box desk
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0x1c1915,
      roughness: 0.5,
      metalness: 0.2,
      emissive: 0x151310,
      emissiveIntensity: 0.15,
    });
    const desk = new THREE.Mesh(new RoundedBoxGeometry(2.15, 0.62, 0.95, 4, 0.15), deskMat);
    desk.position.set(rx, surfY + 0.31, dz);
    desk.castShadow = true;
    desk.receiveShadow = true;
    group.add(desk);

    // glowing magenta-violet top strip
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.58),
      new THREE.MeshBasicMaterial({
        map: stripTex,
        transparent: true,
        depthWrite: false,
      })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(rx, surfY + 0.626, dz);
    group.add(strip);

    // live status LED on the desk front
    const statusMat = new THREE.MeshBasicMaterial({ color: 0x17150f });
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.03), statusMat);
    statusBar.position.set(rx, surfY + 0.45, dz + 0.478);
    group.add(statusBar);

    // tall glass holo panel behind
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(1.62, 2.05),
      new THREE.MeshBasicMaterial({
        map: panelTexture(agent.panel),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    panel.position.set(rx + 0.42, surfY + 1.2, rz - 1.05);
    panel.rotation.y = -0.3;
    group.add(panel);

    robots.push({
      id: agent.id,
      name: agent.name,
      station: def.id,
      stationTitle: def.floorText,
      accentCss: def.accentCss,
      outputs: agent.out,
      ...r,
      panel,
      panelMat: panel.material,
      padRim,
      pulseRing,
      statusMat,
      task: null,
      taskMax: 0,
      taskProgress: 0,
      pulse: 0,
      external: false,
    });
  });

  const text = floorText(def.floorText, def.textW || 5.4);
  text.position.set(def.textX - def.x, 0.035, def.textZ - def.z);
  group.add(text);

  group.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { group, robots, edge, edgeLow, platformMat, underGlow, focus: focusFor(def) };
}

function focusFor(def) {
  const presets = {
    learning: { target: [-5.0, 1.25, -4.6], yaw: -0.42, pitch: 0.68, dist: 13.2 },
    research: { target: [5.0, 1.25, -4.6], yaw: -0.42, pitch: 0.68, dist: 13.2 },
    knowledge: { target: [-4.5, 1.15, 4.9], yaw: -0.42, pitch: 0.66, dist: 12 },
    automation: { target: [4.5, 1.15, 4.9], yaw: -0.42, pitch: 0.66, dist: 12 },
  };
  return presets[def.id];
}

/* ------------------------------------------------------------------ */
/* core platform — raised square pad under the brain cloud             */
/* ------------------------------------------------------------------ */

function makeCorePlatform() {
  const group = new THREE.Group();
  const W = 6.6;
  const D = 6.6;
  const H = 0.55;
  const R = 0.8;

  const shadow = contactShadow(W + 3.6, D + 3.6, 0.55);
  shadow.position.y = 0.004;
  group.add(shadow);

  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x151310,
    roughness: 0.6,
    metalness: 0.2,
    emissive: 0x151310,
    emissiveIntensity: 0.2,
  });
  const skirt = slab(W + 0.5, D + 0.5, R + 0.1, 0.2, skirtMat);
  group.add(skirt);

  const platMat = new THREE.MeshStandardMaterial({
    color: 0x1c1915,
    roughness: 0.55,
    metalness: 0.2,
    emissive: 0x1c1915,
    emissiveIntensity: 0.15,
  });
  const plat = slab(W, D, R, H, platMat);
  group.add(plat);

  const topMat = new THREE.MeshStandardMaterial({
    color: 0x24201a,
    roughness: 0.5,
    metalness: 0.2,
    emissive: 0xe0613e,
    emissiveIntensity: 0.08,
  });
  const top = slab(W - 0.8, D - 0.8, R - 0.25, 0.06, topMat);
  top.position.y = H;
  group.add(top);
  const surfY = H + 0.115;

  // cream + coral bevel edges on the ink pad
  group.add(shapeOutline(W, D, R, H + 0.105, 0xf4f2ec, 1));
  group.add(shapeOutline(W - 0.8, D - 0.8, R - 0.25, H + 0.125, C.magenta, 0.8));
  group.add(shapeOutline(W + 0.5, D + 0.5, R + 0.1, 0.265, C.neon, 0.7));

  // inner circuit square
  group.add(shapeOutline(W - 2.1, D - 2.1, 0.5, surfY + 0.01, 0xf4f2ec, 0.3));

  const underGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 1.8, D * 1.8),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(224,97,62,0.6)'),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.y = 0.03;
  group.add(underGlow);

  // energy rings orbiting the cloud
  const rings = [];
  for (const [ry, rad, tilt, col] of [
    [2.3, 2.55, 0.12, C.neon],
    [3.35, 2.0, -0.16, C.magenta],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.026, 8, 72),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      })
    );
    ring.rotation.x = Math.PI / 2 + tilt;
    ring.position.y = ry;
    group.add(ring);
    rings.push(ring);
  }

  // light column rising from the pad into the cloud
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 2.6, 5.0, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xe0613e,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beam.position.y = 3.05;
  group.add(beam);

  group.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { group, rings, beam };
}

/* ------------------------------------------------------------------ */
/* paths + flow dots                                                   */
/* ------------------------------------------------------------------ */

function ribbon(curve, width, color, opacity) {
  const N = 48;
  const pts = curve.getPoints(N);
  const pos = [];
  const idx = [];
  const sideVec = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t =
      i < N ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1]);
    sideVec.set(-t.z, 0, t.x).normalize().multiplyScalar(width / 2);
    pos.push(p.x + sideVec.x, p.y + 0.004, p.z + sideVec.z);
    pos.push(p.x - sideVec.x, p.y + 0.004, p.z - sideVec.z);
    if (i < pts.length - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  for (const s of [-1, 1]) {
    const railPts = pts.map((p, i) => {
      const t =
        i < N ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1]);
      sideVec.set(-t.z, 0, t.x).normalize().multiplyScalar((width / 2) * s);
      return new THREE.Vector3(p.x + sideVec.x, p.y + 0.008, p.z + sideVec.z);
    });
    mesh.add(neonLine(railPts, color, Math.min(1, opacity * 2.6)));
  }
  return mesh;
}

function diamondNode(x, z, size = 0.3, color = 0x17150f, opacity = 0.95) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = Math.PI / 4;
  m.position.set(x, 0.045, z);
  return m;
}

function makePaths() {
  const group = new THREE.Group();
  const flows = [];

  // main floor track running between the two bench rows, bending into the core pad
  const trackCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-12.2, 0.03, 0.85),
      new THREE.Vector3(2.0, 0.03, 0.85),
      new THREE.Vector3(8.2, 0.03, 0.85),
      new THREE.Vector3(9.9, 0.03, 0.55),
      new THREE.Vector3(10.6, 0.03, -0.1),
    ],
    false,
    'catmullrom',
    0.08
  );
  group.add(ribbon(trackCurve, 0.46, 0xe0613e, 0.2));
  group.add(neonLine(trackCurve.getPoints(72), 0x17150f, 0.45));

  // side track along the core pad's left edge
  const track2 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(9.7, 0.03, -6.6),
      new THREE.Vector3(9.7, 0.03, -1.4),
      new THREE.Vector3(10.5, 0.03, -0.8),
    ],
    false,
    'catmullrom',
    0.1
  );
  group.add(ribbon(track2, 0.38, 0xe0613e, 0.16));
  group.add(neonLine(track2.getPoints(40), 0x17150f, 0.35));

  // spur from the main track out to the library shelf's base conduit
  const shelfSpur = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-12.2, 0.03, 0.85),
      new THREE.Vector3(-13.2, 0.03, 0.85),
      new THREE.Vector3(-13.8, 0.03, 0.84),
      new THREE.Vector3(-14.06, 0.03, 0.82),
    ],
    false,
    'catmullrom',
    0.08
  );
  group.add(ribbon(shelfSpur, 0.38, 0xe0613e, 0.18));
  group.add(neonLine(shelfSpur.getPoints(40), 0x17150f, 0.4));

  // white diamond nodes along the tracks
  for (const x of [-10.8, -8.0, -6.1, -3.4, -1.2, 2.3, 4.6, 7.0]) group.add(diamondNode(x, 0.85, 0.34));
  for (const z of [-5.8, -3.7]) group.add(diamondNode(9.7, z, 0.3));
  for (const x of [-12.2, -13.2, -13.8]) group.add(diamondNode(x, 0.85, 0.3));
  group.add(diamondNode(-14.04, 0.82, 0.32, 0xe0613e, 0.9));

  // branch taps from each bench + chief onto the main track
  for (const bx of [-5.0, 5.0]) {
    group.add(neonLine([new THREE.Vector3(bx, 0.028, -2.1), new THREE.Vector3(bx, 0.028, 0.76)], 0xc74e2f, 0.55));
    group.add(diamondNode(bx, 0.85, 0.28));
  }
  for (const bx of [-4.5, 4.5]) {
    group.add(neonLine([new THREE.Vector3(bx, 0.028, 2.45), new THREE.Vector3(bx, 0.028, 0.94)], 0xc74e2f, 0.55));
    group.add(diamondNode(bx, 0.85, 0.28));
  }
  group.add(neonLine([new THREE.Vector3(0, 0.028, 3.6), new THREE.Vector3(0, 0.028, 0.94)], 0xd99a12, 0.7));
  group.add(diamondNode(0, 0.85, 0.3, 0xd99a12));

  // energy flows: each bench feeds the main track toward the core pad
  const flowSpecs = [
    [[-5.0, 0.06, -2.2], [-5.0, 0.06, 0.85], [-1.2, 0.06, 0.85], [2.3, 0.06, 0.85], [7.0, 0.06, 0.85], [9.9, 0.06, 0.55], [10.6, 0.06, -0.1]],
    [[-4.5, 0.06, 2.5], [-4.5, 0.06, 0.85], [-1.2, 0.06, 0.85], [2.3, 0.06, 0.85], [7.0, 0.06, 0.85], [9.9, 0.06, 0.55], [10.6, 0.06, -0.1]],
    [[5.0, 0.06, -2.2], [5.0, 0.06, 0.85], [7.0, 0.06, 0.85], [9.9, 0.06, 0.55], [10.6, 0.06, -0.1]],
    [[4.5, 0.06, 2.5], [4.5, 0.06, 0.85], [7.0, 0.06, 0.85], [9.9, 0.06, 0.55], [10.6, 0.06, -0.1]],
    [[0, 0.06, 3.6], [0, 0.06, 0.85], [2.3, 0.06, 0.85], [7.0, 0.06, 0.85], [9.9, 0.06, 0.55], [10.6, 0.06, -0.1]],
    [[-14.04, 0.06, 0.82], [-13.2, 0.06, 0.85], [-8.0, 0.06, 0.85], [-1.2, 0.06, 0.85], [2.3, 0.06, 0.85], [7.0, 0.06, 0.85], [9.9, 0.06, 0.55], [10.6, 0.06, -0.1]],
  ];
  const curves = [];
  for (const pts of flowSpecs) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.04);
    curves.push(curve);
    const count = Math.max(2, Math.round(curve.getLength() / 5.2));
    for (let k = 0; k < count; k++) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x17150f })
      );
      dot.add(glowSprite(C.neon, 0.9, 0.5));
      group.add(dot);
      flows.push({ dot, curve, offset: k / count });
    }
  }

  // brain → library shelf delivery arc (bookshelf holds the final outputs)
  const wallCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(12.3, 1.15, -0.9),
      new THREE.Vector3(9.0, 2.9, -2.6),
      new THREE.Vector3(2.5, 3.7, -4.2),
      new THREE.Vector3(-5.5, 3.9, -3.2),
      new THREE.Vector3(-10.4, 3.8, -1.4),
      new THREE.Vector3(-13.0, 4.1, 0.3),
      new THREE.Vector3(-14.06, 4.6, 0.8),
    ],
    false,
    'catmullrom',
    0.18
  );
  group.add(ribbon(wallCurve, 0.26, 0xe0613e, 0.13));
  group.add(neonLine(wallCurve.getPoints(72), 0x17150f, 0.28));

  return { group, flows, curves, wallCurve };
}

/* ------------------------------------------------------------------ */
/* energy motes                                                        */
/* ------------------------------------------------------------------ */

function makeMotes() {
  const count = 110;
  const rnd = mulberry(77);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.6 + rnd() * 3.4;
    positions[i * 3] = 13.4 + Math.sin(a) * r;
    positions[i * 3 + 1] = 0.7 + rnd() * 5.6;
    positions[i * 3 + 2] = -0.6 + Math.cos(a) * r;
    seeds[i] = 0.25 + rnd() * 0.4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.06,
    color: 0x6f6a5f,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    sizeAttenuation: true,
  });
  return { pts: new THREE.Points(geo, mat), seeds };
}

/* ------------------------------------------------------------------ */
/* build                                                               */
/* ------------------------------------------------------------------ */

export function buildWorld(scene) {
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.FogExp2(0xf4f2ec, 0.012);

  const world = {
    stations: {},
    robots: [],
    update: () => {},
    rays: [],
    focus: {},
  };

  /* lights */
  scene.add(new THREE.AmbientLight(0xfff8f0, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(6, 20, 12);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -28;
  key.shadow.camera.right = 28;
  key.shadow.camera.top = 24;
  key.shadow.camera.bottom = -24;
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 60;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9c7, 0.6);
  rim.position.set(-12, 10, -14);
  scene.add(rim);
  const p1 = new THREE.PointLight(0xffb394, 30, 48, 1.8);
  p1.position.set(13.4, 6, 0.6);
  scene.add(p1);
  const p2 = new THREE.PointLight(0xffe0b0, 18, 42, 1.8);
  p2.position.set(-11, 5, 3);
  scene.add(p2);
  const p3 = new THREE.PointLight(0xd6e4ff, 14, 38, 1.8);
  p3.position.set(5, 5, 7);
  scene.add(p3);

  // per-zone accent lighting + core underlight
  for (const [zx, zy, zz, col, inten, dist] of [
    [-5.0, 3.0, -4.9, 0x3b6bff, 5, 10],
    [5.0, 3.0, -4.9, 0xe0613e, 5, 10],
    [-4.5, 3.0, 5.0, 0xe2568b, 4, 10],
    [4.5, 3.0, 5.0, 0xd99a12, 4, 10],
    [13.4, 2.4, -0.6, 0xe0613e, 10, 12],
    [0, 2.0, 4.9, 0xd99a12, 4, 9],
  ]) {
    const zl = new THREE.PointLight(col, inten, dist, 2);
    zl.position.set(zx, zy, zz);
    scene.add(zl);
  }

  /* ground deck */
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xfaf8f3,
    roughness: 0.75,
    metalness: 0.02,
  });
  const deck = slab(34, 19.6, 3.0, 0.5, deckMat);
  deck.position.set(1.5, -0.55, 1.0);
  deck.receiveShadow = true;
  scene.add(deck);

  const deckRim = shapeOutline(34, 19.6, 3.0, 0.015, 0x17150f, 0.55);
  deckRim.position.set(1.5, 0, 1.0);
  scene.add(deckRim);
  const deckRim2 = shapeOutline(33.2, 18.8, 2.8, 0.02, 0x17150f, 0.25);
  deckRim2.position.set(1.5, 0, 1.0);
  scene.add(deckRim2);

  // corner beacons framing the deck
  for (const [bx, bz] of [[-14.7, -7.9], [17.6, -7.9], [-14.7, 9.9], [17.6, 9.9]]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 1.7, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x1c1915, roughness: 0.5, metalness: 0.15, emissive: 0x151310, emissiveIntensity: 0.15 })
    );
    post.position.set(bx, 0.8, bz);
    post.castShadow = true;
    scene.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), new THREE.MeshBasicMaterial({ color: C.neon }));
    cap.position.set(bx, 1.72, bz);
    scene.add(cap);
  }

  // deck dot grid (textured so it clips to the rounded deck) — padho paper dots
  const gridTex = canvasTex(1024, 720, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    roundedRectPath(ctx, 0, 0, w, h, 74);
    ctx.clip();
    ctx.fillStyle = 'rgba(23,21,15,0.22)';
    for (let y = 15; y < h; y += 30) {
      for (let x = 15; x < w; x += 30) {
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  });
  const gridPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(33.8, 19.4),
    new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    })
  );
  gridPlane.rotation.x = -Math.PI / 2;
  gridPlane.position.set(1.5, 0.006, 1.0);
  scene.add(gridPlane);

  // deck sheen
  const sheen = new THREE.Mesh(
    new THREE.PlaneGeometry(31, 17.5),
    new THREE.MeshBasicMaterial({
      map: glowTexture('rgba(224,97,62,0.35)'),
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })
  );
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.set(2.2, 0.02, 1.4);
  scene.add(sheen);

  /* media wall */
  const { wall, cards: wallCards, flare: wallFlare } = makeMediaWall();
  wall.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(wall);

  /* office walls — back, left and right sides (front open) */
  const officeWalls = makeOfficeWalls();
  scene.add(officeWalls.group);

  world.setWallPapers = (papers = []) => {
    wallCards.forEach((card, i) => {
      const mesh = card.children[0];
      const p = papers[i];
      if (p) repaintCard(mesh, paperCardSpec(p, i), i);
      else repaintCard(mesh, CARD_SPECS[i % CARD_SPECS.length], i);
    });
  };

  /* stations */
  for (const def of STATION_DEFS) {
    const st = makeStation(def);
    scene.add(st.group);
    world.stations[def.id] = st;
    for (const r of st.robots) world.robots.push(r);

    // ray target (invisible plate just above platform)
    const ray = new THREE.Mesh(
      new THREE.BoxGeometry(def.w, 2.6, def.d),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    ray.position.set(def.x, 1.3, def.z);
    ray.userData.focusId = def.id;
    scene.add(ray);
    world.rays.push(ray);

    // per-agent hover/click targets for workstation selection
    for (const r of st.robots) {
      const aray = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.3, 1.5),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      aray.position.set(def.x + r.root.position.x, r.root.position.y + 1.0, def.z + r.root.position.z);
      aray.userData.focusId = 'agent';
      aray.userData.agentId = r.id;
      scene.add(aray);
      world.rays.push(aray);
    }
  }

  /* core platform + brain cloud (right side) */
  const core = makeCorePlatform();
  core.group.position.set(13.4, 0, -0.6);
  scene.add(core.group);

  /* chief orchestrator in the middle of the front row */
  const chief = makeChief();
  chief.group.position.set(0, 0, 4.9);
  chief.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(chief.group);
  world.special = { chief };

  const brain = makeBrain();
  brain.group.position.set(13.4, 3.75, -0.6);
  brain.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshStandardMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(brain.group);
  world.special.brain = brain;

  const brainLight = new THREE.PointLight(0xffc7b0, 6, 16, 2);
  brainLight.position.set(13.4, 5.2, 0.9);
  scene.add(brainLight);

  // core platform click target -> brain view
  const citRay = new THREE.Mesh(
    new THREE.CylinderGeometry(3.5, 3.5, 6.6, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  citRay.position.set(13.4, 3.3, -0.6);
  citRay.userData.focusId = 'brain';
  scene.add(citRay);
  world.rays.push(citRay);

  /* floor tracks + flow dots */
  const { group: routes, flows, curves: flowCurves, wallCurve } = makePaths();
  scene.add(routes);

  /* live flow pulses: station → brain, brain → media wall (driven by real tasks only) */
  const STATION_FLOW = { learning: 0, assessment: 0, knowledge: 1, research: 2, monitoring: 2, automation: 3, chief: 4, orchestrator: 4 };
  const pulses = [];
  let brainBoost = 0;
  let wallFlash = 0;
  const _flashV = new THREE.Vector3();
  const _flashQ = new THREE.Quaternion();
  const _flashOff = new THREE.Vector3();

  world.pulseFlow = (stationOrAgent) => {
    const idx = STATION_FLOW[stationOrAgent] ?? 4;
    const curve = flowCurves[idx];
    if (!curve) return;
    for (let k = 0; k < 3; k++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0x17150f }));
      dot.add(glowSprite(C.neon, 1.15, 0.68));
      dot.visible = false;
      routes.add(dot);
      pulses.push({ dot, curve, p: -k * 0.07 - 0.02, speed: 0.5 + k * 0.04, kind: 'core' });
    }
  };

  world.deliverToWall = () => {
    for (let k = 0; k < 3; k++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe0613e }));
      dot.add(glowSprite(0xff8a5c, 1.6, 0.78));
      dot.visible = false;
      routes.add(dot);
      pulses.push({ dot, curve: wallCurve, p: -k * 0.06 - 0.02, speed: 0.55 + k * 0.04, kind: 'wall' });
    }
  };

  world.getFlowState = () => ({ brainBoost, wallFlash, pulses: pulses.length });

  /* energy motes rising around the core */
  const motes = makeMotes();
  scene.add(motes.pts);

  /* source tiles (OpenAlex · Crossref · DOI) bottom-left */
  const social = makeSocialIcons();
  social.group.position.set(-9.0, 0, 9.1);
  scene.add(social.group);

  /* brand disc */
  const disc = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: brandDiscTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  disc.scale.set(1.05, 1.05, 1);
  disc.position.set(-11.5, 1.5, 9.3);
  scene.add(disc);

  /* backdrop */
  const backdrop = makeBackdrop();
  scene.add(backdrop.group);

  /* focus presets */
  world.focus = {
    overview: { target: [1.6, 2.0, 0.5], yaw: -0.55, pitch: 0.62, dist: 34 },
    ...Object.fromEntries(Object.entries(world.stations).map(([id, st]) => [id, st.focus])),
    brain: { target: [13.4, 3.5, -0.6], yaw: -0.5, pitch: 0.7, dist: 13 },
    chief: { target: [0, 1.3, 5.2], yaw: -0.42, pitch: 0.66, dist: 11.5 },
  };

  /* animation */
  let activeId = null;
  let selectedAgentId = null;
  let halted = false;
  const tmpColor = new THREE.Color();
  world.onTaskDone = null;

  world.setActive = (id) => {
    activeId = id;
  };

  world.selectAgent = (id) => {
    selectedAgentId = id;
    if (id) {
      const r = world.robotsById[id];
      if (r) world.setActive(r.station);
    }
    return id ? world.robotsById[id] : null;
  };

  world.update = (t, dt) => {
    officeWalls.tick(t);
    // robots: idle + work state + selection + completion pulse; halted = powered down
    for (const r of world.robots) {
      const { body, head, ring, halo } = r.parts;
      r.haltK = (r.haltK || 0) + ((halted ? 1 : 0) - (r.haltK || 0)) * Math.min(1, dt * 5);
      const hk = r.haltK;
      const working = !halted && r.working > 0;
      const speed = 1.6 + (working ? 4.2 : 0);
      const bob = Math.sin(t * speed + r.phase) * (working ? 0.055 : 0.032) * (1 - hk);
      body.position.y = 0.02 + bob;
      if (r.parts.laptop) {
        // look down at the screen, hands tap on the keyboard; head slumps when halted
        head.rotation.x += ((halted ? 0.62 : working ? 0.28 : 0.16) - head.rotation.x) * Math.min(1, dt * 4);
        for (let hi = 0; hi < r.parts.hands.length; hi++) {
          const h = r.parts.hands[hi];
          const b = h.userData.base;
          const tap = Math.max(0, Math.sin(t * (working ? 14 : 7) + hi * 2.3 + r.phase)) ** 2;
          const px = b.x + Math.sin(t * (working ? 5.2 : 2.6) + hi * 1.9 + r.phase) * (working ? 0.04 : 0.024);
          const py = b.y - tap * (working ? 0.034 : 0.02);
          const pz = b.z + Math.cos(t * (working ? 3.1 : 1.9) + hi * 1.3) * (working ? 0.022 : 0.012);
          h.position.set(px + (b.x - px) * hk, py + (b.y - py) * hk, pz + (b.z - pz) * hk);
        }
      }
      head.rotation.z = Math.sin(t * speed * 0.8 + r.phase) * 0.05 * (1 - hk);
      head.rotation.y = Math.sin(t * 0.5 + r.phase) * 0.12 * (1 - hk);
      ring.rotation.z = (t * 0.6 + r.phase) * (1 - hk);
      ring.material.opacity = (0.55 + Math.sin(t * 2 + r.phase) * 0.2) * (1 - hk) + 0.03 * hk;
      const selected = selectedAgentId === r.id;
      halo.material.opacity =
        (0.1 + Math.sin(t * 2.4 + r.phase) * 0.03 + (working ? 0.05 : 0) + (selected ? 0.03 : 0)) * (1 - hk) + 0.015 * hk;
      if (working) {
        if (!r.external) {
          r.working -= dt;
          if (r.working <= 0) {
            r.working = 0;
            r.pulse = 1;
            r.task = '✓ Task complete';
            if (world.onTaskDone) world.onTaskDone(r);
          }
        }
      }
      if (halted) r.pulse = 0;

      // workstation pad ring: green while working, magenta when selected, dark when halted
      const ringTarget = halted ? 0x241f18 : selected ? C.magenta : working ? C.green : C.neonSoft;
      r.padRim.material.color.lerp(tmpColor.set(ringTarget), 0.1);
      r.padRim.material.opacity = halted
        ? 0.2
        : selected
          ? 0.95
          : working
            ? 0.85
            : 0.5 + Math.sin(t * 2 + r.phase) * 0.15;
      r.padRim.rotation.z = (t * (selected ? 1.6 : 0.4) + r.phase) * (1 - hk);

      // console status LED
      r.statusMat.color.lerp(tmpColor.set(halted ? 0x3a1710 : working ? C.green : 0x17150f), 0.14);

      // chest light, antenna tip and body glow power down with the robot
      if (r.parts.chest) r.parts.chest.material.color.lerp(tmpColor.set(halted ? 0x453d33 : 0xffffff), 0.08);
      if (r.parts.tip) r.parts.tip.material.color.lerp(tmpColor.set(halted ? 0x3d372f : r.parts.tipColor), 0.08);
      if (r.parts.torso) r.parts.torso.material.emissiveIntensity = 0.22 * (1 - hk) + 0.02 * hk;

      // completion pulse ring expands + fades
      if (r.pulse > 0) {
        r.pulse -= dt * 0.85;
        const p = 1 - Math.max(r.pulse, 0);
        r.pulseRing.visible = true;
        r.pulseRing.scale.setScalar(0.5 + p * 2.3);
        r.pulseRing.material.opacity = 0.9 * (1 - p);
      } else {
        r.pulseRing.visible = false;
      }

      // holo panel: brighter when selected, powered down when halted
      const pOp = halted ? 0.18 : selected ? 1 : 0.92;
      r.panelMat.opacity += (pOp - r.panelMat.opacity) * 0.1;
    }

    // chief ring + typing on the dais laptop (slumps + freezes when halted)
    chief.haltK = (chief.haltK || 0) + ((halted ? 1 : 0) - (chief.haltK || 0)) * Math.min(1, dt * 5);
    const chk = chief.haltK;
    chief.ring.rotation.z = (t * 0.9) * (1 - chk);
    chief.ring.position.y = 1.5 + Math.sin(t * 1.2) * 0.05 * (1 - chk);
    {
      const cp = chief.robot.parts;
      if (cp.laptop) {
        cp.head.rotation.x += ((halted ? 0.62 : 0.2) - cp.head.rotation.x) * Math.min(1, dt * 4);
        for (let hi = 0; hi < cp.hands.length; hi++) {
          const h = cp.hands[hi];
          const b = h.userData.base;
          const tap = Math.max(0, Math.sin(t * 11 + hi * 2.3 + 1.1)) ** 2;
          const px = b.x + Math.sin(t * 4.4 + hi * 1.9) * 0.034;
          const py = b.y - tap * 0.034;
          const pz = b.z + Math.cos(t * 2.8 + hi * 1.3) * 0.02;
          h.position.set(px + (b.x - px) * chk, py + (b.y - py) * chk, pz + (b.z - pz) * chk);
        }
      }
      if (cp.chest) cp.chest.material.color.lerp(tmpColor.set(halted ? 0x453d33 : 0xffffff), 0.08);
      if (cp.tip) cp.tip.material.color.lerp(tmpColor.set(halted ? 0x3d372f : cp.tipColor), 0.08);
      if (cp.torso) cp.torso.material.emissiveIntensity = 0.22 * (1 - chk) + 0.02 * chk;
      if (cp.halo) cp.halo.material.opacity = 0.45 * (1 - chk) + 0.01;
    }

    if (!halted) {
      // core platform energy
      core.rings[0].rotation.z = t * 0.55;
      core.rings[1].rotation.z = -t * 0.4;
      core.beam.material.opacity = 0.045 + Math.sin(t * 1.3) * 0.015;

      // brain cloud
      brain.brain.rotation.y = Math.sin(t * 0.25) * 0.16;
      brain.brain.position.y = Math.sin(t * 0.9) * 0.07;
      brain.glow.material.opacity = 0.16 + Math.sin(t * 1.6) * 0.04 + brainBoost * 0.24;
      brain.sparks.rotation.y = -t * 0.12;
      brain.sparks.children.forEach((s, i) => {
        s.position.y += Math.sin(t * 2 + i) * 0.0006;
      });
      brain.bolts.forEach((b, i) => {
        b.material.opacity = Math.min(1, 0.7 + Math.sin(t * (3.2 + i * 0.9) + i * 1.7) * 0.25 + brainBoost * 0.35);
        b.rotation.z += Math.sin(t * (1.2 + i * 0.4)) * 0.0008;
      });
      brainBoost = Math.max(0, brainBoost - dt * 1.4);
      wallFlash = Math.max(0, wallFlash - dt * 0.7);

      // energy motes drift upward around the core
      const mpos = motes.pts.geometry.attributes.position;
      for (let i = 0; i < motes.seeds.length; i++) {
        let y = mpos.getY(i) + dt * motes.seeds[i];
        if (y > 6.8) y = 0.15;
        mpos.setY(i, y);
      }
      mpos.needsUpdate = true;

      // flow dots
      for (const f of flows) {
        const p = (t * 0.09 + f.offset) % 1;
        f.dot.position.copy(f.curve.getPoint(p));
      }

      // live pulses fed by real task events
      for (let i = pulses.length - 1; i >= 0; i--) {
        const pu = pulses[i];
        pu.p += dt * pu.speed;
        if (pu.p < 0) continue;
        pu.dot.visible = true;
        if (pu.p >= 1) {
          routes.remove(pu.dot);
          pu.dot.geometry.dispose();
          pu.dot.material.dispose();
          if (pu.kind === 'core') brainBoost = 1;
          else wallFlash = 1;
          pulses.splice(i, 1);
          continue;
        }
        pu.dot.position.copy(pu.curve.getPoint(pu.p));
      }

      // busy robots keep streaming pulses along their track toward the brain
      for (const r of world.robots) {
        if (!(r.external || r.working > 0)) {
          r._flowT = 0;
          continue;
        }
        r._flowT = (r._flowT || 0) + dt;
        if (r._flowT >= 1.15) {
          r._flowT = 0;
          world.pulseFlow(r.id);
        }
      }
    } else {
      brainBoost = 0;
      wallFlash = 0;
    }

    // library shelf landing flash on the newest delivered card
    const flashCard = wallCards[0];
    if (flashCard) {
      flashCard.scale.setScalar(1 + wallFlash * 0.05);
      flashCard.getWorldPosition(_flashV);
      flashCard.getWorldQuaternion(_flashQ);
      wallFlare.position.copy(_flashV).add(_flashOff.set(0, 0, -0.1).applyQuaternion(_flashQ));
      wallFlare.quaternion.copy(_flashQ);
    }
    wallFlare.material.opacity = halted ? 0 : wallFlash * 0.7;

    if (!halted) {
      // social bob
      for (const icon of social.icons) {
        icon.position.y = icon.userData.baseY + Math.sin(t * 1.6 + icon.userData.phase) * 0.06;
      }

      // brand disc bob
      disc.position.y = 1.5 + Math.sin(t * 1.3) * 0.08;

      // column drift
      const pos = backdrop.columnsPts.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 0.55;
        if (y < 0) y += 17;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    // active station highlight
    for (const [id, st] of Object.entries(world.stations)) {
      const target = activeId === id ? 1 : 0;
      const base = 0.06 + target * 0.24;
      st.underGlow.material.opacity += (base - st.underGlow.material.opacity) * 0.08;
      const e = activeId === id ? 0.95 : 0.7;
      st.edge.material.opacity += (e - st.edge.material.opacity) * 0.08;
      st.platformMat.emissiveIntensity += ((activeId === id ? 0.14 : 0.04) - st.platformMat.emissiveIntensity) * 0.08;
    }
  };

  world.setHalted = (on) => {
    on = !!on;
    if (halted === on) return;
    halted = on;
    if (!halted) return;
    for (const r of world.robots) {
      r.external = false;
      r.working = 0;
      r.taskProgress = 0;
      r.pulse = 0;
      r._flowT = 0;
      r.task = 'Halted — kill switch';
    }
    brainBoost = 0;
    wallFlash = 0;
    for (const pu of pulses.splice(0)) {
      routes.remove(pu.dot);
      pu.dot.geometry.dispose();
      pu.dot.material.dispose();
    }
  };

  world.isHalted = () => halted;

  world.setWorking = (robotId, ms, task) => {
    if (halted) return;
    const r = world.robotsById[robotId];
    if (!r) return;
    r.external = false;
    r.working = ms / 1000;
    r.taskMax = r.working;
    if (task) r.task = task;
  };

  // Orchestrator-driven state: the bot stays busy until the real task ends.
  world.setAgentBusy = (robotId, task) => {
    if (halted) return;
    const r = world.robotsById[robotId];
    if (!r) return;
    r.external = true;
    r.working = 1e9;
    r.taskMax = 1e9;
    r.taskProgress = 0;
    r.task = task || 'Working';
  };

  world.setAgentProgress = (robotId, fraction, label) => {
    if (halted) return;
    const r = world.robotsById[robotId];
    if (!r) return;
    r.taskProgress = Math.max(0, Math.min(1, Number(fraction) || 0));
    if (label) r.task = label;
  };

  world.setAgentIdle = (robotId, task, { pulse = false } = {}) => {
    const r = world.robotsById[robotId];
    if (!r) return;
    const was = r.external || r.working > 0;
    r.external = false;
    r.working = 0;
    r.taskProgress = 0;
    r.task = task || null;
    if (was && pulse) r.pulse = 1;
  };

  world.resetAgents = () => {
    for (const r of world.robots) {
      r.external = false;
      r.working = 0;
      r.taskProgress = 0;
      r.task = null;
      r.pulse = 0;
      r._flowT = 0;
    }
    brainBoost = 0;
    wallFlash = 0;
    for (const pu of pulses.splice(0)) {
      routes.remove(pu.dot);
      pu.dot.geometry.dispose();
      pu.dot.material.dispose();
    }
  };

  world.robotsById = Object.fromEntries(world.robots.map((r) => [r.id, r]));

  return world;
}
