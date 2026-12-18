// Night Brawler - a small Streets of Rage style beat 'em up.
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const W = 384, H = 216, FLOOR_TOP = 138, FLOOR_BOT = 208, STAGE_LEN = 1800;

// ---------- input ----------
const keys = {}, pressed = {};
addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
  const k = e.key.toLowerCase();
  if (!keys[k]) pressed[k] = true;
  keys[k] = true; initAudio();
  if (k === 'm' && musicGain) { musicOn = !musicOn; musicGain.gain.cancelScheduledValues(0); musicGain.gain.value = musicOn ? 0.45 : 0; }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
const down = (...ks) => ks.some(k => keys[k]);
const hit = (...ks) => ks.some(k => pressed[k]);

// ---------- audio ----------
let actx, musicGain, dlyIn, noiseBuf, musicOn = true, nextT = 0, mstep = 0;
function initAudio() {
  if (actx === undefined) { try { actx = new AudioContext(); startMusic(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
}
// Raw 90s boom bap: dusty minor-key chopped stabs, hard kick and cracking snare, gritty and compressed.
const mf = n => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [57, 60, 62, 65], [56, 59, 62, 64]];   // Am7  Fmaj7  Dm7  E7
const ROOTS = [45, 41, 38, 40];
function startMusic() {
  musicGain = actx.createGain(); musicGain.gain.value = musicOn ? 0.45 : 0;
  // gritty saturation -> glue compressor -> dusty top end
  const shaper = actx.createWaveShaper(), curve = new Float32Array(512);
  for (let i = 0; i < 512; i++) { const x = i / 256 - 1; curve[i] = Math.tanh(x * 1.8) / Math.tanh(1.8); }
  shaper.curve = curve;
  const comp = actx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.14;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5500;
  musicGain.connect(shaper); shaper.connect(comp); comp.connect(lp); lp.connect(actx.destination);
  const dly = actx.createDelay(); dly.delayTime.value = 0.33;
  const fb = actx.createGain(); fb.gain.value = 0.25;
  const dlp = actx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 1200;
  dlyIn = actx.createGain(); dlyIn.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(musicGain);
  noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
  const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // loud vinyl crackle loop
  const cb = actx.createBuffer(1, actx.sampleRate * 4, actx.sampleRate), cd = cb.getChannelData(0);
  for (let i = 0; i < cd.length; i++) cd[i] = Math.random() < 0.0015 ? (Math.random() * 2 - 1) : (Math.random() * 2 - 1) * 0.03;
  const cs = actx.createBufferSource(); cs.buffer = cb; cs.loop = true;
  const chp = actx.createBiquadFilter(); chp.type = 'highpass'; chp.frequency.value = 1000;
  const cg = actx.createGain(); cg.gain.value = 0.22;
  cs.connect(chp); chp.connect(cg); cg.connect(musicGain); cs.start();
  nextT = actx.currentTime + 0.15;
  setInterval(scheduleMusic, 60);
}
function tone(f, t, dur, type, vol, send = 0) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(musicGain);
  if (send) { const s = actx.createGain(); s.gain.value = send; g.connect(s); s.connect(dlyIn); }
  o.start(t); o.stop(t + dur + 0.05);
}
// Sampled-sounding chord stab: detuned saws through a closing low-pass filter.
function stab(notes, t, dur, vol) {
  const f = actx.createBiquadFilter(), g = actx.createGain();
  f.type = 'lowpass'; f.Q.value = 2;
  f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(450, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  f.connect(g); g.connect(musicGain);
  const s = actx.createGain(); s.gain.value = 0.12; g.connect(s); s.connect(dlyIn);
  notes.forEach(n => {
    const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mf(n); o.detune.value = (Math.random() - .5) * 24;
    o.connect(f); o.start(t); o.stop(t + dur + 0.05);
  });
}
function noise(t, type, freq, dur, vol, q = 0.7) {
  const n = actx.createBufferSource(); n.buffer = noiseBuf;
  const f = actx.createBiquadFilter(), g = actx.createGain();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f); f.connect(g); g.connect(musicGain); n.start(t); n.stop(t + dur + 0.02);
}
function drum(t, kind, vol) {
  if (kind === 'kick') {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.35);
    noise(t, 'bandpass', 2500, 0.02, vol * 0.4);                       // beater click
  } else if (kind === 'snare') {
    tone(190, t, 0.1, 'triangle', vol * 0.8);                          // body
    noise(t, 'bandpass', 2300, 0.2, vol, 0.6); noise(t, 'highpass', 5000, 0.12, vol * 0.5); // crack
  } else if (kind === 'ohat') noise(t, 'highpass', 7500, 0.22, vol);
  else noise(t, 'highpass', 8000, 0.035, vol);
}
function scheduleMusic() {
  if (!actx || actx.state !== 'running') return;
  const spb = 60 / 92 / 4; // 16th note
  while (nextT < actx.currentTime + 0.3) {
    const bar = Math.floor(mstep / 16) % 4, s = mstep % 16, t = nextT + (s % 2 ? spb * 0.3 : 0); // MPC-style swing
    const ch = CHORDS[bar], root = ROOTS[bar];
    // chopped chord stabs
    if (s === 0) stab(ch, t, 1.3, .085);
    if (s === 6 && Math.random() < .85) stab(ch, t, .28, .07);
    if (s === 10 && Math.random() < .65) stab(ch, t, .24, .06);
    if (bar === 3 && s === 14) stab(ch, t, .2, .06);
    // hard kick pattern, sub bass locked to it
    const kick = s === 0 || s === 7 || s === 10 || (s === 14 && (bar === 3 || Math.random() < .25)) || (s === 3 && Math.random() < .2);
    if (kick) { drum(t, 'kick', s === 0 ? .9 : .7); tone(mf(root), t, .3, 'sine', .38); tone(mf(root + 12), t, .12, 'triangle', .05); }
    // snare on 2 and 4 plus ghost notes
    if (s === 4 || s === 12) drum(t, 'snare', .3);
    if ((s === 9 || s === 15) && Math.random() < .3) drum(t, 'snare', .06);
    // hats: swung 8ths, open hat, fill at the end of the loop
    if (s % 2 === 0) drum(t, 'hat', s % 4 === 0 ? .06 : .035);
    if (s === 14 && Math.random() < .5) drum(t, 'ohat', .05);
    if (bar === 3 && s >= 12 && s % 2) drum(t, 'hat', .04);
    mstep++; nextT += spb;
  }
}

