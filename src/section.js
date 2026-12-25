/* The inside of a cigar, drawn leaf by leaf. Each filler leaf is one long
   ribbon folded back and forth like an accordion, with air in the folds.
   Across: the round face of a cut. Along: the same bunch split end to end. */
import * as THREE from 'three';
import { bakeSurface } from './gpu.js';

const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const RIM = {bunch:.925, binder:.962}; // the binder, then the wrapper, as thin rings round the bunch
const MASK = {volado:'#f00', seco:'#0f0', viso:'#00f', ligero:'#fff'};
const shade = (hex, k) => { const c = new THREE.Color(hex); const g = c.r * .3 + c.g * .59 + c.b * .11; c.lerp(new THREE.Color(g * 1.05, g, g * .84), .30); c.offsetHSL(0, 0, (k - .5) * .085); return c.multiplyScalar(.86 + k * .5).getStyle(); };
const calm = hex => { const c = new THREE.Color(hex), g = c.r * .3 + c.g * .59 + c.b * .11; return c.lerp(new THREE.Color(g * 1.05, g, g * .84), .35); };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* Three pictures of the same ribbons: colour, height, and which leaf is which. */
function sheets(w, h, back){
  const c = [0, 1, 2].map(() => canvas(w, h)), g = c.map(x => x.getContext('2d')); g.forEach((x, i) => { x.fillStyle = i ? '#000' : back; x.fillRect(0, 0, w, h); x.lineCap = x.lineJoin = 'round'; });
  const line = (k, pts, style, width) => { const x = g[k]; x.strokeStyle = style; x.lineWidth = width; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); };
  return {c, g, ribbon(pts, W, pr, rnd){
    line(0, pts, '#090503', W * 1.42); line(1, pts, '#000', W * 1.42); line(2, pts, '#000', W * 1.3);
    // lamina, a stretch at a time so no two are quite the same brown
    for (let i = 0; i < pts.length - 1; i += 9){ const s = pts.slice(i, i + 10); line(0, s, shade(pr.hex, rnd()), W); }
    line(0, pts, 'rgba(255,226,180,.13)', W * .42); line(0, pts, 'rgba(20,9,3,.34)', W * .10);
    line(1, pts, '#8a8a8a', W); line(1, pts, '#e2e2e2', W * .55); line(2, pts, MASK[pr.id], W * 1.02);
  }};
}
function finish(s, W, H, extra, color){
  const tex = s.c.map((c, i) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
  const uniforms = {tA:{value:tex[0]}, tH:{value:tex[1]}, ...extra};
  const out = bakeSurface(W, H, `uniform sampler2D tA, tH; ${color.head}
    float height(vec2 uv){ return ${color.height}; }
    vec3 color(vec2 uv){ vec3 c = texture2D(tA, uv).rgb; c *= .84 + .5 * fbm(uv, vec2(${color.grain}), 3) + .22 * vn(uv * vec2(${color.fine}), vec2(${color.fine})); ${color.body} return c; }
    float rough(vec2 uv){ return .95; }`, {uniforms, bump:2.0, repeat:false});
  tex[0].dispose(); tex[1].dispose();
  return {maps:out, mask:tex[2], dispose(){ Object.values(out).forEach(t => t.userData?.rt?.dispose()); tex[2].dispose(); }};
}

// softens the turn at the end of each fold
const round = p => { for (let n = 0; n < 2; n++){ const o = [p[0]]; for (let i = 0; i < p.length - 1; i++){ const a = p[i], b = p[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(p[p.length - 1]); p = o; } return p; };

export function acrossSection(bindHex, wrapHex, leaves){
  const S = 1024, rnd = random(11 + leaves.length), N = leaves.length, s = sheets(S, S, '#0b0604'), px = v => [(v[0] * .5 + .5) * S, (.5 - v[1] * .5) * S], spots = {};
  const warp = (x, y) => [x + .085 * Math.sin(y * 3.1 + 1.2) + .05 * Math.sin(y * 6.7 + x * 3.1) + .016 * Math.sin(y * 17 + x * 9), y + .10 * Math.sin(x * 2.7 + .5) + .055 * Math.sin(x * 6.1 + y * 4.3 + 2) + .018 * Math.sin(x * 15 - y * 8)];
  // the bunch settles into pockets; each is one stretch of a leaf, folded its own way. The strongest leaves sit nearest the middle.
  const W = .036, core = [...Array(N).keys()].sort((a, b) => Math.abs(a - (N - 1) / 2) - Math.abs(b - (N - 1) / 2)), M = N * 3, sites = [];
  for (let k = 0; k < M; k++){ const r = Math.sqrt((k + .35) / M) * 1.04, a = k * 2.39996 + rnd() * .5; sites.push({x:Math.cos(a) * r, y:Math.sin(a) * r, leaf:core[Math.floor(k / 3)], turn:rnd() * Math.PI}); }
  const owner = (x, y) => { let best = 9, at = -1; for (let k = 0; k < M; k++){ const d = (x - sites[k].x) ** 2 + (y - sites[k].y) ** 2; if (d < best){ best = d; at = k; } } return at; };
  sites.forEach((c, k) => {
    const pr = leaves[c.leaf], ca = Math.cos(c.turn), sa = Math.sin(c.turn), pts = [], arc = (rnd() - .5) * 1.6; let up = 1, q = -.62;
    const at = (q, p) => { const pp = p, qq = q + arc * p * p; return [c.x + qq * ca - pp * sa, c.y + qq * sa + pp * ca]; };
    while (q < .62){
      let lo = 9, hi = -9; for (let p = -.62; p <= .62; p += .025){ const v = at(q, p); if (Math.hypot(...v) < 1.12 && owner(...v) === k){ lo = Math.min(lo, p); hi = Math.max(hi, p); } }
      if (hi > lo){ const m = W * .35, w = (rnd() - .5) * .035, f = 3 + rnd() * 4; for (let j = 0; j <= 10; j++){ const t = j / 10, p = up > 0 ? lo + m + (hi - lo - 2 * m) * t : hi - m - (hi - lo - 2 * m) * t; pts.push(warp(...at(q + w * Math.sin(t * Math.PI) + .008 * Math.sin(p * 40 + f), p))); } up = -up; }
      q += W * (1.30 + .75 * rnd() * rnd());
    }
    if (pts.length < 4) return; s.ribbon(round(pts).map(px), W * .5 * S * (.86 + rnd() * .3), pr, rnd);
    const mid = pts[pts.length >> 1], d = Math.hypot(...mid); if (!spots[pr.id] || d < spots[pr.id].d) spots[pr.id] = {y:mid[1] * RIM.bunch, z:mid[0] * RIM.bunch, d};
  });
  const out = finish(s, S, S, {uB:{value:calm(bindHex)}, uW:{value:calm(wrapHex)}}, {grain:'60.', fine:'240.',
    head:`uniform vec3 uB, uW; float rad(vec2 uv){ return length(uv * 2. - 1.) + .005 * fbm(uv, vec2(9.), 3); } float band(float r, float a, float b){ return smoothstep(a, a + .004, r) * (1. - smoothstep(b - .004, b, r)); }`,
    height:`(rad(uv) < ${RIM.bunch} ? texture2D(tH, uv).r : 1.05 * band(rad(uv), ${RIM.bunch + .004}, ${RIM.binder - .003}) + 1.15 * band(rad(uv), ${RIM.binder}, 1.1)) * 2.6 + fbm(uv, vec2(90.), 2) * .5`,
    body:`float r = rad(uv), g = .80 + .4 * vn(uv * 130., vec2(130.)); c *= mix(.5, 1., smoothstep(${RIM.bunch}, ${RIM.bunch - .10}, r));
      c = mix(c, vec3(.004, .002, .001), step(${RIM.bunch}, r)); c = mix(c, uB * g * 1.15, band(r, ${RIM.bunch + .004}, ${RIM.binder - .003})); c = mix(c, uW * g * .95, band(r, ${RIM.binder}, 1.2));`});
  // the rings are no filler leaf, so they stay lit when one is picked out
  const g = s.g[2]; g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 * RIM.bunch, 0, 7); g.fill(); out.mask.needsUpdate = true;
  out.spots = spots; return out;
}

export function alongSection(bindHex, wrapHex, leaves, L, R){
  const W = 2048, H = 512, rnd = random(29 + leaves.length), N = leaves.length, s = sheets(W, H, '#0b0604'), tall = 2.0 / N, spots = {}, inch = W / L, dy = H / 2, T = .044;
  leaves.forEach((pr, i) => {
    const yc = 1 - tall * (i + .5), rows = Math.max(3, Math.round(tall / (T * 1.25))), ph = rnd() * 9;
    const path = (y0, a, b, f, k) => { const pts = []; for (let j = 0; j <= 110; j++){ const u = a + (b - a) * j / 110, x = u * L; pts.push([u * W, (.5 - .5 * RIM.bunch * (y0 + .055 * Math.sin(x * 1.3 + ph) + .040 * Math.sin(x * 2.9 + ph * 2 + k * .5) + .022 * Math.sin(x * 6.3 + f) + .010 * Math.sin(x * 14 + f * 2) + .005 * Math.sin(x * 31 + f))) * H]); } return pts; };
    // where a fold happens to lie flat you see the leaf's face, not its edge
    for (let k = 0; k < 3; k++){ const a = rnd() * .8 - .05, b = a + .16 + rnd() * .3; s.ribbon(path(yc + (rnd() - .5) * tall * .6, a, Math.min(b, 1.02), rnd() * 9, k), T * dy * (2.4 + rnd() * 1.8), pr, rnd); }
    for (let k = 0; k < rows; k++){ const a = rnd() < .4 ? rnd() * .5 : -.02, b = rnd() < .4 ? a + .3 + rnd() * .5 : 1.02; s.ribbon(path(yc + tall * ((k + rnd() * .7) / rows - .4) * 1.1, a, Math.min(b, 1.02), rnd() * 9, k), T * dy * (.45 + rnd() * rnd() * 1.1), pr, rnd); }
    if (!spots[pr.id]) spots[pr.id] = yc * RIM.bunch;
  });
  const out = finish(s, W, H, {uB:{value:calm(bindHex)}, uW:{value:calm(wrapHex)}}, {grain:`${Math.round(inch / 9)}., 30.`, fine:`${Math.round(inch * 1.4)}., 200.`,
    head:`uniform vec3 uB, uW; float rad(vec2 uv){ return abs(uv.y * 2. - 1.) + .006 * fbm(uv, vec2(24., 2.), 3); } float band(float r, float a, float b){ return smoothstep(a, a + .008, r) * (1. - smoothstep(b - .008, b, r)); }`,
    height:`(rad(uv) < ${RIM.bunch} ? texture2D(tH, uv).r : band(rad(uv), ${RIM.bunch + .004}, ${RIM.binder - .002}) + 1.15 * band(rad(uv), ${RIM.binder}, 1.2)) * 2.6 + fbm(uv, vec2(180., 50.), 2) * .5`,
    body:`float r = rad(uv), g = .80 + .4 * vn(uv * vec2(420., 60.), vec2(420., 60.)); c = mix(c, vec3(.004, .002, .001), step(${RIM.bunch}, r)); c = mix(c, uB * g * 1.15, band(r, ${RIM.bunch + .004}, ${RIM.binder - .002})); c = mix(c, uW * g * .95, band(r, ${RIM.binder}, 1.2));`});
  out.spots = spots; return out;
}
