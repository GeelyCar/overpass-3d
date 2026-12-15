// Car models and arcade driving physics.
import * as THREE from 'three';
import { ROAD_HALF, WALL } from './track.js';

const BODIES = {
  hatch:  { L: 4.0, W: 1.8, base: 0.3, belt: 0.95, nose: 0.75, cabF: 0.85, roofF: 0.1, roofR: -1.55, cabR: -1.95, roof: 1.48, wr: 0.33, sp: 0 },
  coupe:  { L: 4.5, W: 1.9, base: 0.28, belt: 0.88, nose: 0.68, cabF: 0.8, roofF: -0.15, roofR: -1.0, cabR: -1.85, roof: 1.32, wr: 0.36, sp: 1 },
  muscle: { L: 4.8, W: 1.95, base: 0.3, belt: 1.0, nose: 0.92, cabF: 0.45, roofF: -0.35, roofR: -1.25, cabR: -1.75, roof: 1.38, wr: 0.38, sp: 1 },
  suv:    { L: 4.6, W: 2.0, base: 0.5, belt: 1.28, nose: 1.08, cabF: 1.0, roofF: 0.45, roofR: -2.0, cabR: -2.2, roof: 1.92, wr: 0.46, sp: 0 },
  super:  { L: 4.6, W: 2.0, base: 0.25, belt: 0.8, nose: 0.52, cabF: 0.65, roofF: -0.3, roofR: -1.1, cabR: -2.05, roof: 1.15, wr: 0.35, sp: 2 },
  hyper:  { L: 4.8, W: 2.05, base: 0.24, belt: 0.74, nose: 0.45, cabF: 0.95, roofF: -0.1, roofR: -0.95, cabR: -2.15, roof: 1.1, wr: 0.36, sp: 2 },
  sedan:  { L: 4.7, W: 1.85, base: 0.3, belt: 0.95, nose: 0.78, cabF: 0.9, roofF: 0.2, roofR: -1.3, cabR: -1.95, roof: 1.45, wr: 0.34, sp: 0 },
  van:    { L: 5.2, W: 2.05, base: 0.4, belt: 1.25, nose: 1.0, cabF: 1.9, roofF: 1.4, roofR: -2.5, cabR: -2.6, roof: 2.35, wr: 0.4, sp: 0 },
};

const geoCache = {};
function extrudeProfile(pts, width) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 });
  g.translate(0, 0, -width / 2); g.rotateY(-Math.PI / 2);
  return g;
}
function bodyGeos(type) {
  if (geoCache[type]) return geoCache[type];
  const b = BODIES[type], h = b.L / 2;
  const lower = [[-h, b.base], [h, b.base], [h + 0.05, b.base + 0.22], [h - 0.12, b.nose], [b.cabF, b.belt], [-h + 0.2, b.belt + 0.04], [-h, b.belt - 0.2]];
  const cabin = [[b.cabF, b.belt - 0.02], [b.roofF, b.roof], [b.roofR, b.roof], [b.cabR, b.belt]];
  const wheel = new THREE.CylinderGeometry(b.wr, b.wr, 0.3, 14); wheel.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(b.wr * 0.62, b.wr * 0.62, 0.32, 8); rim.rotateZ(Math.PI / 2);
  geoCache[type] = { lower: extrudeProfile(lower, b.W), cabin: extrudeProfile(cabin, b.W * 0.86), wheel, rim, b };
  return geoCache[type];
}

