/* One cigar, built the way a roller builds it: folded long filler, a binder
   wound around the bunch, a wrapper wound the other way, a triple cap and a
   band. Units are inches. The foot is at x = 0 and the head at x = L. */
import * as THREE from 'three';
import { leafTextures, crossSection, ashTextures, bandTextures } from './textures.js';
import { PRIMINGS, COUNTRIES } from './data.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const remap = (x, a, b) => clamp((x - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
export const WALL = .013; // drawn leaf thickness; about twice life size so the layers read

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
function lathe(rFn, x0, x1, NX, NA, {tile = 1.4, uAround = false, flip = false} = {}){
  const n = (NX + 1) * (NA + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  let p = 0, q = 0;
  for (let i = 0; i <= NX; i++){
    const x = lerp(x0, x1, i / NX), r = rFn(x), e = (x1 - x0) * .002, dr = (rFn(x + e) - rFn(x - e)) / (2 * e), nl = 1 / Math.hypot(dr, 1);
    for (let j = 0; j <= NA; j++){
      const th = j / NA * TAU, c = Math.cos(th), s = Math.sin(th);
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

/* A leaf wound around the cigar as one helical strip. update(t) unrolls it:
   the cylinder it sits on opens out until, at t = 1, the strip lies flat. */
function makeStrip(P, o){
  const {NU, NV} = o, n = (NU + 1) * (NV + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), seam = new Float32Array(n), idx = [];
  const span = TAU + .55, tw = TAU * o.turns, thA = o.dir * (tw + span) * .5 + o.phase;
  const Rm = P.R - o.rOff, beta = Math.atan2(o.dir * tw * Rm, o.x1), cb = Math.cos(beta), sb = Math.sin(beta), xm = o.x1 / 2;
  let q = 0;
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++){
    const u = i / NU, v = j / NV, x = u * o.x1, s = Rm * o.dir * (tw * u + span * v);
    uv[q * 2] = (x * cb + s * sb) / o.tile; uv[q * 2 + 1] = (-x * sb + s * cb) / o.tile; seam[q++] = v;
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++){
    const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1;
    o.dir > 0 ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aSeam', new THREE.BufferAttribute(seam, 1)); g.setIndex(idx);
  function update(t){
    const k = 1 - t, rot = thA * k, cr = Math.cos(rot), sr = Math.sin(rot), gm = smooth((t - .4) / .6) * beta, cg = Math.cos(gm), sg = Math.sin(gm);
    let p = 0;
    for (let i = 0; i <= NU; i++){
      const u = i / NU, x = u * o.x1, rb = Math.max(.004, P.r(x) - o.rOff), xx = x - xm;
      for (let j = 0; j <= NV; j++){
        const v = j / NV, r = rb + WALL * .9 * v, thr = o.dir * (tw * u + span * v) + o.phase - thA;
        let lat, up;
        if (k < 1e-3){ lat = r * thr; up = r; } else { const rc = r / k, ph = thr * k; lat = rc * Math.sin(ph); up = r - rc * (1 - Math.cos(ph)); }
        up += t * t * (.03 * Math.sin(x * 2.3 + v * 5) + .02 * Math.sin(thr * 1.7 + x));
        const y = up * cr - lat * sr, z = up * sr + lat * cr;
        pos[p] = xx * cg + z * sg + xm; pos[p + 1] = y; pos[p + 2] = -xx * sg + z * cg; p += 3;
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  update(0); withHome(g);
  return {geo:g, update, vertex:(u, v) => Math.round(u * NU) * (NV + 1) + Math.round(v * NV), length:Math.hypot(o.x1, tw * Rm), width:TAU * Rm * Math.abs(cb)};
}

/* One long filler leaf, folded like an accordion inside the bunch. */
function makeLeaf(P, i, N, Rf, seed){
  const M = 30, K = 40, n = (M + 1) * (K + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  const Lf = P.L - P.tip * .5, yc = Rf * (1 - (2 * i + 1) / N), w = Math.sqrt(Math.max(0, Rf * Rf - yc * yc)) * .95, amp = Rf / N * .8;
  const pleats = Math.max(3, Math.round(2 * w / (amp * 1.25))), W = clamp(pleats * Math.hypot(2 * w / pleats, 2 * amp), 1, 1.75), ph = seed * 2.4;
  for (let k = 0, q = 0; k <= K; k++) for (let m = 0; m <= M; m++){ uv[q++] = k / K * Lf / 1.3; uv[q++] = m / M * W / 1.3; }
  for (let k = 0; k < K; k++) for (let m = 0; m < M; m++){ const a = k * (M + 1) + m, b = a + 1, c = a + M + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const rf = x => Math.max(.01, P.r(x) - (P.R - Rf)), fan = ((N - 1) / 2 - i) * Math.min(.125, .8 / N);
  function update(t){
    let p = 0; const cf = Math.cos(fan * t), sf = Math.sin(fan * t);
    for (let k = 0; k <= K; k++){
      const x = k / K * Lf, sc = rf(x) / Rf, shape = Math.pow(Math.sin(Math.PI * (.04 + .92 * k / K)), .5), wf = lerp(1, shape, t);
      for (let m = 0; m <= M; m++){
        const qq = m / M, env = Math.sqrt(Math.max(0, 1 - Math.pow(2 * qq - 1, 2) * .85));
        const z0 = (-w + 2 * w * qq) * sc, y0 = (yc + amp * env * Math.sin(qq * pleats * Math.PI + ph)) * sc;
        const z1 = (qq - .5) * W * .8 * wf, y1 = .03 * Math.sin(qq * 7 + seed) * Math.sin(x * 1.7 + seed * 3) - .05 * Math.pow(2 * qq - 1, 2) + i * .014;
        const xx = x - Lf, zz = lerp(z0, z1, t);
        pos[p] = Lf + xx * cf - zz * sf; pos[p + 1] = lerp(y0, y1, t); pos[p + 2] = xx * sf + zz * cf; p += 3;
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  update(0); withHome(g);
  return {geo:g, update, mid:Math.round(K * .5) * (M + 1) + Math.round(M / 2), tip:Math.round(K * .1) * (M + 1) + Math.round(M / 2), W};
}

/* Every cigar material shares this patch. It cuts the cigar where it is
   sliced, clipped at the head, or burned away, and paints the char line. */
function patch(mat, U, {seam = false, burn = true} = {}){
  mat.onBeforeCompile = sh => {
    sh.uniforms.uClip = U.clip; sh.uniforms.uFx = U.fx;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aHome; varying vec3 vHome;' + (seam ? '\nattribute float aSeam; varying float vSeam;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHome = aHome;' + (seam ? '\nvSeam = aSeam;' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vHome; uniform vec4 uClip; uniform vec4 uFx; ${seam ? 'varying float vSeam;' : ''}
        float cgHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cgWob(){ float a = atan(vHome.z, vHome.y); return uFx.x * (.03 * sin(a * 2. + 1.3) + .014 * sin(a * 5. + .4) + .006 * sin(a * 13.)); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float cgD = vHome.x - uClip.x - cgWob();
        if (cgD < 0. || vHome.x > uClip.y) discard;
        if (uClip.z > 1.5 && uClip.z < 2.5 && abs(vHome.y) < (vHome.x - uClip.w) * .85) discard;
        if (uClip.z > 2.5 && vHome.x > uClip.w && length(vHome.yz) < uFx.w) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${seam ? `{ float sv = vSeam, fw = max(fwidth(sv) * 1.5, .004);
          float lo = .55 / (6.2832 + .55);
          float sh = exp(-pow((sv - lo) / (fw * 2.2), 2.)) + .3 * exp(-pow((sv - lo) / (fw * 7.), 2.));
          diffuseColor.rgb *= 1. - .44 * clamp(sh, 0., 1.) * step(lo - fw, sv);
          diffuseColor.rgb += exp(-pow((1. - sv) / (fw * 1.4), 2.)) * .05 * vec3(1., .85, .65); }` : ''}
        ${burn ? `if (uFx.x > .5){ float ch = smoothstep(.17, 0., cgD); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .01, .009), ch * .96); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${burn ? `if (uFx.x > .5){ float a = atan(vHome.z, vHome.y);
          float fl = .55 + .45 * cgHash(vec2(floor(a * 40.), floor(uFx.z * 9.)));
          totalEmissiveRadiance += vec3(1., .27, .03) * exp(-pow(cgD / .022, 2.)) * uFx.y * fl * 2.6; }` : ''}`);
  };
  mat.customProgramCacheKey = () => 'cg' + (seam ? 's' : '') + (burn ? 'b' : '');
  return mat;
}

function leafMaterial(hex, kind, U, o = {}){
  const col = new THREE.Color(hex);
  if (kind === 'wrapper' || kind === 'tooth'){ const h = {}; col.getHSL(h); col.setHSL(h.h, h.s * .86, h.l * 1.12); }
  const m = new THREE.MeshPhysicalMaterial({
    ...leafTextures(kind), color:col, side:THREE.DoubleSide, roughness:(o.rough ?? .72) / .78, metalness:0,
    normalScale:new THREE.Vector2(o.normal ?? 1, o.normal ?? 1),
    sheen:o.sheen ?? .3, sheenRoughness:.55, sheenColor:col.clone().lerp(new THREE.Color('#f3cf9a'), .22),
    clearcoat:o.coat ?? .05, clearcoatRoughness:.5, specularIntensity:o.spec ?? 1
  });
  return patch(m, U, {seam:!!o.seam});
}

export class Cigar {
  /* p: {L, rg, head, wrapper:{hex, rough, tooth}, binderHex, blend:{volado..}, name, country}  */
  constructor(p, {lite = false} = {}){
    const R = p.rg / 64 / 2, P = this.P = makeProfile(p.head, p.L, R), L = p.L;
    this.p = p; this.lite = lite; this.group = new THREE.Group(); this.E = 0;
    const U = this.U = {clip:{value:new THREE.Vector4(-1, 99, 0, 0)}, fx:{value:new THREE.Vector4(0, 0, 0, .1)}};
    const add = (mesh, part, cast = true) => { mesh.userData.part = part; mesh.castShadow = cast; this.group.add(mesh); return mesh; };
    const turns = Math.max(1.6, L / 2.2);

    // filler: leaves ordered so the strongest sit in the middle of the bunch
    const order = [];
    PRIMINGS.forEach(pr => { for (let k = 0; k < (p.blend[pr.id] || 0); k++) order.push(pr); });
    const N = order.length, arranged = new Array(N);
    order.forEach((pr, k) => { arranged[k % 2 ? N - 1 - (k >> 1) : k >> 1] = pr; });
    this.sectionTex = crossSection(p.wrapper.hex, p.binderHex, arranged.map(a => a.hex));
    const secMat = new THREE.MeshStandardMaterial({map:this.sectionTex, roughness:.95, side:THREE.DoubleSide});
    this.leaves = [];
    if (!lite){
      const Rf = R - WALL * 2 - .004;
      arranged.forEach((pr, i) => {
        const lf = makeLeaf(P, i, N, Rf, i * 1.7 + 1), mesh = add(new THREE.Mesh(lf.geo, leafMaterial(pr.hex, 'filler', U, {rough:.95, normal:1.5, sheen:0, coat:0, spec:.25})), 'filler');
        mesh.userData.priming = pr.id; mesh.receiveShadow = true; this.leaves.push({...lf, mesh, pr, i});
      });
      this.binder = makeStrip(P, {rOff:WALL, x1:L - P.tip * .35, turns:turns * .6, dir:-1, phase:1.1, NU:110, NV:56, tile:1.5});
      this.binderMesh = add(new THREE.Mesh(this.binder.geo, leafMaterial(p.binderHex, 'binder', U, {rough:.86, normal:1.3, sheen:.2, coat:0, seam:true})), 'binder');
    }
    // wrapper
    this.wrap = makeStrip(P, {rOff:0, x1:P.tapered ? L - P.tip * .25 : P.capStart + R * .3, turns, dir:1, phase:-.6, NU:lite ? 90 : 170, NV:lite ? 48 : 72, tile:1.25});
    const wm = this.wrapMat = leafMaterial(p.wrapper.hex, p.wrapper.tooth ? 'tooth' : 'wrapper', U, {rough:p.wrapper.rough, seam:true, coat:p.wrapper.rough < .56 ? .25 : .06});
    this.wrapMesh = add(new THREE.Mesh(this.wrap.geo, wm), 'wrapper'); this.wrapMesh.receiveShadow = true;
    // triple cap: three rounds of leaf, each a hair proud of the last
    this.cap = new THREE.Group(); this.cap.userData.part = 'cap'; this.group.add(this.cap);
    const capMat = leafMaterial(p.wrapper.hex, p.wrapper.tooth ? 'tooth' : 'wrapper', U, {rough:p.wrapper.rough, coat:.06}), cl = L - P.capStart; capMat.vertexColors = true;
    [0, .34, .62].forEach((f, k) => {
      const cg = lathe(x => P.r(x) + WALL + .003 + k * .004, P.capStart + cl * f, L, 26, 64, {tile:1.25}), cc = new Float32Array(cg.attributes.position.count * 3).fill(1);
      for (let j = 0; j < 65 * 2; j++){ const v = j < 65 ? .5 : .82; cc[j * 3] = cc[j * 3 + 1] = cc[j * 3 + 2] = v; }
      cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      const m = new THREE.Mesh(cg, capMat);
      m.userData.part = 'cap'; m.castShadow = true; this.cap.add(m);
    });
    // band
    const co = COUNTRIES.find(c => c.id === p.country) || COUNTRIES[2], bt = bandTextures(p.name, p.country, co.band[0], co.band[1]), bw = .62;
    this.bandMesh = add(new THREE.Mesh(lathe(x => P.r(x) + WALL + .008, P.bandX - bw / 2, P.bandX + bw / 2, 6, 96, {uAround:true}),
      patch(new THREE.MeshPhysicalMaterial({map:bt.map, metalnessMap:bt.mr, roughnessMap:bt.mr, metalness:1, roughness:1, side:THREE.DoubleSide, clearcoat:.15, clearcoatRoughness:.4}), U, {burn:false})), 'band');
    this.bandMesh.geometry.rotateX(-2.2);
    this.bandMesh.geometry.attributes.aHome.array.set(this.bandMesh.geometry.attributes.position.array);
    // foot, slice and head-cut faces
    const dg = disc();
    this.foot = add(new THREE.Mesh(dg, secMat), 'foot', false); this.foot.scale.setScalar(P.footR + WALL * .5); this.foot.position.x = .012;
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
      // ash and the ember under it
      const at = ashTextures(), lump = (x, k) => 1 + .035 * Math.sin(x * 23 + k) + .02 * Math.sin(x * 61 + k * 2);
      const ashMat = new THREE.MeshStandardMaterial({...at, color:0xe9e6e1, roughness:1, emissive:0xff4a0a, emissiveIntensity:0});
      ashMat.onBeforeCompile = sh => { sh.uniforms.uAsh = this.uAsh;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAx = position.x;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAx; uniform vec2 uAsh;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vec3(1., .3, .04) * exp(-(1. - vAx) * uAsh.x / .045) * uAsh.y * 1.6;'); };
      this.uAsh = {value:new THREE.Vector2(1, 0)};
      this.ash = add(new THREE.Mesh(lathe(x => (x < .001 ? .0 : 1) * Math.min(1, Math.pow(x / .16 + .08, .45)) * lump(x, 1), 0, 1, 40, 48, {tile:.6}), ashMat), 'ash');
      this.ash.visible = false;
      this.ember = add(new THREE.Mesh(lathe(x => .2 + .78 * Math.pow(x, .7), 0, 1, 10, 40), new THREE.ShaderMaterial({
        uniforms:{uFx:U.fx},
        vertexShader:'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:`varying vec3 vP; uniform vec4 uFx;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
          void main(){ vec2 q = vec2(atan(vP.z, vP.y) * 3., vP.x * 7.);
            float v = n(q * 2.2 + uFx.z * .35) * .6 + n(q * 6. - uFx.z * .5) * .4;
            float hot = smoothstep(.62 - uFx.y * .5, .9 - uFx.y * .3, v + uFx.y * .25);
            vec3 c = mix(vec3(.2, .19, .18) * (.5 + v), vec3(1., .34, .05) * (1. + 2.4 * uFx.y), hot);
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      })), 'ember', false);
      const eg = this.ember.geometry.attributes.position; // close the tip
      for (let j = 0; j <= 40; j++){ eg.setY(j, eg.getY(j) * .02); eg.setZ(j, eg.getZ(j) * .02); }
      this.ember.visible = false;
    }
    this.setCut('none');
  }

  /* 0 = whole, 1 = every leaf laid out. */
  setExplode(E){
    if (this.lite) return;
    this.E = E;
    const tb = smooth(remap(E, 0, .22)), tw = smooth(remap(E, .2, .5)), tn = smooth(remap(E, .46, .76)), tf = smooth(remap(E, .7, 1)), drop = smooth(remap(E, .3, .8)), tilt = 1.2, L = this.P.L;
    this.bandMesh.position.set(lerp(.95 * tb, L + .85 - this.P.bandX, drop), -1.75 * drop, 0); this.bandMesh.rotation.set(0, -.7 * tb, 0);
    this.cap.position.set(lerp(1.75 * tb, 1.55, drop), -3.3 * drop, 0);
    this.wrap.update(tw); this.wrapMesh.rotation.x = tilt * tw; this.wrapMesh.position.y = 3.05 * tw;
    this.binder.update(tn); this.binderMesh.rotation.x = tilt * tn; this.binderMesh.position.y = 1.1 * tn;
    this.leaves.forEach(l => { l.update(tf); l.mesh.rotation.x = tilt * tf; l.mesh.position.set(0, -2.55 * tf, 0); });
    this.foot.visible = E < .7 && !this.burning && this.sliceX == null;
    this.foot.material.opacity = 1;
  }

  /* Slice the cigar across at x (inches from the foot), or null to mend it. */
  setSlice(x){
    this.sliceX = x;
    if (x == null){ this.U.clip.value.x = -1; this.slice.visible = false; this.foot.visible = this.E < .7; return; }
    this.U.clip.value.x = x; this.slice.visible = true; this.foot.visible = false;
    this.slice.position.x = x + .002; this.slice.scale.setScalar(this.P.r(x) + WALL * .5);
  }

  setCut(type){
    const {P, U} = this, L = P.L; this.cut = type;
    U.clip.value.y = 99; U.clip.value.z = 0; this.headFace.visible = false; if (this.vFaces) this.vFaces.visible = false;
    if (type === 'straight'){
      const x = L - (P.tapered ? .3 : Math.min(.13, P.R * .32));
      U.clip.value.y = x; this.headFace.visible = true; this.headFace.position.x = x - .002; this.headFace.scale.setScalar(P.r(x) + WALL);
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
    if (x == null){ U.fx.value.x = 0; U.clip.value.x = -1; this.ash.visible = this.ember.visible = false; this.foot.visible = true; return; }
    U.fx.value.x = 1; U.fx.value.y = glow; U.fx.value.z = time; U.clip.value.x = x; this.foot.visible = false;
    const rb = P.r(Math.max(x, .02)), len = x - ashFrom;
    const el = Math.min(.2, x * 1.1); this.ember.visible = true; this.ember.position.x = x - el * .8; this.ember.scale.set(el, rb, rb);
    this.ash.visible = len > .03;
    if (this.ash.visible){ this.ash.position.x = ashFrom; this.ash.scale.set(len + .02, rb * .99, rb * .99); this.uAsh.value.set(len, glow); }
  }

  /* World-space anchor points for labels. */
  point(name, out){
    const {P} = this, L = P.L, at = (mesh, i) => out.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld);
    switch (name){
      case 'wrapper': return at(this.wrapMesh, this.wrap.vertex(.3, .55));
      case 'binder': return at(this.binderMesh, this.binder.vertex(.62, .5));
      case 'band': return out.set(P.bandX, P.r(P.bandX) + .02, 0).applyMatrix4(this.bandMesh.matrixWorld);
      case 'cap': return out.set(L - (L - P.capStart) * .55, P.r(L - (L - P.capStart) * .55), 0).applyMatrix4(this.cap.matrixWorld);
      case 'head': return out.set(L, 0, 0).applyMatrix4(this.cap.matrixWorld);
      case 'foot': return out.set(0, -P.footR * .6, 0).applyMatrix4(this.group.matrixWorld);
      case 'filler': return out.set(-.01, P.footR * .3, 0).applyMatrix4(this.group.matrixWorld);
      case 'burn': return out.set(this.U.clip.value.x, 0, 0).applyMatrix4(this.group.matrixWorld);
      case 'ashTip': return out.set(this.ash.position.x, 0, 0).applyMatrix4(this.group.matrixWorld);
      default: { const l = this.leaves.find(l => l.pr.id === name); return l ? at(l.mesh, l.mid) : null; }
    }
  }

  dispose(){
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.sectionTex.dispose();
  }
}