function sfx(freq, dur, type = 'square', vol = 0.06, slide = 0) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), actx.currentTime + dur);
  g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
}
// Hit sounds get their own bus with a limiter, so they cut through the music without clipping.
let fxBus;
function bus() {
  if (!fxBus) {
    const lim = actx.createDynamicsCompressor();
    lim.threshold.value = -6; lim.ratio.value = 12; lim.attack.value = 0.001; lim.release.value = 0.08;
    fxBus = actx.createGain(); fxBus.gain.value = 1;
    fxBus.connect(lim); lim.connect(actx.destination);
  }
  return fxBus;
}
// Duck the music for a moment so a hit is heard clearly.
function duck(t, amt = .45, len = .18) {
  if (!musicGain || !musicOn) return;
  const g = musicGain.gain, v = 0.45;
  g.cancelScheduledValues(t); g.setValueAtTime(v * amt, t); g.linearRampToValueAtTime(v, t + len);
}
// Noise layer helper for the foley sounds below: filtered white noise with a fast attack and a set decay.
function nz(out, t, type, f0, f1, q, vol, atk, dur) {
  const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  n.buffer = noiseBuf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random() * .8); n.stop(t + dur + .02);
}
let punchSat;
function sat(out) {                      // soft clipper gives low thuds harmonics that small speakers can reproduce
  if (!punchSat) {
    punchSat = actx.createWaveShaper(); const c = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 4); }
    punchSat.curve = c; punchSat.connect(out);
  }
  return punchSat;
}
// Realistic punch, built like movie foley: a sharp skin crack, a meaty slap, and a low saturated body thud.
// Every hit is slightly randomised so a combo doesn't sound like a machine gun.
function impact(heavy) {
  if (!actx || !noiseBuf) return;
  const t = actx.currentTime, out = bus(), r = 0.88 + Math.random() * 0.24;
  sat(out);
  // 1. crack: very short, bright transient of knuckles on skin
  nz(out, t, 'highpass', 3500 * r, 2500 * r, .7, heavy ? .9 : .75, .001, .025);
  // 2. slap: the meaty mid-range body of the hit
  nz(out, t, 'bandpass', 1400 * r, 600 * r, 1.2, heavy ? 1 : .85, .002, heavy ? .11 : .07);
  // 3. thud: low pitched body blow, driven into the clipper
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime((heavy ? 150 : 190) * r, t); o.frequency.exponentialRampToValueAtTime((heavy ? 50 : 70) * r, t + (heavy ? .16 : .1));
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(heavy ? .9 : .6, t + .003); g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? .22 : .13));
  o.connect(g); g.connect(punchSat); o.start(t); o.stop(t + .25);
  // 4. heavy hits add a dull crunch and a short low tail
  if (heavy) { nz(out, t + .004, 'lowpass', 900, 300, .8, .55, .004, .16); nz(punchSat, t, 'lowpass', 220, 90, 1, .5, .003, .14); }
  duck(t, heavy ? .3 : .45, heavy ? .25 : .16);
}
// Knife stab: a thin steel slice, a wet pierce that sweeps down, and a muffled body thud. No knuckle crack.
function stabSound() {
  if (!actx || !noiseBuf) return;
  const t = actx.currentTime, out = bus(), r = 0.9 + Math.random() * 0.2;
  nz(out, t, 'highpass', 6500 * r, 2600 * r, .8, .45, .001, .05);                 // slice
  nz(out, t + .006, 'bandpass', 1100 * r, 320 * r, 3.5, .8, .004, .1);            // wet pierce
  nz(out, t + .012, 'bandpass', 700 * r, 250 * r, 5, .35, .01, .12);              // squelch tail
  nz(out, t + .004, 'lowpass', 320, 120, .8, .6, .004, .11);                      // muffled thud
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(130 * r, t); o.frequency.exponentialRampToValueAtTime(60, t + .08);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.35, t + .004); g.gain.exponentialRampToValueAtTime(0.0001, t + .1);
  o.connect(g); g.connect(sat(out)); o.start(t); o.stop(t + .12);
  duck(t, .5, .14);
}
// Whoosh of a fist or weapon cutting the air: band-passed noise sweeping up, with a soft attack.
function whoosh(weapon) {
  if (!actx || !noiseBuf) return;
  const t = actx.currentTime, out = bus(), r = 0.9 + Math.random() * 0.2, d = weapon ? .2 : .13;
  const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  n.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = weapon ? 3 : 1.6;
  f.frequency.setValueAtTime((weapon ? 300 : 500) * r, t); f.frequency.exponentialRampToValueAtTime((weapon ? 1300 : 1800) * r, t + d * .7);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(weapon ? .35 : .22, t + d * .6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random() * .8); n.stop(t + d + .02);
}
// Grunt: a buzzing voice through two vowel formants ("uh"), with a little breath noise and a falling pitch.
function grunt(base, dur = 0.2, vol = 0.5) {
  if (!actx) return;
  const t = actx.currentTime, out = bus(), g = actx.createGain();
  g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  g.connect(out);
  const o = actx.createOscillator();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(base * 1.25, t); o.frequency.exponentialRampToValueAtTime(base * .75, t + dur);
  const vib = actx.createOscillator(), vg = actx.createGain(); vib.frequency.value = 28; vg.gain.value = base * .06;
  vib.connect(vg); vg.connect(o.frequency);
  for (const [fr, q, lv] of [[650, 4, 1], [1100, 5, .6], [2500, 6, .25]]) {
    const f = actx.createBiquadFilter(), fg = actx.createGain();
    f.type = 'bandpass'; f.frequency.value = fr * (base > 180 ? 1.18 : 1); f.Q.value = q; fg.gain.value = lv * 2.2;
    o.connect(f); f.connect(fg); fg.connect(g);
  }
  if (noiseBuf) {
    const n = actx.createBufferSource(), hp = actx.createBiquadFilter(), ng = actx.createGain();
    n.buffer = noiseBuf; hp.type = 'bandpass'; hp.frequency.value = 1500; ng.gain.value = .25;
    n.connect(hp); hp.connect(ng); ng.connect(g); n.start(t, Math.random() * .5); n.stop(t + dur);
  }
  o.start(t); vib.start(t); o.stop(t + dur + .02); vib.stop(t + dur + .02);
}
// Player pain cry: a rough voice that jumps up in pitch then falls, with the vowel opening from "uh" to "ah"
// ("ugh-ah!"), vocal fry, and breath. Getting knocked out gives a longer, falling "aaargh".
function painCry(base, female, dead) {
  if (!actx) return;
  const t = actx.currentTime, out = bus(), r = 0.93 + Math.random() * 0.14, b = base * r;
  const dur = dead ? .75 : .32 + Math.random() * .06, fs = female ? 1.18 : 1;
  const env = actx.createGain();
  env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(.75, t + .012);
  env.gain.setValueAtTime(.75, t + dur * .35); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  // vocal fry: wobble the loudness at a low rate so the voice sounds strained
  const fry = actx.createGain(), am = actx.createOscillator(), amg = actx.createGain();
  fry.gain.value = .7; am.frequency.value = 55 + Math.random() * 20; amg.gain.value = .3;
  am.connect(amg); amg.connect(fry.gain); fry.connect(env); env.connect(out);
  const o = actx.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(b * 1.4, t); o.frequency.linearRampToValueAtTime(b * 1.8, t + .045);
  o.frequency.exponentialRampToValueAtTime(b * (dead ? .55 : .9), t + dur);
  for (const [f0, f1, q, lv] of [[420, 800, 5, 1.3], [900, 1250, 6, .8], [2500, 2600, 7, .35]]) {   // u -> a formants
    const f = actx.createBiquadFilter(), g = actx.createGain();
    f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0 * fs, t); f.frequency.linearRampToValueAtTime(f1 * fs, t + .08);
    if (dead) f.frequency.linearRampToValueAtTime(f1 * fs * .85, t + dur);
    g.gain.value = lv * 2.4; o.connect(f); f.connect(g); g.connect(fry);
  }
  if (noiseBuf) nz(env, t, 'bandpass', 1800 * fs, 1200 * fs, 1.5, .35, .01, dur);                  // breath
  o.start(t); am.start(t); o.stop(t + dur + .02); am.stop(t + dur + .02);
}
const GRUNT_PITCH = { hero_m: 130, hero_f: 240, grunt: 115, punk: 160, boss: 90 };
const S = {
  punch: () => impact(false),
  heavy: () => impact(true),
  stab:  () => stabSound(),
  pain:  (type, dead) => painCry(GRUNT_PITCH[type] || 130, type === 'hero_f', dead),
  hurt:  (type, dead) => grunt(GRUNT_PITCH[type] || 110, dead ? .45 : .2, dead ? .6 : .5),
  swing: () => whoosh(player && player.weapon && player.weapon.kind !== 'knife'),
  jump:  () => sfx(260, .12, 'square', .04, 300),
  pickup:() => { sfx(660, .08); setTimeout(() => sfx(990, .12), 80); },
  die:   () => sfx(200, .4, 'sawtooth', .08, -170),
  special:()=> sfx(150, .35, 'sawtooth', .09, 500),
  broke: () => sfx(300, .25, 'sawtooth', .08, -240),
};

