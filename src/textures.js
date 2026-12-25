/* Every surface in the scene is drawn on the GPU at load. Nothing is downloaded. */
import * as THREE from 'three';
import { fitText } from './share.js';
import { NOISE, bake, bakeSurface } from './gpu.js';

/* Cured leaf. u runs along the strip. Side veins cross it on a slant, a net of
   finer veins fills the gaps, and oil and sun leave slow mottling. */
const leafBody = o => `
float vein(vec2 uv, vec2 k, float w, float warp){ float ph = dot(uv, k) + warp * fbm(uv, vec2(3.), 3), f = abs(fract(ph) - .5), fade = .55 + .45 * vn(uv * 5., vec2(5.)); w *= fade; return exp(-pow((.5 - f) / (w * length(k)), 2.)) * fade; }
float height(vec2 uv){
  vec2 w = uv + .012 * vec2(fbm(uv, vec2(6.), 3), fbm(uv + .37, vec2(6.), 3));
  float h = vein(uv, vec2(${o.a}, ${o.b}), ${o.vw}, .5) * ${o.vh};
  h += (1. - smoothstep(0., .09, cells(w, vec2(${o.net})))) * ${o.nh};
  h += (1. - smoothstep(0., .12, cells(w + .2, vec2(${o.net} * 3.)))) * ${o.nh} * .35;
  h += fbm(w, vec2(7., 34.), 4) * ${o.wr};
  h += vn(uv * 420., vec2(420.)) * .05;
  ${o.tooth ? 'float t = cells(uv, vec2(150.)); h += smoothstep(.12, .5, t) * .42;' : ''}
  return h; }
vec3 color(vec2 uv){
  float m = fbm(uv, vec2(2., 3.), 5), s = fbm(uv + .1, vec2(4., 26.), 4), v = vein(uv, vec2(${o.a}, ${o.b}), ${o.vw} * 1.5, .5);
  vec2 w = uv + .012 * vec2(fbm(uv, vec2(6.), 3), fbm(uv + .37, vec2(6.), 3));
  float n = 1. - smoothstep(0., .12, cells(w, vec2(${o.net})));
  float l = .86 + m * ${o.mot} + s * ${o.str} - v * .13 - n * .025 + vn(uv * 300., vec2(300.)) * .025;
  float dk = smoothstep(.22, .55, fbm(uv + .6, vec2(5.), 5)); l *= 1. - dk * .30;
  return vec3(l * (1. + m * .06), l, l * (1. - m * .1)); }
float rough(vec2 uv){ float oil = fbm(uv + .3, vec2(4., 6.), 4); return ${o.r} - oil * .28 + vn(uv * 200., vec2(200.)) * .06; }`;

const KINDS = {
  wrapper:{n:2048, a:'2.', b:'4.', vw:'.0022', vh:'1.5', net:'26.', nh:'.045', wr:'.80', mot:'.42', str:'.20', r:'.66', bump:1.7},
  tooth:{n:2048, a:'2.', b:'4.', vw:'.0024', vh:'1.3', net:'26.', nh:'.07', wr:'.55', mot:'.24', str:'.1', r:'.8', tooth:true, bump:1.7},
  binder:{n:1024, a:'1.', b:'4.', vw:'.004', vh:'2.', net:'20.', nh:'.16', wr:'1.2', mot:'.4', str:'.2', r:'.86', bump:2.2},
  filler:{n:1024, a:'1.', b:'5.', vw:'.0045', vh:'2.4', net:'18.', nh:'.2', wr:'1.8', mot:'.5', str:'.26', r:'.9', bump:2.8}
};
const sets = {};
export function leafTextures(kind){ return sets[kind] ||= bakeSurface(KINDS[kind].n, KINDS[kind].n, leafBody(KINDS[kind]), {bump:KINDS[kind].bump}); }

