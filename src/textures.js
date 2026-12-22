/* Every texture in the app is drawn here at load time. Nothing is downloaded. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function rng(seed){ let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/* Tileable value-noise fbm on an n×n grid. fx, fy are the base lattice
   frequencies, so fx ≠ fy stretches the grain along one axis. */
function fbm(n, fx, fy, oct, seed, gain = .5){
  const out = new Float32Array(n * n), r = rng(seed);
  let amp = 1, norm = 0;
  for (let o = 0; o < oct; o++){
    const gx = Math.max(1, Math.round(fx)), gy = Math.max(1, Math.round(fy));
    const lat = new Float32Array(gx * gy);
    for (let i = 0; i < lat.length; i++) lat[i] = r() * 2 - 1;
    for (let y = 0; y < n; y++){
      const v = y / n * gy, y0 = Math.floor(v), ty = v - y0, sy = ty * ty * (3 - 2 * ty), ya = (y0 % gy) * gx, yb = ((y0 + 1) % gy) * gx;
      for (let x = 0; x < n; x++){
        const u = x / n * gx, x0 = Math.floor(u), tx = u - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % gx, xb = (x0 + 1) % gx;
        const a = lat[ya + xa], b = lat[ya + xb], c = lat[yb + xa], d = lat[yb + xb];
        out[y * n + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    norm += amp; amp *= gain; fx *= 2; fy *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

/* Raised veins: wavy parallel lines where a·x + b·y + warp crosses an integer. */
function veins(n, a, b, width, warp, seed){
  const w1 = fbm(n, 3, 3, 3, seed), w2 = fbm(n, 2, 2, 2, seed + 7), out = new Float32Array(n * n), inv = 1 / Math.hypot(a, b);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++){
    const i = y * n + x, ph = a * x / n + b * y / n + w1[i] * warp, fr = ph - Math.floor(ph);
    const d = Math.min(fr, 1 - fr) * inv, wd = width * (.7 + .5 * w2[i]);
    out[i] = Math.exp(-(d * d) / (wd * wd)) * (.55 + .45 * clamp(w2[i] * 2 + .5));
  }
  return out;
}

function canvasOf(n, m = n){ const c = document.createElement('canvas'); c.width = n; c.height = m; return c; }
function toTexture(c, srgb, repeat = true){
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}
function put(c, fn){
  const n = c.width, g = c.getContext('2d'), im = g.createImageData(n, c.height), d = im.data;
  for (let i = 0, p = 0; i < n * c.height; i++, p += 4){ const v = fn(i); d[p] = v[0]; d[p + 1] = v[1]; d[p + 2] = v[2]; d[p + 3] = 255; }
  g.putImageData(im, 0, 0);
}
function normalFrom(h, n, strength){
  const c = canvasOf(n), v = [0, 0, 0];
  put(c, i => {
    const x = i % n, y = (i / n) | 0;
    const dx = (h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]) * strength;
    const dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    v[0] = (-dx * l * .5 + .5) * 255; v[1] = (dy * l * .5 + .5) * 255; v[2] = (l * .5 + .5) * 255; return v;
  });
  return c;
}

/* A cured tobacco leaf: fine wrinkles along the grain, side veins on a slant,
   a faint finer net, mottled color and oil. u runs along the strip. */
function leafSet(n, o){
  const wr = fbm(n, 5, 22, 5, o.seed, .55), fine = fbm(n, 28, 60, 3, o.seed + 1), blot = fbm(n, 3, 3, 4, o.seed + 2), oil = fbm(n, 6, 5, 3, o.seed + 3);
  const v1 = veins(n, o.veinA, o.veinB, o.veinW, .22, o.seed + 4), v2 = veins(n, -o.veinA * 2 - 1, o.veinB * 3 + 1, o.veinW * .35, .3, o.seed + 9);
  const h = new Float32Array(n * n), r = rng(o.seed + 20);
  const tooth = o.tooth ? fbm(n, 90, 90, 1, o.seed + 30) : null;
  for (let i = 0; i < h.length; i++) h[i] = wr[i] * .55 + fine[i] * .16 + v1[i] * o.veinH + v2[i] * o.veinH * .3 + (tooth ? Math.max(0, tooth[i] - .25) * 1.1 : 0);
  const col = canvasOf(n), v = [0, 0, 0];
  put(col, i => {
    let l = .8 + blot[i] * .22 + wr[i] * .1 - v1[i] * .05 + v2[i] * .03 + (r() - .5) * .035;
    if (oil[i] > .25) l -= (oil[i] - .25) * .25;
    l = clamp(l, .3, 1);
    const warm = blot[i] * .05;
    v[0] = clamp(l + warm) * 255; v[1] = l * (o.tintG ?? .97) * 255; v[2] = clamp(l * (o.tintB ?? .93) - warm) * 255; return v;
  });
  const rough = canvasOf(n);
  put(rough, i => { const q = clamp(.78 + oil[i] * -.45 + v1[i] * .15 + fine[i] * .1, .3, 1) * 255; v[0] = v[1] = v[2] = q; return v; });
  return {map:toTexture(col, true), normalMap:toTexture(normalFrom(h, n, o.bump * n / 512)), roughnessMap:toTexture(rough)};
}

const sets = {};
export function leafTextures(kind){
  if (sets[kind]) return sets[kind];
  const o = {
    wrapper:{n:1024, seed:11, veinA:2, veinB:3, veinW:.005, veinH:.75, bump:3.1},
    tooth:{n:1024, seed:12, veinA:2, veinB:3, veinW:.005, veinH:.6, bump:3.2, tooth:true},
    binder:{n:512, seed:21, veinA:1, veinB:3, veinW:.012, veinH:.9, bump:3.4, tintB:.9},
    filler:{n:512, seed:31, veinA:1, veinB:4, veinW:.01, veinH:.8, bump:4, tintB:.88},
    green:{n:512, seed:41, veinA:1, veinB:2, veinW:.008, veinH:.5, bump:2}
  }[kind];
  return sets[kind] = leafSet(o.n, o);
}

/* The cut face of a cigar: wrapper ring, binder ring, folded filler. */
export function crossSection(wrapHex, bindHex, leafHexes){
  const n = 512, c = canvasOf(n), g = c.getContext('2d'), R = n / 2, r = rng(77);
  g.fillStyle = '#120a05'; g.fillRect(0, 0, n, n);
  g.save(); g.beginPath(); g.arc(R, R, R * .925, 0, TAU); g.clip();
  const N = leafHexes.length, band = R * 1.85 / N;
  leafHexes.forEach((hex, i) => {
    const yc = R * .075 + band * (i + .5), col = new THREE.Color(hex);
    for (let pass = 0; pass < 2; pass++){
      g.beginPath();
      const amp = band * .44, pl = 13 + (i % 3) * 2, ph = r() * 9;
      for (let x = 0; x <= n; x += 3){
        const y = yc + Math.sin(x / n * pl * TAU / 2 + ph) * amp * (.8 + .2 * Math.sin(x * .05 + i)) + (pass ? band * .07 : 0);
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.lineWidth = pass ? band * .1 : band * .2; g.lineJoin = 'round';
      g.strokeStyle = '#' + col.clone().multiplyScalar(pass ? 1.5 : .9).getHexString(); g.stroke();
    }
  });
  for (let i = 0; i < 2600; i++){ g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,220,170'},${r() * .12})`; g.fillRect(r() * n, r() * n, 2, 2); }
  g.restore();
  const ring = (rad, w, hex) => { g.beginPath(); g.arc(R, R, rad, 0, TAU); g.lineWidth = w; g.strokeStyle = hex; g.stroke(); };
  ring(R * .94, R * .05, bindHex); ring(R * .915, 1.5, 'rgba(0,0,0,.55)');
  ring(R * .982, R * .036, wrapHex); ring(R * .962, 1.5, 'rgba(0,0,0,.6)');
  return toTexture(c, true, false);
}

/* Cigar ash: light gray, stacked in rings like coins, with fine cracks. */
let ashTex;
export function ashTextures(){
  if (ashTex) return ashTex;
  const n = 512, big = fbm(n, 2, 6, 4, 51), fine = fbm(n, 40, 40, 3, 52), rings = fbm(n, 1, 34, 3, 53, .6), crack = veins(n, 5, 1, .004, .5, 54);
  const h = new Float32Array(n * n), col = canvasOf(n), v = [0, 0, 0];
  for (let i = 0; i < h.length; i++) h[i] = rings[i] * .9 + fine[i] * .3 - crack[i] * .8;
  put(col, i => { const l = clamp(.74 + big[i] * .22 + rings[i] * .3 + fine[i] * .12 - crack[i] * .5, .1, 1); v[0] = l * 255; v[1] = l * 252; v[2] = l * 247; return v; });
  return ashTex = {map:toTexture(col, true), normalMap:toTexture(normalFrom(h, n, 5))};
}

let puff;
export function smokeSprite(){
  if (puff) return puff;
  const n = 128, c = canvasOf(n), g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.35, 'rgba(255,255,255,.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  return puff = toTexture(c, false, false);
}

/* The band: printed paper with gold foil. Canvas x runs around the cigar. */
const bands = new Map();
export function bandTextures(name, country, base, cream){
  const key = name + '|' + country;
  if (bands.has(key)) return bands.get(key);
  const W = 1536, H = 384, col = canvasOf(W, H), mr = canvasOf(W, H);
  const draw = (g, foil, paper, ink, isMask) => {
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    if (!isMask){ const r = rng(5); for (let i = 0; i < 9000; i++){ g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .05})`; g.fillRect(r() * W, r() * H, 2, 2); } }
    g.fillStyle = foil; g.fillRect(0, 0, W, 26); g.fillRect(0, H - 26, W, 26);
    g.fillRect(0, 38, W, 5); g.fillRect(0, H - 43, W, 5);
    g.fillStyle = paper; for (let x = 8; x < W; x += 24){ g.beginPath(); g.arc(x, 13, 4.5, 0, TAU); g.arc(x, H - 13, 4.5, 0, TAU); g.fill(); }
    // laurel sprays running away from the shield
    g.strokeStyle = foil; g.fillStyle = foil; g.lineWidth = 4;
    for (const dir of [-1, 1]) for (let k = 0; k < 9; k++){
      const x = W / 2 + dir * (190 + k * 52), y = H / 2 + Math.sin(k * .7) * 8;
      for (const s of [-1, 1]){ g.save(); g.translate(x, y); g.rotate(dir * s * .7 + (dir < 0 ? Math.PI : 0)); g.beginPath(); g.ellipse(26, 0, 26, 9, 0, 0, TAU); g.fill(); g.restore(); }
      g.beginPath(); g.moveTo(x - dir * 26, y); g.lineTo(x + dir * 26, y); g.stroke();
    }
    // shield
    const cx = W / 2, cy = H / 2, rx = 150, ry = H * .49;
    g.fillStyle = foil; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.fill();
    g.fillStyle = isMask ? '#000' : cream; g.beginPath(); g.ellipse(cx, cy, rx - 13, ry - 13, 0, 0, TAU); g.fill();
    g.strokeStyle = foil; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, rx - 22, ry - 22, 0, 0, TAU); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = ink; g.font = 'italic 600 68px "Bodoni Moda", Didot, Georgia, serif'; g.fillText('Milla Alta', cx, cy - 34, rx * 1.55);
    g.fillStyle = foil; g.fillRect(cx - 62, cy + 8, 124, 3);
    g.fillStyle = ink; g.font = '600 25px "Archivo", system-ui, sans-serif'; g.fillText(name.toUpperCase(), cx, cy + 40, rx * 1.4);
    g.font = '500 19px "Archivo", system-ui, sans-serif'; g.fillText(country.toUpperCase(), cx, cy + 72, rx * 1.2);
    g.fillStyle = foil; g.font = '600 17px "Archivo", system-ui, sans-serif'; g.fillText('HECHO A MANO', cx, cy - 104, rx);
    g.fillStyle = isMask ? '#222' : 'rgba(0,0,0,.3)'; g.fillRect(3, 0, 5, H);
  };
  const gold = (g => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#f1d58c'); gr.addColorStop(.35, '#c59238'); gr.addColorStop(.55, '#f6dfa0'); gr.addColorStop(1, '#b98733'); return gr; })(col.getContext('2d'));
  draw(col.getContext('2d'), gold, base, base, false);
  draw(mr.getContext('2d'), '#fff', '#000', '#000', true);
  // pack: G = roughness, B = metalness, from the foil mask
  const g = mr.getContext('2d'), im = g.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4){ const m = d[i] / 255; d[i] = 0; d[i + 1] = (.72 - .42 * m) * 255; d[i + 2] = m * 255; }
  g.putImageData(im, 0, 0);
  const out = {map:toTexture(col, true, false), mr:toTexture(mr, false, false)};
  bands.set(key, out); return out;
}

/* A green tobacco leaf for the plant: midrib, side veins, paler edge. */
let plantTex;
export function plantLeaf(){
  if (plantTex) return plantTex;
  const W = 256, H = 768, c = canvasOf(W, H), g = c.getContext('2d'), r = rng(9);
  const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#6f8a3a'); gr.addColorStop(.5, '#4f7430'); gr.addColorStop(1, '#6f8a3a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 5000; i++){ g.fillStyle = `rgba(${r() < .5 ? '20,40,10' : '190,210,120'},${r() * .1})`; g.fillRect(r() * W, r() * H, 3, 3); }
  g.strokeStyle = 'rgba(206,222,150,.75)'; g.lineCap = 'round';
  for (let y = 30; y < H - 10; y += 46) for (const s of [-1, 1]){
    g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, y + 26); g.quadraticCurveTo(W / 2 + s * W * .28, y + 8, W / 2 + s * W * .5, y - 26); g.stroke();
    g.lineWidth = 1; for (let k = 1; k < 4; k++){ const t = k / 4, x = W / 2 + s * W * .5 * t, yy = y + 26 - 40 * t; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + s * 12, yy + 22); g.stroke(); }
  }
  g.lineWidth = 9; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  return plantTex = toTexture(c, true, false);
}

/* Soft studio light: three boxes of light in a dark room, baked to an env map. */
export function studioEnvironment(renderer){
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  s.add(new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40), new THREE.MeshBasicMaterial({color:0x0c0e0d, side:THREE.BackSide})));
  const panel = (color, k, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(k)})); m.position.set(x, y, z); m.scale.set(sx, sy, sz); s.add(m); };
  panel('#fff3e2', 9, 0, 14, 2, 18, .5, 10);
  panel('#ffe1bd', 5, -15, 3, 6, .5, 9, 12);
  panel('#cfe3ff', 2.2, 15, 2, -4, .5, 8, 10);
  panel('#ffd9a8', 3, 4, 3, -16, 12, 5, .5);
  panel('#3a3024', 1, 0, -12, 0, 30, .5, 30);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, .035).texture;
  pm.dispose(); return env;
}