// ---------- helpers ----------
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

// ---------- background ----------
const buildings = [];
for (let x = -20; x < STAGE_LEN + 400; ) {
  const w = 30 + Math.floor(rnd() * 40), h = 50 + Math.floor(rnd() * 60);
  const wins = [];
  for (let wy = 8; wy < h - 6; wy += 10) for (let wx = 4; wx < w - 6; wx += 8) if (rnd() > .45) wins.push([wx, wy, rnd() > .8]);
  buildings.push({ x, w, h, wins, col: rnd() > .5 ? '#1c1236' : '#241846' });
  x += w + Math.floor(rnd() * 6);
}
const signs = [[260, 70, 'BAR', '#ff3c8e'], [700, 60, 'HOTEL', '#35e0ff'], [1150, 66, 'NEON', '#ffd23c'], [1500, 62, 'CLUB', '#ff3c8e']];

function drawBackground(cam, t) {
  const g = ctx.createLinearGradient(0, 0, 0, FLOOR_TOP);
  g.addColorStop(0, '#0b0620'); g.addColorStop(1, '#4a1a5e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, FLOOR_TOP);
  rect(300, 18, 14, 14, '#f4e9c8'); rect(303, 18, 11, 11, '#0f0828'); // moon crescent
  // far skyline (slow)
  for (const b of buildings) {
    const bx = b.x - cam * 0.5;
    if (bx > W || bx + b.w < 0) continue;
    rect(bx, FLOOR_TOP - b.h, b.w, b.h, b.col);
    for (const [wx, wy, lit] of b.wins) rect(bx + wx, FLOOR_TOP - b.h + wy, 3, 4, lit ? '#ffe27a' : '#3a2a66');
  }
  // storefront strip
  rect(0, FLOOR_TOP - 22, W, 22, '#120a26');
  for (const [sx, sy, txt, col] of signs) {
    const x = sx - cam * 0.9;
    if (x < -80 || x > W) continue;
    rect(x - 2, FLOOR_TOP - 40, 58, 18, '#0a0518');
    ctx.fillStyle = col; ctx.font = 'bold 12px monospace';
    ctx.globalAlpha = .75 + .25 * Math.sin(t / 15 + sx);
    ctx.fillText(txt, x + 4, FLOOR_TOP - 26); ctx.globalAlpha = 1;
  }
  for (let x = -((cam * 0.9) % 64); x < W; x += 64) { rect(x, FLOOR_TOP - 20, 20, 20, '#1d1240'); rect(x + 3, FLOOR_TOP - 17, 14, 17, '#2b1a5c'); }
  // street
  rect(0, FLOOR_TOP, W, H - FLOOR_TOP, '#2a2234');
  rect(0, FLOOR_TOP, W, 4, '#6a5a7a');
  rect(0, FLOOR_TOP + 4, W, 2, '#171121');
  for (let x = -(cam % 48); x < W; x += 48) rect(x, 172, 24, 2, '#8a7a5a');
  for (let x = -(cam % 24); x < W; x += 24) rect(x, FLOOR_BOT + 4, 12, 1, '#3a3046');
  // street lamps
  for (let lx = 100; lx < STAGE_LEN + 300; lx += 360) {
    const x = lx - cam;
    if (x < -20 || x > W + 20) continue;
    rect(x, FLOOR_TOP - 60, 2, 62, '#0d0818'); rect(x - 8, FLOOR_TOP - 62, 18, 3, '#0d0818'); rect(x - 8, FLOOR_TOP - 59, 6, 3, '#ffe9a0');
    ctx.globalAlpha = .08; ctx.fillStyle = '#ffe9a0';
    ctx.beginPath(); ctx.moveTo(x - 8, FLOOR_TOP - 56); ctx.lineTo(x - 30, FLOOR_TOP + 20); ctx.lineTo(x + 14, FLOOR_TOP + 20); ctx.fill(); ctx.globalAlpha = 1;
  }
}

// ---------- entities ----------
const TYPES = {
  hero_m: { hp: 100, speed: 1.4, skin: '#f0b080', shirt: '#2a6cff', pants: '#2b2b55', hair: '#5a3418', band: '#ff3c3c', tee: '#e8e8f0', shoe: '#2a2a3a', sole: '#e0e0e0' },
  hero_f: { hp: 100, speed: 1.45, skin: '#f4bc98', shirt: '#ff4fa0', pants: '#3a2a6a', hair: '#2a1450', band: '#35e0ff', long: true, skirt: '#ff4fa0', shoe: '#f0f0f0', sole: '#b0b0b0' },
  grunt:  { hp: 30, speed: .7, dmg: 6, skin: '#e0a070', shirt: '#b83030', pants: '#3a3a3a', hair: '#111', band: '#222' },
  punk:   { hp: 45, res: .85, speed: 1.0, dmg: 8, skin: '#d8a078', shirt: '#2fa84f', pants: '#222', hair: '#ff3c8e', band: '#ff3c8e' },
  boss:   { hp: 280, res: .65, speed: .8, dmg: 16, skin: '#c88a60', shirt: '#6a1a8a', pants: '#111', hair: '#ddd', band: '#ffd23c', big: true },
};
const WEAPONS = {
  bat:   { name: 'BAT',   dmg: 20, reach: 38, uses: 14, len: 26, col: '#c8883a' },
  knife: { name: 'KNIFE', dmg: 13, reach: 30, uses: 18, len: 16, col: '#d8e4f0' },
  pipe:  { name: 'PIPE',  dmg: 24, reach: 40, uses: 10, len: 26, col: '#8a96a8' },
};
// Combat knife: wrapped grip, steel guard, tapered blade with a lit edge and a point.
function drawKnife(put, x, y) {
  put(x, y, 5, 3, '#2a2420'); put(x + 1, y, 1, 3, '#4a4038'); put(x + 3, y, 1, 3, '#4a4038'); // grip
  put(x + 5, y - 1, 2, 5, '#8a94a0');                                                       // guard
  put(x + 7, y, 8, 1, '#9aa8b8'); put(x + 7, y + 1, 8, 1, '#dfe8f2'); put(x + 7, y + 2, 6, 1, '#ffffff'); // blade
  put(x + 15, y, 1, 1, '#9aa8b8'); put(x + 13, y + 2, 2, 1, '#c8d4e0');                                    // tip
}
// Wooden bat drawn along a direction: knob, taped grip, tapering barrel with grain and a lit edge.
function drawBat(put, x, y, dx, dy, len) {
  const steep = Math.abs(dy) > Math.abs(dx);
  const line = (X, Y, col) => { const h = Math.floor(col.length / 2); col.forEach((c, k) => steep ? put(X - h + k, Y, 1, 2, c) : put(X, Y - h + k, 2, 1, c)); };
  for (let i = 0; i <= len; i++) {
    const X = Math.round(x + dx * i), Y = Math.round(y + dy * i);
    if (i === len) { line(X, Y, Array(5).fill('#6a3e18')); break; }                        // end cap
    if (i < 2) { line(X, Y, Array(4).fill('#3a2414')); continue; }                         // knob
    if (i < 9) { const c = i % 3 === 0 ? '#3c3c3c' : '#161616'; line(X, Y, [c, c]); continue; } // taped grip
    const th = Math.min(6, 2 + Math.floor((i - 9) * .28)), col = Array(th).fill('#b87a34');   // tapering wood barrel
    col[0] = '#e3a45a'; col[th - 1] = '#7a4a1c'; if (i % 5 === 0 && th > 3) col[2] = '#8a5a26';
    line(X, Y, col);
  }
}
// Steel pipe drawn along a direction: rag-wrapped grip, grey galvanised tube with a bright top edge,
// scuffs and rust spots, and a heavy threaded coupling on the striking end.
function drawPipe(put, x, y, dx, dy, len) {
  const steep = Math.abs(dy) > Math.abs(dx);
  for (let i = 0; i < len; i++) {
    const X = Math.round(x + dx * i), Y = Math.round(y + dy * i);
    let col;                                                     // colours across the tube, top (lit) to bottom (shaded)
    if (i === 0) col = ['#3e444c', '#2a2f35', '#3e444c'];                                          // cut end
    else if (i < 7) col = i % 2 ? ['#5a4a3a', '#5a4a3a', '#3a2e24'] : ['#6e5c48', '#6e5c48', '#4a3c2e']; // rag grip
    else if (i >= len - 4) { const m = i % 2 ? '#5c646e' : '#76808c'; col = ['#aab4c0', m, m, m, '#2e343a']; } // threaded coupling
    else col = ['#d4dce6', i === 11 || i === 15 ? '#8a4a22' : i === 13 ? '#b4bec8' : '#8a96a4', '#4e5862']; // steel, rust, scuff
    const h = Math.floor(col.length / 2);
    col.forEach((c, k) => steep ? put(X - h + k, Y, 1, 2, c) : put(X, Y - h + k, 2, 1, c));
  }
}
// Pipe hitting a body: a short, dull metallic clank (inharmonic partials that die fast).
function clank() {
  if (!actx) return;
  const t = actx.currentTime, out = bus(), base = 520 * (0.94 + Math.random() * 0.12);
  for (const [m, v, d] of [[1, .18, .22], [2.76, .12, .16], [5.4, .07, .1], [8.9, .04, .06]]) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = base * m;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02);
  }
}
const WEAPON_SPOTS = [[330, 'bat'], [640, 'pipe'], [980, 'knife'], [1300, 'bat']];
function mk(type, x, y) {
  const t = TYPES[type];
  return { type, t, x, y, z: 0, vx: 0, vy: 0, vz: 0, face: -1, hp: t.hp, maxhp: t.hp, state: 'idle', timer: 0, anim: 0,
           hurtT: 0, cd: 30 + Math.random() * 60, combo: 0, comboT: 0, hitSet: null, flash: 0, big: !!t.big };
}

