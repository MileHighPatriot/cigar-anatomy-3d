/* The camera: depth of field, bloom, smoke, tone curve, grain. */
import * as THREE from 'three';
import { pass, draw, target } from './gpu.js';

export class Post {
  constructor(renderer){
    this.r = renderer; this.q = 1;
    const v = x => ({value:x});
    this.dof = pass(`varying vec2 vUv; uniform sampler2D tC, tD; uniform vec2 uPx; uniform float uNear, uFar, uFocus, uAp, uMax;
      float dep(vec2 p){ float z = texture2D(tD, p).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      float coc(float d){ return clamp(abs(d - uFocus) / d * uAp, 0., uMax); }
      void main(){ float cd = dep(vUv), cs = coc(cd), tot = 1., rad = 1.1, a = 0.; vec3 c = min(texture2D(tC, vUv).rgb, 40.);
        for (int i = 0; i < 120; i++){ if (rad >= uMax) break; a += 2.39996323; vec2 p = vUv + vec2(cos(a), sin(a)) * uPx * rad; vec3 s = min(texture2D(tC, p).rgb, 40.); float sd = dep(p), ss = coc(sd); if (sd > cd) ss = min(ss, cs * 2.);
          float m = smoothstep(rad - .7, rad + .7, ss); c += mix(c / tot, s, m); tot += 1.; rad += 1.05 / rad; }
        gl_FragColor = vec4(c / tot, cs); }`.replace('float dep', 'float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n float dep'),
      {tC:v(null), tD:v(null), uPx:v(new THREE.Vector2()), uNear:v(.1), uFar:v(100), uFocus:v(10), uAp:v(20), uMax:v(15)});
    this.down = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th;
      void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++){ vec2 o = vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.); vec3 s = min(texture2D(t, vUv + o * px).rgb, 30.); float l = max(s.r, max(s.g, s.b)); c += s * (th > 0. ? max(l - th, 0.) / max(l, 1e-4) : 1.); } gl_FragColor = vec4(c * .25, 1.); }`,
      {t:v(null), px:v(new THREE.Vector2()), th:v(0)});
    this.up = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = texture2D(t, vUv).rgb * 4.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++){ if (i == 0 && j == 0) continue; c += texture2D(t, vUv + vec2(i, j) * px).rgb * (i == 0 || j == 0 ? 2. : 1.); } gl_FragColor = vec4(c / 16. * .8, 1.); }`,
      {t:v(null), px:v(new THREE.Vector2())}, {blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneFactor, transparent:true});
    this.final = pass(`varying vec2 vUv; uniform sampler2D tC, tF, tB, tS; uniform float uBloom, uTime, uVeil, uSmoke, uVig, uSat, uGrain; uniform vec3 uVeilC, uSmokeC, uEmberC; uniform vec2 uEmber; uniform float uAspect;
      #include <tonemapping_pars_fragment>
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ vec4 f = texture2D(tF, vUv); if (f.a > 2.){ vec2 o = 1.4 / vec2(textureSize(tF, 0)); f.rgb = f.rgb * .28; for (int i = 0; i < 8; i++){ float a = float(i) * .7854; f.rgb += texture2D(tF, vUv + vec2(cos(a), sin(a)) * o * (i % 2 == 0 ? 1. : 1.9)).rgb * .09; } } vec3 c = mix(texture2D(tC, vUv).rgb, f.rgb, smoothstep(.5, 1.6, f.a));
        if (uSmoke > 0.){ float d = texture2D(tS, vUv).r, a = 1. - exp(-d * 1.15); vec2 e = (vUv - uEmber) * vec2(uAspect, 1.); vec3 lit = uSmokeC * (.35 + .65 * a) + uEmberC * exp(-dot(e, e) * 90.); c = mix(c, lit, a * .82 * uSmoke); }
        c += texture2D(tB, vUv).rgb * uBloom;
        c = mix(c, uVeilC, uVeil);
        vec2 q = vUv - .5; c *= mix(1., smoothstep(1.05, .25, length(q * vec2(1.05, .95))), uVig);
        c = AgXToneMapping(c); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), 0.); c = mix(c, c * c * (3. - 2. * c), .35);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (h(gl_FragCoord.xy + fract(uTime) * 917.) - .5) * uGrain; gl_FragColor = vec4(c, 1.); }`,
      {tC:v(null), tF:v(null), tB:v(null), tS:v(null), toneMappingExposure:v(1), uBloom:v(.12), uTime:v(0), uVeil:v(0), uVeilC:v(new THREE.Color()), uSmoke:v(0), uSmokeC:v(new THREE.Color(.5, .55, .62)), uEmberC:v(new THREE.Color()), uEmber:v(new THREE.Vector2()), uAspect:v(1), uVig:v(.5), uSat:v(1.28), uGrain:v(.03)});
  }
  size(w, h){
    if (this.main && this.w === w && this.h === h) return; this.w = w; this.h = h;
    [this.main, this.half, ...(this.mips || [])].forEach(t => t && t.dispose());
    this.main = target(w, h, {depthBuffer:true, samples:4, depthTexture:new THREE.DepthTexture(w, h, THREE.UnsignedIntType)});
    const hs = Math.min(.5, 720 / h), hw = Math.max(2, w * hs | 0), hh = Math.max(2, h * hs | 0); this.half = target(hw, hh); this.mips = [];
    for (let i = 1; i <= 6; i++) this.mips.push(target(Math.max(2, hw >> i), Math.max(2, hh >> i)));
  }
  render(scene, camera, focus, aperture, time){
    const {r, main, half, mips, dof, down, up, final} = this, u = dof.uniforms, f = final.uniforms;
    r.setRenderTarget(main); r.render(scene, camera);
    u.tC.value = main.texture; u.tD.value = main.depthTexture; u.uPx.value.set(1 / half.width, 1 / half.height); u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocus.value = focus;
    const k = half.height / 450; u.uAp.value = aperture * k; u.uMax.value = Math.min(13 * k, 15) * (this.q < 1 ? .7 : 1);
    draw(r, dof, half);
    let src = half; mips.forEach((m, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(.5 / src.width, .5 / src.height); down.uniforms.th.value = i ? 0 : 1.1; draw(r, down, m); src = m; });
    const ac = r.autoClear; r.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--){ up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); draw(r, up, mips[i - 1]); }
    r.autoClear = ac;
    f.tC.value = main.texture; f.tF.value = half.texture; f.tB.value = mips[0].texture; f.uTime.value = time; f.uAspect.value = camera.aspect;
    draw(r, final, null);
  }
}
