// Builds a 3D track: road, kerbs, barriers, terrain, scenery and sky.
import * as THREE from 'three';

export const ROAD_HALF = 8;      // 4 lanes of 4 m
export const WALL = 12.5;        // barrier distance from centre
const STEP = 2;                  // metres between samples

const THEMES = {
  city:   { ground: '#5b6b55', far: '#6f7f66', hills: 6, sky: ['#5aa6e8', '#cfe6f7'], fog: '#c9dcea', scen: 'city', shoulder: '#8a8f94' },
  desert: { ground: '#d9a66a', far: '#c98b52', hills: 30, sky: ['#3f8fd6', '#f5dcb0'], fog: '#efd3a8', scen: 'desert', shoulder: '#caa074' },
  coast:  { ground: '#9fbf6b', far: '#86a85a', hills: 18, sky: ['#3d9be9', '#d8f0ff'], fog: '#cfe7f7', scen: 'coast', shoulder: '#e3d3a5', sea: 1 },
  alpine: { ground: '#6f8f5f', far: '#e9eef3', hills: 90, sky: ['#4d8ed8', '#e3eef8'], fog: '#dfe8f0', scen: 'alpine', shoulder: '#7b7f73' },
  neon:   { ground: '#26262e', far: '#1b1b24', hills: 0, sky: ['#120a2a', '#3a1458'], fog: '#2a1240', scen: 'neon', shoulder: '#3a3a44' },
};

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roadTexture(dark) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = dark ? '#26272b' : '#3b3d42'; g.fillRect(0, 0, w, h);
    const r = rng(7);
    for (let i = 0; i < 2500; i++) { // grain
      const v = 40 + r() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    g.fillStyle = '#f2f2f2';
    g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h);          // edge lines
    for (const x of [w * 0.25, w * 0.5, w * 0.75]) g.fillRect(x - 2.5, 0, 5, h * 0.45); // dashed lanes
  });
}

function kerbTexture() {
  return canvasTex(32, 64, (g, w, h) => {
    g.fillStyle = '#d42020'; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#f4f4f4'; g.fillRect(0, h / 2, w, h / 2);
  });
}

function barrierTexture(theme) {
  return canvasTex(64, 32, (g, w, h) => {
    if (theme === 'neon') { g.fillStyle = '#16161e'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff2bd6'; g.fillRect(0, 4, w, 4); g.fillStyle = '#00e5ff'; g.fillRect(0, h - 8, w, 4); return; }
    g.fillStyle = '#c9ced6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8c939c'; g.fillRect(0, h * 0.45, w, 3);
    g.fillStyle = theme === 'alpine' ? '#f4f4f4' : '#d42020'; g.fillRect(0, 0, w / 2, 5);
  });
}

function checkerTexture() {
  return canvasTex(128, 32, (g, w, h) => {
    const s = 16;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      g.fillStyle = ((x + y) / s) % 2 ? '#111' : '#fff'; g.fillRect(x, y, s, s);
    }
  });
}

function windowTexture(night, neon) {
  return canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = neon ? '#15151d' : night ? '#1a1d26' : '#9aa6b3'; g.fillRect(0, 0, w, h);
    const r = rng(neon ? 3 : 5);
    for (let y = 6; y < h - 4; y += 10) for (let x = 5; x < w - 4; x += 10) {
      const lit = r() < (night ? 0.45 : 0.0);
      if (neon) g.fillStyle = lit ? ['#ff2bd6', '#00e5ff', '#ffd400', '#7a5cff'][r() * 4 | 0] : '#22222c';
      else g.fillStyle = lit ? '#ffd98a' : night ? '#262b38' : (r() < 0.5 ? '#c9e2f5' : '#7f97ad');
      g.fillRect(x, y, 6, 6);
    }
  }, null);
}

// ---------------------------------------------------------------------------

