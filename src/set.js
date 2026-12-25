/* The bench, the tools on it, the ashtray, and what lies beyond at night. */
import * as THREE from 'three';
import { benchTextures } from './textures.js';

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const TRAY = {h:1.12, r:2.35, notch:.40};

export class Bench {
  constructor(){
    this.group = new THREE.Group();
    this.u = {uA:{value:new THREE.Vector3()}, uB:{value:new THREE.Vector3(1, 0, 0)}, uR:{value:.4}, uAO:{value:1}, uTray:{value:new THREE.Vector4(0, 0, 1, 0)}};
    const t = benchTextures(), g = new THREE.PlaneGeometry(76, 76); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({...t, normalScale:new THREE.Vector2(1, 1)});
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 uA, uB; uniform float uR, uAO; uniform vec4 uTray;')
        // the cigar and the tray darken the wood they sit on
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 ab = uB - uA; float h = clamp(dot(vW - uA, ab) / dot(ab, ab), 0., 1.); vec3 d = uA + ab * h - vW; float l = max(length(d), uR); float o = max(d.y / l, 0.) * uR * uR / (l * l);
            diffuseColor.rgb *= 1. - .9 * uAO * clamp(o * 1.35, 0., 1.);
            float q = length(vW.xz - uTray.xy) - uTray.z; diffuseColor.rgb *= 1. - uTray.w * .8 * exp(-max(q, 0.) * 2.2); }`); };
    const bench = new THREE.Mesh(g, m); bench.receiveShadow = true;
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 76 / 21 + .21, uv.getY(i) * 76 / 21 + .33);
    this.group.add(bench);
    this.group.add(this.chaveta = chaveta()); this.group.add(this.tray = tray());
    // lights across the room; the lens turns them into discs
    this.bokeh = new THREE.Group(); const cols = ['#ffb25e', '#ff8f3a', '#ffd49a', '#ff6a3a', '#8fb4d8', '#ffc37a'];
    for (let i = 0; i < 34; i++){ const s = Math.sin(i * 78.2) * 43758.5, a = s - Math.floor(s), s2 = Math.sin(i * 12.9 + 4) * 9631.7, b = s2 - Math.floor(s2);
      const l = new THREE.Mesh(new THREE.SphereGeometry(.16 + b * .16, 10, 8), new THREE.MeshBasicMaterial({color:new THREE.Color(cols[i % 6]).multiplyScalar(5 + a * 14), fog:false}));
      l.position.set((i / 33 - .5) * 74 + (a - .5) * 5, 1.5 + b * b * 13, -44 - a * 12); this.bokeh.add(l); }
    this.group.add(this.bokeh);
  }
}

/* The chaveta: the roller's half-moon knife. */
function chaveta(){
  const s = new THREE.Shape(); s.moveTo(-2.1, .25); s.quadraticCurveTo(0, .55, 2.1, .25); s.quadraticCurveTo(2.35, .1, 2.15, -.25); s.quadraticCurveTo(0, -2.35, -2.15, -.25); s.quadraticCurveTo(-2.35, .1, -2.1, .25);
  const g = new THREE.ExtrudeGeometry(s, {depth:.03, bevelEnabled:true, bevelThickness:.018, bevelSize:.05, bevelSegments:3, curveSegments:40}); g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshStandardMaterial({color:0xa8a49a, metalness:1, roughness:.36});
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; float ch(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.2))) * 43758.5); } float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + 1.), f.x), f.y); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat st = cn(vO.xz * 2.2) * .5 + cn(vO.xz * 7.) * .3 + cn(vO.xz * 21.) * .2, sc = cn(vec2(vO.x * 3., vO.z * 120.)); float edge = smoothstep(.0, .32, length(vec2(vO.x * .62, vO.z)) - 1.12);
        roughnessFactor = mix(.34 + sc * .2, .8, smoothstep(.5, .68, st) * (1. - edge)); diffuseColor.rgb *= mix(vec3(1.), vec3(.36, .27, .20), smoothstep(.46, .68, st) * (1. - edge)); diffuseColor.rgb *= .85 + .2 * sc;`); };
  const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; k.position.y = .03; const grp = new THREE.Group(); grp.add(k); return grp;
}

/* A heavy glazed ashtray with a long rest that the cigar lies along. */
function tray(){
  const {h, r, notch} = TRAY, NA = 160, prof = [[0, .02], [.86, .02], [.97, .08], [1, .25], [.985, .72], [.965, .92], [.93, 1], [.86, 1], [.81, .93], [.77, .62], [.70, .30], [.55, .20], [0, .19]];
  const pts = new THREE.CatmullRomCurve3(prof.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal').getPoints(70), NP = pts.length, pos = [], idx = [];
  pts.forEach(p => { for (let j = 0; j <= NA; j++){ const a = j / NA * TAU, z = Math.sin(a) * p.x * r, x = Math.cos(a) * p.x * r; let y = p.y * h;
    if (p.x > .6 && p.y > .4){ const cut = x > 0 ? notch * Math.sqrt(Math.max(0, 1 - (z / .56) ** 2)) : 0, floor = h - cut; y = Math.min(y, floor); }
    pos.push(x, y, z); } });
  for (let i = 0; i < NP - 1; i++) for (let j = 0; j < NA; j++){ const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({color:0x0c1a19, roughness:.22, clearcoat:1, clearcoatRoughness:.06, side:THREE.DoubleSide});
  const grp = new THREE.Group(), bowl = new THREE.Mesh(g, mat); grp.add(bowl);
  // the rest: a rounded bar with a groove, running out from the rim
  const X0 = r * .80, X1 = r + 2.15, NX = 60, NS = 60, p2 = [], i2 = [];
  for (let i = 0; i <= NX; i++){ const t = i / NX, x = lerp(X0, X1, t), end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - .86) / .14), 2))), w = lerp(.62, .56, t) * (.0 + end) + .001, top = h * lerp(.25, 1, end);
    for (let j = 0; j <= NS; j++){ const a = j / NS * TAU, ca = Math.cos(a), sa = Math.sin(a), sq = v => Math.sign(v) * Math.pow(Math.abs(v), .45); let z = sq(ca) * w, y = sa > 0 ? lerp(top * .5, top, sq(sa)) : lerp(top * .5, .02, -sq(sa)); if (sa > 0){ const cut = notch * Math.sqrt(Math.max(0, 1 - (z / .5) ** 2)); y = Math.min(y, h - cut); } p2.push(x, y, z); } }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NS; j++){ const a = i * (NS + 1) + j, b = a + 1, c = a + NS + 1, d = c + 1; i2.push(a, b, c, b, d, c); }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); g2.setIndex(i2); g2.computeVertexNormals();
  grp.add(new THREE.Mesh(g2, mat)); grp.children.forEach(c => { c.castShadow = c.receiveShadow = true; });
  return grp;
}
