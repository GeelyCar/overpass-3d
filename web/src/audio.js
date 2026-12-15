// Synthesised sound: engine, nitro, tyre screech, hits and beeps. No sound files needed.
let ctx = null, master, eng, eng2, engGain, filt, noiseSrc, nitroGain, skidGain, skidFilt, on = true;

function noiseBuffer(c) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ctx.destination);
    filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900; filt.Q.value = 3;
    engGain = ctx.createGain(); engGain.gain.value = 0;
    eng = ctx.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 60;
    eng2 = ctx.createOscillator(); eng2.type = 'square'; eng2.frequency.value = 30;
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    eng.connect(filt); eng2.connect(g2); g2.connect(filt); filt.connect(engGain); engGain.connect(master);
    eng.start(); eng2.start();
    const nb = noiseBuffer(ctx);
    noiseSrc = ctx.createBufferSource(); noiseSrc.buffer = nb; noiseSrc.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1400; nf.Q.value = 0.8;
    nitroGain = ctx.createGain(); nitroGain.gain.value = 0;
    skidFilt = ctx.createBiquadFilter(); skidFilt.type = 'bandpass'; skidFilt.frequency.value = 2600; skidFilt.Q.value = 6;
    skidGain = ctx.createGain(); skidGain.gain.value = 0;
    noiseSrc.connect(nf); nf.connect(nitroGain); nitroGain.connect(master);
    noiseSrc.connect(skidFilt); skidFilt.connect(skidGain); skidGain.connect(master);
    noiseSrc.start();
  } catch (e) { ctx = null; }
}

export function setSound(v) { on = v; if (master) master.gain.value = v ? 0.5 : 0; }

export function engineSound(speed, top, throttle, boost, skid, active) {
  if (!ctx) return;
  const t = ctx.currentTime;
  // fake gearbox: rpm rises within each of 6 gears
  const r = Math.max(0, speed) / top, gear = Math.min(5, Math.floor(r * 6)), within = r * 6 - gear;
  const rpm = active ? 0.25 + within * 0.75 * (0.6 + gear * 0.08) : 0.2;
  eng.frequency.setTargetAtTime(45 + rpm * 150 + gear * 6, t, 0.05);
  eng2.frequency.setTargetAtTime((45 + rpm * 150) / 2, t, 0.05);
  filt.frequency.setTargetAtTime(500 + rpm * 1500 + throttle * 400, t, 0.08);
  engGain.gain.setTargetAtTime(active ? 0.16 + throttle * 0.1 : 0.06, t, 0.1);
  nitroGain.gain.setTargetAtTime(boost ? 0.22 : 0, t, 0.08);
  skidGain.gain.setTargetAtTime(skid ? 0.12 : 0, t, 0.06);
  return gear + 1;
}

export function silence() { if (!ctx) return; const t = ctx.currentTime; engGain.gain.setTargetAtTime(0, t, 0.1); nitroGain.gain.setTargetAtTime(0, t, 0.05); skidGain.gain.setTargetAtTime(0, t, 0.05); }

export function beep(f, d = 0.15, type = 'square', vol = 0.2) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f; g.gain.value = vol;
  g.gain.setTargetAtTime(0, ctx.currentTime + d * 0.6, d * 0.3);
  o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + d + 0.3);
}

export function thud(v) { beep(70 + Math.random() * 30, 0.12, 'triangle', Math.min(0.5, v * 0.04)); }
