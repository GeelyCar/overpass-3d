import * as THREE from 'three';
import { CARS, PAINTS, RIMS, GLOWS, STRIPES, UPG, UPG_COST, MODES, TRACKS, TIMES, WEATHER, DIFF, TRAFFIC, RIVAL_NAMES } from './data.js';
import { buildTrack, ROAD_HALF } from './track.js';
import { buildCarModel, Car, aiControl } from './car.js';
import { driveControls, pollNav, clearNav, padConnected } from './input.js';
import { initAudio, setSound, engineSound, silence, beep, thud } from './audio.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const isAndroid = !!window.Android;

// ---------------------------------------------------------------- save data
const SAVE_KEY = 'overpass3d';
const DEF = {
  money: 3000, owned: CARS.filter(c => !c.cost).map(c => c.id), car: 'kinan', look: {}, upg: {}, best: {},
  set: { units: 0, cam: 0, auto: 0, gfx: 1, sound: 1 },
  race: { mode: 0, track: 0, time: 0, weather: 0, laps: 3, rivals: 5, traffic: 1, diff: 1 },
};
let save;
try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { save = null; }
save = Object.assign(JSON.parse(JSON.stringify(DEF)), save || {});
for (const k of ['set', 'race']) save[k] = Object.assign({}, DEF[k], save[k]);
for (const c of CARS) if (!c.cost && !save.owned.includes(c.id)) save.owned.push(c.id);
function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } }
const carDef = id => CARS.find(c => c.id === id) || CARS[0];
function look(id) {
  if (!save.look[id]) { const c = carDef(id), i = CARS.indexOf(c); save.look[id] = Object.assign({ paint: i % PAINTS.length, rim: 0, glow: 0, stripe: 0 }, c.look || {}); }
  return save.look[id];
}
function upg(id) { return save.upg[id] || (save.upg[id] = { eng: 0, tyre: 0, nos: 0 }); }
function specFor(id) {
  const c = carDef(id), u = upg(id);
  return Object.assign({}, c, { top: c.top * (1 + 0.04 * u.eng), acc: c.acc * (1 + 0.08 * u.eng), grip: c.grip * (1 + 0.05 * u.tyre), nos: c.nos * (1 + 0.15 * u.nos) });
}
function modelFor(id, lk) {
  const c = carDef(id); lk = lk || look(id);
  return buildCarModel(c.body, PAINTS[lk.paint][1], RIMS[lk.rim][1], GLOWS[lk.glow][1], lk.stripe, false, { plate: c.plate, decal: c.decal });
}

// ---------------------------------------------------------------- renderer
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: save.set.gfx === 2, powerPreference: 'high-performance' });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.3, 3200);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const target = [480, 648, 900][save.set.gfx];
  renderer.setPixelRatio(Math.min(2, target / h));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- world state
let track = null, trackKey = '', cars = [], player = null, headlight = null, rain = null;
const W = { state: 'menu', t: 0, raceT: 0, count: 0, laps: 3, mode: 'race', msgT: 0, done: false, busted: false, camMode: 0, finishT: 0, earned: 0, newBest: false, orbit: 0 };