let game, player, enemies, items, fx, cam = 0, camMax, wave, tick = 0, state = 'title', msgT = 0, choice = 0, straggleT = 400;
const WAVES = [
  { at: 200,  list: ['grunt', 'grunt'] },
  { at: 520,  list: ['grunt', 'punk', 'grunt'] },
  { at: 880,  list: ['punk', 'grunt', 'punk', 'grunt'] },
  { at: 1200, list: ['punk', 'punk', 'grunt', 'grunt', 'punk'] },
  { at: 1416, list: ['boss', 'grunt', 'grunt'], boss: true },
];

function startGame() {
  player = mk(choice === 0 ? 'hero_m' : 'hero_f', 60, 175); player.face = 1; player.weapon = null;
  enemies = []; items = WEAPON_SPOTS.map(([x, kind]) => ({ x, y: FLOOR_TOP + 14 + Math.random() * 45, kind })); fx = []; cam = 0; camMax = WAVES[0].at; wave = 0; tick = 0;
  game = { score: 0, lives: 3, locked: false, msg: '' };
  state = 'play';
}

function spawnWave() {
  const w = WAVES[wave];
  w.list.forEach((type, i) => {
    const fromLeft = i % 2 === 0 && wave > 0;
    const e = mk(type, cam + (fromLeft ? -20 - i * 14 : W + 20 + i * 14), FLOOR_TOP + 12 + Math.random() * (FLOOR_BOT - FLOOR_TOP - 14));
    e.cd = 40 + i * 25; enemies.push(e);
  });
  game.locked = true;
}

// ---------- combat ----------
function dealDamage(att, tgt, dmg, knock, kd) {
  if (tgt.state === 'down' || tgt.state === 'dead' || tgt.inv > 0) return false;
  if (tgt !== player) {                       // tougher types soak damage; the big boss also shrugs off knockback and knockdowns
    dmg = Math.max(1, Math.round(dmg * (tgt.t.res || 1)));
    if (tgt.big) { knock *= .3; if (tgt.hp - dmg > 0) kd = false; }
  }
  tgt.hp -= dmg; tgt.flash = 6;
  if (tgt === player) S.pain(tgt.type, tgt.hp <= 0); else S.hurt(tgt.type, tgt.hp <= 0);
  tgt.face = att.x < tgt.x ? -1 : 1;
  tgt.vx = att.face * knock; tgt.hitSet = null;
  if (tgt.hp <= 0 || kd) {
    tgt.state = 'down'; tgt.vz = 3.2; tgt.vx = att.face * (knock + 1.2); tgt.timer = 70;
    if (tgt.hp <= 0) {
      tgt.hp = 0; tgt.dead = true;
      if (tgt !== player) {
        game.score += 1; S.die();
        const r = Math.random();
        if (r < .3 || tgt.type === 'boss') items.push({ x: tgt.x, y: tgt.y, kind: 'apple' });
        else if (r < .5) items.push({ x: tgt.x, y: tgt.y, kind: Object.keys(WEAPONS)[Math.floor(Math.random() * 3)] });
      }
    }
  } else if (!(tgt.big && tgt.state === 'attack')) { tgt.state = 'hurt'; tgt.timer = tgt.big ? 7 : 16; } // boss keeps swinging through hits
  fx.push({ x: (att.x + tgt.x) / 2, y: tgt.y, z: tgt.z + (tgt.big ? 34 : 24), t: 8 });
  return true;
}

function attackBox(e, reach, depth, zr = 28) {
  return o => Math.abs(o.y - e.y) < depth && Math.abs((o.z) - (e.z)) < zr &&
              (o.x - e.x) * e.face > -4 && Math.abs(o.x - e.x) < reach;
}

