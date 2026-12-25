/* A field of tobacco at first light: one plant to study, rows into the mist. */
import * as THREE from 'three';
import { greenLeaf, soilTextures } from './textures.js';

const lerp = (a, b, t) => a + (b - a) * t;
export const ZONES = ['volado', 'seco', 'viso', 'ligero'];
const COUNTS = [5, 6, 5, 4], H = 6.2;

/* One plant as a single geometry. aInfo = zone (0 to 3, 4 for stalk and flower), flex. */
function plantGeometry(NL, NW, seed, flowers){
  const pos = [], uv = [], info = [], col = [], idx = []; let base = 0;
  const v = new THREE.Vector3(), rnd = i => { const s = Math.sin(i * 91.7 + seed * 37.1) * 43758.5; return s - Math.floor(s); };
  const push = (x, y, z, u, w, zone, flex, c) => { pos.push(x, y, z); uv.push(u, w); info.push(zone, flex); col.push(...c); };
  const grid = (a, b) => { for (let i = 0; i < a; i++) for (let j = 0; j < b; j++){ const q = base + i * (b + 1) + j; idx.push(q, q + b + 1, q + 1, q + 1, q + b + 1, q + b + 2); } base += (a + 1) * (b + 1); };
  const total = COUNTS.reduce((a, b) => a + b); let k = 0;
  COUNTS.forEach((n, zone) => { for (let c = 0; c < n; c++, k++){
    const f = k / (total - 1), y0 = lerp(.5, H - .35, Math.pow(f, .92)), len = lerp(3.5, 1.5, Math.pow(f, 1.15)) * (.88 + .24 * rnd(k)) * (f < .08 ? .85 : 1), wid = len * lerp(.70, .52, f);
    const yaw = k * 2.39996 + rnd(k + 5) * .5, rise = lerp(.62, 1.12, f) + rnd(k + 9) * .16, droop = lerp(1.75, .85, f) * (.85 + .3 * rnd(k + 13)), cy = Math.cos(yaw), sy = Math.sin(yaw), tw = (rnd(k + 3) - .5) * .7;
    const tint = [lerp(1.15, .92, f), lerp(1.05, 1, f), lerp(1.0, .9, f)];
    let px = 0, py = 0; const dl = len / NL;
    for (let i = 0; i <= NL; i++){
      const t = i / NL, ang = rise - droop * Math.pow(t, 1.25), half = wid * .5 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(.985, .03 + .965 * t), .72)), .8) * (1 - .12 * t) + .012;
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      for (let j = 0; j <= NW; j++){
        const s = j / NW * 2 - 1, a = Math.abs(s), ruffle = a * a * .06 * wid * Math.sin(t * 15 + s * 1.5 + k * 2.1) + a * .012 * wid * Math.sin(t * 33 + k), up = half * (.42 * a - .22 * s * s * (1 + t)) + ruffle + s * half * tw * t;
        const lx = px + nx * up + .07, lz = s * half * .96;
        push(lx * cy - lz * sy, y0 + py + ny * up, lx * sy + lz * cy, j / NW, t, zone, t * .6 + f * .4, tint);
      }
      px += Math.cos(ang) * dl; py += Math.sin(ang) * dl;
    }
    grid(NL, NW);
  } });
  const top = H + (flowers ? .75 : .1), sr = NL > 10 ? 10 : 5, ss = NL > 10 ? 24 : 5; // stalk
  for (let i = 0; i <= ss; i++) for (let j = 0; j <= sr; j++){ const t = i / ss, a = j / sr * Math.PI * 2, r = lerp(.105, .045, t) * (1 + .1 * Math.sin(t * 60)); push(Math.cos(a) * r + .05 * Math.sin(t * 4), t * top, Math.sin(a) * r + .04 * Math.cos(t * 5), .06, .5, 4, t * .4, [1.35, 1.2, 1.1]); }
  grid(ss, sr);
  if (flowers) for (let i = 0; i < 22; i++){ // trumpets: a pale tube opening to five pink lobes
    const a = i * 2.4, sp = Math.sqrt(i / 22), dir = new THREE.Vector3(Math.cos(a) * sp * 1.25, 1.05 - sp * .55, Math.sin(a) * sp * 1.25).normalize(), o = new THREE.Vector3(Math.cos(a) * sp * .18, top - .12 - sp * .35, Math.sin(a) * sp * .18), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), Ls = .52 + rnd(i) * .16, open = i % 5 ? 1 : .25;
    const rings = [[0, .016], [.55, .024], [.8, .042], [.95, .06], [1.02, .14 * open + .03], [1.0, .21 * open + .02]], seg = 15;
    rings.forEach(([h, r], ri) => { for (let j = 0; j <= seg; j++){ const b = j / seg * Math.PI * 2, rr = ri > 3 ? r * (.72 + .28 * Math.abs(Math.cos(b * 2.5))) : r; v.set(Math.cos(b) * rr, h * Ls, Math.sin(b) * rr).applyQuaternion(q).add(o); const pk = ri > 2 ? 1 : 0; push(v.x, v.y, v.z, .3, .02, 5, 1, pk ? [1, .42 + (5 - ri) * .14, .55 + (5 - ri) * .1] : [.8, .86, .55]); } });
    grid(rings.length - 1, seg);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class Field {
  constructor(){
    this.group = new THREE.Group();
    this.u = {uTime:{value:0}, uZone:{value:new THREE.Vector4(1, 1, 1, 1)}, uSunV:{value:new THREE.Vector3(0, 1, 0)}, uSunC:{value:new THREE.Color()}};
    const mat = hero => { const m = new THREE.MeshStandardMaterial({...greenLeaf(), vertexColors:true, side:THREE.DoubleSide, normalScale:new THREE.Vector2(1, 1)});
      m.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.u);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; varying float vZ; uniform float uTime;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>\nvZ = aInfo.x; { float ph = 0.; vec2 o = vec2(0.);\n#ifdef USE_INSTANCING\no = instanceMatrix[3].xz;\n#endif\nph = o.x * .35 + o.y * .2; float w = sin(uTime * .9 + ph) * .6 + sin(uTime * 2.1 + ph * 2. + position.y) * .25; transformed.x += w * .035 * position.y * .5; transformed.y += sin(uTime * 1.7 + ph + position.x * 2.) * .03 * aInfo.y; }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZ; uniform vec4 uZone; uniform vec3 uSunV, uSunC;')
          .replace('#include <map_fragment>', `if (vZ < 3.5){ vec4 t = texture2D(map, vMapUv); diffuseColor *= t; } else if (vZ < 4.5) diffuseColor.rgb *= vec3(.17, .235, .06); else diffuseColor.rgb *= .85;`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float zw = 1.; ${hero ? 'if (vZ < 3.5){ int zi = int(vZ + .5); zw = zi == 0 ? uZone.x : zi == 1 ? uZone.y : zi == 2 ? uZone.z : uZone.w; }' : ''}
            { float back = max(dot(-normal, uSunV), 0.), fwd = pow(max(dot(normalize(-vViewPosition), -uSunV) * -1., 0.), 3.); // light coming through the blade
              totalEmissiveRadiance += diffuseColor.rgb * vec3(1.2, 1.3, .5) * uSunC * (back * .38 + fwd * .14); }
            diffuseColor.rgb *= mix(.16, 1., zw); totalEmissiveRadiance *= mix(.10, 1., zw); roughnessFactor = mix(1., roughnessFactor, zw);`);
      };
      m.customProgramCacheKey = () => 'field' + hero; return m; };
    this.hero = new THREE.Mesh(plantGeometry(40, 16, 1, true), mat(true)); this.hero.castShadow = this.hero.receiveShadow = true; this.hero.scale.setScalar(1); this.group.add(this.hero);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), rows = [];
    for (let r = -9; r <= 9; r++) for (let c = -4; c <= 15; c++){ const x = r * 5.6 + Math.sin(c * 7 + r) * .3, z = 3 - c * 4.4 + Math.sin(r * 5 + c * 3) * .5; if (Math.abs(r) < 1 && c < 3 && c > -5 ) continue; if (z > 2 && Math.abs(r) < 3) continue; rows.push([x, z, r * 31 + c]); }
    [2, 3].forEach((seed, i) => {
      const list = rows.filter((_, k) => k % 2 === i), im = new THREE.InstancedMesh(plantGeometry(9, 4, seed, i === 0), mat(false), list.length);
      list.forEach(([x, z, s], k) => { const h = Math.sin(s * 12.9) * .5 + .5; E.set(0, s * 1.7, 0); Q.setFromEuler(E); M.compose(new THREE.Vector3(x, .1, z), Q, new THREE.Vector3(1, .82 + h * .3, 1)); im.setMatrixAt(k, M); });
      im.frustumCulled = false; this.group.add(im);
    });
    const so = soilTextures(), gm = new THREE.PlaneGeometry(160, 160, 220, 1); gm.rotateX(-Math.PI / 2);
    const p = gm.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, .28 * Math.cos(p.getX(i) / 5.6 * Math.PI * 2) - .2); gm.computeVertexNormals();
    const uvs = gm.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 20, uvs.getY(i) * 20);
    const ground = new THREE.Mesh(gm, new THREE.MeshStandardMaterial({...so})); ground.receiveShadow = true; this.group.add(ground);
  }
  zoneY(i){ const n = COUNTS.reduce((a, b) => a + b); let s = 0; for (let k = 0; k < i; k++) s += COUNTS[k]; return lerp(.5, H - .35, Math.pow((s + COUNTS[i] / 2 - .5) / (n - 1), .92)); }
}
