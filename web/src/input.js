// Unified input: TV remote (arrow keys + Enter + Back), keyboard,
// PS4/other controllers via the browser Gamepad API, and via the Android app bridge.

const keys = {};
const nav = [];            // queued menu events: up, down, left, right, ok, back, pause, camera
const native = { x: 0, gas: 0, brake: 0, btn: {}, t: -1e9 };
let lastPadUse = 0, lastRemoteUse = 0;
const prevPad = {};

function push(e) { nav.push(e); }

const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Enter: 'ok', ' ': 'ok', NumpadEnter: 'ok', Escape: 'back', Backspace: 'back', GoBack: 'back', BrowserBack: 'back',
  p: 'pause', P: 'pause', c: 'camera', C: 'camera', MediaPlayPause: 'pause', ContextMenu: 'pause',
};
const CODEMAP = { 19: 'ArrowUp', 20: 'ArrowDown', 21: 'ArrowLeft', 22: 'ArrowRight', 23: 'Enter', 66: 'Enter', 13: 'Enter', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 27: 'Escape', 8: 'Backspace' };

function keyName(e) { return KEYMAP[e.key] ? e.key : (CODEMAP[e.keyCode] || e.key); }

window.addEventListener('keydown', e => {
  const k = keyName(e);
  if (!keys[k] && KEYMAP[k]) push(KEYMAP[k]);
  else if (keys[k] && /Arrow/.test(k)) push(KEYMAP[k]); // key repeat while held in menus
  keys[k] = true; lastRemoteUse = performance.now();
  if (KEYMAP[k] || k === 'Shift') e.preventDefault();
}, true);
window.addEventListener('keyup', e => { keys[keyName(e)] = false; }, true);
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// Called by the Android app (MainActivity) with controller data.
window.OverpassPad = {
  axes(x, gas, brake) { native.x = x; native.gas = gas; native.brake = brake; native.t = performance.now(); lastPadUse = native.t; },
  btn(name, down) {
    const was = native.btn[name]; native.btn[name] = down; native.t = lastPadUse = performance.now();
    if (down && !was) {
      const map = { A: 'ok', B: 'back', START: 'pause', SELECT: 'pause', Y: 'camera', UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right' };
      if (map[name]) push(map[name]);
    }
  },
};

function readPads() {
  const out = { x: 0, gas: 0, brake: 0, nitro: false, drift: false, used: false };
  let pads = [];
  try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
  for (const p of pads) {
    if (!p || !p.connected) continue;
    const b = i => (p.buttons[i] ? (typeof p.buttons[i] === 'object' ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : p.buttons[i]) : 0);
    const ax = Math.abs(p.axes[0] || 0) > 0.12 ? p.axes[0] : 0;
    const dpx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    out.x = ax || dpx; out.gas = Math.max(b(7), b(5) > 0.5 ? 1 : 0); out.brake = Math.max(b(6), b(4) > 0.5 ? 1 : 0);
    out.nitro = b(0) > 0.5; out.drift = b(2) > 0.5;
    const st = { up: b(12) || (p.axes[1] < -0.6), down: b(13) || (p.axes[1] > 0.6), left: b(14) || (p.axes[0] < -0.6), right: b(15) || (p.axes[0] > 0.6), ok: b(0), back: b(1), camera: b(3), pause: b(9) || b(8) };
    for (const k in st) {
      const v = !!st[k], key = p.index + k;
      if (v && !prevPad[key]) push(k);
      prevPad[key] = v;
    }
    if (out.x || out.gas || out.brake || out.nitro || out.drift) out.used = true;
  }
  if (out.used) lastPadUse = performance.now();
  return out;
}

let steerSmooth = 0;
// Returns the driving controls for this frame.
export function driveControls(dt, autoAccel) {
  const pad = readPads();
  const nOn = performance.now() - native.t < 1500;
  const nb = native.btn;
  const padActive = performance.now() - lastPadUse < 4000 && lastPadUse > lastRemoteUse;
  let kx = (keys.ArrowRight || keys.d || keys.D ? 1 : 0) - (keys.ArrowLeft || keys.a || keys.A ? 1 : 0);
  if (nOn) kx = kx || (nb.RIGHT ? 1 : 0) - (nb.LEFT ? 1 : 0);
  // digital steering eases in so the TV remote feels smooth
  steerSmooth += ((kx) - steerSmooth) * Math.min(1, dt * (kx ? 6 : 10));
  let steer = steerSmooth;
  const analog = nOn && Math.abs(native.x) > 0.1 ? native.x : pad.x;
  if (Math.abs(analog) > Math.abs(steer)) steer = analog;
  steer = Math.sign(steer) * Math.min(1, Math.abs(steer) ** 1.3);

  let gas = Math.max(pad.gas, nOn ? native.gas : 0, keys.w || keys.W ? 1 : 0);
  let brake = Math.max(pad.brake, nOn ? native.brake : 0, keys.ArrowDown || keys.s || keys.S ? 1 : 0, nOn && nb.DOWN ? 1 : 0);
  const auto = autoAccel === 1 || (autoAccel === 0 && !padActive);
  if (auto && !brake) gas = Math.max(gas, 1);
  // TV remote: Up = nitro, OK = drift.  Controller: X = nitro, square = drift.
  const nitro = !!(keys.ArrowUp || keys[' '] || pad.nitro || (nOn && (nb.A || nb.UP)) );
  const drift = !!(keys.Enter || keys.Shift || pad.drift || (nOn && (nb.X || nb.R1)));
  return { steer, throttle: gas, brake, nitro, drift, padActive };
}

export function pollNav() { readPads(); const out = nav.slice(); nav.length = 0; return out; }
export function clearNav() { nav.length = 0; }
export function padConnected() {
  if (performance.now() - native.t < 5000) return true;
  try { const p = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of p) if (g && g.connected) return true; } catch (e) { }
  return false;
}