function setTrack(ti, time, weather) {
  const key = ti + '/' + time + '/' + weather + '/' + save.set.gfx;
  if (key === trackKey) return;
  if (track) { scene.remove(track.group); disposeTree(track.group); }
  track = buildTrack(TRACKS[ti], { time, weather, quality: save.set.gfx });
  trackKey = key;
  scene.add(track.group);
  scene.fog = track.fog; scene.background = track.bg;
  if (rain) { scene.remove(rain); rain = null; }
  if (weather === 1) rain = makeRain();
  drawMiniBase();
}
function disposeTree(o) {
  o.traverse(m => {
    if (m.geometry) m.geometry.dispose();
    if (m.material) { const ms = Array.isArray(m.material) ? m.material : [m.material]; ms.forEach(x => { if (x.map) x.map.dispose(); x.dispose(); }); }
  });
}
function makeRain() {
  const n = save.set.gfx === 0 ? 500 : 1100, pos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 80, y = Math.random() * 40, z = (Math.random() - .5) * 80; pos.set([x, y, z, x, y - 1.2, z], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b9c8d8', transparent: true, opacity: 0.45 }));
  l.frustumCulled = false; scene.add(l); return l;
}
function clearCars() { for (const c of cars) { scene.remove(c.mesh); } cars = []; player = null; if (headlight) { scene.remove(headlight); scene.remove(headlight.target); headlight = null; } }

// ---------------------------------------------------------------- showroom (menu background)
function showroom() {
  const r = save.race;
  setTrack(r.track, r.time, r.weather);
  clearCars();
  const m = modelFor(save.car); scene.add(m);
  player = new Car(specFor(save.car), { mesh: m, player: true });
  player.place(track, 3, 0); player.sync(0, track);
  cars = [player];
  addHeadlight();
}
function refreshShowCar(lk) {
  if (!player) return;
  scene.remove(player.mesh);
  player.mesh = modelFor(save.car, lk); scene.add(player.mesh); player.sync(0, track);
}
function addHeadlight() {
  if (!track.night && !(save.race.weather === 2)) return;
  headlight = new THREE.SpotLight('#fff3d6', 60, 90, 0.55, 0.5, 1.2);
  scene.add(headlight); scene.add(headlight.target);
}

// ---------------------------------------------------------------- race setup
function startRace() {
  const r = save.race; initAudio();
  W.mode = MODES[r.mode].id; W.laps = W.mode === 'free' ? 99 : r.laps;
  setTrack(r.track, r.time, r.weather);
  clearCars();
  const N = track.N, env = { wet: track.wet };
  const grid = (slot) => [(N - 8 - Math.floor(slot / 2) * 6) % N, slot % 2 ? 3.6 : -3.6];
  const diffSkill = [0.86, 0.95, 1.02][r.diff];
  let slot = 0;
  if (W.mode === 'race') {
    const pool = CARS.filter(c => c.id !== save.car);
    for (let i = 0; i < r.rivals; i++) {
      const cd = pool[i % pool.length], paint = PAINTS[(i * 5 + 2) % PAINTS.length][1];
      const m = buildCarModel(cd.body, paint, RIMS[i % RIMS.length][1], i % 3 === 0 ? GLOWS[1 + i % 5][1] : null, i % 3, false, { plate: cd.plate, decal: cd.decal });
      const c = new Car(Object.assign({}, cd), { mesh: m, name: cd.plate ? cd.n.split(' ')[0] : RIVAL_NAMES[i % RIVAL_NAMES.length], skill: diffSkill + (Math.random() - 0.5) * 0.05, lane: (i % 2 ? 1 : -1) * (1 + (i % 3) * 1.6) });
      const [gi, gl] = grid(slot++); c.place(track, gi, gl); c.half = true; c.lap = -1;
      cars.push(c); scene.add(m);
    }
  }
  const pm = modelFor(save.car);
  player = new Car(specFor(save.car), { mesh: pm, player: true, name: 'You' });
  const [pi, pl] = grid(slot++); player.place(track, pi, pl); player.half = true; player.lap = -1;
  cars.push(player); scene.add(pm);
  if (W.mode === 'police') {
    for (let i = 0; i < 2 + r.diff; i++) {
      const m = buildCarModel('sedan', '#141518', '#c9ced6', null, 0, true);
      const c = new Car({ top: player.spec.top * (0.97 + r.diff * 0.03), acc: player.spec.acc, grip: 1.05, nos: 1 }, { mesh: m, kind: 'police', name: 'Police', skill: 1 });
      c.place(track, (pi - 25 - i * 12 + N) % N, i % 2 ? 3 : -3); c.half = true; c.lap = -1;
      cars.push(c); scene.add(m);
    }
  }
  const tc = [0, 6, 14][r.traffic];
  for (let i = 0; i < tc; i++) {
    const body = Math.random() < 0.3 ? 'van' : 'sedan';
    const m = buildCarModel(body, ['#e8e8e8', '#9aa3ad', '#3a4f7a', '#7a2b2b', '#2f5a3a', '#d9c27a'][i % 6], '#9aa3ad', null, 0, false);
    const lane = [-6, -2, 2, 6][i % 4];
    const c = new Car({ top: 30, acc: 6, grip: 1, nos: 1 }, { mesh: m, kind: 'traffic', lane, targetV: 15 + Math.random() * 9 });
    c.place(track, (Math.floor(N * 0.08 + (i / tc) * N * 0.84)) % N, lane); c.vel.set(Math.sin(c.h) * 15, 0, Math.cos(c.h) * 15);
    cars.push(c); scene.add(m);
  }
  for (const c of cars) {
    c.onLap = () => {
      if (c.lap <= 0) { c.lapStart = W.raceT; return; }
      const lt = W.raceT - c.lapStart; c.lastLap = lt; c.lapStart = W.raceT;
      if (!c.bestLap || lt < c.bestLap) c.bestLap = lt;
      if (c === player) onPlayerLap(lt);
      if (c.lap >= W.laps && !c.finished && c.kind === 'racer') { c.finished = true; c.finishT = W.raceT; }
    };
    c.sync(0, track);
  }
  addHeadlight();
  Object.assign(W, { state: 'count', count: 3.99, raceT: 0, done: false, busted: false, finishT: 0, camMode: save.set.cam, earned: 0, newBest: false });
  player.heat = 0;
  camSnap = true;
  showMenu(false); $('hud').classList.remove('hide'); $('hheat').classList.toggle('hide', W.mode !== 'police');
  note(''); msg('');
  lastBeep = 4;
}

function onPlayerLap(lt) {
  const tid = TRACKS[save.race.track].id;
  const best = save.best[tid];
  if (!best || lt < best) { save.best[tid] = lt; store(); if (best) { note('New best lap! ' + fmt(lt)); W.newBest = true; } else note('Lap ' + fmt(lt)); }
  else note('Lap ' + fmt(lt));
  if (W.mode !== 'free' && player.lap === W.laps - 1) setTimeout(() => note('Final lap!'), 1500);
  if (player.lap >= W.laps && W.mode !== 'free') finishRace(false);
}

function finishRace(busted) {
  if (W.done) return;
  W.done = true; W.busted = busted; W.finishT = W.raceT; player.finished = !busted; player.finishT = W.raceT;
  const order = standings(), pos = order.indexOf(player) + 1, r = save.race;
  let earn = 0;
  const mult = [0.8, 1, 1.4][r.diff] * (r.laps / 3);
  if (W.mode === 'race') earn = Math.round(([3000, 2000, 1200][pos - 1] || 500) * mult * (0.6 + r.rivals / 12));
  else if (W.mode === 'time') earn = 300 * r.laps + (W.newBest ? 1000 : 0);
  else if (W.mode === 'police') earn = busted ? 0 : Math.round(2500 * mult);
  W.earned = earn; save.money += earn; store();
  msg(busted ? 'BUSTED' : W.mode === 'race' ? ordinal(pos) : 'FINISH', busted ? 'The police caught you' : '');
  if (!busted) beep(880, 0.4, 'square', 0.25);
  setTimeout(() => { if (W.state === 'race' || W.state === 'pause') results(pos); }, 2600);
}

function standings() {
  return cars.filter(c => c.kind === 'racer').sort((a, b) => {
    if (a.finished && b.finished) return a.finishT - b.finishT;
    if (a.finished) return -1; if (b.finished) return 1;
    return b.prog - a.prog;
  });
}

// ---------------------------------------------------------------- camera
let camSnap = true;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
function updateCamera(dt) {
  if (!player) return;
  const c = player, fx = Math.sin(c.h), fz = Math.cos(c.h);
  if (W.state === 'menu') {
    W.orbit += dt * 0.18;
    const a = W.orbit + c.h + 2.2;
    camPos.set(c.pos.x + Math.sin(a) * 8.5, c.pos.y + 2.6, c.pos.z + Math.cos(a) * 8.5);
    camera.position.copy(camPos); camera.lookAt(c.pos.x, c.pos.y + 0.8, c.pos.z);
    camera.fov = 50; camera.updateProjectionMatrix();
    return;
  }
  const spd = Math.max(0, c.vf);
  let dist = 6.8, hgt = 2.5, lookF = 6, lookH = 1.2;
  if (W.camMode === 1) { dist = 11; hgt = 4.6; lookF = 8; lookH = 1.4; }
  if (W.camMode === 2) { dist = -0.6; hgt = 1.25; lookF = 20; lookH = 1.0; }
  tmpV.set(c.pos.x - fx * dist, c.pos.y + hgt, c.pos.z - fz * dist);
  const k = W.camMode === 2 ? 1 : 1 - Math.exp(-dt * 7);
  if (camSnap) { camPos.copy(tmpV); camSnap = false; } else camPos.lerp(tmpV, k);
  camLook.set(c.pos.x + fx * lookF, c.pos.y + lookH, c.pos.z + fz * lookF);
  camera.position.copy(camPos);
  if (c.hitT > 0) camera.position.y += (Math.random() - 0.5) * 0.25;
  camera.lookAt(camLook);
  const fov = 62 + spd * 0.16 + (c.boost ? 9 : 0);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- HUD
const speedUnit = () => save.set.units ? ['mph', 2.237] : ['km/h', 3.6];
function fmt(t) { if (!t) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); }
function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'); }
let msgTimer = 0, noteTimer = 0;
function msg(t, small) { $('hmsg').innerHTML = t + (small ? '<small>' + small + '</small>' : ''); msgTimer = t ? 2.2 : 0; }
function note(t) { $('hnote').textContent = t; noteTimer = t ? 2.6 : 0; }
let lastHud = 0;
function updateHud(dt) {
  msgTimer -= dt; noteTimer -= dt;
  if (msgTimer < 0 && W.state === 'race' && !W.done) $('hmsg').innerHTML = '';
  if (noteTimer < 0) $('hnote').textContent = '';
  const now = performance.now(); if (now - lastHud < 66) return; lastHud = now;
  const [u, f] = speedUnit();
  $('hspd').querySelector('.n').textContent = Math.round(Math.abs(player.vf) * f);
  $('hspd').querySelector('.u').textContent = u + '   gear ' + (W.gear || 1);
  $('hnos').firstElementChild.style.width = (player.nitro * 100).toFixed(0) + '%';
  const racers = standings(), pos = racers.indexOf(player) + 1;
  const tid = TRACKS[save.race.track].id;
  if (W.mode === 'race') $('hpos').innerHTML = pos + '<small>/' + racers.length + '</small>';
  else $('hpos').innerHTML = W.mode === 'time' ? '<small>Time trial</small>' : W.mode === 'police' ? '<small>Police escape</small>' : '<small>Free drive</small>';
  const lap = clamp(player.lap + 1, 1, W.laps);
  $('hlap').innerHTML = (W.mode === 'free' ? 'Laps ' + Math.max(0, player.lap) : 'Lap ' + lap + ' / ' + W.laps) +
    '<br>Time ' + fmt(W.raceT) + '<br>Lap ' + fmt(W.raceT - player.lapStart) + '<br>Best ' + fmt(save.best[tid]);
  if (W.mode === 'police') $('hheat').querySelector('em').style.width = clamp(player.heat, 0, 100) + '%';
  drawMini();
}

let miniBase = null, miniTf = null;
function drawMiniBase() {
  const c = document.createElement('canvas'); c.width = c.height = 220; const g = c.getContext('2d');
  let a = 1e9, b = -1e9, cmin = 1e9, d = -1e9;
  for (const [x, z] of track.minimap) { a = Math.min(a, x); b = Math.max(b, x); cmin = Math.min(cmin, z); d = Math.max(d, z); }
  const s = 190 / Math.max(b - a, d - cmin), ox = 110 - (a + b) / 2 * s, oz = 110 - (cmin + d) / 2 * s;
  miniTf = (x, z) => [x * s + ox, z * s + oz];
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(110, 110, 108, 0, Math.PI * 2); g.fill();
  g.lineJoin = 'round';
  for (const [w, col] of [[9, '#fff'], [5, '#2b3240']]) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath();
    track.minimap.forEach(([x, z], i) => { const [px, py] = miniTf(x, z); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.closePath(); g.stroke();
  }
  const [sx, sy] = miniTf(track.minimap[0][0], track.minimap[0][1]);
  g.fillStyle = '#ffd400'; g.fillRect(sx - 4, sy - 4, 8, 8);
  miniBase = c;
}
function drawMini() {
  const g = $('mini').getContext('2d'); g.clearRect(0, 0, 220, 220); g.drawImage(miniBase, 0, 0);
  for (const c of cars) {
    if (c.kind === 'traffic') continue;
    const [x, y] = miniTf(c.pos.x, c.pos.z);
    g.fillStyle = c === player ? '#ffd400' : c.kind === 'police' ? '#2f6bff' : '#ff4a4a';
    g.beginPath(); g.arc(x, y, c === player ? 7 : 5, 0, Math.PI * 2); g.fill();
    if (c === player) { g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke(); }
  }
}

// ---------------------------------------------------------------- menus
let screen = null, sel = 0, confirmReset = false;
function showMenu(on) {
  $('menu').classList.toggle('hide', !on); $('money').classList.toggle('hide', !on); $('hint').classList.toggle('hide', !on);
  if (!on) $('side').classList.add('hide');
}
function go(s, keepSel) { screen = s; if (!keepSel) sel = s.sel0 || 0; showMenu(true); renderMenu(); }
function row(label, value, opts) { return Object.assign({ label, value }, opts || {}); }
function cyc(v, n, d) { return (v + d + n) % n; }

function renderMenu() {
  const rows = screen.rows();
  sel = clamp(sel, 0, rows.length - 1);
  $('ttl').innerHTML = screen.title;
  const cur = rows[sel];
  $('sub').innerHTML = (cur && cur.desc) || screen.sub || '';
  // scroll window of rows
  const maxRows = 8, start = clamp(sel - 4, 0, Math.max(0, rows.length - maxRows));
  $('rows').innerHTML = rows.slice(start, start + maxRows).map((r, i) => {
    const on = i + start === sel, ch = !!r.change;
    const v = r.value === undefined ? '' : `<span class="ar">${ch ? '‹' : ''}</span><span class="v">${r.swatch ? `<i style="background:${r.swatch}"></i>` : ''}${r.value}</span><span class="ar">${ch ? '›' : ''}</span>`;
    return `<div class="r${on ? ' on' : ''}${r.go ? ' go' : ''}${r.dim ? ' dim' : ''}"><b>${r.label}</b>${v}</div>`;
  }).join('') + (rows.length > maxRows ? `<div style="text-align:center;font-size:.9rem;opacity:.75">${start > 0 ? '▲' : ''} ${sel + 1} / ${rows.length} ${start + maxRows < rows.length ? '▼' : ''}</div>` : '') + (screen.extra ? screen.extra() : '');
  $('money').textContent = '$ ' + save.money.toLocaleString('en-US');
  const pad = padConnected();
  $('hint').innerHTML = pad ? '✕ select · ◯ back · D-pad move' : '▲▼ move · ◀▶ change · OK select · Back return';
  const side = screen.side ? screen.side() : null;
  $('side').classList.toggle('hide', !side); if (side) $('side').innerHTML = side;
}

function menuInput(ev) {
  const rows = screen.rows(), r = rows[sel];
  if (ev === 'up') { sel = (sel - 1 + rows.length) % rows.length; beep(520, 0.05, 'square', 0.06); }
  else if (ev === 'down') { sel = (sel + 1) % rows.length; beep(520, 0.05, 'square', 0.06); }
  else if ((ev === 'left' || ev === 'right') && r && r.change) { r.change(ev === 'left' ? -1 : 1); beep(660, 0.05, 'square', 0.06); }
  else if (ev === 'ok' && r) { initAudio(); if (r.ok) r.ok(); else if (r.change) r.change(1); beep(780, 0.07, 'square', 0.08); }
  else if (ev === 'back' || ev === 'pause') { if (screen.back) { screen.back(); beep(400, 0.07, 'square', 0.08); } }
  if (screen) renderMenu();
}

const statBars = (s) => {
  const bar = (n, v) => `<div class="st"><span>${n}</span><div><em style="width:${clamp(v, 0.05, 1) * 100}%"></em></div></div>`;
  return bar('Top speed', (s.top - 55) / 32) + bar('Acceleration', (s.acc - 11) / 10) + bar('Grip', (s.grip - 0.85) / 0.4) + bar('Nitro', (s.nos - 0.8) / 0.7);
};

const MAIN = {
  title: 'Overpass <small>3D</small>', sub: 'Street racing for your TV',
  rows: () => [
    row('Race', undefined, { go: 1, desc: 'Choose a mode and a track, then race', ok: () => go(SETUP) }),
    row('Garage', undefined, { desc: 'Cars, paint, rims, underglow and upgrades', ok: () => { gSel.car = Math.max(0, CARS.findIndex(c => c.id === save.car)); go(GARAGE); } }),
    row('Settings', undefined, { desc: 'Speed units, camera, controls, graphics and sound', ok: () => go(SETTINGS) }),
    row('How to play', undefined, { desc: 'Controls for the TV remote and the PS4 controller', ok: () => go(HELP) }),
    ...(isAndroid ? [row('Exit game', undefined, { ok: () => window.Android.exit() })] : []),
  ],
  side: () => { const c = carDef(save.car), s = specFor(save.car); return `<h2>${c.n}</h2><p>${c.d}</p>${statBars(s)}`; },
};

const SETUP = {
  title: 'Race', back: () => go(MAIN),
  rows: () => {
    const r = save.race, t = TRACKS[r.track], m = MODES[r.mode];
    const ch = (k, n) => d => { r[k] = cyc(r[k], n, d); store(); previewTrack(); };
    const list = [
      row('Mode', m.n, { change: ch('mode', MODES.length), desc: m.d }),
      row('Track', t.n, { change: ch('track', TRACKS.length), desc: t.d + (save.best[t.id] ? ' · Best lap ' + fmt(save.best[t.id]) : '') }),
      row('Time', t.night ? 'Night' : TIMES[r.time], { change: ch('time', 3), desc: t.night ? 'Neon city is always at night' : 'Day, sunset or night with headlights' }),
      row('Weather', WEATHER[r.weather], { change: ch('weather', 3), desc: 'Rain makes the road slippery; fog limits how far you can see' }),
    ];
    if (m.id !== 'free') list.push(row('Laps', r.laps, { change: d => { r.laps = clamp(r.laps + d, 1, 8); store(); }, desc: 'More laps pay more money' }));
    if (m.id === 'race') list.push(row('Rivals', r.rivals, { change: d => { r.rivals = clamp(r.rivals + d, 1, 7); store(); }, desc: 'More rivals pay more money' }));
    list.push(row('Traffic', TRAFFIC[r.traffic], { change: ch('traffic', 3), desc: 'Normal cars on the road to dodge' }));
    if (m.id !== 'time' && m.id !== 'free') list.push(row('Difficulty', DIFF[r.diff], { change: ch('diff', 3), desc: 'Harder rivals and police pay more' }));
    list.push(row('START', undefined, { go: 1, desc: 'Car: ' + carDef(save.car).n, ok: startRace }));
    return list;
  },
  sel0: 0,
};
let previewTimer = 0;
function previewTrack() { clearTimeout(previewTimer); previewTimer = setTimeout(() => { showroom(); }, 450); }

let gSel = { car: 0 };
const GARAGE = {
  title: 'Garage', back: () => { refreshShowCar(); go(MAIN); },
  rows: () => {
    const view = CARS[gSel.car], owned = save.owned.includes(view.id), lk = look(view.id), u = upg(view.id);
    const setLook = (k, n) => d => { lk[k] = cyc(lk[k], n, d); store(); refreshShowCar(lk); };
    const list = [row('Car', view.n, {
      change: d => { gSel.car = cyc(gSel.car, CARS.length, d); const c = CARS[gSel.car]; if (save.owned.includes(c.id)) { save.car = c.id; store(); } showCar(c.id); },
      desc: owned ? (save.car === view.id ? 'Selected · ' : '') + view.d : 'Price $' + view.cost.toLocaleString('en-US') + ' · press OK to buy',
      ok: () => { if (owned) return; if (save.money >= view.cost) { save.money -= view.cost; save.owned.push(view.id); save.car = view.id; store(); beep(990, 0.2); } else beep(200, 0.25); },
    })];
    if (owned) {
      list.push(
        row('Paint', PAINTS[lk.paint][0], { swatch: PAINTS[lk.paint][1], change: setLook('paint', PAINTS.length) }),
        row('Rims', RIMS[lk.rim][0], { swatch: RIMS[lk.rim][1], change: setLook('rim', RIMS.length) }),
        row('Underglow', GLOWS[lk.glow][0], { swatch: GLOWS[lk.glow][1] || undefined, change: setLook('glow', GLOWS.length) }),
        row('Stripes', STRIPES[lk.stripe], { change: setLook('stripe', STRIPES.length) }),
      );
      for (const g of UPG) {
        const lv = u[g.k], cost = UPG_COST[lv];
        list.push(row(g.n, lv >= 3 ? 'MAX' : 'Lv ' + lv + ' · $' + cost.toLocaleString('en-US'), {
          desc: g.d + (lv < 3 ? ' · press OK to buy' : ''), dim: lv >= 3,
          ok: () => { if (lv >= 3) return; if (save.money >= cost) { save.money -= cost; u[g.k]++; store(); beep(990, 0.2); } else beep(200, 0.25); },
        }));
      }
    }
    list.push(row('Done', undefined, { go: 1, ok: () => GARAGE.back() }));
    return list;
  },
  side: () => { const v = CARS[gSel.car], s = specFor(v.id); return `<h2>${v.n}</h2><p>${save.owned.includes(v.id) ? 'Owned' : 'Price $' + v.cost.toLocaleString('en-US')}</p>${statBars(s)}`; },
};
function showCar(id) {
  if (!player) return;
  scene.remove(player.mesh); player.mesh = modelFor(id); scene.add(player.mesh); player.sync(0, track);
}

const SETTINGS = {
  title: 'Settings', back: () => { confirmReset = false; go(MAIN); },
  rows: () => {
    const s = save.set;
    return [
      row('Speed', ['km/h', 'mph'][s.units], { change: d => { s.units = cyc(s.units, 2, d); store(); } }),
      row('Camera', ['Chase', 'Far', 'Bonnet'][s.cam], { change: d => { s.cam = cyc(s.cam, 3, d); store(); }, desc: 'You can also switch camera during a race (C key or △)' }),
      row('Auto accelerate', ['Auto', 'Always on', 'Off'][s.auto], { change: d => { s.auto = cyc(s.auto, 3, d); store(); }, desc: 'Auto: on with the TV remote, off when you use a controller trigger' }),
      row('Graphics', ['Low (fastest)', 'Medium', 'High'][s.gfx], { change: d => { s.gfx = cyc(s.gfx, 3, d); store(); resize(); trackKey = ''; previewTrack(); }, desc: 'Use Low if the game feels slow on your box. Smoothing changes on restart.' }),
      row('Sound', ['Off', 'On'][s.sound], { change: d => { s.sound = cyc(s.sound, 2, d); setSound(!!s.sound); store(); } }),
      row(confirmReset ? 'Press OK again to reset' : 'Reset progress', undefined, { desc: 'Deletes money, cars and best laps', ok: () => { if (!confirmReset) { confirmReset = true; return; } localStorage.removeItem(SAVE_KEY); location.reload(); } }),
      row('Done', undefined, { go: 1, ok: () => SETTINGS.back() }),
    ];
  },
};

const HELP = {
  title: 'How to play', back: () => go(MAIN),
  rows: () => [row('Back', undefined, { go: 1, ok: () => go(MAIN) })],
  extra: () => `<div class="help"><p><b>TV remote</b><br>◀ ▶ steer · ▲ nitro · ▼ brake · OK drift · Back pause<br>The car accelerates by itself.</p>
  <p><b>PS4 controller</b> (pair it with the box in Bluetooth settings)<br>Left stick steer · R2 gas · L2 brake · ✕ nitro · ▢ drift · △ camera · OPTIONS pause</p>
  <p><b>Tips</b> Drifting and driving fill the nitro bar. Stay on the road: grass and sand slow you down (except the Dune Falcon). Win races to earn money for cars and upgrades.</p></div>`,
};

const PAUSE = {
  title: 'Paused', back: () => resume(),
  rows: () => [
    row('Resume', undefined, { go: 1, ok: () => resume() }),
    row('Restart', undefined, { ok: () => startRace() }),
    row('Camera', ['Chase', 'Far', 'Bonnet'][W.camMode], { change: d => { W.camMode = cyc(W.camMode, 3, d); } }),
    row('Quit to menu', undefined, { ok: () => toMenu() }),
  ],
};
function pause() { if (W.state !== 'race' && W.state !== 'count') return; W.prev = W.state; W.state = 'pause'; silence(); go(PAUSE); }
function resume() { W.state = W.prev || 'race'; showMenu(false); clearNav(); }
function toMenu() { W.state = 'menu'; silence(); $('hud').classList.add('hide'); showroom(); go(MAIN); }

function results(pos) {
  W.state = 'results'; silence();
  const order = standings();
  const lines = W.mode === 'race' ? order.map((c, i) => `<tr class="${c === player ? 'me' : ''}"><td>${i + 1}. ${c.name}</td><td>${c.finished ? fmt(c.finishT) : 'Lap ' + clamp(c.lap + 1, 1, W.laps)}</td></tr>`).join('') :
    `<tr class="me"><td>Your time</td><td>${W.busted ? 'Busted' : fmt(W.finishT)}</td></tr><tr><td>Best lap</td><td>${fmt(player.bestLap)}</td></tr>`;
  const RES = {
    title: W.busted ? 'Busted!' : W.mode === 'race' ? (pos === 1 ? 'You win!' : ordinal(pos) + ' place') : 'Finished',
    sub: 'Earned $' + W.earned.toLocaleString('en-US') + (W.newBest ? ' · New best lap!' : ''),
    rows: () => [row('Race again', undefined, { go: 1, ok: () => startRace() }), row('Menu', undefined, { ok: () => toMenu() })],
    extra: () => `<table style="margin-top:.6rem">${lines}</table>`,
    back: () => toMenu(),
  };
  $('hud').classList.add('hide');
  go(RES);
}

// Android back button: returns 'exit' when the app should close.
window.OP_back = () => {
  if (W.state === 'race' || W.state === 'count') { pause(); return 'ok'; }
  if (screen === MAIN && W.state === 'menu') return 'exit';
  menuInput('back'); return 'ok';
};

// ---------------------------------------------------------------- main loop
let last = performance.now(), lastBeep = 4;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  W.t += dt;
  const evs = pollNav();
  if (W.state === 'menu' || W.state === 'pause' || W.state === 'results') { for (const e of evs) { if (W.state === 'menu' || W.state === 'pause' || W.state === 'results') menuInput(e); } }
  else for (const e of evs) { if (e === 'pause' || e === 'back') pause(); if (e === 'camera') W.camMode = (W.camMode + 1) % 3; }

  if (W.state === 'count') {
    W.count -= dt;
    const n = Math.ceil(W.count);
    if (n !== lastBeep && n > 0) { lastBeep = n; msg(String(n)); beep(440, 0.15); }
    if (W.count <= 0) { W.state = 'race'; msg('GO!'); beep(880, 0.35); }
    for (const c of cars) c.sync(dt, track);
    driveControls(dt, save.set.auto);
    engineSound(0, 1, 0.3, false, false, true);
  } else if (W.state === 'race') {
    raceStep(dt);
    updateHud(dt);
  }
  if (W.state === 'count') updateHud(dt);
  if (headlight && player) {
    const f = tmpV.set(Math.sin(player.h), 0, Math.cos(player.h));
    headlight.position.set(player.pos.x + f.x * 1.5, player.pos.y + 1.2, player.pos.z + f.z * 1.5);
    headlight.target.position.set(player.pos.x + f.x * 30, player.pos.y, player.pos.z + f.z * 30);
  }
  updateCamera(dt);
  if (track) { track.sky.position.copy(camera.position); }
  if (rain) {
    rain.position.set(camera.position.x, camera.position.y - 10, camera.position.z);
    const p = rain.geometry.attributes.position, a = p.array;
    for (let i = 0; i < a.length; i += 6) { a[i + 1] -= dt * 38; a[i + 4] -= dt * 38; if (a[i + 1] < 0) { a[i + 1] += 40; a[i + 4] += 40; } }
    p.needsUpdate = true;
  }
  renderer.render(scene, camera);
}

function raceStep(dt) {
    W.raceT += dt;
    const env = { wet: track.wet, player, onHit: (c, v) => { if (c === player) thud(v); } };
    const pc = driveControls(dt, save.set.auto);
    if (W.done) { pc.throttle = 0; pc.brake = 0.4; pc.nitro = false; pc.steer *= 0.3; }
    // physics in two sub-steps for stability
    const sub = 2, h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const c of cars) c.update(h, c === player ? pc : aiControl(c, track, cars, env), track, env);
      collide(env);
    }
    for (const c of cars) {
      // auto-recover cars that are stuck against a wall or facing the wrong way
      const trying = c === player ? pc.throttle > 0.5 || pc.brake > 0.5 : true;
      if (trying && Math.abs(c.vf) < 2.5) c.stuckT = (c.stuckT || 0) + dt; else c.stuckT = 0;
      if (c !== player && c.wrong) c.wrongStuck = (c.wrongStuck || 0) + dt; else c.wrongStuck = 0;
      if (c.stuckT > (c === player ? 2.2 : 1.6) || c.wrongStuck > 2) recover(c);
      c.sync(dt, track);
    }
    if (player.wrong) { player.wrongT += dt; if (player.wrongT > 1.2 && noteTimer <= 0) note('Wrong way!'); } else player.wrongT = 0;
    if (player.hitT > 0) player.hitT -= dt;
    if (W.mode === 'police' && !W.done) {
      let near = 999; for (const c of cars) if (c.kind === 'police') near = Math.min(near, c.pos.distanceTo(player.pos));
      if (near < 14) player.heat += dt * (player.vf < 12 ? 30 : 14); else player.heat = Math.max(0, player.heat - dt * 8);
      if (player.heat >= 100) finishRace(true);
    }
    W.gear = engineSound(player.vf, player.spec.top, pc.throttle, player.boost, player.drift && Math.abs(player.vl) > 3, true);
}

