/* One cigar, built the way a roller builds it: folded long filler, a binder
   wound around the bunch, a wrapper wound the other way, a triple cap and a
   band. Units are inches. The foot is at x = 0 and the head at x = L. */
import * as THREE from 'three';
import { acrossSection, alongSection } from './section.js';
import { leafTextures, ashTextures, bandTextures } from './textures.js';
import { PRIMINGS, COUNTRIES } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const remap = (x, a, b) => clamp((x - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
export const WALL = .013; // drawn leaf thickness; about twice life size so the layers read
/* A hand-rolled bunch is never a perfect cylinder: soft lumps, in inches. */
const lump = (x, th) => .0075 * Math.sin(x * 2.3 + Math.cos(th) * 1.9) + .005 * Math.sin(x * 5.1 - Math.sin(th * 2.) * 1.4 + 2.) + .003 * Math.sin(th * 3. + x * 1.3);

/* Radius along the length for each head shape. */
export function makeProfile(head, L, R){
  const sup = (d, p = 2.3) => Math.pow(Math.max(0, 1 - Math.pow(clamp(d), p)), 1 / p);
  let r, capStart, bandX, footR = R, tip;
  if (head === 'round'){
    const a = R * .72;
    r = x => x < L - a ? R : R * sup((x - (L - a)) / a);
    capStart = L - a - R * .4; bandX = L - a - .8; tip = a;
  } else {
    const T = head === 'torpedo' ? Math.min(1.7, L * .3) : head === 'belicoso' ? .9 : head === 'pyramid' ? L * .9 : L * .34;
    const tr = R * (head === 'torpedo' ? .34 : head === 'belicoso' ? .46 : head === 'pyramid' ? .4 : .36), b = tr * .8;
    const pw = head === 'pyramid' ? 1 : 1.7, Tf = L * .26, fr = R * .52;
    r = x => {
      let v = R;
      if (x > L - T){ const s = (x - (L - T)) / T; v = tr + (R - tr) * (1 - Math.pow(s, pw)); }
      if (x > L - b) v *= sup((x - (L - b)) / b);
      if (head === 'perfecto' && x < Tf) v = Math.min(v, fr + (R - fr) * (1 - Math.pow(1 - x / Tf, 1.8)));
      return v;
    };
    capStart = L - Math.max(.42, b + .3); tip = b;
    bandX = head === 'pyramid' ? L - 1.95 : L - T - .5;
    if (head === 'perfecto') footR = fr;
  }
  bandX = Math.max(bandX, L * .42);
  return {head, L, R, r, capStart, bandX, footR, tip, tapered:head !== 'round'};
}

/* A surface of revolution around the x axis, with exact normals. */
function lathe(rFn, x0, x1, NX, NA, {tile = 1.4, uAround = false, flip = false, lumpy = false} = {}){
  const n = (NX + 1) * (NA + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  let p = 0, q = 0;
  for (let i = 0; i <= NX; i++){
    const x = lerp(x0, x1, i / NX), r0 = rFn(x), e = (x1 - x0) * .002, dr = (rFn(x + e) - rFn(x - e)) / (2 * e), nl = 1 / Math.hypot(dr, 1);
    for (let j = 0; j <= NA; j++){
      const th = j / NA * TAU, c = Math.cos(th), s = Math.sin(th), r = lumpy ? r0 + lump(x, th) * Math.min(1, r0 / .2) : r0;
      pos[p] = x; pos[p + 1] = r * c; pos[p + 2] = r * s;
      nor[p] = -dr * nl; nor[p + 1] = c * nl; nor[p + 2] = s * nl; p += 3;
      uv[q++] = uAround ? j / NA : th * rFn((x0 + x1) / 2) / tile; uv[q++] = uAround ? i / NX : x / tile;
    }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++){
    const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1;
    flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  return withHome(g);
}
function withHome(g){ g.setAttribute('aHome', new THREE.BufferAttribute(g.attributes.position.array.slice(), 3)); return g; }
function disc(seg = 64){
  const pos = [0, 0, 0], uv = [.5, .5], idx = [];
  for (let j = 0; j <= seg; j++){ const th = j / seg * TAU; pos.push(0, Math.cos(th), Math.sin(th)); uv.push(.5 + Math.sin(th) * .5, .5 + Math.cos(th) * .5); if (j) idx.push(0, j, j + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

/* A leaf wound around the cigar as one helical strip. update(t) unrolls it onto
   the bench: at t = 1 the strip lies flat, touching y = -R along its length. */
function makeStrip(P, o){
  const {NU, NV} = o, n = (NU + 1) * (NV + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), seam = new Float32Array(n), idx = [];
  const span = TAU + .55, tw = TAU * o.turns, thA = Math.PI, phase = Math.PI - o.dir * (tw + span) * .5;
  const Rm = P.R - o.rOff, beta = Math.atan2(o.dir * tw * Rm, o.x1), cb = Math.cos(beta), sb = Math.sin(beta), xm = o.x1 / 2;
  let q = 0;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++){
    const u = i / NU, v = j / NV, x = u * o.x1, s = Rm * o.dir * (tw * u + span * v);
    uv[q * 2] = (x * cb + s * sb) / o.tile + .13; uv[q * 2 + 1] = (-x * sb + s * cb) / o.tile + .31; seam[q++] = v;
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++){
    const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1;
    o.dir > 0 ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aSeam', new THREE.BufferAttribute(seam, 1)); g.setIndex(idx);
  let was = -1;
  function update(t){
    if (Math.abs(t - was) < 1e-5) return; was = t;
    const k = 1 - t, gm = -smooth((t - .35) / .65) * beta, cg = Math.cos(gm), sg = Math.sin(gm);
    let p = 0;
    for (let i = 0; i <= NU; i++){
      const u = i / NU, x = u * o.x1, rb = lerp(Math.max(.004, P.r(x) - o.rOff), P.R, t), xx = x - xm;
      for (let j = 0; j <= NV; j++){
        const v = j / NV, th = o.dir * (tw * u + span * v) + phase, thr = th - thA, r = rb + WALL * .9 * v * k + lump(x, th) * k * Math.min(1, rb / .2);
        let lat, up;
        if (k < 1e-3){ lat = r * thr; up = r; } else { const rc = r / k, ph = thr * k; lat = rc * Math.sin(ph); up = r - rc * (1 - Math.cos(ph)); }
        // off the cigar, a leaf is never quite flat: rippled edges, a slow swell
        const e = Math.abs(v - .5) * 2, up2 = up - t * t * (.030 + .028 * Math.sin(x * 2.1 + v * 4) + e * e * (.05 + .055 * Math.sin(x * 5.2 + v * 9 + o.dir)));
        const y = -up2, z = -lat;
        pos[p] = xx * cg + z * sg + xm; pos[p + 1] = y; pos[p + 2] = -xx * sg + z * cg; p += 3;
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  update(0); withHome(g);
  return {geo:g, update, vertex:(u, v) => Math.round(u * NU) * (NV + 1) + Math.round(v * NV), length:Math.hypot(o.x1, tw * Rm), width:TAU * Rm * Math.abs(cb)};
}

/* One long filler leaf, folded like an accordion inside the bunch, or spread
   out on the bench in the shape it was picked. */
function makeLeaf(P, i, N, Rf, seed){
  const M = 36, K = 56, n = (M + 1) * (K + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  const Lf = P.L - P.tip * .5, yc = Rf * (1 - (2 * i + 1) / N), w = Math.sqrt(Math.max(0, Rf * Rf - yc * yc)) * .95, amp = Rf / N * .8;
  const pleats = Math.max(3, Math.round(2 * w / (amp * 1.25))), W = clamp(pleats * Math.hypot(2 * w / pleats, 2 * amp), 1.15, 1.6), ph = seed * 2.4;
  for (let k = 0, q = 0; k <= K; k++) for (let m = 0; m <= M; m++){ uv[q++] = k / K * Lf / 2.6 + seed * .37; uv[q++] = m / M * W / 2.6 + seed * .21; }
  for (let k = 0; k < K; k++) for (let m = 0; m < M; m++){ const a = k * (M + 1) + m, b = a + 1, c = a + M + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const rf = x => Math.max(.01, P.r(x) - (P.R - Rf)), fan = (i - (N - 1) / 2) * Math.min(.13, .78 / N), pile = i;
  let was = -1;
  function update(t){
    if (Math.abs(t - was) < 1e-5) return; was = t;
    let p = 0; const cf = Math.cos(fan * t), sf = Math.sin(fan * t);
    for (let k = 0; k <= K; k++){
      const s = k / K, x = s * Lf, sc = rf(x) / Rf, shape = Math.pow(Math.sin(Math.PI * Math.pow(.02 + .97 * s, .8)), .62) * (1 + .05 * Math.sin(s * 31 + seed * 3)), wf = lerp(1, shape, t), bow = Math.sin(s * 3 + seed) * .14;
      for (let m = 0; m <= M; m++){
        const qq = m / M, c = 2 * qq - 1, env = Math.sqrt(Math.max(0, 1 - c * c * .85));
        const z0 = (-w + 2 * w * qq) * sc, y0 = (yc + amp * env * Math.sin(qq * pleats * Math.PI + ph)) * sc;
        const z1 = (qq - .5) * W * wf + bow;
        const y1 = -P.R + .035 + pile * .062 + .03 * (1 + Math.sin(x * 2.1 + seed * 3 + c * 1.5)) * .5 + c * c * c * c * (.07 + .06 * Math.sin(x * 5 + seed * 5 + c * 2)) + .008 * Math.sin(c * 11 + x * 3 + seed);
        const mid = Math.sin(t * Math.PI) * .5 * (.4 + Math.abs(c)), xx = x - Lf, zz = lerp(z0, z1, t);
        pos[p] = Lf + xx * cf - zz * sf; pos[p + 1] = lerp(y0, y1, t) + mid * .5; pos[p + 2] = xx * sf + zz * cf; p += 3;
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  update(0); withHome(g);
  return {geo:g, update, tip:Math.round(K * .12) * (M + 1) + Math.round(M / 2)};
}

/* Every cigar material shares this patch. It cuts the cigar where it is
   sliced, clipped at the head, or burned away, and paints the char line. */
const EDGE = 'float cgEdge(float a){ return dot(uEdge, vec4(cos(a), sin(a), cos(2. * a), sin(2. * a))); }'; // how far one side runs ahead of the other
const NOPEEL = {value:-9};
const CUTAWAY = `uniform vec2 uHalf; uniform float uPeel, uOver;
        float cgPeel(float x0, vec3 h){ float a = atan(h.z, h.y); return x0 + .34 * cos(a - 1.0) + .05 * sin(a * 3. + 1.) + .018 * sin(a * 11.); }`;
/* The same cuts, for the shadow map: what has been taken away casts nothing. */
function depthFor(U, peel = NOPEEL){
  const m = new THREE.MeshDepthMaterial({side:THREE.DoubleSide});
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, {uClip:U.clip, uHalf:U.half, uPeel:peel, uOver:NOPEEL});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHome; varying vec3 vHome;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHome = aHome;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHome; uniform vec4 uClip; ${CUTAWAY}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHome.x < uClip.x || vHome.x > uClip.y || uHalf.x * vHome.z > 0. || vHome.x < cgPeel(uPeel, vHome)) discard;'); };
  m.customProgramCacheKey = () => 'cgdepth'; return m;
}
function patch(mat, U, {seam = false, burn = true, peel = NOPEEL, over = NOPEEL} = {}){
  mat.onBeforeCompile = sh => {
    sh.uniforms.uClip = U.clip; sh.uniforms.uFx = U.fx; sh.uniforms.uEdge = U.edge; sh.uniforms.uHeat = U.heat; sh.uniforms.uHalf = U.half; sh.uniforms.uPeel = peel; sh.uniforms.uOver = over;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aHome; varying vec3 vHome;' + (seam ? '\nattribute float aSeam; varying float vSeam;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHome = aHome;' + (seam ? '\nvSeam = aSeam;' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vHome; uniform vec4 uClip; uniform vec4 uFx; uniform vec4 uEdge; uniform vec2 uHeat; ${CUTAWAY} ${EDGE} ${seam ? 'varying float vSeam;' : ''}
        float cgHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cgN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cgHash(i), cgHash(i + vec2(1, 0)), f.x), mix(cgHash(i + vec2(0, 1)), cgHash(i + 1.), f.x), f.y); }
        float cgWob(){ float a = atan(vHome.z, vHome.y); return uFx.x * (cgEdge(a) + .035 * sin(a * 2. + 1.3) + .016 * sin(a * 5. + .4) + .03 * (cgN(vec2(vHome.y, vHome.z) * 22.) - .5) + .014 * (cgN(vec2(vHome.y, vHome.z) * 70.) - .5)); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float cgD = vHome.x - uClip.x - cgWob();
        if (cgD < 0. || vHome.x > uClip.y || uHalf.x * vHome.z > 0.) discard;
        float cgE = vHome.x - cgPeel(uPeel, vHome); if (cgE < 0.) discard;
        if (uClip.z > 1.5 && uClip.z < 2.5 && abs(vHome.y) < (vHome.x - uClip.w) * .85) discard;
        if (uClip.z > 2.5 && vHome.x > uClip.w && length(vHome.yz) < uFx.w) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 1. + .5 * exp(-cgE / .012) - .3 * exp(-pow((cgE - .03) / .012, 2.)); // the raw edge of a peeled leaf, and its shadow below
        diffuseColor.rgb *= 1. - .72 * step(-5., uOver) * exp(-max(0., cgPeel(uOver, vHome) - vHome.x) / .06);
        ${seam ? `{ float sv = vSeam, fw = max(fwidth(sv) * 1.2, .0022), lo = .55 / (6.2832 + .55);
          float sh = .75 * exp(-pow((sv - lo) / (fw * 1.3), 2.)) + .30 * exp(-pow((sv - lo - .004) / .012, 2.));
          diffuseColor.rgb *= 1. - .55 * clamp(sh, 0., 1.);
          diffuseColor.rgb *= 1. + .22 * exp(-pow((1. - sv) / .008, 2.)); }` : ''}
        ${burn ? `if (uFx.x > .5){ float ch = smoothstep(.20, .0, cgD), to = smoothstep(.55, .1, cgD); diffuseColor.rgb *= mix(vec3(1.), vec3(.62, .52, .45), to); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008, .007, .006), smoothstep(.15, .8, ch)); }
        if (uHeat.x > .001){ float k = max(0., uHeat.x + cgEdge(atan(vHome.z, vHome.y))); float r = .05 + .17 * k; diffuseColor.rgb *= mix(vec3(1.), vec3(.05, .04, .035), smoothstep(r, r * .25, vHome.x + .03 * (cgN(vHome.yz * 30.) - .5)) * smoothstep(.05, .75, k)); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${burn ? `if (uFx.x > .5){ float fl = .25 + 1.1 * cgN(vec2(atan(vHome.z, vHome.y) * 9., uFx.z * 1.3)) * cgN(vec2(atan(vHome.z, vHome.y) * 31., uFx.z * .6 + 4.));
          totalEmissiveRadiance += vec3(1., .16, .015) * exp(-cgD / .016) * uFx.y * fl * 15.; }` : ''}`);
  };
  mat.customProgramCacheKey = () => 'cg' + (seam ? 's' : '') + (burn ? 'b' : '');
  return mat;
}

/* Cut faces. One kind of filler leaf can be picked out and the rest held back,
   and on the lengthwise face air can be seen moving through the folds. */
function facePatch(mat, U, F, {along = false} = {}){
  mat.userData.rim = {value:99};
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, {uHalf:U.half, uClip:U.clip, uRim:mat.userData.rim, tMask:F.mask, uPick:F.pick, uAir:F.air});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vL; uniform vec2 uHalf; uniform vec4 uClip; uniform float uRim; uniform sampler2D tMask; uniform vec2 uPick; uniform vec3 uAir;
        float aH(float n){ return fract(sin(n * 91.17) * 43758.5); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${along ? 'if (vL.x > uClip.y) discard;' : 'if (uHalf.x * vL.z > 0. || length(vL.yz) > uRim) discard;'}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mk = texture2D(tMask, vMapUv).rgb; float lig = min(mk.r, min(mk.g, mk.b)); vec4 kind = vec4(mk - lig, lig);
        float mine = uPick.x < .5 ? kind.x : uPick.x < 1.5 ? kind.y : uPick.x < 2.5 ? kind.z : kind.w;
        { float g = dot(diffuseColor.rgb, vec3(.33)); vec3 back = vec3(g) * vec3(.34, .32, .30), lit = diffuseColor.rgb * 1.55 + vec3(.05, .03, .012); diffuseColor.rgb = mix(diffuseColor.rgb, mix(back, lit, smoothstep(.15, .7, mine)), uPick.y); }`);
    if (along) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float gap = 1. - smoothstep(.05, .7, max(mk.r, max(mk.g, mk.b))), v = vMapUv.y, a = 0.;
          float w = .030 * sin(vL.x * 1.3 + 1.) + .018 * sin(vL.x * 2.9 + 4.) + .008 * sin(vL.x * 6.3);
          for (int i = 0; i < 2; i++){ float n = i == 0 ? 11. : 17., q = (v + w * (i == 0 ? 1. : -.8)) * n, row = floor(q), s = fract(vL.x * .30 - uAir.y * (.16 + .16 * aH(row + float(i) * 77.)) + aH(row * 1.7 + float(i) * 9.)), y = (fract(q) - .3 - .4 * aH(row * 3.1 + 5.)) / .075; a += pow(smoothstep(.35, .97, s), 2.) * smoothstep(1., .97, s) * exp(-y * y) * clamp(.16 / fwidth(v * n), 0., 1.); }
          totalEmissiveRadiance += vec3(.66, .84, 1.) * a * (.45 + .55 * gap) * uAir.x * .8 * smoothstep(.46, .43, abs(v - .5)); }`);
  };
  mat.customProgramCacheKey = () => 'cgface' + (along ? 'L' : ''); return mat;
}

/* The cut face of the foot, scorched and then glowing where the flame has been. */
function footPatch(mat, U){
  const face = mat.onBeforeCompile;
  mat.onBeforeCompile = sh => { face(sh);
    sh.uniforms.uEdge = U.edge; sh.uniforms.uHeat = U.heat; sh.uniforms.uFx = U.fx;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vF; uniform vec4 uEdge; uniform vec2 uHeat; uniform vec4 uFx; ${EDGE}
        float fH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float fN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + 1.), f.x), f.y); }
        float fK(){ float r = length(vF.yz); return max(0., uHeat.x + cgEdge(atan(vF.z, vF.y)) * smoothstep(.0, .5, r)) * mix(.62, 1.1, r) + (fN(vF.yz * 9.) - .5) * .25 * step(.001, uHeat.x); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), vec3(.03, .027, .025), smoothstep(.04, .5, fK()));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float k = fK(), n = fN(vF.yz * 14. + uFx.z * .25) * .6 + fN(vF.yz * 33. - uFx.z * .3) * .5; totalEmissiveRadiance += vec3(1., .17, .015) * smoothstep(.5, 1.2, k) * smoothstep(.52, 1., n) * (1.6 + 3. * uHeat.y); }');
  };
  mat.customProgramCacheKey = () => 'cgfoot'; return mat;
}

function leafMaterial(hex, kind, U, o = {}){
  const col = new THREE.Color(hex);
  if (kind === 'wrapper' || kind === 'tooth') { const g = col.r * .3 + col.g * .59 + col.b * .11; col.lerp(new THREE.Color(g * 1.04, g, g * .8), .22).multiplyScalar(1.02); }
  else { const g = col.r * .3 + col.g * .59 + col.b * .11; col.lerp(new THREE.Color(g * 1.03, g, g * .86), .30).multiplyScalar(.92); }
  const m = new THREE.MeshPhysicalMaterial({
    ...leafTextures(kind), color:col, side:THREE.DoubleSide, roughness:(o.rough ?? .72) / .66, metalness:0,
    normalScale:new THREE.Vector2(o.normal ?? 1, o.normal ?? 1),
    sheen:o.sheen ?? .06, sheenRoughness:.5, sheenColor:col.clone().lerp(new THREE.Color('#f3cf9a'), .25),
    clearcoat:o.coat ?? .05, clearcoatRoughness:.45, specularIntensity:o.spec ?? .8
  });
  return patch(m, U, {seam:!!o.seam, peel:o.peel, over:o.over});
}
const clipSet = () => ({clip:{value:new THREE.Vector4(-1, 99, 0, 0)}, fx:{value:new THREE.Vector4(0, 0, 0, .1)}, edge:{value:new THREE.Vector4()}, heat:{value:new THREE.Vector2()}, half:{value:new THREE.Vector2()}});

export class Cigar {
  /* p: {L, rg, head, wrapper:{hex, rough, tooth}, binderHex, blend:{volado..}, name, country}
     At rest the cigar's axis is y = 0 in this group and the bench is at y = -R - WALL. */
  constructor(p, {lite = false} = {}){
    const R = p.rg / 64 / 2, P = this.P = makeProfile(p.head, p.L, R), L = p.L;
    this.p = p; this.lite = lite; this.group = new THREE.Group(); this.B = 4;
    const U = this.U = clipSet();
    const add = (mesh, part, cast = true, to = this.group) => { mesh.userData.part = part; mesh.castShadow = cast; mesh.receiveShadow = true; to.add(mesh); return mesh; };
    const turns = Math.max(1.5, L / 2.6);

    // filler: leaves ordered so the strongest sit in the middle of the bunch
    const order = [];
    PRIMINGS.forEach(pr => { for (let k = 0; k < (p.blend[pr.id] || 0); k++) order.push(pr); });
    const N = order.length, arranged = new Array(N);
    order.forEach((pr, k) => { arranged[k % 2 ? N - 1 - (k >> 1) : k >> 1] = pr; });
    const cut = this.sectionTex = p.section || acrossSection(p.binderHex, p.wrapper.hex, arranged); this.ownSection = !p.section; this.arranged = arranged;
    const F = this.face = {mask:{value:cut.mask}, pick:{value:new THREE.Vector2()}, air:{value:new THREE.Vector3()}};
    const faceMat = u => facePatch(new THREE.MeshStandardMaterial({...cut.maps, side:THREE.DoubleSide, normalScale:new THREE.Vector2(.9, .9)}), u, F);
    const peelW = this.peelW = {value:-9}, peelB = this.peelB = {value:-9};
    const secMat = this.secMat = faceMat(U);
    this.leaves = [];
    if (!lite){
      const Rf = R - WALL * 2 - .004;
      arranged.forEach((pr, i) => {
        const lf = makeLeaf(P, i, N, Rf, i * 1.7 + 1), mesh = add(new THREE.Mesh(lf.geo, leafMaterial(pr.hex, 'filler', U, {rough:.95, normal:1.2, sheen:0, coat:0, spec:.35, over:peelB})), 'filler');
        mesh.customDepthMaterial = depthFor(U);
        mesh.userData.priming = pr.id; this.leaves.push({...lf, mesh, pr, i});
      });
      this.binder = makeStrip(P, {rOff:WALL, x1:L - P.tip * .35, turns:turns * .7, dir:-1, NU:130, NV:60, tile:2.6});
      this.binderMesh = add(new THREE.Mesh(this.binder.geo, leafMaterial(p.binderHex, 'binder', U, {rough:.86, sheen:0, coat:0, seam:true, spec:.5, peel:peelB, over:peelW})), 'binder');
      this.binderMesh.customDepthMaterial = depthFor(U, peelB);
    }
    const kind = p.wrapper.tooth ? 'tooth' : 'wrapper', coat = clamp((.7 - p.wrapper.rough) * 1.6, .03, .35);
    this.wrap = makeStrip(P, {rOff:0, x1:P.tapered ? L - P.tip * .25 : P.capStart + R * .3, turns, dir:1, NU:lite ? 90 : 170, NV:lite ? 44 : 76, tile:3.1});
    this.wrapMat = leafMaterial(p.wrapper.hex, kind, U, {rough:p.wrapper.rough, seam:true, coat, peel:peelW});
    this.wrapMesh = add(new THREE.Mesh(this.wrap.geo, this.wrapMat), 'wrapper'); this.wrapMesh.customDepthMaterial = depthFor(U, peelW);
    // triple cap: three rounds of leaf, each a hair proud of the last
    this.cap = new THREE.Group(); this.cap.userData.part = 'cap'; this.group.add(this.cap);
    const capMat = leafMaterial(p.wrapper.hex, kind, U, {rough:p.wrapper.rough, coat}), cl = L - P.capStart; capMat.vertexColors = true;
    this.capGeos = [0, .36, .66].map((f, k) => {
      const cg = lathe(x => P.r(x) + WALL + .002 + k * .0035, P.capStart + cl * f, L, 30, 72, {tile:3.1, lumpy:true}), cc = new Float32Array(cg.attributes.position.count * 3).fill(1);
      for (let j = 0; j < 73 * 2; j++){ const v = j < 73 ? .42 : .86; cc[j * 3] = cc[j * 3 + 1] = cc[j * 3 + 2] = v; }
      cg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); add(new THREE.Mesh(cg, capMat), 'cap', true, this.cap).customDepthMaterial = depthFor(U); return cg;
    });
    // band
    const co = COUNTRIES.find(c => c.id === p.country) || COUNTRIES[2], bt = this.bandTex = bandTextures(p.name, p.country, co.band[0], co.band[1], p.brand, lite ? .5 : 1), bw = clamp(R * 2.35, .74, 1.02);
    this.bandMesh = add(new THREE.Mesh(lathe(x => P.r(x) + WALL + (P.tapered ? .017 : .009), P.bandX - bw / 2, P.bandX + bw / 2, 12, 120, {uAround:true, lumpy:true}),
      patch(new THREE.MeshPhysicalMaterial({...bt, metalness:1, roughness:1, side:THREE.DoubleSide, alphaTest:.5, normalScale:new THREE.Vector2(.9, .9)}), U, {burn:false})), 'band');
    this.bandMesh.customDepthMaterial = depthFor(U);
    this.bandMesh.geometry.rotateX(Math.PI + .62); this.bandMesh.geometry.attributes.aHome.array.set(this.bandMesh.geometry.attributes.position.array);
    // foot, slice and head-cut faces
    const dg = disc();
    this.foot = add(new THREE.Mesh(dg, lite ? secMat : footPatch(faceMat(U), U)), 'foot', false); this.foot.scale.setScalar(P.footR + WALL * .4); this.foot.position.x = -.002;
    this.slice = add(new THREE.Mesh(dg, secMat), 'filler', false); this.slice.visible = false;
    this.headFace = add(new THREE.Mesh(dg, secMat), 'head', false); this.headFace.visible = false;
    if (!lite){
      const x0 = L - (P.tapered ? .34 : Math.min(.24, R * .6)), vp = [], vu = [], vi = [];
      for (const s of [-1, 1]) for (let i = 0; i <= 8; i++){
        const x = lerp(x0, L, i / 8), y = s * (x - x0) * .85, hw = Math.sqrt(Math.max(0, P.r(x) ** 2 - y * y));
        vp.push(x, y, -hw, x, y, hw); vu.push(.2, .3 + i * .05, .8, .3 + i * .05);
        if (i < 8){ const a = (s < 0 ? 0 : 18) + i * 2; vi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); vg.setAttribute('uv', new THREE.Float32BufferAttribute(vu, 2)); vg.setIndex(vi); vg.computeVertexNormals();
      this.vFaces = add(new THREE.Mesh(vg, secMat), 'head', false); this.vFaces.visible = false; this.vX = x0;

      // the pieces that come away: the foot half of a slice, and a clipped cap
      const piece = (geos, matHex, seam) => { const u = clipSet(), g = new THREE.Group(); g.visible = false; this.group.add(g);
        geos.forEach((geo, i) => add(new THREE.Mesh(geo, leafMaterial(matHex, kind, u, {rough:p.wrapper.rough, seam:seam && !i, coat})), 'wrapper', true, g).customDepthMaterial = depthFor(u));
        const face = add(new THREE.Mesh(dg, faceMat(u)), 'filler', false, g); return {g, u, face}; };
      this.offFoot = piece([this.wrap.geo], p.wrapper.hex, true);
      const ff = add(new THREE.Mesh(dg, secMat), 'foot', false, this.offFoot.g); ff.scale.copy(this.foot.scale); ff.position.x = -.002;
      this.offCap = piece(this.capGeos, p.wrapper.hex, false);

      // split end to end: the front half comes away and lies beside the other
      this.side = new THREE.Group(); const u = clipSet(), g = this.side; u.half.value.x = -1; g.visible = false; this.offHalf = {g, u};
      [this.wrap.geo, ...this.capGeos].forEach((geo, i) => { const m = add(new THREE.Mesh(geo, leafMaterial(p.wrapper.hex, kind, u, {rough:p.wrapper.rough, seam:!i, coat})), 'wrapper', true, g); m.customDepthMaterial = depthFor(u); });
      const bm = add(new THREE.Mesh(this.bandMesh.geometry, patch(this.bandMesh.material.clone(), u, {burn:false})), 'band', true, g); bm.customDepthMaterial = depthFor(u);
      const f2 = add(new THREE.Mesh(dg, faceMat(u)), 'foot', false, g); f2.scale.copy(this.foot.scale); f2.position.x = -.002;
      this.offHalf.head = add(new THREE.Mesh(dg, faceMat(u)), 'head', false, g);

      // ash and the ember under it
      const at = ashTextures(), wob = (x, k) => 1 + .03 * Math.sin(x * 17 + k) + .02 * Math.sin(x * 47 + k * 2);
      this.uAsh = {value:new THREE.Vector3(1, 0, 0)};
      const ashMat = this.ashMat = new THREE.MeshStandardMaterial({...at, color:0xf0eeea, roughness:1, emissive:0xff4a0a, emissiveIntensity:0, normalScale:new THREE.Vector2(.8, .8)});
      ashMat.onBeforeCompile = sh => { sh.uniforms.uAsh = this.uAsh; sh.uniforms.uEdge = U.edge;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vA; uniform vec3 uAsh; uniform vec4 uEdge; ' + EDGE + '\nfloat aH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float aN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(aH(i), aH(i + vec2(1, 0)), f.x), mix(aH(i + vec2(0, 1)), aH(i + 1.), f.x), f.y); }')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = position; { float an = atan(position.z, position.y), n = aN(vec2(cos(an) * 3. + 7., sin(an) * 3. + position.x * uAsh.x * 7.)) + .5 * aN(vec2(cos(an) * 8., sin(an) * 8. + position.x * uAsh.x * 19.)); transformed.yz *= 1. + (n - .75) * .055; transformed.x += (1. - position.x) * (n - .75) * .12 / max(uAsh.x, .1); transformed.x = max(transformed.x + position.x * cgEdge(an) / max(uAsh.x, .05), min(transformed.x, 0.)); }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vA; uniform vec3 uAsh;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n{ float d = (1. - vA.x) * uAsh.x; diffuseColor.rgb *= mix(.12, 1., smoothstep(.0, .13, d)); }')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vec3(1., .17, .015) * exp(-(1. - vA.x) * uAsh.x / .03) * uAsh.y * 9. * diffuseColor.r;'); };
      this.ash = add(new THREE.Mesh(lathe(x => (x < .001 ? 0 : 1) * Math.min(1, Math.pow(x / .16 + .08, .45)) * wob(x, 1), 0, 1, 90, 72, {uAround:true}), ashMat), 'ash');
      this.ash.visible = false; this.ash.receiveShadow = false; // its broken edge is made in the shader, which the shadow map never sees
      this.ember = add(new THREE.Mesh(lathe(x => .12 + .86 * Math.pow(x, .55), 0, 1, 24, 64), new THREE.ShaderMaterial({
        uniforms:{uFx:U.fx, uEdge:U.edge, uLen:this.uLen = {value:1}},
        vertexShader:'varying vec3 vP; uniform vec4 uEdge; uniform float uLen; ' + EDGE + ' void main(){ vP = position; vec3 p = position; p.x += cgEdge(atan(p.z, p.y)) * smoothstep(0., .6, length(p.yz)) / uLen; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
        fragmentShader:`varying vec3 vP; uniform vec4 uFx;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
          void main(){ vec2 q = vP.yz * 3.; float v = n(q * 2.4 + uFx.z * .2) * .5 + n(q * 6. - uFx.z * .3) * .3 + n(q * 17.) * .3;
            float hot = smoothstep(.72 - uFx.y * .55, 1.05 - uFx.y * .35, v + .1);
            float ash = n(q * 9. + 3.) * n(q * 25.);
            vec3 c = mix(vec3(.10, .095, .09) * (.25 + 1.6 * ash), vec3(1., .16 + .16 * hot * uFx.y, .012) * (1.2 + 9. * uFx.y) * (.4 + v), hot);
            gl_FragColor = vec4(c, 1.); }`
      })), 'ember', false);
      const eg = this.ember.geometry.attributes.position; for (let j = 0; j <= 64; j++){ eg.setY(j, eg.getY(j) * .02); eg.setZ(j, eg.getZ(j) * .02); }
      this.ember.visible = false;
    }
    this.setCut('none', 0);
  }

  /* 0: every leaf laid out on the bench. 1: filler bunched. 2: binder on.
     3: wrapper on. 4: capped and banded. */
  setBuild(B){
    if (this.lite) return; this.B = B;
    const L = this.P.L, seg = (a, b) => smooth(remap(B, a, b)), f = 1 - seg(.05, 1), n = 1 - seg(1.12, 2), w = 1 - seg(2.12, 3), lift = Math.sin(Math.PI * remap(B, .05, 1)) * .25;
    this.leaves.forEach(l => { l.update(f); l.mesh.position.set(0, lift * (1 - f), 2.35 * f); });
    this.binder.update(n); this.binderMesh.position.set(0, -.006 * n, -1.25 * (1 - seg(.55, 1.1)));
    this.wrap.update(w); this.wrapMesh.position.set(0, -.010 * w, -3.75 * (1 - seg(1.55, 2.1)));
    const c = 1 - seg(3.05, 3.5), b = 1 - seg(3.45, 4);
    this.cap.position.set(1.15 * c, .5 * Math.sin(Math.PI * c) * (c < 1 ? 1 : 0), -.75 * c); this.cap.rotation.y = .5 * c;
    this.bandMesh.position.set((L + 1.05 - this.P.bandX) * Math.min(1, b * 1.0), 0, 1.25 * smooth(remap(b, .55, 1))); this.bandMesh.rotation.set(0, -.45 * smooth(remap(b, .55, 1)), 0);
    this.foot.visible = f < .02 && !this.burning && this.sliceX == null;
  }

  /* Slice across at x inches from the foot, pulling the foot half away by gap. */
  setSlice(x, gap = 0){
    this.sliceX = x; const o = this.offFoot;
    if (x == null){ if (!this.burning) this.U.clip.value.x = -1; this.slice.visible = false; if (o) o.g.visible = false; this.foot.visible = !this.burning && this.B > .98; return; }
    this.U.clip.value.x = x; this.slice.visible = true; this.foot.visible = false;
    const s = this.P.r(x) + WALL * .4; this.slice.position.x = x + .002; this.slice.scale.setScalar(s);
    o.g.visible = true; o.u.clip.value.y = x; o.face.position.x = x - .002; o.face.scale.setScalar(s); { // it turns round and settles beside the other half, so the two faces match
      const a = -Math.PI * gap; o.g.rotation.y = a; o.g.position.set(x - x * Math.cos(a) - Math.sin(Math.PI * gap) * .5, Math.sin(Math.PI * gap) * .35, x * Math.sin(a) - (this.P.R * 2 + .20) * gap); }
  }

  /* 0: whole. 1: the wrapper and then the binder drawn back from the foot. */
  setPeel(k){
    const {L} = this.P; this.peel = k; this.peelW.value = k > .001 ? lerp(-.5, L * .56, smooth(remap(k, 0, .8))) : -9; this.peelB.value = k > .25 ? lerp(-.5, L * .26, smooth(remap(k, .25, 1))) : -9;
    this.foot.material.userData.rim.value = k > .001 ? .955 : 99;
  }

  /* 0: whole. 1: split lengthwise and opened like a book. */
  setHalf(k, air, time){
    const {P, U} = this, on = k > .001, o = this.offHalf; U.half.value.x = on ? 1 : 0; o.g.visible = on; if (this.long) this.long.visible = this.long2.visible = on;
    this.roll = 0; if (!on) return;
    if (!this.long){ // drawn the first time it is needed
      const s = this.along = alongSection(this.p.binderHex, this.p.wrapper.hex, this.arranged, P.L, P.R), NX = 150, NY = 10, pos = [], uv = [], idx = [];
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++){ const t = i / NX, x = P.L * (1 - Math.pow(1 - t, 1.5)), y = j / NY * 2 - 1; pos.push(x, y * (P.r(x) + WALL * .5), 0); uv.push(x / P.L, y * .5 + .5); if (i < NX && j < NY){ const a = i * (NY + 1) + j; idx.push(a, a + NY + 1, a + 1, a + 1, a + NY + 1, a + NY + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const F = {...this.face, mask:{value:s.mask}}, make = (u, to) => { const m = new THREE.Mesh(g, facePatch(new THREE.MeshStandardMaterial({...s.maps, side:THREE.DoubleSide, normalScale:new THREE.Vector2(.9, .9)}), u, F, {along:true})); m.receiveShadow = true; to.add(m); return m; };
      this.long = make(U, this.group); this.long2 = make(o.u, o.g);
    }
    const e = smooth(k), gap = P.R * 2 + .36; this.roll = -(Math.PI / 2 - .34) * e; this.face.air.value.set(air, time, 0);
    o.u.clip.value.y = U.clip.value.y; o.head.visible = this.headFace.visible; o.head.position.copy(this.headFace.position); o.head.scale.copy(this.headFace.scale);
    o.g.rotation.x = (Math.PI / 2 + .34) * e; o.g.position.set(this.group.position.x, Math.sin(Math.PI * e) * .5, gap * e);
  }

  /* off: 0 while the clipped cap is still in place, 1 when it lies on the bench. */
  setCut(type, off = 1){
    const {P, U} = this, L = P.L; this.cut = type; const o = this.offCap;
    U.clip.value.y = 99; U.clip.value.z = 0; this.headFace.visible = false; if (this.vFaces) this.vFaces.visible = false; if (o) o.g.visible = false;
    if (type === 'straight'){
      const x = L - (P.tapered ? .3 : Math.min(.15, P.R * .38)), s = P.r(x) + WALL;
      U.clip.value.y = x; this.headFace.visible = true; this.headFace.position.x = x - .002; this.headFace.scale.setScalar(s);
      if (o){ const k = smooth(off), a = Math.sin(Math.PI * k) * .25; o.g.visible = true; o.u.clip.value.x = x; o.face.position.x = x + .002; o.face.scale.setScalar(s);
        // it tips over and comes to rest on its cut face
        o.g.rotation.set(0, 0, -Math.PI / 2 * -k); o.g.position.set(lerp(0, L + .42, k), lerp(0, -P.R - WALL - x + .01, k) + a, .62 * k); }
    } else if (type === 'v' && this.vFaces){ U.clip.value.z = 2; U.clip.value.w = this.vX; this.vFaces.visible = true; }
    else if (type === 'punch'){
      const rp = Math.min(.15, P.r(L - .1) * .78); let x = L; while (P.r(x) < rp * 1.25 && x > L - 1) x -= .01;
      U.clip.value.z = 3; U.clip.value.w = x - .35; U.fx.value.w = rp;
      this.headFace.visible = true; this.headFace.position.x = x - .07; this.headFace.scale.setScalar(rp * 1.3);
    }
  }

  /* x: how far the burn has travelled from the foot. ashFrom: where the ash
     still standing begins. glow 0..1. */
  setBurn(x, ashFrom, glow, time){
    const {U, P} = this; this.burning = x != null;
    if (x == null){ U.fx.value.x = 0; if (this.sliceX == null) U.clip.value.x = -1; this.ash.visible = this.ember.visible = false; this.foot.visible = this.B > .98 && this.sliceX == null; return; }
    U.fx.value.x = 1; U.fx.value.y = glow; U.fx.value.z = time; U.clip.value.x = x; this.foot.visible = false; U.heat.value.set(0, 0);
    const rb = P.r(Math.max(x, .02)), len = x - ashFrom;
    const el = Math.min(.24, x * 1.1); this.ember.visible = true; this.ember.position.x = x - el * .78; this.ember.scale.set(el, rb, rb); this.uLen.value = el;
    this.ash.visible = len > .03;
    if (this.ash.visible){ this.ash.position.x = ashFrom; this.ash.scale.set(len + .03, rb * .985, rb * .985); this.uAsh.value.set(len, glow, 0); }
  }

  /* Before it is lit: mean heat round the foot, and how uneven it is. */
  setHeat(mean, glow, time){ this.U.heat.value.set(mean, glow); this.U.fx.value.z = time; }
  setEdge(e){ this.U.edge.value.set(...e); }

  /* World-space anchor points for labels. */
  point(name, out){
    const {P} = this, L = P.L, at = (mesh, i) => out.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld);
    switch (name){
      case 'wrapper': return at(this.wrapMesh, this.wrap.vertex(.5, .5));
      case 'binder': return at(this.binderMesh, this.binder.vertex(.5, .5));
      case 'band': return out.set(P.bandX, P.r(P.bandX) * .7, P.r(P.bandX) * .7).applyMatrix4(this.bandMesh.matrixWorld);
      case 'cap': return out.set(L - (L - P.capStart) * .55, P.r(L - (L - P.capStart) * .55), 0).applyMatrix4(this.cap.matrixWorld);
      case 'head': return out.set(L, 0, 0).applyMatrix4(this.cap.matrixWorld);
      case 'foot': return out.set(0, 0, 0).applyMatrix4(this.group.matrixWorld);
      case 'burn': return out.set(this.U.clip.value.x, P.r(this.U.clip.value.x) * .6, 0).applyMatrix4(this.group.matrixWorld);
      case 'ashTip': return out.set(this.ash.position.x, 0, 0).applyMatrix4(this.group.matrixWorld);
      default: { const l = this.leaves.find(l => l.pr.id === name); return l ? at(l.mesh, l.tip) : null; }
    }
  }

  dispose(){
    if (this.along) this.along.dispose();
    [this.group, this.side].forEach(g => g && g.traverse(o => { if (o.customDepthMaterial) o.customDepthMaterial.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }));
    if (this.ownSection) this.sectionTex.dispose();
  }
}