export function buildTrack(def, opts) {
  const theme = THEMES[def.theme];
  const night = opts.time === 2 || def.night;
  const sunset = opts.time === 1 && !def.night;
  const group = new THREE.Group();
  const r = rng(def.id.length * 977 + 13);

  // ---- centre line samples ----
  const ctrl = def.pts.map(p => new THREE.Vector3(p[0], p[2], p[1]));
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
  const len = curve.getLength();
  const N = Math.floor(len / STEP);
  const P = [], T = [], R = [];
  for (let i = 0; i < N; i++) {
    const u = i / N;
    P.push(curve.getPointAt(u));
    const t = curve.getTangentAt(u); T.push(t);
    const fl = new THREE.Vector3(t.x, 0, t.z).normalize();
    R.push(new THREE.Vector3(-fl.z, 0, fl.x));
  }
  // curvature (radians per metre, smoothed) and a safe cornering speed per sample
  const curv = new Float32Array(N), vmax = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = T[(i - 6 + N) % N], b = T[(i + 6) % N];
    const ang = Math.acos(Math.min(1, Math.max(-1, (a.x * b.x + a.z * b.z) / (Math.hypot(a.x, a.z) * Math.hypot(b.x, b.z)))));
    curv[i] = ang / (12 * STEP);
  }
  for (let i = 0; i < N; i++) vmax[i] = Math.min(90, Math.sqrt(19 / Math.max(curv[i], 1e-4)));
  // look ahead so cars brake before the corner
  const vsafe = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let v = 90;
    for (let k = 0; k < 60; k++) { const j = (i + k) % N; v = Math.min(v, Math.sqrt(vmax[j] * vmax[j] + 2 * 9 * k * STEP)); }
    vsafe[i] = v;
  }

  // spatial hash for "how close is this point to the road"
  const CELL = 40, hash = new Map();
  for (let i = 0; i < N; i++) {
    const k = Math.floor(P[i].x / CELL) + ',' + Math.floor(P[i].z / CELL);
    if (!hash.has(k)) hash.set(k, []); hash.get(k).push(i);
  }
  function nearest(x, z, rad = 1) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bd = 1e12;
    for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
      const a = hash.get((cx + dx) + ',' + (cz + dz)); if (!a) continue;
      for (const i of a) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    return [best, Math.sqrt(bd)];
  }

  // ---- bounds ----
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const p of P) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 700;
  minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
  const seaX = theme.sea ? (minX + pad + (maxX - pad)) / 2 + 380 : 1e9;

  // ---- terrain ----
  const GX = 110, GZ = 110;
  const tg = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, GX, GZ);
  tg.rotateX(-Math.PI / 2);
  tg.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const pos = tg.attributes.position, col = new Float32Array(pos.count * 3);
  const cG = new THREE.Color(theme.ground), cF = new THREE.Color(theme.far), cS = new THREE.Color('#e9e2c4'), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const [ni, d] = nearest(x, z, 3);
    const base = ni >= 0 && d < 140 ? P[ni].y : null;
    const noise = (Math.sin(x * 0.006) * Math.cos(z * 0.005) + Math.sin(x * 0.013 + z * 0.011) * 0.5 + 1) * 0.5;
    const far = theme.hills * noise * (1 + Math.max(0, (d || 200) - 60) / 120);
    let h;
    if (base === null) h = far;
    else { const t = Math.min(1, Math.max(0, (d - 16) / 110)); h = (base - 0.25) * (1 - t) + far * t * t + (base * t * (1 - t)); }
    if (x > seaX) h = Math.min(h, -6 - (x - seaX) * 0.05);
    pos.setY(i, h);
    const k = Math.min(1, Math.max(0, (h - 25) / 50));
    tmp.copy(cG).lerp(cF, theme.scen === 'alpine' ? k : Math.min(1, (d || 300) / 400));
    if (theme.sea && x > seaX - 40) tmp.copy(cS);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(terrain);

  if (theme.sea) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 6000), new THREE.MeshPhongMaterial({ color: night ? '#0b2338' : '#1f7fb8', shininess: 80, specular: '#9fd7ff' }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(seaX + 1800, -2.5, (minZ + maxZ) / 2);
    group.add(sea);
  }

  // ---- ribbons along the track ----
  function ribbon(a, b, ya, yb, mat, vScale, closeTex) {
    const v = [], uv = [], idx = [];
    let dist = 0;
    for (let i = 0; i <= N; i++) {
      const j = i % N, p = P[j], rr = R[j];
      if (i > 0) dist += P[(i - 1) % N].distanceTo(p);
      v.push(p.x + rr.x * a, p.y + ya, p.z + rr.z * a, p.x + rr.x * b, p.y + yb, p.z + rr.z * b);
      uv.push(0, dist / vScale, 1, dist / vScale);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); group.add(m); return m;
  }
  const wet = opts.weather === 1;
  const roadMat = new THREE.MeshPhongMaterial({ map: roadTexture(night || wet), shininess: wet ? 90 : 8, specular: wet ? '#8899aa' : '#222222' });
  ribbon(-ROAD_HALF, ROAD_HALF, 0.05, 0.05, roadMat, 16);
  const kerbMat = new THREE.MeshLambertMaterial({ map: kerbTexture() });
  ribbon(-ROAD_HALF - 1.2, -ROAD_HALF, 0.07, 0.07, kerbMat, 4);
  ribbon(ROAD_HALF, ROAD_HALF + 1.2, 0.07, 0.07, kerbMat, 4);
  const shMat = new THREE.MeshLambertMaterial({ color: theme.shoulder });
  ribbon(-WALL, -ROAD_HALF - 1.2, 0.0, 0.03, shMat, 8);
  ribbon(ROAD_HALF + 1.2, WALL, 0.03, 0.0, shMat, 8);
  const barMat = new THREE.MeshLambertMaterial({ map: barrierTexture(def.theme), side: THREE.DoubleSide, emissive: def.theme === 'neon' ? '#ffffff' : '#000000', emissiveIntensity: def.theme === 'neon' ? 0.35 : 0 });
  for (const s of [-1, 1]) {
    const v = [], uv = [], idx = []; let dist = 0;
    for (let i = 0; i <= N; i++) {
      const j = i % N, p = P[j], rr = R[j];
      if (i > 0) dist += P[(i - 1) % N].distanceTo(p);
      const x = p.x + rr.x * WALL * s, z = p.z + rr.z * WALL * s;
      v.push(x, p.y, z, x, p.y + 1.1, z); uv.push(dist / 4, 0, dist / 4, 1);
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, barMat));
  }

  // ---- start line and gantry ----
  {
    const p = P[0], rr = R[0], t = T[0];
    const yaw = Math.atan2(-rr.z, rr.x); // turns local X onto the road's right vector
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 3), new THREE.MeshLambertMaterial({ map: checkerTexture() }));
    line.rotation.x = -Math.PI / 2;
    const lineG = new THREE.Group(); lineG.add(line); lineG.rotation.y = yaw;
    lineG.position.set(p.x, p.y + 0.09, p.z); group.add(lineG);
    const gm = new THREE.MeshLambertMaterial({ color: '#2a2e36' });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 0.8), gm);
      post.position.set(p.x + rr.x * (WALL - 0.5) * s, p.y + 4, p.z + rr.z * (WALL - 0.5) * s); group.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(WALL * 2, 1.6, 0.8), new THREE.MeshLambertMaterial({ map: checkerTexture(), emissive: '#222', }));
    beam.position.set(p.x, p.y + 8, p.z); beam.rotation.y = yaw; group.add(beam);
  }

  // ---- scenery ----
  const free = (x, z, need) => nearest(x, z, 2)[1] > need;
  const place = (count, minD, maxD, fn) => {
    let tries = 0, made = 0;
    while (made < count && tries < count * 8) {
      tries++;
      const i = r() * N | 0, side = r() < 0.5 ? -1 : 1, d = minD + r() * (maxD - minD);
      const x = P[i].x + R[i].x * d * side, z = P[i].z + R[i].z * d * side;
      if (x > seaX - 30) continue;
      if (!free(x, z, minD - 1)) continue;
      fn(x, P[i].y, z, i, side); made++;
    }
  };
  const dummy = new THREE.Object3D();
  function instanced(geo, mat, list) {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, k) => {
      dummy.position.set(o.x, o.y, o.z); dummy.rotation.set(0, o.ry || 0, 0); dummy.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
      dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix);
      if (o.c) m.setColorAt(k, new THREE.Color(o.c));
    });
    group.add(m);
  }
  const groundY = (x, z) => { const [i, d] = nearest(x, z, 2); return i >= 0 && d < 60 ? P[i].y - 0.3 : 0; };

  const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  const scen = theme.scen;
  if (scen === 'city' || scen === 'neon') {
    const bl = [], winTex = windowTexture(night, scen === 'neon');
    place(scen === 'neon' ? 260 : 220, 22, 120, (x, y, z, i) => {
      const h = 14 + r() ** 2 * (scen === 'neon' ? 110 : 70), w = 12 + r() * 16;
      bl.push({ x, y: groundY(x, z) + h / 2, z, sx: w, sy: h, sz: w * (0.7 + r() * 0.6), ry: Math.atan2(R[i].x, R[i].z),
        c: scen === 'neon' ? ['#ffffff', '#d8c8ff', '#c8f4ff'][r() * 3 | 0] : ['#ffffff', '#e8e0d0', '#d0dde8', '#f0e6e0'][r() * 4 | 0] });
    });
    winTex.repeat.set(1, 1);
    const bm = new THREE.MeshLambertMaterial({ map: winTex, emissive: night ? '#ffffff' : '#000000', emissiveMap: night ? winTex : null, emissiveIntensity: night ? 0.9 : 0 });
    instanced(new THREE.BoxGeometry(1, 1, 1), bm, bl);
    // street lights
    const poles = [], lamps = [];
    for (let i = 0; i < N; i += 18) for (const s of [-1, 1]) {
      const x = P[i].x + R[i].x * (WALL + 1) * s, z = P[i].z + R[i].z * (WALL + 1) * s;
      poles.push({ x, y: P[i].y + 4, z });
      lamps.push({ x: x - R[i].x * 2 * s, y: P[i].y + 8, z: z - R[i].z * 2 * s });
    }
    instanced(new THREE.CylinderGeometry(0.15, 0.2, 8, 6), new THREE.MeshLambertMaterial({ color: '#555b63' }), poles);
    instanced(new THREE.BoxGeometry(1.6, 0.3, 0.6), glowMat(night ? (scen === 'neon' ? '#ff9af0' : '#fff1c4') : '#d9dde2'), lamps);
    if (scen === 'neon') { // neon signs
      const signs = [];
      place(90, 16, 30, (x, y, z, i) => signs.push({ x, y: groundY(x, z) + 6 + r() * 14, z, sx: 6 + r() * 6, sy: 1.2, sz: 0.4, ry: Math.atan2(R[i].x, R[i].z), c: ['#ff2bd6', '#00e5ff', '#ffd400', '#39ff6a'][r() * 4 | 0] }));
      instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), signs);
    }
    // a few trees in the city
    if (scen === 'city') {
      const tr = [], tc = [];
      place(140, 15, 20, (x, y, z) => { const gy = groundY(x, z); tr.push({ x, y: gy + 1.5, z }); tc.push({ x, y: gy + 4.5, z, sx: 1 + r() * 0.5, sy: 1 + r() * 0.5, sz: 1 + r() * 0.5 }); });
      instanced(new THREE.CylinderGeometry(0.25, 0.35, 3, 6), new THREE.MeshLambertMaterial({ color: '#6b4a2b' }), tr);
      instanced(new THREE.IcosahedronGeometry(2.6, 0), new THREE.MeshLambertMaterial({ color: '#3f8a3a', flatShading: true }), tc);
    }
  }
  if (scen === 'desert') {
    const rocks = [], cacti = [], arms = [];
    place(160, 18, 260, (x, y, z) => { const s = 4 + r() * (r() < 0.2 ? 40 : 12); rocks.push({ x, y: groundY(x, z) + s * 0.3, z, sx: s, sy: s * (0.6 + r() * 1.2), sz: s * (0.7 + r()), ry: r() * 6 }); });
    instanced(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#b5582f', flatShading: true }), rocks);
    place(220, 15, 90, (x, y, z) => { const gy = groundY(x, z), h = 3 + r() * 4; cacti.push({ x, y: gy + h / 2, z, sy: h / 4 }); arms.push({ x: x + 0.7, y: gy + h * 0.6, z, sy: 0.3 }); });
    const cm = new THREE.MeshLambertMaterial({ color: '#3f7f3a' });
    instanced(new THREE.CylinderGeometry(0.45, 0.5, 4, 7), cm, cacti);
    instanced(new THREE.CylinderGeometry(0.3, 0.3, 4, 6), cm, arms);
  }
  if (scen === 'coast') {
    const tr = [], fr = [], houses = [];
    place(220, 14, 40, (x, y, z) => { const gy = groundY(x, z), h = 7 + r() * 5; tr.push({ x, y: gy + h / 2, z, sy: h / 8, ry: r() * 0.3 }); fr.push({ x, y: gy + h, z, ry: r() * 6 }); });
    instanced(new THREE.CylinderGeometry(0.22, 0.35, 8, 6), new THREE.MeshLambertMaterial({ color: '#8a6a45' }), tr);
    instanced(new THREE.ConeGeometry(3.2, 1.6, 7), new THREE.MeshLambertMaterial({ color: '#2f9a45', flatShading: true }), fr);
    place(70, 30, 120, (x, y, z, i) => { const h = 5 + r() * 6; houses.push({ x, y: groundY(x, z) + h / 2, z, sx: 9 + r() * 6, sy: h, sz: 9 + r() * 6, ry: Math.atan2(R[i].x, R[i].z), c: ['#ffffff', '#ffe9c7', '#cfe8ff', '#ffd1d1'][r() * 4 | 0] }); });
    instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff' }), houses);
  }
  if (scen === 'alpine') {
    const pines = [], trunks = [];
    place(420, 15, 160, (x, y, z) => { const gy = groundY(x, z), s = 0.8 + r() * 0.9; pines.push({ x, y: gy + 5 * s, z, sx: s, sy: s, sz: s }); trunks.push({ x, y: gy + 0.8, z }); });
    instanced(new THREE.ConeGeometry(2.4, 8, 7), new THREE.MeshLambertMaterial({ color: '#1f5a35', flatShading: true }), pines);
    instanced(new THREE.CylinderGeometry(0.25, 0.3, 1.6, 5), new THREE.MeshLambertMaterial({ color: '#5a3d24' }), trunks);
    // distant snowy peaks
    const peaks = [];
    for (let k = 0; k < 26; k++) {
      const a = k / 26 * Math.PI * 2, dd = 900 + r() * 300, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      peaks.push({ x: cx + Math.cos(a) * dd, y: 0, z: cz + Math.sin(a) * dd, sx: 180 + r() * 160, sy: 220 + r() * 220, sz: 180 + r() * 160 });
    }
    const pg = new THREE.ConeGeometry(1, 1, 6); pg.translate(0, 0.5, 0);
    const pc = new Float32Array(pg.attributes.position.count * 3);
    for (let i = 0; i < pg.attributes.position.count; i++) { const y = pg.attributes.position.getY(i); const c = y > 0.6 ? [0.95, 0.97, 1] : [0.45, 0.5, 0.55]; pc.set(c, i * 3); }
    pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
    instanced(pg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), peaks);
  }

  // ---- sky and lights ----
  let skyTop = theme.sky[0], skyBot = theme.sky[1], fog = theme.fog, sunC = '#ffffff', sunI = 1.6, ambI = 1.4, hemiG = '#b8b090';
  if (sunset) { skyTop = '#3a3f8f'; skyBot = '#ff9a5a'; fog = '#e8a27a'; sunC = '#ffb27a'; sunI = 1.3; ambI = 1.0; }
  if (night) { skyTop = def.theme === 'neon' ? '#0d0620' : '#050a18'; skyBot = def.theme === 'neon' ? '#3a1458' : '#16213b'; fog = def.theme === 'neon' ? '#26103c' : '#0e1628'; sunC = '#8fa6ff'; sunI = 0.45; ambI = 0.95; hemiG = '#202030'; }
  if (opts.weather === 1) { skyTop = night ? '#0a0e16' : '#55606d'; skyBot = night ? '#1b222d' : '#9aa5b1'; fog = night ? '#141a22' : '#8f9aa6'; sunI *= 0.5; }
  if (opts.weather === 2) { fog = night ? '#1d2230' : '#c9ced4'; skyBot = fog; }
  const skyTex = canvasTex(2, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, skyTop); gr.addColorStop(0.62, skyBot); gr.addColorStop(1, skyBot); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  group.add(sky);
  if (night) { // stars
    const sp = []; for (let k = 0; k < 500; k++) { const a = r() * Math.PI * 2, b = 0.15 + r() * 1.2; sp.push(Math.cos(a) * Math.cos(b) * 2200, Math.sin(b) * 2200, Math.sin(a) * Math.cos(b) * 2200); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 3, sizeAttenuation: false, fog: false }));
    sky.add(stars);
  }

  const lights = new THREE.Group();
  lights.add(new THREE.HemisphereLight(night ? '#3a4a7a' : '#dfefff', hemiG, ambI));
  const sun = new THREE.DirectionalLight(sunC, sunI);
  sun.position.set(300, 500, 200); lights.add(sun); lights.add(sun.target);
  group.add(lights);

  const fogNear = opts.weather === 2 ? 20 : 150, fogFar = opts.weather === 2 ? 260 : (opts.quality === 0 ? 650 : 1100);

  return {
    group, N, P, T, R, curv, vsafe, len: N * STEP, nearest, sky, sun,
    fog: new THREE.Fog(fog, fogNear, fogFar), bg: new THREE.Color(fog), night, sunset,
    minimap: P.map(p => [p.x, p.z]), wet, theme: def.theme,
  };
}