/* A cut through the bunch: folded sheets of leaf packed with dark air gaps. */
export function crossSection(bindHex, leafHexes){
  const cols = Array.from({length:8}, (_, i) => new THREE.Color(leafHexes[i % leafHexes.length])), N = leafHexes.length;
  const uniforms = {uC:{value:cols}, uB:{value:new THREE.Color(bindHex)}, uN:{value:N}};
  const body = `uniform vec3 uC[8]; uniform vec3 uB; uniform float uN;
  vec4 sheet(vec2 uv){ // x: height, y: leaf index, z: lamina, w: radius
    vec2 q = uv * 2. - 1.; float r = length(q);
    vec2 d = q + .30 * vec2(fbm(uv, vec2(3.), 3), fbm(uv + .41, vec2(3.), 3)) + .12 * vec2(fbm(uv + .13, vec2(9.), 2), fbm(uv + .77, vec2(9.), 2));
    d *= mix(1., .9, r);
    float fold = sin(d.x * 6. + 7. * fbm(uv + .2, vec2(2.), 3)) * 1.5 + sin(d.x * 15. + d.y * 9.) * .5 + 1.6 * fbm(uv + .9, vec2(4.), 3);
    float ph = (d.y * .5 + .5) * uN * 3.4 + fold, id = floor(ph), f = fract(ph);
    float open = .16 + .34 * fbm(uv + .5, vec2(5.), 2);
    float s = smoothstep(0., .22, f) * (1. - smoothstep(1. - open - .24, 1. - open, f));
    float lam = .5 + .5 * sin(f * 26. + fbm(uv, vec2(24.), 2) * 5.);
    return vec4(s, id, lam, r); }
  float height(vec2 uv){ vec4 s = sheet(uv); float ring = smoothstep(.925, .935, s.w); return max(s.x * (.8 + .2 * s.z), ring) * 3. + fbm(uv, vec2(90.), 2) * .5; }
  vec3 color(vec2 uv){ vec4 s = sheet(uv); float g = fbm(uv, vec2(60.), 3);
    float k = clamp(floor(s.y / 3.4 + h21(vec2(s.y, 8.)) * 1.6 - .8), 0., uN - 1.); vec3 c = uC[int(k)];
    c = mix(vec3(dot(c, vec3(.33))), c, .82) * (.86 + .28 * s.z) * (1. + g * 1.1) * (.7 + .6 * h21(vec2(s.y, 3.))) * 1.55;
    c = mix(c * .16, c, s.x);
    c = mix(c, uB * (.8 + g * .6), smoothstep(.925, .935, s.w));
    c *= 1. - .85 * exp(-pow((s.w - .925) / .008, 2.));
    return c; }
  float rough(vec2 uv){ return .95; }`;
  return bakeSurface(1024, 1024, body, {uniforms, bump:2.4, repeat:false});
}