// ---------- update ----------
function updatePlayer() {
  const p = player;
  p.anim++; if (p.flash > 0) p.flash--; if (p.inv > 0) p.inv--;
  if (p.comboT > 0 && --p.comboT === 0) p.combo = 0;
  const onGround = p.z <= 0;
  const free = p.state === 'idle' || p.state === 'walk' || p.state === 'jump' || p.state === 'duck';

  if (free) {
    let dx = (down('arrowright', 'd') ? 1 : 0) - (down('arrowleft', 'a') ? 1 : 0);
    let dy = (down('s', 'arrowdown') ? 1 : 0) - (down('w', 'arrowup') ? 1 : 0);
    if (onGround && down('shift')) { p.state = 'duck'; p.vx = p.vy = 0; if (dx) p.face = dx; }
    else if (onGround) {
      p.vx = dx * p.t.speed; p.vy = dy * p.t.speed * .7;
      if (dx) p.face = dx;
      p.state = dx || dy ? 'walk' : 'idle';
      if (hit('z', ' ')) { p.vz = 4; p.state = 'jump'; p.jumpAtk = false; S.jump(); }
    } else p.state = 'jump';
    const punchK = hit('j', 'x'), kickK = hit('k', 'v'), upperK = hit('u');
    if (punchK || kickK || upperK) {
      if (!onGround) { if (!p.jumpAtk) { p.jumpAtk = true; p.atk = 'jkick'; p.hitSet = new Set(); S.swing(); } }
      else if (upperK) {
        p.state = 'attack'; p.atk = 'uppercut'; p.hitSet = new Set(); p.vx = p.vy = 0; p.timer = 20; p.combo = 0; S.swing();
      } else if (kickK) {
        p.state = 'attack'; p.atk = 'kick'; p.hitSet = new Set(); p.vx = p.vy = 0; p.timer = 16; p.combo = 0; S.swing();
      } else {
        p.state = 'attack'; p.hitSet = new Set(); p.vx = p.vy = 0; p.timer = 14;
        p.atk = p.combo >= 3 ? 'finisher' : 'punch'; if (p.atk === 'finisher') p.timer = 20;
        p.hand = p.combo % 2; // 0 = lead hand, 1 = rear hand; alternates through the combo
        if (p.weapon) p.hand = 0;
        if (p.weapon && p.weapon.kind === 'knife') { p.atk = 'stab'; p.timer = 10; } // quick thrusts, no knockdown
        p.combo = (p.combo + 1) % 4; p.comboT = 36; S.swing();
      }
    }
    if (hit('l', 'c') && p.hp > 15 && onGround) {
      p.state = 'special'; p.timer = 24; p.hitSet = new Set(); p.hp -= 8; p.inv = 30; p.vx = p.vy = 0; S.special();
    }
  }
  // attack resolution
  if (p.state === 'attack') {
    p.vx = p.vy = 0;
    const kick = p.atk === 'kick', upper = p.atk === 'uppercut', fin = p.atk === 'finisher', wp = !kick && !upper && p.weapon && WEAPONS[p.weapon.kind];
    const active = upper ? p.timer === 12 : kick ? p.timer === 9 : fin ? p.timer === 11 : p.atk === 'stab' ? p.timer === 5 : p.timer === 8;
    if (active && upper) p.vz = 2; // hop into the punch
    if (active) for (const e of enemies) if (!p.hitSet.has(e) && attackBox(p, upper ? 24 : kick ? 30 : wp ? wp.reach : 26, wp ? 18 : 14, upper ? 40 : 28)(e)) {
      p.hitSet.add(e);
      const dmg = upper ? 11 : kick ? 9 : wp ? wp.dmg + (fin ? 4 : 0) : (fin ? 12 : 6);
      if (dealDamage(p, e, dmg, upper ? .8 : kick ? 2.5 : fin ? 3 : wp ? 2 : 1.2, fin || upper || (wp && p.weapon.kind !== 'knife'))) {
        if (upper) e.vz = 5.5; // launch the enemy upward
        if (wp && p.weapon.kind === 'knife') S.stab(); else (fin || upper || wp ? S.heavy : S.punch)();
        if (wp && p.weapon.kind === 'pipe') clank();
        if (p.weapon && --p.weapon.uses <= 0) { p.weapon = null; S.broke(); }
      }
    }
    if (--p.timer <= 0) p.state = 'idle';
  } else if (p.state === 'special') {
    if (p.timer === 14) for (const e of enemies) if (Math.abs(e.x - p.x) < 40 && Math.abs(e.y - p.y) < 22) {
      p.face = e.x < p.x ? -1 : 1; dealDamage(p, e, 14, 3, true); S.heavy();
    }
    if (--p.timer <= 0) p.state = 'idle';
  } else if (p.state === 'jump' && p.atk === 'jkick' && p.jumpAtk) {
    for (const e of enemies) if (!p.hitSet.has(e) && attackBox(p, 24, 14, 30)(e)) {
      p.hitSet.add(e); if (dealDamage(p, e, 9, 2, true)) S.heavy();
    }
  } else if (p.state === 'hurt') { if (--p.timer <= 0) p.state = 'idle'; }
  else if (p.state === 'down') {
    if (p.z <= 0 && p.vz <= 0) {
      if (p.dead) { if (--p.timer < -40) { if (--game.lives > 0) { p.hp = p.maxhp; p.dead = false; p.state = 'idle'; p.inv = 120; p.x = clamp(p.x, cam + 20, cam + W - 20); } else state = 'over'; } }
      else if (--p.timer <= 0) { p.state = 'idle'; p.inv = 60; }
    }
  }
  if ((p.state === 'idle' || p.state === 'walk' || p.state === 'duck') && p.z <= 0) { p.jumpAtk = false; p.atk = null; }
  physics(p);
  p.x = clamp(p.x, cam + 10, cam + W - 10);
  if (state !== 'play') return;
  // pickups
  for (const it of items) if (!it.gone && Math.abs(it.x - p.x) < 14 && Math.abs(it.y - p.y) < 10) {
    it.gone = true; S.pickup();
    if (it.kind === 'apple') p.hp = Math.min(p.maxhp, p.hp + 35);
    else p.weapon = { kind: it.kind, uses: WEAPONS[it.kind].uses };
  }
  items = items.filter(i => !i.gone);
}

function physics(e) {
  e.x += e.vx; e.y = clamp(e.y + e.vy, FLOOR_TOP + 4, FLOOR_BOT);
  if (e.z > 0 || e.vz > 0) {
    e.z += e.vz; e.vz -= .22;
    if (e.z <= 0) { e.z = 0; e.vz = 0; if (e.state === 'down') e.vx *= .3; }
  }
  if (e.state === 'down') e.vx *= .96;
  else if (e.state === 'hurt') e.vx *= .8;
}

function updateEnemy(e) {
  e.anim++; if (e.flash > 0) e.flash--;
  const p = player, t = e.t;
  if (e.state === 'down') {
    physics(e);
    if (e.z <= 0 && --e.timer <= 0) { if (e.dead) e.remove = true; else { e.state = 'idle'; e.cd = 30; } }
    if (e.dead && e.z <= 0 && e.timer % 6 < 3 && e.timer < 30) e.blink = true;
    return;
  }
  if (e.state === 'hurt') { physics(e); if (--e.timer <= 0) { e.state = 'idle'; e.cd = 20; } return; }
  if (e.state === 'attack') {
    e.vx = e.vy = 0;
    if (e.timer === 8 && p.state !== 'down' && p.state !== 'duck' && !p.dead) {
      const box = attackBox(e, e.big ? 32 : 24, 12);
      if (box(p) && dealDamage(e, p, t.dmg, 1.5, false)) S.punch();
    }
    if (--e.timer <= 0) { e.state = 'idle'; e.cd = 50 + Math.random() * 50; }
    return;
  }
  // chase
  const slot = e.slot ?? (e.slot = (Math.random() < .5 ? -1 : 1) * (22 + Math.random() * 10));
  const tx = p.x + slot, ty = p.y;
  const dx = tx - e.x, dy = ty - e.y;
  e.vx = Math.abs(dx) > 3 ? Math.sign(dx) * t.speed : 0;
  e.vy = Math.abs(dy) > 3 ? Math.sign(dy) * t.speed * .6 : 0;
  e.face = p.x < e.x ? -1 : 1;
  e.state = e.vx || e.vy ? 'walk' : 'idle';
  if (e.cd > 0) e.cd--;
  if (e.cd <= 0 && Math.abs(p.x - e.x) < 30 && Math.abs(p.y - e.y) < 10 && !p.dead && p.state !== 'down') {
    // only 2 enemies attack at once
    if (enemies.filter(o => o.state === 'attack').length < 2) { e.state = 'attack'; e.timer = e.big ? 24 : 18; e.vx = e.vy = 0; whoosh(false); }
  }
  physics(e);
}