const shared = {
  glass: new THREE.MeshPhongMaterial({ color: '#16202c', shininess: 90, specular: '#7f9fbf' }),
  tyre: new THREE.MeshLambertMaterial({ color: '#141414' }),
  head: new THREE.MeshBasicMaterial({ color: '#fff6d8' }),
  tail: new THREE.MeshBasicMaterial({ color: '#ff1a1a' }),
  dark: new THREE.MeshLambertMaterial({ color: '#1c1c1f' }),
  flame: new THREE.MeshBasicMaterial({ color: '#4fc3ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
  red: new THREE.MeshBasicMaterial({ color: '#ff2020' }), blue: new THREE.MeshBasicMaterial({ color: '#2060ff' }),
};

const texCache = {};
function glowTex() {
  if (texCache.glow) return texCache.glow;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 64, 4, 32, 64, 60);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 128);
  return (texCache.glow = new THREE.CanvasTexture(c));
}
function plateTex(text) {
  if (texCache['p' + text]) return texCache['p' + text];
  const c = document.createElement('canvas'); c.width = 256; c.height = 80;
  const x = c.getContext('2d');
  x.fillStyle = '#f7f7f2'; x.fillRect(0, 0, 256, 80);
  x.strokeStyle = '#1a1a1a'; x.lineWidth = 6; x.strokeRect(3, 3, 250, 74);
  x.fillStyle = '#1a2a6a'; x.fillRect(6, 6, 34, 68);
  x.fillStyle = '#141414'; x.font = 'bold 52px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 146, 43);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache['p' + text] = t; return t;
}
function star(x, cx, cy, r, col) {
  x.fillStyle = col; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.closePath(); x.fill();
}
function heart(x, cx, cy, s, col) {
  x.fillStyle = col; x.beginPath(); x.moveTo(cx, cy + s * 0.9);
  x.bezierCurveTo(cx - s * 1.4, cy, cx - s * 0.7, cy - s, cx, cy - s * 0.35);
  x.bezierCurveTo(cx + s * 0.7, cy - s, cx + s * 1.4, cy, cx, cy + s * 0.9); x.fill();
}
function decalTex(kind, name) {
  const key = 'd' + kind + name; if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  if (kind === 'bolt') {
    x.fillStyle = '#ffd400'; x.strokeStyle = '#141414'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(20, 70); x.lineTo(250, 40); x.lineTo(235, 62); x.lineTo(490, 30); x.lineTo(270, 96); x.lineTo(285, 74); x.lineTo(20, 70); x.closePath(); x.fill(); x.stroke();
    x.font = 'italic 900 46px Arial'; x.fillStyle = '#ffffff'; x.strokeStyle = '#141414'; x.lineWidth = 6;
    x.strokeText(name, 300, 122); x.fillText(name, 300, 122);
  } else {
    const cols = ['#ffffff', '#ffd400', '#b58cff', '#7cc4ff'];
    for (let i = 0; i < 9; i++) star(x, 40 + i * 52, 30 + (i % 2) * 22, 14 + (i % 3) * 4, cols[i % 4]);
    heart(x, 470, 80, 26, '#ff2b6a'); heart(x, 410, 100, 16, '#ffffff');
    x.font = 'italic 900 50px Arial'; x.fillStyle = '#ffffff'; x.strokeStyle = '#b0006a'; x.lineWidth = 6;
    x.strokeText(name, 40, 112); x.fillText(name, 40, 112);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache[key] = t; return t;
}

export function buildCarModel(type, paint, rim, glow, stripe, police, extra) {
  const { lower, cabin, wheel, rim: rimG, b } = bodyGeos(type);
  const g = new THREE.Group();
  extra = extra || {};
  if (extra.plate) {
    const pm = new THREE.MeshBasicMaterial({ map: plateTex(extra.plate) });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), pm);
    back.rotation.y = Math.PI; back.position.set(0, b.base + 0.3, -b.L / 2 - 0.09); g.add(back);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), pm);
    front.position.set(0, b.base + 0.2, b.L / 2 + 0.1); g.add(front);
  }
  if (extra.decal) {
    const dm = new THREE.MeshBasicMaterial({ map: decalTex(extra.decal, extra.plate || ''), transparent: true, depthWrite: false });
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(b.L * 0.7, (b.belt - b.base) * 0.85), dm);
      d.rotation.y = s * Math.PI / 2; d.position.set(s * (b.W / 2 + 0.075), (b.base + b.belt) / 2 + 0.02, -0.1);
      g.add(d);
    }
  }
  const paintMat = new THREE.MeshPhongMaterial({ color: paint, shininess: 70, specular: '#ffffff' });
  const body = new THREE.Mesh(lower, paintMat); g.add(body);
  const cab = new THREE.Mesh(cabin, shared.glass); g.add(cab);
  // roof panel in paint colour
  const roofLen = Math.abs(b.roofF - b.roofR);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(b.W * 0.82, 0.05, roofLen), police ? new THREE.MeshPhongMaterial({ color: '#f4f4f4' }) : paintMat);
  roof.position.set(0, b.roof + 0.04, (b.roofF + b.roofR) / 2); g.add(roof);
  if (stripe) {
    const sm = new THREE.MeshBasicMaterial({ color: paint === '#eef1f5' || paint === '#ffd400' ? '#141518' : '#f4f4f4' });
    if (stripe === 1) for (const x of [-0.22, 0.22]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, b.L * 0.98), sm);
      s.position.set(x, b.belt + 0.08, 0); s.rotation.x = -0.02; g.add(s);
      const s2 = s.clone(); s2.scale.z = roofLen / b.L; s2.position.set(x, b.roof + 0.08, (b.roofF + b.roofR) / 2); g.add(s2);
    } else for (const x of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, b.L * 0.8), sm);
      s.position.set(x * (b.W / 2 + 0.07), (b.base + b.belt) / 2, 0); g.add(s);
    }
  }
  // lights
  for (const x of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.06), shared.head);
    hl.position.set(x * b.W * 0.32, b.nose - 0.12, b.L / 2 - 0.08); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.06), shared.tail);
    tl.position.set(x * b.W * 0.32, b.belt - 0.18, -b.L / 2 - 0.02); g.add(tl);
  }
  // spoiler
  if (b.sp) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(b.W * 0.9, 0.06, b.sp === 2 ? 0.45 : 0.3), paintMat);
    w.position.set(0, b.belt + (b.sp === 2 ? 0.42 : 0.22), -b.L / 2 + 0.25); g.add(w);
    for (const x of [-0.6, 0.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, b.sp === 2 ? 0.42 : 0.22, 0.12), shared.dark); p.position.set(x, b.belt + (b.sp === 2 ? 0.2 : 0.1), -b.L / 2 + 0.25); g.add(p); }
  }
  // police light bar
  let bar = null;
  if (police) {
    bar = new THREE.Group();
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.24), shared.red); l1.position.x = -0.32;
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.24), shared.blue); l2.position.x = 0.32;
    bar.add(l1, l2); bar.position.set(0, b.roof + 0.14, (b.roofF + b.roofR) / 2); g.add(bar);
    bar.userData = { l1, l2 };
  }
  // wheels
  const rimMat = new THREE.MeshPhongMaterial({ color: rim, shininess: 60 });
  const wheels = [], wz = b.L / 2 - 0.85;
  for (const [x, z] of [[-1, wz], [1, wz], [-1, -wz], [1, -wz]]) {
    const wg = new THREE.Group();
    const t = new THREE.Mesh(wheel, shared.tyre), rr = new THREE.Mesh(rimG, rimMat);
    wg.add(t, rr); wg.position.set(x * (b.W / 2 + 0.02), b.wr, z); g.add(wg);
    wheels.push(wg);
  }
  // underglow
  let glowMesh = null;
  if (glow) {
    glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(b.W + 1.6, b.L + 1.4), new THREE.MeshBasicMaterial({ color: glow, map: glowTex(), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    glowMesh.rotation.x = -Math.PI / 2; glowMesh.position.y = 0.06; g.add(glowMesh);
  }
  // nitro flames
  const flames = new THREE.Group();
  for (const x of [-0.35, 0.35]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.1, 8), shared.flame);
    f.rotation.x = -Math.PI / 2; f.position.set(x, b.base + 0.15, -b.L / 2 - 0.6); flames.add(f);
  }
  flames.visible = false; g.add(flames);
  // simple blob shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(b.W + 0.5, b.L + 0.4), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; g.add(sh);

  g.userData = { wheels, flames, bar, b, paintMat };
  return g;
}