/* The rolling bench: planks under old green-blue paint, worn through at the edges. */
let wood;
export function benchTextures(){
  return wood ||= bakeSurface(2048, 2048, `
  const float P = 5.;
  float seam(vec2 uv){ float f = abs(fract(uv.y * P + .5) - .5) / P; return f; }
  float grain(vec2 uv){ float row = floor(uv.y * P); vec2 g = uv + vec2(h21(vec2(row, 1.)), 0.);
    float ring = fbm(g, vec2(3., 40.), 5); return ring + .5 * vn(g * vec2(24., 900.), vec2(24., 900.)) * .5; }
  float bare(vec2 uv){ float edge = exp(-seam(uv) * 60.) * .42, w = fbm(uv, vec2(5., 8.), 6) + .45 * fbm(uv + .4, vec2(18., 60.), 4) + .1 * grain(uv);
    return smoothstep(.30, .345, w + edge); }
  float cuts(vec2 uv){ float s = 0.; for (int i = 0; i < 16; i++){ float fi = float(i); vec2 c = h22(vec2(fi, 9.)), q = uv - c; float a = 1.2 + (h21(vec2(fi, 4.)) - .5) * .9; vec2 dir = vec2(cos(a), sin(a)); float along = dot(q, dir), off = abs(dot(q, vec2(-dir.y, dir.x)) + along * along * .3); s = max(s, (1. - smoothstep(0., .0007, off)) * smoothstep(.09, .02, abs(along))); } return s; }
  float height(vec2 uv){ float s = seam(uv); return grain(uv) * .5 * (.5 + bare(uv)) - bare(uv) * .9 - exp(-pow(s / .0016, 2.)) * 9. - cuts(uv) * 1.4 + fbm(uv, vec2(60.), 3) * .22; }
  vec3 color(vec2 uv){ float row = floor(uv.y * P), t = h21(vec2(row, 5.)), g = grain(uv), b = bare(uv);
    vec3 paint = mix(vec3(.205, .345, .325), vec3(.27, .405, .37), t) * (1. + .22 * fbm(uv, vec2(4.), 5) + .10 * g);
    paint = mix(paint, vec3(.42, .5, .44), .35 * smoothstep(.1, .5, fbm(uv + .7, vec2(9.), 5)));
    vec3 w = mix(vec3(.30, .19, .11), vec3(.46, .32, .20), .5 + g * .9) * (.85 + .3 * t);
    vec3 c = mix(paint, w, b); c = mix(c, w * .55, cuts(uv) * .7);
    return c * (1. - .93 * exp(-pow(seam(uv) / .0022, 2.))) * (1. - .25 * exp(-seam(uv) * 130.)); }
  float rough(vec2 uv){ return mix(.46, .8, bare(uv)) + fbm(uv, vec2(12.), 4) * .22; }`, {bump:2.2});
}

/* Cigar ash: pale gray, stacked in rings like coins, with dark cracks. */
let ashTex;
export function ashTextures(){
  if (ashTex) return ashTex;
  const s = bakeSurface(512, 1024, `
  float rings(vec2 uv){ vec2 w = uv + vec2(0., .012 * fbm(uv, vec2(5., 5.), 3)); return fbm(w, vec2(2., 30.), 4); }
  float crack(vec2 uv){ vec2 w = uv + .03 * vec2(fbm(uv, vec2(8.), 3), fbm(uv + .4, vec2(8.), 3)); return 1. - smoothstep(0., .07, cells(w, vec2(7., 16.))); }
  float height(vec2 uv){ return rings(uv) * 1.5 + fbm(uv, vec2(30., 40.), 4) * 1.5 - crack(uv) * .6; }
  vec3 color(vec2 uv){ float l = .56 + rings(uv) * .30 + fbm(uv, vec2(9., 14.), 5) * .42 - crack(uv) * .10; l = clamp(l, .035, .95); return vec3(l, l * .985, l * .955); }
  float rough(vec2 uv){ return 1.; }`, {bump:4.5});
  return ashTex = {map:s.map, normalMap:s.normalMap};
}