function update() {
  tick++;
  if (state === 'title' || state === 'over' || state === 'win') {
    if (hit('enter', ' ', 'j')) state = 'select';
    return;
  }
  if (state === 'select') {
    if (hit('arrowleft', 'a', '1')) { choice = 0; sfx(500, .05); }
    if (hit('arrowright', 'd', '2')) { choice = 1; sfx(600, .05); }
    if (hit('enter', ' ', 'j')) startGame();
    return;
  }
  updatePlayer();
  enemies.forEach(updateEnemy);
  enemies = enemies.filter(e => !e.remove);
  fx.forEach(f => f.t--); fx = fx.filter(f => f.t > 0);
  // wave logic
  if (!game.locked && wave < WAVES.length && player.x >= WAVES[wave].at - 40 && cam >= WAVES[wave].at - 1) spawnWave();
  if (game.locked && enemies.length === 0) {
    game.locked = false; wave++;
    if (wave >= WAVES.length) { state = 'win'; }
    else { camMax = WAVES[wave].at; msgT = 180; }
  }
  // lone opponents wander in while you walk the street
  if (!game.locked && wave < WAVES.length && cam < camMax - 60 && --straggleT <= 0) {
    straggleT = 360 + Math.random() * 300;
    if (enemies.length < 2) {
      const left = Math.random() < .35;
      const e = mk(wave > 1 && Math.random() < .5 ? 'punk' : 'grunt', left ? cam - 20 : cam + W + 20, FLOOR_TOP + 12 + Math.random() * 50);
      enemies.push(e);
    }
  }
  // camera
  if (!game.locked) {
    const target = clamp(player.x - W * .42, cam, camMax);
    cam += clamp(target - cam, 0, 2);
  }
}

