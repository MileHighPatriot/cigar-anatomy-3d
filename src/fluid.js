/* Smoke as a real fluid: a small Navier-Stokes solver on the GPU, in screen
   space. Heat lifts it, vorticity curls it, and the pointer can stir it. */
import * as THREE from 'three';
import { pass, draw, target } from './gpu.js';

export class Fluid {
  constructor(renderer, simH = 192, dyeH = 640){
    this.r = renderer; this.simH = simH; this.dyeH = dyeH; const v = x => ({value:x}), t = () => v(null), V2 = () => v(new THREE.Vector2());
    const H = 'varying vec2 vUv; uniform vec2 px; ';
    this.m = {
      adv:pass(H + 'uniform sampler2D tV, tQ; uniform float dt, fade; void main(){ vec2 p = vUv - dt * texture2D(tV, vUv).xy * px; gl_FragColor = texture2D(tQ, p) / (1. + fade * dt); }', {px:V2(), tV:t(), tQ:t(), dt:v(0), fade:v(0)}),
      splat:pass(H + 'uniform sampler2D tQ; uniform vec2 p; uniform vec3 c; uniform float rad, asp; void main(){ vec2 d = (vUv - p) * vec2(asp, 1.); gl_FragColor = texture2D(tQ, vUv) + vec4(c * exp(-dot(d, d) / rad), 0.); }', {px:V2(), tQ:t(), p:V2(), c:v(new THREE.Vector3()), rad:v(.001), asp:v(1)}),
      force:pass(H + `uniform sampler2D tV, tC, tQ; uniform float dt, lift, curl, time; float C(vec2 o){ return texture2D(tC, vUv + o * px).x; }
        void main(){ vec2 u = texture2D(tV, vUv).xy; float c = C(vec2(0.)); vec2 g = vec2(abs(C(vec2(0., 1.))) - abs(C(vec2(0., -1.))), abs(C(vec2(-1., 0.))) - abs(C(vec2(1., 0.)))); g /= length(g) + 1e-3;
        float d = texture2D(tQ, vUv).x; u += (g * curl * c + vec2(sin(vUv.y * 9. + time * .6) * 1.6 + sin(vUv.y * 23. - time * 1.1), lift) * min(d, 2.)) * dt; gl_FragColor = vec4(clamp(u, -400., 400.), 0., 1.); }`, {px:V2(), tV:t(), tC:t(), tQ:t(), dt:v(0), lift:v(85), curl:v(5), time:v(0)}),
      curl:pass(H + 'uniform sampler2D tV; void main(){ float l = texture2D(tV, vUv - vec2(px.x, 0.)).y, r = texture2D(tV, vUv + vec2(px.x, 0.)).y, b = texture2D(tV, vUv - vec2(0., px.y)).x, t = texture2D(tV, vUv + vec2(0., px.y)).x; gl_FragColor = vec4(.5 * (r - l - t + b), 0., 0., 1.); }', {px:V2(), tV:t()}),
      div:pass(H + 'uniform sampler2D tV; void main(){ float l = texture2D(tV, vUv - vec2(px.x, 0.)).x, r = texture2D(tV, vUv + vec2(px.x, 0.)).x, b = texture2D(tV, vUv - vec2(0., px.y)).y, t = texture2D(tV, vUv + vec2(0., px.y)).y; gl_FragColor = vec4(.5 * (r - l + t - b), 0., 0., 1.); }', {px:V2(), tV:t()}),
      jac:pass(H + 'uniform sampler2D tP, tD; void main(){ float l = texture2D(tP, vUv - vec2(px.x, 0.)).x, r = texture2D(tP, vUv + vec2(px.x, 0.)).x, b = texture2D(tP, vUv - vec2(0., px.y)).x, t = texture2D(tP, vUv + vec2(0., px.y)).x; gl_FragColor = vec4((l + r + b + t - texture2D(tD, vUv).x) * .25, 0., 0., 1.); }', {px:V2(), tP:t(), tD:t()}),
      grad:pass(H + 'uniform sampler2D tP, tV; void main(){ float l = texture2D(tP, vUv - vec2(px.x, 0.)).x, r = texture2D(tP, vUv + vec2(px.x, 0.)).x, b = texture2D(tP, vUv - vec2(0., px.y)).x, t = texture2D(tP, vUv + vec2(0., px.y)).x; gl_FragColor = vec4(texture2D(tV, vUv).xy - .5 * vec2(r - l, t - b), 0., 1.); }', {px:V2(), tP:t(), tV:t()})
    };
  }
  size(asp){
    if (this.asp && Math.abs(this.asp - asp) < .01) return; this.asp = asp; this.dispose();
    const h = this.simH, w = Math.round(h * asp), dh = this.dyeH, dw = Math.round(dh * asp); this.px = new THREE.Vector2(1 / w, 1 / h);
    this.V = [target(w, h), target(w, h)]; this.P = [target(w, h), target(w, h)]; this.D = target(w, h); this.C = target(w, h); this.Q = [target(dw, dh), target(dw, dh)]; this.clear();
  }
  clear(){ if (!this.V) return; const {r} = this, o = r.getRenderTarget(), a = r.getClearAlpha(), c = r.getClearColor(new THREE.Color()); r.setClearColor(0, 0); [...this.V, ...this.P, ...this.Q].forEach(t => { r.setRenderTarget(t); r.clear(); }); r.setRenderTarget(o); r.setClearColor(c, a); }
  run(name, set, out){ const m = this.m[name], u = m.uniforms; u.px.value.copy(this.px); for (const k in set){ const x = set[k]; if (u[k].value && u[k].value.copy && x && x.isVector2 | x.isVector3) u[k].value.copy(x); else u[k].value = x; } draw(this.r, m, out); }
  swap(k){ this[k].reverse(); }
  /* x, y in 0..1 from the bottom left; velocity in sim cells per second. */
  push(x, y, vx, vy, rad){ this.run('splat', {tQ:this.V[0].texture, p:new THREE.Vector2(x, y), c:new THREE.Vector3(vx, vy, 0), rad, asp:this.asp}, this.V[1]); this.swap('V'); }
  ink(x, y, amt, rad){ this.run('splat', {tQ:this.Q[0].texture, p:new THREE.Vector2(x, y), c:new THREE.Vector3(amt, 0, 0), rad, asp:this.asp}, this.Q[1]); this.swap('Q'); }
  step(dt, time){
    const s = this;
    s.run('curl', {tV:s.V[0].texture}, s.C);
    s.run('force', {tV:s.V[0].texture, tC:s.C.texture, tQ:s.Q[0].texture, dt, time}, s.V[1]); s.swap('V');
    s.run('div', {tV:s.V[0].texture}, s.D);
    for (let i = 0; i < 18; i++){ s.run('jac', {tP:s.P[0].texture, tD:s.D.texture}, s.P[1]); s.swap('P'); }
    s.run('grad', {tP:s.P[0].texture, tV:s.V[0].texture}, s.V[1]); s.swap('V');
    s.run('adv', {tV:s.V[0].texture, tQ:s.V[0].texture, dt, fade:.25}, s.V[1]); s.swap('V');
    s.run('adv', {tV:s.V[0].texture, tQ:s.Q[0].texture, dt, fade:.13}, s.Q[1]); s.swap('Q');
  }
  get texture(){ return this.Q[0].texture; }
  dispose(){ [...(this.V || []), ...(this.P || []), ...(this.Q || []), this.D, this.C].forEach(t => t && t.dispose()); }
}