/* A living tobacco leaf: v runs from stem to tip, u from edge to edge. */
let green;
export function greenLeaf(){
  return green ||= bakeSurface(512, 1024, `
  float ribs(vec2 uv){ float x = abs(uv.x - .5) * 2., ph = uv.y * 13. - pow(x, .8) * 2.6 + .25 * vn(uv * 6., vec2(6.)) + step(.5, uv.x) * .5, f = .5 - abs(fract(ph) - .5);
    return exp(-pow(f / (.07 * (1.1 - x)), 2.)) * (1. - x * .5); }
  float mid(vec2 uv){ return exp(-pow((uv.x - .5) / (.016 * (1.35 - uv.y)), 2.)); }
  float net(vec2 uv){ return 1. - smoothstep(0., .14, cells(uv + .01 * vec2(fbm(uv, vec2(9.), 2)), vec2(22., 44.))); }
  float height(vec2 uv){ float x = abs(uv.x - .5) * 2., ph = uv.y * 13. - pow(x, .8) * 2.6 + step(.5, uv.x) * .5; return -ribs(uv) * 2.2 - mid(uv) * 3. - net(uv) * .5 + abs(sin(ph * 3.14159)) * 3.4 + fbm(uv, vec2(14., 20.), 3) * 1.3; }
  vec3 color(vec2 uv){ float m = fbm(uv, vec2(3., 6.), 5); vec3 c = mix(vec3(.105, .20, .045), vec3(.17, .28, .065), .5 + m);
    c = mix(c, vec3(.34, .43, .17), ribs(uv) * .5 + mid(uv) * .8); c = mix(c, vec3(.2, .31, .09), net(uv) * .25);
    float e = abs(uv.x - .5) * 2.; return mix(c, vec3(.26, .30, .08), smoothstep(.75, 1., e) * .5); }
  float rough(vec2 uv){ return .55 + fbm(uv, vec2(8.), 3) * .2 + ribs(uv) * .1; }`, {bump:1.6});
}
let soil;
export function soilTextures(){
  return soil ||= bakeSurface(1024, 1024, `
  float height(vec2 uv){ return fbm(uv, vec2(12.), 7) * 9. + (1. - smoothstep(0., .4, cells(uv, vec2(34.)))) * -2.; }
  vec3 color(vec2 uv){ float l = .5 + fbm(uv, vec2(10.), 6); return mix(vec3(.055, .032, .02), vec3(.20, .125, .075), l); }
  float rough(vec2 uv){ return 1.; }`, {bump:1.6});
}

/* What the light shines through: a shuttered window, leaves, or a lampshade. */
const gobos = {};
export function gobo(kind){
  if (gobos[kind]) return gobos[kind];
  const body = {
    shutters:`vec2 p = uv - .5; p.x += p.y * .10; float win = smoothstep(.40, .385, abs(p.x)) * smoothstep(.45, .435, abs(p.y)) * smoothstep(.010, .020, abs(p.x));
      float s = abs(fract(uv.y * 11. + .1) - .5) * 2., sl = smoothstep(.16, .30, s);
      vec2 q = uv * 1.; float lf = fbm(q + .11, vec2(5.), 4) + .5 * fbm(q, vec2(14.), 3); float tree = smoothstep(.02, .16, lf + (uv.x - .84) * 1.0 + (uv.y - .6) * .35);
      l = win * sl * mix(1., .16, tree);`,
    field:'l = 1.;',
    lamp:'float r = length(uv - .5) * 2.; l = smoothstep(1., .30, r); l *= l;'
  }[kind];
  return gobos[kind] = bake(1024, 1024, `varying vec2 vUv; ${NOISE} void main(){ vec2 uv = vUv; float l; ${body} gl_FragColor = vec4(vec3(l), 1.); }`, {repeat:false});
}

/* Room light, baked to an environment map. */
export function roomLight(renderer, night){
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const wall = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({side:THREE.BackSide, uniforms:{a:{value:new THREE.Color(night ? 0x0a0f16 : 0x9fa79c)}, b:{value:new THREE.Color(night ? 0x120b06 : 0x4d5a50)}},
    vertexShader:'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader:'varying vec3 v; uniform vec3 a, b; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-.4, .7, v.y)), 1.); }'}));
  s.add(wall);
  const panel = (color, k, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(k)})); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.lookAt(0, 0, 0); s.add(m); };
  if (night){ panel('#ffb469', 26, 8, 13, -9, 7, 7, .3); panel('#7f90ac', 1.3, -16, 6, -8, 8, 12, .3); panel('#ff9a4a', 5, 17, 2, 8, 2, 7, .3); }
  else { for (let i = 0; i < 5; i++) panel('#ffe9c8', 15, -13 + i * .3, 7 + i * 1.9, -11, 13, 1.1, .3); panel('#dfeaf2', 3, 14, 9, 8, 10, 9, .3); }
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, .02).texture; pm.dispose(); return env;
}