// ---------- drawing ----------
const _sh = {};
function shade(hex, a) { // lighten (+) or darken (-) a #rrggbb colour
  const k = hex + a; if (_sh[k]) return _sh[k];
  const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, v + a));
  return _sh[k] = '#' + ((1 << 24) | (f(n >> 16 & 255) << 16) | (f(n >> 8 & 255) << 8) | f(n & 255)).toString(16).slice(1);
}
function drawChar(e) {
  const t = e.t, s = e.big ? 1.3 : 1;
  const x = Math.round(e.x - cam), gy = Math.round(e.y), f = e.face;
  // shadow
  ctx.globalAlpha = .4; rect(x - 8 * s, gy - 1, 16 * s, 3, '#000'); ctx.globalAlpha = 1;
  if (e.blink && tick % 4 < 2) return;
  if (e.inv > 0 && tick % 6 < 3 && e === player) return;
  const by = gy - Math.round(e.z);
  const px = (ox, oy, w, h, c) => rect(x + (f > 0 ? ox : -ox - w) * s, by + oy * s, Math.ceil(w * s), Math.ceil(h * s), e.flash > 0 ? '#fff' : c);

  if (e.state === 'down') {
    const air = e.z > 0;
    if (air) { // tumbling
      px(-12, -14, 24, 8, t.shirt); px(-16, -16, 8, 8, t.skin); px(8, -12, 8, 6, t.pants); px(-18, -17, 6, 4, t.hair);
    } else {
      px(-14, -7, 26, 7, t.shirt); px(-20, -9, 8, 8, t.skin); px(-21, -10, 7, 3, t.hair); px(12, -6, 8, 6, t.pants);
    }
    return;
  }
  if (e.state === 'duck') {
    if (t.long) px(-9, -30, 5, 14, t.hair);
    px(-7, -8, 14, 8, t.pants); px(-7, -2, 6, 2, '#111'); px(1, -2, 6, 2, '#111');
    px(-6, -20, 12, 12, t.shirt); px(4, -17, 5, 5, t.skin);
    px(-4, -30, 9, 10, t.skin); px(-5, -32, 10, 4, t.hair); px(-5, -26, 10, 2, t.band); px(2, -27, 2, 2, '#111');
    return;
  }
  const walk = e.state === 'walk', ph = walk ? Math.floor(e.anim / 6) % 4 : 0;
  const stride = [0, 3, 0, -3][ph], bob = e.state === 'idle' ? Math.floor(e.anim / 24) % 2 : 0;
  const air = e.z > 0, kicking = e.state === 'attack' && e.atk === 'kick', sway = e.state === 'hurt' ? -2 : (e === player && e.state === 'attack' && e.atk === 'punch' && e.hand === 1 && !e.weapon ? 2 : 0);
  const atk = e === player ? ((e.state === 'attack' && e.atk !== 'kick') || e.state === 'special') : e.state === 'attack';
  const shoe = t.shoe || '#1b1620', sole = t.sole || '#0a0a0a', DK = '#140c1c';
  const ol = (ox, oy, w, h) => px(ox - 1, oy - 1, w + 2, h + 2, DK);          // 1px dark outline
  const pxo = (ox, oy, w, h, c) => { ol(ox, oy, w, h); px(ox, oy, w, h, c); };
  const asw = Math.round(stride * .6), hurt = e.state === 'hurt';
  // two-handed bat/pipe swing: the weapon rotates from raised behind the shoulder, through the strike, into a follow-through
  let sw = null;
  if (e === player && e.state === 'attack' && e.weapon && (e.weapon.kind === 'bat' || e.weapon.kind === 'pipe') && e.atk !== 'kick' && e.atk !== 'uppercut') {
    const fin = e.atk === 'finisher', act = fin ? 11 : 8, tm = e.timer;
    const a = tm > act + 1 ? Math.min(140, 100 + ((fin ? 20 : 14) - tm) * 8) : tm === act + 1 ? 70 : Math.max(-50, -(act - tm) * 7);
    const r = a * Math.PI / 180, dx = Math.cos(r), dy = -Math.sin(r);
    sw = { a, dx, dy, act, tm, hx: Math.round(2 + 12 * dx), hy: Math.round(-25 + 12 * dy), draw: e.weapon.kind === 'pipe' ? drawPipe : drawBat, len: WEAPONS[e.weapon.kind].len };
    // both arms reach from the shoulders to the grip, outlined so they read against the shirt
    sw.arms = () => {
      const limb = (sx, sy, col, sk) => {
        const n = 7, pts = [];
        for (let k = 0; k <= n; k++) pts.push([Math.round(sx + (sw.hx - sx) * k / n), Math.round(sy + (sw.hy - sy) * k / n)]);
        pts.forEach(([lx, ly]) => ol(lx - 1, ly - 1, 3, 3));
        pts.forEach(([lx, ly], k) => px(lx - 1, ly - 1, 3, 3, k < n / 2 ? col : sk));
      };
      limb(-3 + sway, -24 + bob, shade(t.shirt, -28), shade(t.skin, -22));
      limb(3 + sway, -24 + bob, t.shirt, t.skin);
      pxo(sw.hx - 2, sw.hy - 2, 4, 4, shade(t.skin, -10));                             // fists on the grip
    };
    if (sw.a > 95) { sw.draw(px, sw.hx - dx * 2, sw.hy - dy * 2, dx, dy, sw.len); sw.arms(); } // raised: weapon and hands behind the head
  }
  // back arm (guard hand) and long hair sit behind the body
  if (t.long) { const hx = -9 + (walk ? 1 : 0); ol(hx, -38 + bob, 5, 21); px(hx, -38 + bob, 5, 21, t.hair); px(hx, -38 + bob, 1, 21, shade(t.hair, -20)); }
  if (!sw) { const bx = -8 - asw + sway, c = shade(t.shirt, -28), sk = shade(t.skin, -22);
    ol(bx, -26 + bob, 4, 13); px(bx, -26 + bob, 4, 5, c); px(bx, -21 + bob, 4, 4, sk); px(bx, -17 + bob, 4, 3, shade(sk, -8)); }
  // legs
  const leg = (lx, lift, back) => {
    const pc = back ? shade(t.pants, -14) : t.pants;
    ol(lx, -12, 6, 12 - lift); px(lx, -12, 5, 9 - lift, pc); px(lx, -12, 1, 9 - lift, shade(pc, -20));
    px(lx, -3 - lift, 6, 3, shoe); px(lx, -1 - lift, 6, 1, sole);
  };
  if (air) { leg(-1, 3, true); leg(3, 0, false); }
  else {
    leg(-5 + stride, ph === 1 ? 2 : 0, true);
    if (kicking) { const ex = e.timer > 9 ? 0 : 8; pxo(2, -16, 14 + ex, 5, t.pants); pxo(14 + ex, -17, 6, 7, shoe); }
    else leg(1 - stride, ph === 3 ? 2 : 0, false);
  }
  // torso: broad shoulders tapering to the waist
  const ww = t.long ? 10 : 12, wx = t.long ? -5 : -6;
  ol(-7 + sway, -27 + bob, 14, 7); ol(wx + sway, -21 + bob, ww, 9);
  px(-7 + sway, -27 + bob, 14, 7, t.shirt); px(wx + sway, -20 + bob, ww, 8, t.shirt);
  px(-7 + sway, -27 + bob, 2, 7, shade(t.shirt, -26)); px(wx + sway, -20 + bob, 2, 8, shade(t.shirt, -26));
  px(-4 + sway, -26 + bob, 3, 2, shade(t.shirt, 28));
  if (t.tee) px(-1 + sway, -26 + bob, 4, 12, t.tee);
  px(wx + sway, -13 + bob, ww, 2, '#1a1a1a'); px(1 + sway, -13 + bob, 3, 2, '#c8a838');
  if (t.skirt) { ol(-7 + sway, -12 + bob, 14, 5); px(-7 + sway, -12 + bob, 14, 5, t.skirt); px(-7 + sway, -8 + bob, 14, 1, shade(t.skirt, -35)); }
  // neck and head
  px(-1 + sway, -29 + bob, 3, 3, shade(t.skin, -25));
  ol(-4 + sway, -38 + bob, 9, 10); px(-4 + sway, -38 + bob, 9, 10, t.skin);
  px(-4 + sway, -30 + bob, 9, 2, shade(t.skin, -18));                         // jaw shadow
  px(-3 + sway, -35 + bob, 2, 3, shade(t.skin, -22));                         // ear
  ol(-5 + sway, -41 + bob, 10, 5); px(-5 + sway, -41 + bob, 10, 5, t.hair); px(-3 + sway, -41 + bob, 4, 1, shade(t.hair, 45));
  if (!t.long) px(-5 + sway, -37 + bob, 2, 5, t.hair);                         // short back hair
  px(-5 + sway, -35 + bob, 10, 2, t.band);                                     // headband
  px(1 + sway, -33 + bob, 3, 2, '#fff'); px(3 + sway, -33 + bob, 1, 2, '#111'); // eye
  px(1 + sway, -35 + bob, 4, 1, shade(t.hair, -10));                           // brow
  px(2 + sway, -30 + bob, 3, hurt ? 2 : 1, shade(t.skin, -80));                // mouth
  // front arm / attack arms (a weapon swing draws its arms with the weapon below)
  if (sw) { /* drawn below */ }
  else if (atk) {
    const prog = e.state === 'special' ? .5 : (e.timer > (e.atk === 'stab' ? 5 : 8) ? 0 : 1);
    if (e.state !== 'special') px(4, -27, 5, 6, t.shirt);                      // shoulder sleeve
    if (e.state === 'special') {
      px(-22, -30, 44, 6, t.skin); ctx.globalAlpha = .35; px(-26, -30, 52, 10, '#fff'); ctx.globalAlpha = 1;
    } else if (e === player && e.atk === 'uppercut') {
      const up = e.timer > 12 ? 0 : 1; pxo(4, -32 - up * 8, 4, 12 + up * 8, t.skin); pxo(3, -39 - up * 8, 6, 7, shade(t.skin, -10));
    } else if (e === player && e.atk === 'finisher' || e.big) { pxo(6, -26, 16 + prog * 8, 5, t.skin); pxo(20 + prog * 8, -27, 6, 7, shade(t.skin, -10)); }
    else if (e === player && e.hand === 1 && !e.weapon) {                      // rear-hand cross: hips twist, lead fist guards the chin
      pxo(4, -27, 4, 5, t.skin); pxo(4, -33, 6, 6, shade(t.skin, -10));
      const rs = shade(t.skin, -18);
      pxo(0, -26, 14 + prog * 9, 4, rs); pxo(13 + prog * 9, -27, 6, 6, shade(rs, -8));
    }
    else {                                                                         // lead jab: rear fist stays up as a guard
      pxo(5, -25, 12 + prog * 6, 4, t.skin); pxo(15 + prog * 6, -26, 5, 6, shade(t.skin, -10));
      if (e === player && !e.weapon) pxo(-5, -30, 5, 6, shade(t.skin, -18));
    }
  } else {
    const fx = 4 + asw + sway;
    ol(fx, -26 + bob, 4, 13); px(fx, -26 + bob, 4, 5, t.shirt); px(fx, -21 + bob, 4, 4, t.skin); px(fx, -17 + bob, 4, 3, shade(t.skin, -10));
  }
  if (e === player && e.weapon && e.state !== 'special') {
    const w = WEAPONS[e.weapon.kind];
    if (e.weapon.kind === 'knife') {
      if (e.state === 'attack' && e.atk !== 'kick' && e.atk !== 'uppercut') drawKnife(px, 12 + (e.timer > 5 ? 0 : 8), -26);
      else drawKnife(px, 9, -19);
    } else if (e.weapon.kind === 'bat' || e.weapon.kind === 'pipe') {
      const draw = e.weapon.kind === 'pipe' ? drawPipe : drawBat;
      if (sw) {
        // motion trail along the arc the tip just travelled
        if (sw.tm <= sw.act + 1 && sw.tm >= sw.act - 2) {
          ctx.globalAlpha = .3;
          for (let d = sw.a + 6; d <= 140; d += 5) {
            const q = d * Math.PI / 180, tx = 2 + (10 + sw.len) * Math.cos(q), ty = -25 - (10 + sw.len) * Math.sin(q);
            ctx.globalAlpha = .4 * (1 - (d - sw.a) / 150); px(Math.round(tx) - 1, Math.round(ty) - 1, 3, 3, '#fff');
          }
          ctx.globalAlpha = 1;
        }
        if (sw.a <= 95) sw.draw(px, sw.hx - sw.dx * 2, sw.hy - sw.dy * 2, sw.dx, sw.dy, sw.len);
        if (sw.a <= 95) sw.arms();
      } else draw(px, 8, -20, .5, -1, w.len);                                    // held at the shoulder
    } else if (e.state === 'attack' && e.atk !== 'kick' && e.atk !== 'uppercut') { const ex = e.timer > 8 ? 0 : 8; px(10 + ex, -27, w.len, 3, w.col); px(10 + ex, -27, 5, 3, '#3a2a1a'); }
    else { px(9, -24 - w.len, 3, w.len, w.col); px(9, -25, 3, 5, '#3a2a1a'); }
  }
  if (e.state === 'jump' && e.jumpAtk) px(5, -10, 20, 5, t.pants), px(22, -11, 6, 7, '#111');
}