// ---------------------------------------------------------------------------

const _v = new THREE.Vector3();

export class Car {
  constructor(spec, opts) {
    Object.assign(this, {
      spec, mesh: opts.mesh, isPlayer: !!opts.player, kind: opts.kind || 'racer', name: opts.name || '',
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), h: 0, vf: 0, vl: 0, yaw: 0,
      idx: 0, lap: 0, half: false, prog: 0, nitro: opts.player ? 0.6 : 0.5, boost: false, drift: false, steer: 0,
      finished: false, finishT: 0, lapStart: 0, bestLap: 0, lastLap: 0, lane: opts.lane || 0, skill: opts.skill || 1,
      wrongT: 0, hitT: 0, offT: 0, targetV: opts.targetV || 0, heat: 0,
    });
  }

  place(track, idx, lat) {
    const p = track.P[idx], r = track.R[idx], t = track.T[idx];
    this.idx = idx; this.pos.set(p.x + r.x * lat, p.y, p.z + r.z * lat);
    this.h = Math.atan2(t.x, t.z); this.vel.set(0, 0, 0); this.vf = this.vl = 0;
  }

  update(dt, c, track, env) {
    const s = this.spec;
    const fx = Math.sin(this.h), fz = Math.cos(this.h), rx = -fz, rz = fx;
    // car-frame velocity
    let vf = this.vel.x * fx + this.vel.z * fz, vl = this.vel.x * rx + this.vel.z * rz;
    this.boost = c.nitro && this.nitro > 0.01 && vf > 3;
    const top = s.top * (this.boost ? 1.2 : 1), acc = s.acc * (this.boost ? 1.6 : 1);
    if (this.boost) this.nitro = Math.max(0, this.nitro - dt * 0.24 / s.nos);
    // engine and brakes
    if (c.throttle > 0 && vf < top) vf += acc * c.throttle * Math.max(0.08, 1 - (vf / top) ** 2) * dt;
    if (vf > top) vf -= (vf - top) * 1.5 * dt;
    if (c.brake > 0) { if (vf > 0.5) vf -= 26 * c.brake * dt; else vf = Math.max(-12, vf - 9 * c.brake * dt); }
    vf -= vf * 0.04 * dt + Math.sign(vf) * (c.throttle > 0 ? 0 : 2.5) * dt;
    if (Math.abs(vf) < 0.05 && !c.throttle) vf = 0;
    // surface
    const lat = (this.pos.x - track.P[this.idx].x) * track.R[this.idx].x + (this.pos.z - track.P[this.idx].z) * track.R[this.idx].z;
    const off = Math.abs(lat) > ROAD_HALF + 1.3;
    if (off && !s.off) { vf -= vf * 0.9 * dt; this.offT += dt; } else if (off) vf -= vf * 0.15 * dt;
    // steering
    const sp = Math.abs(vf);
    const steerPow = Math.min(1, sp / 6) * 1.9 / (1 + sp / 38) * Math.min(1.25, s.grip);
    this.drift = (c.drift && sp > 12) || (Math.abs(vl) > 4.5 && sp > 14);
    this.yaw = -c.steer * steerPow * (this.drift ? 1.45 : 1) * Math.sign(vf || 1);
    this.h += this.yaw * dt;
    // grip: lateral velocity decays fast unless drifting
    const grip = (this.drift ? 1.4 : 7.5) * s.grip * (env.wet ? 0.82 : 1) * (off && !s.off ? 0.7 : 1);
    vl *= Math.exp(-grip * dt);
    if (this.drift) { vf -= vf * 0.12 * dt; this.nitro = Math.min(1, this.nitro + dt * 0.16); }
    this.nitro = Math.min(1, this.nitro + dt * (this.isPlayer ? 0.018 : 0.03) * s.nos);
    // back to world (with the new heading)
    const nfx = Math.sin(this.h), nfz = Math.cos(this.h), nrx = -nfz, nrz = nfx;
    this.vel.set(nfx * vf + nrx * vl, 0, nfz * vf + nrz * vl);
    this.vf = vf; this.vl = vl; this.steer = c.steer;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.track(track, env);
  }

  track(track, env) {
    const N = track.N;
    // find nearest sample around the current one
    let best = this.idx, bd = 1e12;
    for (let k = -14; k <= 22; k++) {
      const j = (this.idx + k + N) % N, p = track.P[j];
      const d = (p.x - this.pos.x) ** 2 + (p.z - this.pos.z) ** 2;
      if (d < bd) { bd = d; best = j; }
    }
    const old = this.idx; this.idx = best;
    if (old > N * 0.4 && old < N * 0.6) this.half = true;
    if (old > N * 0.85 && best < N * 0.15) { if (this.half) { this.lap++; this.half = false; this.onLap && this.onLap(); } }
    else if (old < N * 0.15 && best > N * 0.85) { this.lap--; this.half = true; }
    const p = track.P[best], r = track.R[best];
    let lat = (this.pos.x - p.x) * r.x + (this.pos.z - p.z) * r.z;
    const lim = WALL - 1.1;
    if (Math.abs(lat) > lim) { // wall hit: push back and scrub speed
      const s = Math.sign(lat), over = Math.abs(lat) - lim;
      this.pos.x -= r.x * over * s; this.pos.z -= r.z * over * s;
      const vn = this.vel.x * r.x * s + this.vel.z * r.z * s;
      if (vn > 0) { this.vel.x -= r.x * s * vn * 1.3; this.vel.z -= r.z * s * vn * 1.3; }
      this.vel.multiplyScalar(0.985);
      if (vn > 3) { this.hitT = 0.25; env.onHit && env.onHit(this, vn); }
      lat = lim * s;
    }
    this.lat = lat;
    this.pos.y = p.y;
    this.prog = this.lap * N + best;
    const t = track.T[best];
    const dirDot = Math.sin(this.h) * t.x + Math.cos(this.h) * t.z;
    this.wrong = dirDot < -0.2 && this.vf > 4;
  }

  sync(dt, track) {
    const m = this.mesh, t = track.T[this.idx];
    m.position.copy(this.pos);
    const pitch = -Math.asin(Math.max(-0.5, Math.min(0.5, t.y)));
    m.rotation.set(0, 0, 0); m.rotation.order = 'YXZ';
    m.rotation.y = this.h; m.rotation.x = pitch;
    m.rotation.z = Math.max(-0.08, Math.min(0.08, this.yaw * this.vf * 0.0016)); // body roll
    const u = m.userData, spin = this.vf * dt / u.b.wr;
    u.wheels.forEach((w, i) => { w.children[0].rotation.x += spin; w.children[1].rotation.x += spin; if (i < 2) w.rotation.y = -this.steer * 0.42; });
    u.flames.visible = this.boost;
    if (this.boost) u.flames.children.forEach(f => f.scale.set(1, 0.7 + Math.random() * 0.6, 1));
    if (u.bar) { const on = (performance.now() / 160 | 0) % 2; u.bar.userData.l1.visible = !!on; u.bar.userData.l2.visible = !on; }
  }
}