/* The band: a chromolithograph in miniature. Canvas x runs around the cigar.
   The medallion is taller than the strip, so the paper is die-cut around it. */
const bands = new Map();
/* Lets go of bands nothing is wearing any more. */
export function trimBands(worn){ for (const [k, b] of bands) if (!worn.includes(b)){ b.map.dispose(); b.foil.dispose(); [b.metalnessMap, b.normalMap].forEach(t => t.userData.rt ? t.userData.rt.dispose() : t.dispose()); bands.delete(k); } }
export function bandTextures(name, country, base, cream, brand = 'Milla Alta', q = 1){
  const key = [name, country, brand, q].join('|'); if (bands.has(key)) return bands.get(key);
  const W = 2048, H = 640, y0 = 120, y1 = H - 120, cx = W / 2, cy = H / 2, TAU = Math.PI * 2;
  const mk = () => { const c = document.createElement('canvas'); c.width = W * q; c.height = H * q; c.getContext('2d').scale(q, q); return c; };
  const col = mk(), foilC = mk();
  const outline = g => { g.beginPath(); g.rect(0, y0, W, y1 - y0); g.ellipse(cx, cy, 300, 312, 0, 0, TAU); };
  const art = (g, F, P, C, K, mask) => { // foil, paper, cream, ink
    g.save(); outline(g); g.clip(); g.fillStyle = P; g.fillRect(0, 0, W, H);
    if (!mask){ g.globalAlpha = .16; g.fillStyle = '#fff'; for (let x = 0; x < W; x += 12) for (let y = y0; y < y1; y += 12){ g.beginPath(); g.arc(x + (y / 12 % 2) * 6, y, 1.7, 0, TAU); g.fill(); } g.globalAlpha = 1; }
    g.fillStyle = F; for (const [y, h] of [[y0, 22], [y1 - 22, 22], [y0 + 32, 5], [y1 - 37, 5]]) g.fillRect(0, y, W, h);
    // coins, as on old bands, with a scroll between each
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++){
      const x = cx + s * (400 + k * 172);
      g.fillStyle = F; g.beginPath(); g.arc(x, cy, 68, 0, TAU); g.fill(); g.fillStyle = P; g.beginPath(); g.arc(x, cy, 60, 0, TAU); g.fill();
      g.strokeStyle = F; g.lineWidth = 3; g.beginPath(); g.arc(x, cy, 51, 0, TAU); g.stroke(); g.fillStyle = F;
      if (k % 2){ for (let i = 0; i < 8; i++){ g.save(); g.translate(x, cy); g.rotate(i * TAU / 8); g.beginPath(); g.ellipse(0, -24, 7, 20, 0, 0, TAU); g.fill(); g.restore(); } }
      else { g.save(); g.translate(x, cy); for (let i = -2; i <= 2; i++){ g.save(); g.rotate(i * .42); g.beginPath(); g.moveTo(0, 34); g.quadraticCurveTo(15, -6, 0, -42); g.quadraticCurveTo(-15, -6, 0, 34); g.fill(); g.restore(); } g.restore(); }
      for (const v of [-1, 1]){ g.beginPath(); g.ellipse(x + s * 86, cy + v * 62, 9, 26, v * s * .7, 0, TAU); g.fill(); g.beginPath(); g.arc(x + s * 86, cy + v * 18, 6, 0, TAU); g.fill(); }
    }
    // medallion
    g.fillStyle = F; g.beginPath(); g.ellipse(cx, cy, 300, 312, 0, 0, TAU); g.fill();
    g.fillStyle = P; for (let i = 0; i < 72; i++){ const a = i / 72 * TAU; g.beginPath(); g.arc(cx + Math.cos(a) * 283, cy + Math.sin(a) * 295, 6, 0, TAU); g.fill(); }
    g.fillStyle = C; g.beginPath(); g.ellipse(cx, cy, 264, 276, 0, 0, TAU); g.fill();
    g.strokeStyle = F; g.lineWidth = 5; g.beginPath(); g.ellipse(cx, cy, 250, 262, 0, 0, TAU); g.stroke();
    g.save(); g.beginPath(); g.ellipse(cx, cy, 246, 258, 0, 0, TAU); g.clip(); // sunrise over the hills
    g.strokeStyle = F; g.lineWidth = 6; for (let i = -9; i <= 9; i++){ const a = -Math.PI / 2 + i * .17; g.beginPath(); g.moveTo(cx + Math.cos(a) * 66, cy - 70 + Math.sin(a) * 66); g.lineTo(cx + Math.cos(a) * 330, cy - 70 + Math.sin(a) * 330); g.stroke(); }
    g.fillStyle = F; g.beginPath(); g.arc(cx, cy - 70, 52, Math.PI, 0); g.fill();
    g.fillStyle = P; g.beginPath(); g.moveTo(cx - 280, cy - 60); g.quadraticCurveTo(cx - 130, cy - 118, cx - 20, cy - 66); g.quadraticCurveTo(cx + 120, cy - 128, cx + 280, cy - 58); g.lineTo(cx + 280, cy + 70); g.lineTo(cx - 280, cy + 70); g.fill(); g.restore();
    g.fillStyle = F; g.fillRect(cx - 250, cy + 62, 500, 7);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = mask ? '#fff' : cream; fitText(g, brand, s => `${s}px "Goblin One", Georgia, serif`, 78, 34, 452); g.fillText(brand, cx, cy + 4, 452);
    g.fillStyle = K; g.font = '700 42px "Archivo", system-ui, sans-serif'; g.fillText(name, cx, cy + 112, 400);
    g.font = '500 32px "Archivo", system-ui, sans-serif'; g.fillText(country, cx, cy + 160, 330);
    g.font = '500 25px "Archivo", system-ui, sans-serif'; g.fillText('Hecho a mano', cx, cy + 202, 250);
    g.restore();
  };
  const g = col.getContext('2d'), gold = g.createLinearGradient(0, 0, 0, H); [[0, '#e9c777'], [.3, '#b98a35'], [.5, '#f3da97'], [.72, '#b5832f'], [1, '#e6c06a']].forEach(s => gold.addColorStop(...s));
  art(g, gold, base, cream, base, false); art(foilC.getContext('2d'), '#fff', '#000', '#000', '#000', true);
  const ct = new THREE.CanvasTexture(col); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
  const mt = new THREE.CanvasTexture(foilC); mt.anisotropy = 8;
  const u = {uniforms:{t:{value:mt}}, repeat:false}, head = `varying vec2 vUv; uniform sampler2D t; ${NOISE}`;
  // foil is raised, so the press marks show in the light
  const mr = bake(1024 * q, 320 * q, head + 'void main(){ float m = texture2D(t, vUv).r; gl_FragColor = vec4(0., mix(.62, .27, m) + .05 * vn(vUv * 200., vec2(200.)), m, 1.); }', u);
  const nm = bake(2048 * q, 640 * q, head + 'float H(vec2 p){ return texture2D(t, p).r + .12 * vn(p * vec2(400., 125.), vec2(400., 125.)); } void main(){ vec2 e = vec2(1. / 2048., 1. / 640.); gl_FragColor = vec4(normalize(vec3(H(vUv - vec2(e.x, 0.)) - H(vUv + vec2(e.x, 0.)), H(vUv - vec2(0., e.y)) - H(vUv + vec2(0., e.y)), 1.1)) * .5 + .5, 1.); }', u);
  const out = {map:ct, metalnessMap:mr, roughnessMap:mr, normalMap:nm}; Object.defineProperty(out, 'foil', {value:mt}); bands.set(key, out); return out;
}