function drawHUD() {
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = '#ffe27a'; ctx.fillText('P1', 8, 14);
  rect(24, 7, 82, 9, '#000'); rect(25, 8, 80, 7, '#5a0f1f');
  rect(25, 8, Math.round(80 * player.hp / player.maxhp), 7, player.hp > 30 ? '#ffd23c' : '#ff3c3c');
  ctx.fillStyle = '#fff'; ctx.fillText('x' + Math.max(0, game.lives), 112, 15);
  ctx.textAlign = 'right'; ctx.fillText('SCORE ' + game.score, W - 8, 14); ctx.textAlign = 'left';
  if (player.weapon) { ctx.fillStyle = '#35e0ff'; ctx.fillText(WEAPONS[player.weapon.kind].name + ' x' + player.weapon.uses, 24, 28); }
  const boss = enemies.find(e => e.type === 'boss');
  if (boss) {
    ctx.fillStyle = '#ff7ab8'; ctx.fillText('BOSS', W - 130, 30);
    rect(W - 104, 23, 96, 9, '#000'); rect(W - 103, 24, 94, 7, '#3a0f4a'); rect(W - 103, 24, Math.round(94 * boss.hp / boss.maxhp), 7, '#c93cff');
  }
  if (!game.locked && state === 'play' && wave < WAVES.length && tick % 60 < 40 && (msgT > 0 || wave > 0 || cam > 100)) {
    ctx.fillStyle = '#ffe27a'; ctx.font = 'bold 14px monospace'; ctx.fillText('GO >>', W - 60, 100);
  }
  if (msgT > 0) msgT--;
}

function centerText(txt, y, size, col) {
  ctx.font = `bold ${size}px monospace`; ctx.textAlign = 'center';
  ctx.fillStyle = '#000'; ctx.fillText(txt, W / 2 + 1, y + 1);
  ctx.fillStyle = col; ctx.fillText(txt, W / 2, y); ctx.textAlign = 'left';
}

function render() {
  ctx.clearRect(0, 0, W, H);
  if (state === 'title') {
    drawBackground((tick * .3) % 400, tick);
    centerText('NIGHT BRAWLER', 80, 28, '#ff3c8e');
    centerText('NIGHT BRAWLER', 79, 28, '#ffd23c');
    centerText('The streets are yours.', 98, 10, '#fff');
    if (tick % 60 < 40) centerText('PRESS ENTER', 130, 12, '#35e0ff');
    ctx.font = '8px monospace'; ctx.fillStyle = '#ddd'; ctx.textAlign = 'center';
    ctx.fillText('ARROWS/WASD move   SPACE jump   SHIFT crouch', W / 2, 160);
    ctx.fillText('J punch (3-hit combo)   K kick   J/K in air: flying kick   L special', W / 2, 172);
    ctx.fillText('U uppercut   Walk over weapons to grab them   M: music', W / 2, 184);
    ctx.textAlign = 'left';
    return;
  }
  if (state === 'select') {
    drawBackground((tick * .3) % 400, tick);
    centerText('CHOOSE YOUR FIGHTER', 36, 14, '#ffd23c');
    [['MALE', 96, 'hero_m'], ['FEMALE', 288, 'hero_f']].forEach(([label, cx, ty], i) => {
      const sel = choice === i;
      if (!previews[i]) previews[i] = mk(ty, 0, 0);
      const e = previews[i]; e.face = 1; e.anim = tick; e.state = sel ? 'walk' : 'idle';
      ctx.globalAlpha = sel ? .35 : .15; rect(cx - 60, 52, 120, 120, sel ? '#ffd23c' : '#fff'); ctx.globalAlpha = 1;
      ctx.save(); ctx.scale(2, 2); e.x = cx / 2; e.y = 145 / 2 + 8; cam = 0; drawChar(e); ctx.restore();
      ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = sel ? '#ffd23c' : '#aaa'; ctx.fillText((sel ? '> ' : '') + label + (sel ? ' <' : ''), cx, 168); ctx.textAlign = 'left';
    });
    centerText('LEFT / RIGHT to choose   ENTER to start', 196, 9, '#35e0ff');
    return;
  }
  drawBackground(cam, tick);
  const list = [player, ...enemies].sort((a, b) => a.y - b.y);
  for (const it of items) {
    const x = Math.round(it.x - cam), y = Math.round(it.y);
    if (it.kind === 'apple') { rect(x - 4, y - 8, 8, 8, '#e02020'); rect(x - 2, y - 10, 2, 3, '#2a8a2a'); rect(x - 3, y - 7, 2, 2, '#ff9090'); continue; }
    const w = WEAPONS[it.kind], b = Math.round(Math.sin(tick / 10) * 1.5);
    if (it.kind === 'knife') { drawKnife((ox, oy, ww, hh, c) => rect(x + ox, y + oy, ww, hh, c), -8, -5 + b); if (tick % 40 < 20) { rect(x - 1, y - 12 + b, 2, 4, '#fff'); rect(x - 3, y - 10 + b, 6, 1, '#fff'); } continue; }
    const put = (ox, oy, ww, hh, c) => rect(x + ox, y + oy, ww, hh, c);
    if (it.kind === 'pipe') drawPipe(put, -w.len / 2, -3 + b, 1, 0, w.len);
    else if (it.kind === 'bat') drawBat(put, -w.len / 2, -3 + b, 1, 0, w.len);
    else { rect(x - w.len / 2, y - 4 + b, w.len, 3, w.col); rect(x - w.len / 2, y - 4 + b, 5, 3, '#3a2a1a'); }
    if (tick % 40 < 20) { rect(x - 1, y - 12 + b, 2, 4, '#fff'); rect(x - 3, y - 10 + b, 6, 1, '#fff'); }
  }
  list.forEach(drawChar);
  for (const f of fx) { // hit sparks
    const x = f.x - cam, y = f.y - f.z, r = 3 + (8 - f.t);
    ctx.fillStyle = f.t % 2 ? '#fff' : '#ffd23c';
    ctx.fillRect(x - r, y - 1, r * 2, 2); ctx.fillRect(x - 1, y - r, 2, r * 2);
  }
  drawHUD();
  if (state === 'over') { ctx.globalAlpha = .6; rect(0, 0, W, H, '#000'); ctx.globalAlpha = 1; centerText('GAME OVER', 100, 26, '#ff3c3c'); centerText('Score ' + game.score + '  -  ENTER to retry', 125, 10, '#fff'); }
  if (state === 'win') { ctx.globalAlpha = .6; rect(0, 0, W, H, '#000'); ctx.globalAlpha = 1; centerText('STREETS CLEARED!', 100, 22, '#ffd23c'); centerText('Score ' + game.score + '  -  ENTER to play again', 125, 10, '#fff'); }
}

// ---------- loop (fixed 60 Hz) ----------
const previews = [];
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(100, now - last); last = now;
  while (acc >= 1000 / 60) { update(); for (const k in pressed) delete pressed[k]; acc -= 1000 / 60; }
  render(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