function recover(c) {
  const N = track.N, i = (c.idx + 3) % N, keepLat = clamp(c.lat || 0, -ROAD_HALF + 2, ROAD_HALF - 2);
  const lat = c === player ? clamp(keepLat, -3, 3) : c.kind === 'traffic' ? c.lane : keepLat;
  const lap = c.lap, half = c.half;
  c.place(track, i, lat); c.lap = lap; c.half = half;
  c.vel.set(Math.sin(c.h) * 6, 0, Math.cos(c.h) * 6);
  c.stuckT = 0; c.wrongStuck = 0;
  if (c === player) { note('Back on the road'); camSnap = true; }
}

function collide(env) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz;
    if (d2 > 6.5 || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, over = 2.55 - d;
    if (over <= 0) continue;
    a.pos.x -= nx * over / 2; a.pos.z -= nz * over / 2; b.pos.x += nx * over / 2; b.pos.z += nz * over / 2;
    const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
    if (rv < 0) {
      const imp = -rv * 0.65;
      a.vel.x -= nx * imp; a.vel.z -= nz * imp; b.vel.x += nx * imp; b.vel.z += nz * imp;
      if ((a === player || b === player) && -rv > 3) { thud(-rv); player.hitT = 0.2; }
    }
  }
}

// test hook (used by automated tests; harmless in the app)
window.__op = { W, get cars() { return cars; }, get player() { return player; }, standings, step(n, dt) { for (let i = 0; i < n && W.state === 'race'; i++) raceStep(dt || 1 / 30); } };

// ---------------------------------------------------------------- boot
function boot() {
  setSound(!!save.set.sound);
  showroom();
  gSel.car = Math.max(0, CARS.findIndex(c => c.id === save.car));
  go(MAIN);
  $('load').classList.add('hide');
  requestAnimationFrame(frame);
  window.addEventListener('pointerdown', () => initAudio(), { once: true });
}
try { boot(); } catch (e) { $('load').textContent = 'Error: ' + e.message; throw e; }
