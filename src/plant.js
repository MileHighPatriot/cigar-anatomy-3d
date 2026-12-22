/* A tobacco plant, with its leaves grouped by priming (position on the stalk). */
import * as THREE from 'three';
import { plantLeaf } from './textures.js';
import { PRIMINGS } from './data.js';

const lerp = (a, b, t) => a + (b - a) * t;

function leafGeometry(len, wid, droop, seed){
  const NL = 22, NW = 10, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NL; i++){
    const t = i / NL, half = wid * Math.pow(Math.sin(Math.PI * Math.pow(t, .7)), .7) * .5 + .002;
    // the midrib arcs up, then droops under the leaf's own weight
    const along = len * t, y = Math.sin(t * 1.5) * len * .3 - droop * len * t * t * .75, x = along * Math.cos(.15 + droop * t * .5);
    for (let j = 0; j <= NW; j++){
      const s = j / NW * 2 - 1, wave = Math.sin(t * 15 + seed + s * 2) * .035 * wid * Math.abs(s);
      pos.push(x, y + Math.abs(s) * half * .32 + wave - s * s * half * .12, s * half);
      uv.push(j / NW, t);
    }
  }
  for (let i = 0; i < NL; i++) for (let j = 0; j < NW; j++){ const a = i * (NW + 1) + j, b = a + 1, c = a + NW + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

export function buildPlant(){
  const group = new THREE.Group(), tex = plantLeaf(), leaves = [], H = 6.4;
  const stalkMat = new THREE.MeshStandardMaterial({color:0x6c8a3e, roughness:.7});
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.05, 2, .03), new THREE.Vector3(-.04, 4.4, -.02), new THREE.Vector3(0, H, 0), new THREE.Vector3(.02, H + 1.1, 0)]);
  const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .085, 10), stalkMat); stalk.castShadow = true; group.add(stalk);
  // 18 leaves in a spiral; the biggest sit low and in the middle
  const zones = [['volado', 5], ['seco', 7], ['viso', 6], ['ligero', 4]];
  let k = 0; const total = 22;
  zones.forEach(([id, count]) => {
    const pr = PRIMINGS.find(p => p.id === id);
    for (let c = 0; c < count; c++, k++){
      const f = k / (total - 1), y = lerp(.55, H - .3, Math.pow(f, .9)), size = lerp(3.9, 1.3, Math.pow(f, 1.2)) * (1 - .2 * Math.pow(1 - f, 6));
      const mat = new THREE.MeshStandardMaterial({map:tex, color:new THREE.Color().setHSL(.24 - f * .015, .5, lerp(.72, .9, f)), roughness:.62, side:THREE.DoubleSide, emissive:0x000000});
      const m = new THREE.Mesh(leafGeometry(size, size * .6, lerp(.9, .12, f), k * 1.9), mat);
      const p = curve.getPointAt(y / (H + 1.1)); m.position.copy(p);
      m.rotation.y = k * 2.39996; m.castShadow = m.receiveShadow = true;
      m.userData.priming = id; group.add(m); leaves.push({mesh:m, id, f, y});
    }
  });
  // flowers: a loose head of pale pink trumpets
  const petal = new THREE.MeshStandardMaterial({color:0xf2b6c4, roughness:.6, side:THREE.DoubleSide}), tube = new THREE.MeshStandardMaterial({color:0xdfe8b8, roughness:.6});
  for (let i = 0; i < 16; i++){
    const a = i * 2.4, r = .1 + .5 * Math.sqrt(i / 16), fl = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.03, .018, .42, 6), tube); stem.position.y = .21;
    const bell = new THREE.Mesh(new THREE.ConeGeometry(.13, .1, 5, 1, true), petal); bell.position.y = .43; bell.rotation.x = Math.PI;
    const face = new THREE.Mesh(new THREE.CircleGeometry(.13, 5), petal); face.position.y = .48; face.rotation.x = -Math.PI / 2;
    fl.add(stem, bell, face); fl.position.set(Math.cos(a) * r * .22, H + .95 + (1 - r) * .25, Math.sin(a) * r * .22);
    fl.rotation.set(Math.sin(a) * r * 1.25, 0, -Math.cos(a) * r * 1.25); group.add(fl);
  }
  const soil = new THREE.Mesh(new THREE.SphereGeometry(2.3, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({color:0x241710, roughness:1}));
  soil.scale.y = .12; soil.position.y = -.02; soil.receiveShadow = true; group.add(soil);

  function highlight(id){
    leaves.forEach(l => {
      const on = !id || l.id === id;
      l.mesh.material.emissive.setHex(id && on ? 0x2a3a08 : 0); l.mesh.material.opacity = 1;
      l.mesh.material.color.setHSL(.24 - l.f * .015, on ? .5 : .12, lerp(.72, .9, l.f) * (on ? 1 : .42));
    });
  }
  function zonePoint(id, out){ const ls = leaves.filter(l => l.id === id), y = ls.reduce((s, l) => s + l.y, 0) / ls.length; return out.set(0, y, 0).applyMatrix4(group.matrixWorld); }
  return {group, leaves, highlight, zonePoint, height:H + 1.6};
}