// AI driver: follows the racing line with a lane offset and brakes for corners.
export function aiControl(car, track, cars, env) {
  const N = track.N, sp = Math.max(0, car.vf);
  const look = 6 + Math.floor(sp * 0.35);
  const ti = (car.idx + look) % N, p = track.P[ti], r = track.R[ti];
  // avoid cars ahead in the same lane
  let lane = car.lane;
  for (const o of cars) {
    if (o === car) continue;
    const d = (o.prog - car.prog);
    if (d > 0 && d < 9 && Math.abs((o.lat || 0) - lane) < 2.6 && o.vf < car.vf + 1) { lane = lane + (lane > 0 ? -3.6 : 3.6); break; }
  }
  lane = Math.max(-ROAD_HALF + 1.6, Math.min(ROAD_HALF - 1.6, lane));
  let tx = p.x + r.x * lane, tz = p.z + r.z * lane;
  if (car.kind === 'police' && env.player) {
    const pl = env.player, dd = car.pos.distanceTo(pl.pos);
    if (dd < 90) { tx = pl.pos.x + pl.vel.x * 0.3; tz = pl.pos.z + pl.vel.z * 0.3; }
  }
  const dx = tx - car.pos.x, dz = tz - car.pos.z, dl = Math.hypot(dx, dz) || 1;
  const rx = -Math.cos(car.h), rz = Math.sin(car.h);
  const fx = Math.sin(car.h), fz = Math.cos(car.h);
  const side = (dx * rx + dz * rz) / dl, fwd = (dx * fx + dz * fz) / dl;
  let steer = Math.max(-1, Math.min(1, side * 2.6));
  if (fwd < 0) steer = side >= 0 ? 1 : -1;
  // speed target
  const ahead = (car.idx + Math.floor(sp * 0.6) + 4) % N;
  let vt = car.kind === 'traffic' ? car.targetV : Math.min(track.vsafe[car.idx], track.vsafe[ahead]) * car.skill * (env.wet ? 0.9 : 1);
  if (car.kind === 'police') vt = Math.max(vt, 30);
  const c = { steer, throttle: car.vf < vt ? 1 : 0, brake: car.vf > vt + 3 ? Math.min(1, (car.vf - vt) / 8) : 0, nitro: false, drift: false };
  if (car.kind !== 'traffic' && car.nitro > 0.45 && track.vsafe[ahead] > 70 && Math.abs(steer) < 0.25) c.nitro = car.boostWant = true;
  if (car.kind !== 'traffic' && car.boostWant && car.nitro > 0.05 && track.vsafe[ahead] > 55) c.nitro = true; else car.boostWant = false;
  return c;
}
