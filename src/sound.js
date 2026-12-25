/* All the sound, made in the browser from noise and a few sine waves. There
   are no audio files. Nothing plays until the reader turns it on. */
const rnd = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor(){ this.on = false; this.ctx = null; this.next = {bird:0, cricket:0}; this.was = {}; }

  async set(on){
    this.on = on;
    if (on && !this.ctx) this.build();
    if (!this.ctx) return;
    if (on) await this.ctx.resume();
    this.master.gain.setTargetAtTime(on ? .9 : 0, this.ctx.currentTime, .12);
    if (!on) setTimeout(() => { if (!this.on) this.ctx.suspend(); }, 600);
  }

  build(){
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)(), sr = ctx.sampleRate;
    const noise = (sec, brown) => { const b = ctx.createBuffer(1, sr * sec, sr), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++){ const w = Math.random() * 2 - 1; if (brown){ l = (l + .02 * w) / 1.02; d[i] = l * 3.4; } else d[i] = w; }
      const f = sr * .05 | 0; for (let i = 0; i < f; i++){ const k = i / f; d[i] = d[i] * k + d[d.length - f + i] * (1 - k); } return b; }; // the end folds into the start, so the loop has no click
    this.white = noise(2); this.brown = noise(5, true);
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    this.meter = ctx.createAnalyser(); this.meter.fftSize = 2048;
    this.master.connect(comp).connect(this.meter).connect(ctx.destination);
    // open air: a short tail for the birds and the crickets
    const ir = ctx.createBuffer(2, sr * 1.4, sr); for (let c = 0; c < 2; c++){ const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    const rev = this.air = ctx.createConvolver(); rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .35; rev.connect(wet).connect(this.master);
    const bed = (buf, type, f, q) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.master); s.start(0, Math.random()); return {g:g.gain, f:b.frequency}; };
    this.wind = bed(this.brown, 'bandpass', 420, .5); this.room = bed(this.brown, 'lowpass', 190, .3);
    this.fire = bed(this.brown, 'lowpass', 620, .4); this.hiss = bed(this.white, 'bandpass', 5200, .7); this.air2 = bed(this.white, 'bandpass', 1150, .7);
  }

  /* One short burst of filtered noise: a crackle, a rustle, a click. */
  grain(f, q, vol, dur, when = 0, pan = 0){
    const {ctx} = this, t = ctx.currentTime + when, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = this.white; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .001 + dur * .08); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(b).connect(g).connect(p).connect(this.master); s.start(t, Math.random() * 1.7, dur + .02);
  }
  tone(f0, f1, vol, dur, when = 0, pan = 0, air = false){
    const {ctx} = this, t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.012, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(p).connect(this.master); if (air) p.connect(this.air); o.start(t); o.stop(t + dur + .02);
  }

  /* Things that happen once. */
  snip(){ if (!this.live) return; for (const w of [0, .075]){ this.grain(3400, 1.2, .5, .03, w); this.tone(5200, 4900, .035, .16, w); this.tone(3130, 3050, .03, .12, w); } this.grain(900, .8, .7, .06, .08); this.tone(210, 90, .22, .09, .08); }
  lighter(){ if (!this.live) return; this.grain(4200, 2, .5, .018); this.grain(2600, .8, .35, .07, .03); this.grain(520, .5, .6, .3, .07); }
  tap(){ if (!this.live) return; this.tone(190, 80, .4, .12); this.grain(1500, 1, .22, .05); for (let i = 0; i < 9; i++) this.grain(rnd(700, 2400), 1, rnd(.03, .10), rnd(.02, .07), .10 + i * rnd(.01, .03)); }
  exhale(k = 1){ if (!this.live) return; const {ctx} = this, t = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.white; s.loop = true; b.type = 'bandpass'; b.Q.value = .7; b.frequency.setValueAtTime(1000, t); b.frequency.exponentialRampToValueAtTime(420, t + 1.5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.10 * k, t + .18); g.gain.exponentialRampToValueAtTime(.0001, t + 1.6); s.connect(b).connect(g).connect(this.master); s.start(t); s.stop(t + 1.7); }
  get live(){ return this.on && this.ctx && this.ctx.state === 'running'; }

  bird(){
    const pan = rnd(-.8, .8), v = rnd(.015, .05), f = rnd(2300, 4300), n = 2 + Math.random() * 5 | 0, kind = Math.random(); let t = 0;
    for (let i = 0; i < n; i++){ const d = kind < .4 ? .07 : rnd(.09, .2); if (kind < .4) this.tone(f * 1.25, f * .8, v, d, t, pan, true); else this.tone(f * rnd(.85, 1.1), f * rnd(.95, 1.4), v, d, t, pan, true); t += d + rnd(.03, .1); }
  }
  cricket(){ const p = Math.random() < .5 ? -.6 : .5, f = p < 0 ? 4350 : 4720; for (let i = 0; i < 3; i++) this.tone(f, f * .99, .011, .035, i * .052, p, true); }

  /* Every frame: s says where the reader is and what is moving. */
  frame(dt, s){
    if (!this.live || !dt) return;
    const t = this.ctx.currentTime, to = (p, v, k = .25) => p.setTargetAtTime(v, t, k), some = rate => { const n = Math.min(rate * dt, 6); return (n | 0) + (Math.random() < n % 1 ? 1 : 0); };
    to(this.wind.g, s.field * (.30 + .14 * Math.sin(t * .37) + .08 * Math.sin(t * .91)) + s.day * .035); to(this.wind.f, 400 + 160 * Math.sin(t * .29), .6);
    to(this.room.g, s.day * .10 + s.night * .13);
    if (s.field + s.day > .3 && t > this.next.bird){ if (s.field > .3 || Math.random() < .3) this.bird(); this.next.bird = t + rnd(.5, 2.8); }
    if (s.night > .6 && t > this.next.cricket){ this.cricket(); this.next.cricket = t + rnd(.28, .62); }
    // dry leaf: short papery bursts, more of them the faster it moves
    for (let i = some(Math.min(1, s.rustle) * 85); i > 0; i--) this.grain(rnd(1500, 6500), rnd(.6, 2.5), rnd(.08, .5) * (.4 + .6 * Math.min(1, s.rustle)), rnd(.008, .05), rnd(0, dt), rnd(-.4, .4));
    to(this.fire.g, s.flame * rnd(.2, .36), .05);
    to(this.hiss.g, s.draw * .028 + s.flame * .006, .08); to(this.air2.g, s.draw * .05, .12);
    for (let i = some(s.lit * 1.6 + s.draw * 26 + s.flame * s.char * 9); i > 0; i--) this.grain(rnd(2200, 7000), rnd(1, 4), rnd(.08, .4) * (.5 + s.draw), rnd(.003, .014), rnd(0, dt), rnd(-.2, .2));
  }
  level(){ const d = new Float32Array(2048); this.meter.getFloatTimeDomainData(d); let p = 0, r = 0; d.forEach(v => { p = Math.max(p, Math.abs(v)); r += v * v; }); return {peak:p, rms:Math.sqrt(r / 2048)}; }
}
