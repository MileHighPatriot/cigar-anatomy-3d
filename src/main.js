import * as THREE from 'three';
import { VITOLAS, HEADS, WRAPPERS, BINDERS, COUNTRIES, TOP50, PRIMINGS, PARTS, CUTS, THIRDS, SMOKE_FACTS } from './data.js';
import { Cigar, makeProfile, WALL } from './cigar.js';
import { Field } from './field.js';
import { Bench, TRAY } from './set.js';
import { Fluid } from './fluid.js';
import { Post } from './post.js';
import { setBaker, pass } from './gpu.js';
import { roomLight, gobo, leafTextures, trimBands } from './textures.js';
import { Sound } from './sound.js';
import { BRAND, NAME_MAX, cleanName, linkFor, fromLink, drawPoster } from './share.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Q = new URLSearchParams(location.search), DEBUG = Q.has('debug'), STILL = Q.has('still');
const fmtIn = n => { const w = Math.floor(n + 1e-6), i = Math.round((n - w) * 8), fr = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][i % 8]; return i === 8 ? String(w + 1) : (w || !fr ? w : '') + fr; };
const PR = id => PRIMINGS.find(p => p.id === id);

/* ---------- the cigar you are making ---------- */
const KEY = 'cigar-anatomy.v3';
const S = {brand:BRAND, vitola:'robusto', L:5, rg:50, head:'round', wrapper:'habano', binder:'nicaragua', blend:{volado:1, seco:3, viso:2, ligero:1}, country:'Nicaragua', cut:'straight', tab:'wrapper'};
try{ const o = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.assign(S, o, {blend:{...S.blend, ...o.blend}}); }catch(e){}
// a cigar that came in a link is shown, but yours is only replaced once you change something
let shared = fromLink(location.search); if (shared) Object.assign(S, shared);
S.brand = cleanName(S.brand) || BRAND;
const save = () => { if (shared){ shared = null; try{ history.replaceState(null, '', location.pathname); }catch(e){} } try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){} };
const wrapper = () => WRAPPERS.find(w => w.id === S.wrapper) || WRAPPERS[6], binder = () => BINDERS.find(b => b.id === S.binder) || BINDERS[1], vitola = () => VITOLAS.find(v => v.id === S.vitola);
const sizeName = () => vitola()?.name || 'Custom', leafCount = () => PRIMINGS.reduce((n, p) => n + (S.blend[p.id] || 0), 0), smokeMins = () => vitola()?.mins || Math.round(S.L * S.rg * .21);

/* ---------- the story: one day, from the field to the ashtray ----------
   Each beat holds a camera, a light and a moment in the build. t: target,
   hw/hh: half the width and height to fit, az/el: where the camera stands. */
const text = (h, ...p) => `<h2>${h}</h2>${p.map(x => `<p>${x}</p>`).join('')}`;
const BEATS = [
  {id:'top', nav:null, set:'bench', side:'c', cls:'hero', t:[.1, .35, 0], hw:3.2, hh:1.9, az:-.50, el:.26, fov:20, ap:26, B:4,
    html:`<h1>Cigar<br>Anatomy</h1><p>Follow one through a day, from a leaf in the field to the last third. Scroll to start.</p>`},
  {id:'leaf', nav:'Leaf', set:'field', side:'l', cut:1, t:[0, 3.7, 0], hw:4.2, hh:4.6, az:.30, el:.04, fov:30, ap:16, zone:-1,
    html:text('It starts in the field', 'Leaf position on the plant changes strength: leaves higher on the plant get more sun and are stronger.', 'Each position is picked, or primed, separately, from the bottom up.')},
  ...['volado', 'seco', 'viso', 'ligero'].map((id, i) => ({id, set:'field', side:'l', t:[0, [1.1, 2.7, 4.3, 5.6][i], 0], hw:[2.9, 2.8, 2.4, 2.0][i], hh:[1.9, 2.0, 1.75, 1.6][i], az:.30 + (i + 1) * .30, el:[.16, .12, .1, .03][i], fov:28, ap:26, zone:i,
    html:text(PR(id).name, `${PR(id).where}. ${PR(id).text}`)})),
  {id:'roll', nav:'Roll', set:'bench', side:'l', cut:1, t:[.35, 0, -.35], hw:4.3, hh:4.6, az:0, el:1.12, fov:24, ap:7, B:0,
    html:text('Everything in it', 'Filler, binder, wrapper, a cap and a band.', 'Keep scrolling and the leaves roll themselves.')},
  {id:'bunch', set:'bench', side:'l', t:[0, .1, -.1], hw:3.2, hh:1.7, az:-.42, el:.52, fov:22, ap:20, B:1,
    html:text('The bunch', PARTS.filler.text[0], PARTS.filler.text[1])},
  {id:'binder', set:'bench', side:'l', t:[0, .1, -.1], hw:3.3, hh:1.7, az:-.22, el:.58, fov:22, ap:20, B:2,
    html:text('The binder', PARTS.binder.text[0], PARTS.binder.text[1])},
  {id:'wrapper', set:'bench', side:'l', t:[0, .1, 0], hw:3.1, hh:1.6, az:.12, el:.48, fov:22, ap:20, B:3,
    html:text('The wrapper', PARTS.wrapper.text[0], 'It is wound on in a spiral from foot to head, as one long strip.')},
  {id:'finish', set:'bench', side:'l', t:[1.0, .2, 0], hw:2.2, hh:1.35, az:.50, el:.40, fov:20, ap:26, B:4,
    html:text('Cap and band', PARTS.cap.text[0], PARTS.band.text[0])},
  {id:'parts', nav:'Anatomy', set:'bench', side:'t', cls:'hold', t:[0, .2, 0], hw:3.0, hh:1.5, az:-.16, el:.36, fov:20, ap:9, B:4, look:1,
    html:`<h2 id="partH"></h2><p id="partP"></p><div class="chips" id="partC"></div>`},
  {id:'layers', set:'bench', side:'l', cls:'hold', t:[-.1, .36, 0], hw:2.75, hh:1.5, az:-.34, el:.40, fov:20, ap:12, B:4, peel:1, look:1,
    html:text('Three layers', 'The wrapper is what you see and much of what you taste. The binder holds the bunch together and affects how it burns. The filler drives most of the flavor.') +
      `<div class="slide"><label for="peelR">Peel it back</label><input type="range" id="peelR" min="0" max="1000" value="1000"></div>`},
  {id:'inside', set:'bench', side:'r', cls:'hold', t:[-1.0, .1, 0], hw:1.04, hh:.72, az:-1.26, el:.20, fov:18, ap:12, B:4, slice:1, look:1,
    html:text('Cut it across', 'Two thin rings, wrapper then binder, around whole leaves folded like an accordion. The dark gaps are where the air goes.') + `<div class="chips" id="pickC"></div><p class="soft" id="pickP"></p>` +
      `<div class="slide"><label for="sliceR">Where to cut <output id="sliceO"></output></label><input type="range" id="sliceR" min="0" max="1000" value="380"></div>`},
  {id:'split', set:'bench', side:'t', cls:'hold', t:[0, .3, .5], hw:2.95, hh:1.45, az:-.10, el:.74, fov:20, ap:7, B:4, half:1, look:.8,
    html:`<h2>Split it end to end</h2><p id="splitP"></p><div class="acts"><button class="btn" type="button" data-act="splitCut" id="splitB"></button></div>`},
  {id:'sizes', nav:'Sizes', set:'sizes', side:'t', cls:'hold', cut:1, t:[0, 0, .15], hw:7.4, hh:4.0, az:0, el:1.36, fov:22, ap:3,
    html:text('Twelve sizes', 'More length means more time; more ring gauge means cooler, milder-feeling smoke. All twelve are to scale. Pick one to roll it.') + '<p id="sizeNote"></p>'},
  {id:'yours', nav:'Yours', set:'bench', side:'y', cls:'hold', cut:1, t:[0, .25, 0], hw:3.1, hh:1.7, az:-.34, el:.42, fov:21, ap:20, B:4,
    html:`<div class="ticket" id="ticket"></div>`},
  {id:'cut', nav:'Smoke', set:'bench', side:'l', night:.86, cutOn:1, t:[1.9, .25, .12], hw:1.5, hh:1.05, az:.82, el:.34, fov:18, ap:26, B:4,
    html:`<h2>First, the cut</h2><p>${PARTS.cap.text[1]}</p><div class="cuts" id="cuts"></div><p class="soft" id="cutTip"></p>`},
  {id:'smoke', set:'bench', side:'l', cls:'hold', night:1, tray:1, cutOn:1, t:[-.9, 1.35, 0], hw:3.25, hh:2.1, az:-.42, el:.15, fov:22, ap:26, B:4,
    html:`<div id="smokeUI"></div>`}
];
const N = BEATS.length, idx = id => BEATS.findIndex(b => b.id === id);
$('#story').innerHTML = BEATS.map((b, i) => `<section class="beat ${b.cls || ''} ${b.night ? 'night' : ''}" data-beat="${b.id}" data-side="${b.side}" data-i="${i}"><div class="copy">${b.html}</div></section>`).join('');
$('#chapters').innerHTML = BEATS.filter(b => b.nav).map(b => `<button type="button" data-goto="${b.id}">${b.nav}</button>`).join('');

/* ---------- renderer ---------- */
const canvas = $('#c'), stage = $('#stage');
let renderer;
try{ renderer = new THREE.WebGLRenderer({canvas, antialias:false, alpha:false, powerPreference:'high-performance', preserveDrawingBuffer:STILL}); }
catch(e){ const l = $('#loading'); l.classList.add('failed'); l.textContent = 'This browser could not start WebGL, so the cigar cannot be drawn. Try another browser or turn on hardware acceleration.'; throw e; }
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
setBaker(renderer, STILL && !Q.has('fine') ? .5 : 1);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .3, 170), post = new Post(renderer), fluid = new Fluid(renderer);
const dayEnv = roomLight(renderer, false), nightEnv = roomLight(renderer, true);
scene.fog = new THREE.Fog(0xffffff, 20, 60);
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false, uniforms:{lo:{value:new THREE.Color()}, hi:{value:new THREE.Color()}, sd:{value:new THREE.Vector3(0, .2, -1).normalize()}, sc:{value:new THREE.Color()}},
  vertexShader:'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader:'varying vec3 v; uniform vec3 lo, hi, sd, sc; void main(){ vec3 n = normalize(v); float s = max(dot(n, sd), 0.); gl_FragColor = vec4(mix(lo, hi, smoothstep(.0, .42, n.y)) + sc * (pow(s, 7.) * .30 + pow(s, 60.) * .7 + pow(s, 900.) * 5.), 1.); }'}));
sky.renderOrder = -5; sky.frustumCulled = false; scene.add(sky);

const key = new THREE.SpotLight(0xffffff, 0, 0, .30, .25, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 3; key.shadow.camera.near = 4; key.shadow.camera.far = 60; scene.add(key, key.target);
const dawn = new THREE.DirectionalLight(0xffffff, 0); dawn.castShadow = true; dawn.shadow.mapSize.set(2048, 2048); dawn.shadow.bias = -.0008; dawn.shadow.normalBias = .02; dawn.shadow.radius = 3; Object.assign(dawn.shadow.camera, {left:-6, right:6, top:8, bottom:-4, near:1, far:60}); scene.add(dawn, dawn.target);
const rim = new THREE.DirectionalLight(0x9db8d8, 0); rim.position.set(-6, 5, -9); scene.add(rim);
const ember = new THREE.PointLight(0xff5a1a, 0, 7, 1.7); scene.add(ember);

const sound = new Sound(), NOEDGE = [0, 0, 0, 0];
const field = new Field(), bench = new Bench(), holder = new THREE.Group(), lineup = new THREE.Group();
scene.add(field.group, bench.group, holder, lineup);
bench.chaveta.position.set(4.6, 0, -2.6); bench.chaveta.rotation.y = -.7;
const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{t:{value:0}, k:{value:0}}, vertexShader:'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader:`varying vec2 u; uniform float t, k; void main(){ vec2 p = vec2((u.x - .5) * 2., u.y); p.x += sin(p.y * 7. - t * 11.) * .07 * p.y + sin(p.y * 3. - t * 5.) * .06 * p.y; float w = .34 * pow(max(p.y, 0.), .45) * pow(max(1. - p.y, 0.), .85) * 1.7 + 1e-3; float d = abs(p.x) / w;
    float body = smoothstep(1., .35, d), core = smoothstep(.75, .1, d) * smoothstep(.0, .5, p.y) * smoothstep(1., .5, p.y); vec3 c = vec3(1., .34, .05) * body * .9 + vec3(1., .72, .30) * core * 2.6 + vec3(.1, .22, 1.) * smoothstep(.28, .02, p.y) * body * .6; gl_FragColor = vec4(c * k * 1.6, 1.); }`}));
flame.visible = false; scene.add(flame);

/* ---------- build ---------- */
let cigar = null, lineCigars = [], lineKey = '';
const params = v => ({L:v ? v.len : S.L, rg:v ? v.rg : S.rg, head:v ? v.head : S.head, wrapper:wrapper(), binderHex:binder().hex, blend:S.blend, brand:S.brand, name:v ? v.name : sizeName(), country:S.country});
function rebuild(){
  if (cigar){ holder.remove(cigar.group, cigar.side); cigar.dispose(); }
  cigar = new Cigar(params()); cigar.group.position.x = -S.L / 2; holder.add(cigar.group, cigar.side); cigar.setCut('none'); lastCut = ''; trim();
}
const trim = () => trimBands([cigar, ...lineCigars].map(c => c.bandTex));
const ORDER = [...VITOLAS].sort((a, b) => a.len - b.len || a.rg - b.rg), GAP = 1.2;
function rebuildLineup(){
  const k = [S.brand, S.wrapper, S.binder, S.country, JSON.stringify(S.blend)].join(); if (k === lineKey) return; lineKey = k;
  lineCigars.forEach(c => { lineup.remove(c.group); c.dispose(); });
  lineCigars = ORDER.map((v, i) => { const c = new Cigar({...params(v), section:cigar.sectionTex}, {lite:true}); c.vitola = v; c.group.rotation.set(0, Math.PI / 2, 0); c.group.position.set((i - (ORDER.length - 1) / 2) * GAP, c.P.R + WALL, 3.3); lineup.add(c.group); return c; }); trim();
}
let queued = false;
function queueRebuild(){ if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; lineKey = ''; rebuild(); if (STILL) still(); }); }

/* ---------- scroll to beat ---------- */
let goal = 0, beat = 0, spots = [];
function measure(){ const vh = innerHeight; spots = $$('.beat').map(e => ({a:e.offsetTop, b:e.offsetTop + e.offsetHeight - vh})); }
function readScroll(){
  const y = scrollY; let i = 0; while (i < N - 1 && y >= spots[i + 1].a) i++;
  const s = spots[i]; goal = i === N - 1 || y <= s.b ? i : i + clamp((y - s.b) / (spots[i + 1].a - s.b));
}
function goto(id){ const i = idx(id), far = Math.abs(i - goal) > 1.5; scrollTo({top:spots[i].a + 2, behavior:far || reduced ? 'auto' : 'smooth'}); if (far){ readScroll(); jump = 1; } }
let jump = 0; // a quick veil when the nav skips ahead

/* ---------- camera and light for a beat ---------- */
const C = hex => new THREE.Color(hex), mixC = (a, b, t) => a.clone().lerp(b, t), narrow = () => !portrait && innerWidth <= 820;
let portrait = null; // set while a poster is being taken
const vw = () => portrait ? portrait.w : innerWidth, vh = () => portrait ? portrait.h : stage.clientHeight;
// the outside, part by part: where it is, how to look at it, where its name goes
const LAND = [
  {id:'foot', name:'Foot', text:PARTS.foot.text[0], x:() => .05, a:.5, dx:-46, dy:-84, hw:1.0, az:-.98, el:.20},
  {id:'wrapper', name:'Wrapper', text:`${PARTS.wrapper.text[0]} It is wound on in a spiral from foot to head.`, x:() => S.L * .36, a:.35, dx:-30, dy:-96, hw:1.15, az:-.10, el:.50},
  {id:'band', name:'Band', text:PARTS.band.text[0], x:() => cigar.P.bandX, a:.2, dx:-34, dy:-104, hw:.95, az:.10, el:.50},
  {id:'shoulder', name:'Shoulder', text:'Where the head starts to curve. Cut above it, never into it, or the wrapper unravels.', x:() => cigar.P.tapered ? cigar.P.bandX + .5 : S.L - cigar.P.R * .74, a:1.7, dx:-26, dy:92, hw:.95, az:.30, el:.26},
  {id:'cap', name:'Cap', text:PARTS.cap.text[0], x:() => S.L - .24, a:.25, dx:18, dy:-108, hw:.95, az:.50, el:.34},
  {id:'head', name:'Head', text:'The end you smoke from, closed by the cap.', x:() => S.L - .03, a:1.3, dx:44, dy:44, hw:.9, az:1.12, el:.22}
];
let part = null, pcam = null, pickId = null, splitCut = false, peelK = 1, airK = 0;
const partShot = () => { const p = LAND.find(l => l.id === part); return shot(p ? {id:'part', set:'bench', side:narrow() ? 't' : 'q', t:[0, .34, 0], x:p.x, hw:p.hw, hh:.62, az:p.az, el:p.el, fov:20, ap:16, B:4} : {...BEATS[idx('parts')], id:'whole'}); };
function renderAnatomy(){
  const p = LAND.find(l => l.id === part), n = leafCount();
  $('#partH').textContent = p ? p.name : 'Know your way around it'; $('#partP').textContent = p ? p.text : 'Six names cover the outside of any cigar, from the end you light to the end you smoke. Tap one to go there.';
  $('#partC').innerHTML = [{id:'', name:'Whole cigar'}, ...LAND].map(l => `<button class="chip" type="button" data-part="${l.id}" aria-pressed="${(part || '') === l.id}">${l.name}</button>`).join('');
  if (pickId && !S.blend[pickId]) pickId = null; const q = pickId && PR(pickId);
  $('#pickC').innerHTML = `<button class="chip" type="button" data-pick="" aria-pressed="${!q}">All</button>` + PRIMINGS.filter(l => S.blend[l.id]).map(l => `<button class="chip" type="button" data-pick="${l.id}" aria-pressed="${pickId === l.id}">${l.name}</button>`).join('');
  $('#pickP').textContent = q ? `${S.blend[q.id]} of the ${n} filler leaves ${S.blend[q.id] === 1 ? 'is' : 'are'} ${q.name.toLowerCase()}. ${q.text}` : `This one has ${n} filler leaves. Pick a kind to find it in the bunch.`;
  $('#splitP').textContent = splitCut ? 'Now air can move. It runs through the folds, along whole leaves that go the length of the cigar, and out at the head.' : 'Long filler: whole leaves that run from foot to head. The cap is still sealed, so nothing can draw through it yet.';
  $('#splitB').textContent = splitCut ? 'Put the cap back' : 'Cut the cap';
}
const LIGHT = {
  field:{fog:C('#d6cda0').multiplyScalar(.86), near:.72, far:34, lo:C('#dccf9f'), hi:C('#7f9ba0'), sun:C('#ffcf8a'), env:.5, exp:1.05, key:0, dawn:6},
  bench:{fog:C('#8d988a').multiplyScalar(.42), near:1.25, far:26, lo:C('#8d988a').multiplyScalar(.42), hi:C('#aeb3a0').multiplyScalar(.6), sun:C('#ffe2b4'), env:.62, exp:1.2, key:8.2, dawn:0},
  dusk:{fog:C('#1a2229').multiplyScalar(.5), near:1.3, far:36, lo:C('#131a21').multiplyScalar(.35), hi:C('#0a0e14').multiplyScalar(.3), sun:C('#ffc186'), env:.42, exp:1.15, key:4.6, dawn:0}
};
const region = b => narrow() ? (b.side === 't' ? {w:1, h:.66, x:.5, y:.60} : b.side === 'y' ? {w:.96, h:.36, x:.5, y:.27} : b.side === 'c' ? {w:1, h:.5, x:.5, y:.56} : {w:.96, h:.48, x:.5, y:.32})
  : {l:{w:.60, h:.86, x:.675, y:.51}, r:{w:.60, h:.86, x:.325, y:.51}, y:{w:.58, h:.86, x:.31, y:.52}, t:{w:.97, h:.70, x:.5, y:.62}, c:{w:.86, h:.8, x:.57, y:.52}, q:{w:.6, h:.54, x:.66, y:.68}, p:{w:.9, h:.62, x:.5, y:.52}}[b.side];
function shot(b){
  if (b.id === 'parts' && pcam) return pcam;
  const r = region(b), asp = vw() / (portrait ? vh() : innerHeight), tan = Math.tan(b.fov * Math.PI / 360), grow = b.set === 'bench' ? S.L / 5 : 1, small = b.id === 'cut' || b.id === 'inside' || b.id === 'part' || b.id === 'smoke' ? 1 : grow;
  let t = b.t.slice(); if (b.id === 'cut') t[0] = S.L / 2 - .55; if (b.id === 'inside') t = [-S.L / 2 + sliceX(), cigar.P.R, -(cigar.P.R + .10)]; if (b.id === 'part') t[0] += b.x() - S.L / 2; if (b.id === 'finish') t[0] = S.L / 2 - 1.5; if (b.id === 'toast') t[0] = -S.L / 2 + .15; if (b.id === 'smoke') t[0] = -S.L / 2 + 1.75;
  return {t, d:Math.max(b.hh * (b.B < 4 ? 1 : 1) / (tan * r.h), b.hw * small / (tan * asp * r.w)), az:b.az, el:b.el, fov:b.fov, x:r.x, y:r.y, ap:b.ap};
}
const TOAST = {id:'toast', set:'bench', side:'l', t:[0, 1.95, 0], hw:1.35, hh:1.2, az:-.98, el:.10, fov:20, ap:22, B:4};
const mixShot = (a, b, t) => ({t:a.t.map((v, i) => lerp(v, b.t[i], t)), d:Math.exp(lerp(Math.log(a.d), Math.log(b.d), t)), az:lerp(a.az, b.az, t), el:lerp(a.el, b.el, t), fov:lerp(a.fov, b.fov, t), x:lerp(a.x, b.x, t), y:lerp(a.y, b.y, t), ap:lerp(a.ap, b.ap, t)});
let sliceK = .38; const sliceX = () => lerp(.3, cigar.P.bandX - .75, sliceK);
const orbit = {az:0, el:0, vaz:0, vel:0};
let lastCut = '', cutOff = 1, cutAt = 0, cam = null, zone = [1, 1, 1, 1], night = 0;
const focusV = new THREE.Vector3(), eye = new THREE.Vector3(), V = new THREE.Vector3();

function direct(b, time){
  const i = Math.min(N - 1, Math.floor(b)), f = b - i, A = BEATS[i], D = BEATS[Math.min(N - 1, i + 1)], isCut = !!D.cut && f > 0, e = f * f * (3 - 2 * f);
  const cur = isCut ? (f < .5 ? A : D) : f < .5 ? A : D, set = cur.set, other = isCut ? cur : D;
  // camera: glide between beats, or drift through a veil where the place changes
  if (isCut){ const s = shot(cur), k = f < .5 ? f : f - 1; s.d *= 1 - k * .28; s.az += k * .22; cam = s; } else cam = mixShot(shot(A), shot(D), e);
  const veil = isCut ? 1 - Math.pow(Math.abs(f - .5) * 2, 2.2) : 0;
  night = isCut ? cur.night || 0 : lerp(A.night || 0, D.night || 0, e);
  const isField = set === 'field', B = isCut ? cur.B ?? 4 : lerp(A.B ?? 4, D.B ?? 4, f);
  field.group.visible = isField; bench.group.visible = !isField; holder.visible = set === 'bench'; lineup.visible = set === 'sizes';
  bench.chaveta.visible = night < .5 && set === 'bench';
  bench.bokeh.visible = night > .5; if (bench.bokeh.visible) bench.bokeh.children.forEach((l, k) => l.scale.setScalar(smooth(.5, 1, night) * (1 + .04 * Math.sin(time * 1.3 + k))));

  // light
  const l0 = isField ? LIGHT.field : LIGHT.bench, n = isField ? 0 : night, L = k => typeof l0[k] === 'number' ? lerp(l0[k], LIGHT.dusk[k], n) : mixC(l0[k], LIGHT.dusk[k], n);
  scene.fog.color.copy(L('fog')); scene.fog.near = L('near') * cam.d; scene.fog.far = cam.d + L('far'); const su = sky.material.uniforms; su.lo.value.copy(L('lo')); su.hi.value.copy(L('hi')); su.sc.value.set(isField ? '#ffd9a0' : '#000');
  const late = n > .45; scene.environment = late ? nightEnv : dayEnv; scene.environmentIntensity = late ? LIGHT.dusk.env * smooth(.45, .85, n) + .05 : lerp(l0.env, .05, smooth(0, .45, n));
  if (isField){ const a = -2.45 + b * .06; dawn.position.set(Math.sin(a) * 24, 8.5, Math.cos(a) * 24 - 2); dawn.target.position.set(0, 2, 0); su.sd.value.copy(dawn.position).normalize(); }
  dawn.color.copy(LIGHT.field.sun); dawn.intensity = isField ? LIGHT.field.dawn : 0; dawn.shadow.autoUpdate = isField;
  key.shadow.autoUpdate = !isField;
  if (!late){ // the sun, through the shutters, moving across the bench
    const day = clamp((b - 6) / 10, -.6, 1), top = set === 'sizes'; key.map = gobo('shutters'); key.angle = top ? .30 : .235; key.penumbra = .1;
    key.position.set(-13 + day * 3, 17 - day * 4, -17 - day * 2).multiplyScalar(1.15); key.target.position.set(top ? .5 : .3 + Math.sin(time * .11) * .06, 0, top ? 0 : -.4);
    key.color.copy(LIGHT.bench.sun).lerp(C('#ff9a4e'), smooth(0, .4, n)); key.intensity = isField ? 0 : LIGHT.bench.key * (1 - smooth(.05, .42, n)) * (top ? .95 : 1);
  } else { key.map = gobo('lamp'); key.angle = .52; key.position.set(-5.2, 10, .8); key.target.position.set(-.8, 0, .2); key.color.copy(LIGHT.dusk.sun); key.intensity = LIGHT.dusk.key * smooth(.48, .9, n); }
  // by day this is a soft light from the reader's side, for looking closely
  const study = set === 'bench' && !late ? isCut ? +(cur.look || 0) : lerp(A.look || 0, D.look || 0, e) : 0; rim.position.set(...(late ? [-6, 5, -9] : [Math.sin(cam.az - .45) * 11, 6, Math.cos(cam.az - .45) * 11])); rim.color.set(late ? 0x9db8d8 : 0xffe9cf); rim.intensity = late ? .3 * smooth(.5, 1, n) : study * .8;

  // field
  const zt = isField ? (A.zone >= 0 || D.zone >= 0) && !isCut ? [0, 1, 2, 3].map(k => lerp(A.zone < 0 || A.zone == null ? 1 : +(A.zone === k), D.zone < 0 || D.zone == null ? 1 : +(D.zone === k), e)) : cur.zone >= 0 ? [0, 1, 2, 3].map(k => +(k === cur.zone)) : [1, 1, 1, 1] : [1, 1, 1, 1];
  field.u.uZone.value.set(...zt); field.u.uTime.value = reduced ? 0 : time; field.u.uSunC.value.copy(dawn.color).multiplyScalar(isField ? 4.4 : 0);

  // cigar
  if (cigar && holder.visible){
    const P = cigar.P, tray = isCut ? cur.tray || 0 : lerp(A.tray || 0, D.tray || 0, f), up = smooth(0, .45, tray), dn = smooth(.55, 1, tray), rest = P.R + WALL + .004, on = TRAY.h - TRAY.notch + P.R + .03;
    const cutK = isCut ? cur.cutOn ? 1 : 0 : lerp(A.cutOn || 0, D.cutOn || 0, f), sl = isCut ? cur.slice || 0 : lerp(A.slice || 0, D.slice || 0, f);
    cigar.setBuild(B);
    const lit = burn.lit && tray > .98;
    if (lit) cigar.setBurn(burn.x, burn.ashFrom, burn.glow, time); else cigar.setBurn(null);
    cigar.setEdge(tray > .98 ? burn.edge : NOEDGE); cigar.setHeat(burn.toast && tray > .98 ? burn.mean : 0, burn.held ? 1 : .25, time); cigar.group.rotation.x = tray > .98 ? burn.turn : 0;
    const has = k => isCut ? cur[k] || 0 : lerp(A[k] || 0, D[k] || 0, f), half = smooth(.5, 1, has('half')), cutS = smooth(.45, 1, sl);
    cigar.setPeel(B > 3.99 ? smooth(.35, 1, has('peel')) * peelK : 0);
    cigar.setSlice(cutS > .001 && half < .001 ? sliceX() : null, cutS);
    const type = cutK > .97 ? S.cut : half > .9 && splitCut ? 'straight' : 'none'; if (type !== lastCut){ if (lastCut !== '' ) cutAt = time; if (lastCut !== '' && type !== 'none' && !STILL) sound.snip(); lastCut = type; }
    cutOff = STILL ? 1 : clamp((time - cutAt) / .8); cigar.setCut(type, cutOff); if (cigar.offCap && (tray > .02 || half > 0)) cigar.offCap.g.visible = false;
    cigar.setHalf(half, airK, reduced ? 0 : time);
    holder.position.y = lerp(rest, on, dn) + 1.1 * up * (1 - dn) + (cur.id === 'smoke' ? .62 * smooth(0, 1, burn.tk) : 0); holder.rotation.z = lerp(0, .0, dn) + .10 * up * (1 - dn);
    bench.tray.visible = tray > .01; bench.tray.position.set(-S.L / 2 - .62, 0, lerp(-9, 0, smooth(.12, .6, tray)));
    if (half > 0) cigar.group.rotation.x = cigar.roll; cigar.side.position.x = -S.L / 2;
    holder.updateMatrixWorld(true);
    const u = bench.u, a0 = B > .98 ? Math.max(cutS > .001 ? sliceX() : 0, lit ? burn.ashFrom : 0) : 0; u.uA.value.set(a0, 0, 0).applyMatrix4(cigar.group.matrixWorld); u.uB.value.set(S.L, 0, 0).applyMatrix4(cigar.group.matrixWorld); u.uR.value = P.R; u.uAO.value = smooth(.3, 1, B) * (1 - smooth(1.0, 1.15, B) * (1 - smooth(2.9, 3, B)) * .0);
    u.uTray.value.set(bench.tray.position.x, bench.tray.position.z, TRAY.r, bench.tray.visible ? 1 : 0);
  } else { bench.tray.visible = false; bench.u.uAO.value = 0; bench.u.uTray.value.w = 0; }

  if (cur.id === 'smoke' && burn.tk > .001) cam = mixShot(cam, shot(TOAST), smooth(0, 1, burn.tk) * (isCut ? 1 : e > .5 || A.id === 'smoke' ? 1 : 0));
  if (portrait) cam = shot(portrait.shot);
  // place the camera
  const w = vw(), h = vh(), el = clamp(cam.el + orbit.el, .035, 1.5), az = cam.az + orbit.az;
  focusV.set(...cam.t); eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(cam.d).add(focusV);
  camera.fov = cam.fov; camera.aspect = w / h; camera.position.copy(eye); camera.lookAt(focusV); camera.setViewOffset(w, h, (.5 - cam.x) * w, (.5 - cam.y) * h, w, h); camera.updateMatrixWorld(); sky.position.copy(eye);
  field.u.uSunV.value.copy(dawn.position).sub(dawn.target.position).normalize().transformDirection(camera.matrixWorldInverse);
  const f1 = post.final.uniforms; f1.toneMappingExposure.value = L('exp'); f1.uVeil.value = Math.max(veil, jump); f1.uVeilC.value.copy(n > .5 ? C('#0b0d10') : C('#a9b09a').multiplyScalar(.62)); f1.uBloom.value = isField ? .16 : lerp(.10, .20, n); f1.uSat.value = lerp(1.22, 1.04, n); f1.uVig.value = lerp(.30, .70, n);
  return {i, f, cur, near:Math.round(b)};
}

/* ---------- names on things ---------- */
const labelsEl = $('#labels'), leaders = $('#leaders'), live = new Map(), NS = 'http://www.w3.org/2000/svg', V2 = new THREE.Vector3();
function label(id, html, world, dx, dy, o = {}){
  let L = live.get(id);
  if (!L){ const el = document.createElement(o.vitola || o.part ? 'button' : 'div'); if (o.vitola){ el.type = 'button'; el.dataset.vitola = o.vitola; } if (o.part){ el.type = 'button'; el.dataset.part = o.part; } labelsEl.append(el); const line = document.createElementNS(NS, 'line'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 3); leaders.append(line, dot); L = {el, line, dot}; live.set(id, L); }
  L.used = true; const cls = 'lbl' + (o.on ? ' on' : ''), al = o.alpha ?? 1;
  if (L.html !== html || L.cls !== cls){ if (L.html !== html) L.el.innerHTML = L.html = html; L.el.className = L.cls = cls; L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; if (o.vitola) L.el.setAttribute('aria-pressed', !!o.on); }
  V2.copy(world).project(camera); const w = innerWidth, h = stage.clientHeight, ax = (V2.x * .5 + .5) * w, ay = (-V2.y * .5 + .5) * h, lx = ax + dx, ly = ay + dy;
  const left = clamp(o.center ? lx - L.w / 2 : dx < 0 ? lx - 7 - L.w : lx + 7, 6, Math.max(6, w - L.w - 6));
  L.el.style.transform = `translate(${left.toFixed(1)}px,${(o.center ? ly : ly - L.h / 2).toFixed(1)}px)`; L.el.style.opacity = al;
  for (const e of [L.line, L.dot]){ e.style.display = o.bare ? 'none' : ''; e.style.opacity = al; }
  if (!o.bare){ L.line.setAttribute('x1', ax); L.line.setAttribute('y1', ay); L.line.setAttribute('x2', lx); L.line.setAttribute('y2', ly); L.dot.setAttribute('cx', ax); L.dot.setAttribute('cy', ay); }
}
function placeLabels(b){
  live.forEach(L => { L.used = false; });
  const i = Math.round(b), alpha = clamp(1 - Math.abs(b - i) * 6), id = BEATS[i].id, k = narrow() ? .5 : 1, pt = n => cigar.point(n, V), sm = narrow();
  if (alpha > 0 && cigar && jump < .1){
    if (id === 'roll'){
      label('wrapper', 'Wrapper', pt('wrapper'), 40 * k, -46 * k, {alpha}); label('binder', 'Binder', pt('binder'), 40 * k, -40 * k, {alpha});
      label('cap', 'Cap', pt('cap'), 26 * k, -44 * k, {alpha}); label('band', 'Band', pt('band'), 10, 56 * k, {alpha});
      const seen = new Set(); cigar.leaves.forEach(l => { if (seen.has(l.pr.id)) return; seen.add(l.pr.id); label('p' + l.pr.id, l.pr.name, pt(l.pr.id), sm ? -8 : -30, (sm ? 0 : 10) + (1.5 - ['volado', 'seco', 'viso', 'ligero'].indexOf(l.pr.id)) * (sm ? 9 : 13), {alpha, bare:sm}); });
    } else if (id === 'parts'){
      const m = cigar.group.matrixWorld; LAND.forEach(l => { const x = l.x(), r = cigar.P.r(x) + WALL; V.set(x, Math.cos(l.a) * r, Math.sin(l.a) * r).applyMatrix4(m); V2.copy(V).project(camera); if (Math.abs(V2.x) > .97 || (part && part !== l.id)) return; label('a' + l.id, l.name, V, l.dx * k, l.dy * (sm ? .62 : 1), {alpha, part:l.id, on:part === l.id}); });
    } else if (id === 'layers'){
      const m = cigar.group.matrixWorld, L = S.L, at = (x, a) => { const r = cigar.P.r(x); return V.set(x, Math.cos(a) * r, Math.sin(a) * r).applyMatrix4(m); }, w = cigar.peelW.value, bi = cigar.peelB.value;
      label('wrapper', 'Wrapper', at(Math.max(L * .5, w + .62), .3), 30 * k, -84 * k, {alpha}); if (w > .9) label('binder', 'Binder', at((Math.max(bi, 0) + w) / 2 + .1, .3), 6, -92 * k, {alpha}); if (bi > .5) label('filler', 'Filler', at(bi * .42, .4), -26 * k, -84 * k, {alpha});
    } else if (id === 'split'){ const m = cigar.group.matrixWorld, at = (x, y) => V.set(x, y * cigar.P.r(x), 0).applyMatrix4(m); label('foot', 'Foot', at(.02, 0), -30 * k, -60 * k, {alpha}); label('head', splitCut ? 'Air out' : 'Sealed', at(Math.min(cigar.U.clip.value.y, S.L) - .02, 0), 34 * k, -58 * k, {alpha}); if (splitCut) label('in', 'Air in', at(.02, -.5), -30 * k, 40 * k, {alpha});
    } else if (id === 'finish'){ label('cap', 'Cap', pt('cap'), 34 * k, -64 * k, {alpha}); label('band', 'Band', pt('band'), -30 * k, 96 * k, {alpha}); }
    else if (id === 'inside'){
      const x = sliceX(), r = cigar.P.r(x), m = cigar.group.matrixWorld, at = (f, a) => V.set(x, Math.cos(a) * r * f, Math.sin(a) * r * f).applyMatrix4(m);
      label('wrapper', 'Wrapper', at(1.0, .35), 34 * k, -58 * k, {alpha}); label('binder', 'Binder', at(.945, -.45), -16 * k, -74 * k, {alpha});
      const sp = pickId && cigar.sectionTex.spots[pickId]; if (sp) label('pick', PR(pickId).name, V.set(x, sp.y * r, sp.z * r).applyMatrix4(m), 30 * k, 150 * k, {alpha}); else label('filler', 'Filler', at(.6, 2.6), 30 * k, 96 * k, {alpha});
    } else if (id === 'sizes') lineCigars.forEach(c => { const v = c.vitola, on = S.vitola === v.id; if (sm && !on){ label('l' + v.id, '&nbsp;', V.set(c.group.position.x, 0, 3.45).applyMatrix4(lineup.matrixWorld), 0, 2, {center:true, bare:true, vitola:v.id, alpha}); live.get('l' + v.id).el.setAttribute('aria-label', v.name); return; }
      label('l' + v.id, `${sm ? v.name : v.name.replace(' ', '<br>')}<small>${fmtIn(v.len)} × ${v.rg}</small>`, V.set(c.group.position.x, 0, 3.45).applyMatrix4(lineup.matrixWorld), 0, 4, {center:true, bare:true, vitola:v.id, on, alpha}); });
    else if (id === 'yours'){ const m = cigar.group.matrixWorld, R = cigar.P.R; label('dim', `${sizeName()}<small>${fmtIn(S.L)} in long, ${S.rg} ring (${(S.rg / 64).toFixed(2)} in across)</small>`, V.set(S.L * .5, -R, R + .55).applyMatrix4(m), 0, 6, {alpha, center:true, bare:true}); }
    else if (id === 'smoke' && burn.lit && burn.x - burn.ashFrom > .3) label('ash', `${(burn.x - burn.ashFrom).toFixed(1)} in of ash`, pt('ashTip'), -30 * k, 74 * k, {alpha});
  }
  live.forEach((L, id) => { if (!L.used){ L.el.remove(); L.line.remove(); L.dot.remove(); live.delete(id); } });
}

/* ---------- the ticket: what goes into yours ---------- */
function silhouette(v, hex){
  const P = makeProfile(v.head, v.len, v.rg / 128), k = 20, pts = []; for (let i = 0; i <= 28; i++){ const x = v.len * i / 28; pts.push([x * k, P.r(x) * k]); }
  return `<svg viewBox="0 0 152 20" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><polygon points="${pts.map(p => `${p[0].toFixed(1)},${(10 - p[1]).toFixed(1)}`).join(' ')} ${pts.reverse().map(p => `${p[0].toFixed(1)},${(10 + p[1]).toFixed(1)}`).join(' ')}" fill="${hex}"/></svg>`;
}
function blendNote(){
  const b = S.blend, n = leafCount();
  if (b.ligero / n >= .34) return 'Heavy on ligero: more power and a slower burn.';
  if ((b.volado + b.seco) / n >= .75) return 'Mostly volado and seco: milder, and it burns easily.';
  if ((b.viso + b.ligero) / n >= .5) return 'Leaning on the upper leaves: richer and stronger.';
  return 'A balanced bunch: volado to keep it burning, seco for aroma, viso and ligero for strength.';
}
const TABS = {
  wrapper(){ const w = wrapper(); return `<div class="leaves">${WRAPPERS.map(x => `<button type="button" class="leafbtn" style="--c:${x.hex}" data-wrapper="${x.id}" aria-pressed="${x.id === w.id}" aria-label="${x.name}" title="${x.name}"></button>`).join('')}</div>
    <div class="pick"><b>${w.name}</b><p>${w.flavor}.</p><p class="soft">${w.what}.${w.grown.startsWith('A ') ? '' : ` Grown: ${w.grown}.`}</p></div><p class="soft">The wrapper is the biggest contributor to visible flavor and color.</p>`; },
  size(){ const v = vitola(); return `<div class="sizes">${VITOLAS.map(x => `<button type="button" data-vitola="${x.id}" aria-pressed="${x.id === S.vitola}">${x.name}${silhouette(x, wrapper().hex)}</button>`).join('')}</div>
    ${v ? `<p>${v.note}.${v.time ? ` ${v.time}.` : ''}</p>` : ''}
    <h3>Or set your own</h3><div class="field"><label for="lenR">Length</label><input type="range" id="lenR" min="4" max="8.5" step=".125" value="${S.L}"><output id="lenO">${fmtIn(S.L)} in</output></div>
    <div class="field"><label for="rgR">Ring gauge</label><input type="range" id="rgR" min="32" max="64" step="1" value="${S.rg}"><output id="rgO">${S.rg}</output></div>
    <div class="chips" style="margin-top:8px">${HEADS.map(h => `<button class="chip" type="button" data-head="${h.id}" aria-pressed="${S.head === h.id}">${h.name}</button>`).join('')}</div><p class="soft" style="margin-top:12px">Ring gauge is the width in 64ths of an inch. Exact sizes vary by brand.</p>`; },
  filler(){ const n = leafCount(); return `<p>${blendNote()}</p>${[...PRIMINGS].reverse().map(p => { const c = S.blend[p.id] || 0; return `<div class="mix"><i style="background:${p.hex}"></i><span><b>${p.name}</b><small>${p.text}</small></span><span class="step"><button type="button" data-blend="${p.id}:-1" aria-label="One less ${p.name} leaf" ${c <= 0 || n <= 3 ? 'disabled' : ''}>−</button><output>${c}</output><button type="button" data-blend="${p.id}:1" aria-label="One more ${p.name} leaf" ${c >= 4 || n >= 8 ? 'disabled' : ''}>+</button></span></div>`; }).join('')}
    <h3>Binder</h3><div class="chips">${BINDERS.map(b => `<button class="chip" type="button" data-binder="${b.id}" aria-pressed="${S.binder === b.id}">${b.name}</button>`).join('')}</div>`; },
  origin(){ const c = COUNTRIES.find(x => x.id === S.country), list = TOP50.filter(t => t[1].includes(S.country)); return `<div class="origins">${COUNTRIES.map(x => `<button type="button" data-country="${x.id}" aria-pressed="${x.id === S.country}"><b>${x.id}</b><small>${x.profile}</small></button>`).join('')}</div>
    <p style="margin-top:12px">${c.known.replace(/\.$/, '')}.</p><h3>Cigars from ${c.id} to know</h3><ul class="names">${list.map(t => `<li>${t[0]}<span>${t[2]}</span></li>`).join('')}</ul><p class="soft" style="margin-top:12px">From the study guide’s top 50. Every name here belongs to its maker; Milla Alta, the name your band starts with, is made up.</p>`; },
  name(){ return `<label class="named" for="brandI"><b>Name on the band</b><input type="text" id="brandI" maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
    <h3>Send it to someone</h3><p class="soft">The link opens this exact cigar, with its name, size, leaf and cut.</p>
    <div class="linkrow"><input type="text" id="linkI" readonly aria-label="Link to this cigar"><button class="btn" type="button" data-act="copy">Copy link</button></div>
    <h3>Make a poster</h3><div class="acts"><button class="btn plain" type="button" data-act="poster">Make the poster</button></div><div id="posterBox"></div>`; }
};
function renderTicket(){
  const old = $('#ticket .body'), top = old && old.dataset.tab === S.tab ? old.scrollTop : 0; if (!TABS[S.tab]) S.tab = 'wrapper';
  $('#ticket').innerHTML = `<header><h2>Make it yours</h2><p class="soft">${sizeName()}, ${wrapper().name}, ${binder().name} binder, rolled in ${S.country === 'Dominican Republic' ? 'the ' : ''}${S.country}</p></header>
    <div class="tabs" role="tablist">${[['wrapper', 'Wrapper'], ['size', 'Size'], ['filler', 'Filler'], ['origin', 'Origin'], ['name', 'Name']].map(t => `<button type="button" role="tab" data-tab="${t[0]}" aria-selected="${S.tab === t[0]}">${t[1]}</button>`).join('')}</div><div class="body" data-tab="${S.tab}">${TABS[S.tab]()}</div>`;
  if (S.tab === 'name'){ $('#brandI').value = S.brand === BRAND ? '' : S.brand; $('#brandI').placeholder = BRAND; $('#linkI').value = linkFor(S); }
  $('#ticket .body').scrollTop = top; $$('#ticket input[type=range]').forEach(fill);
}
function renderCuts(){
  $('#cuts').innerHTML = CUTS.filter(c => c.id !== 'none').map(c => `<button type="button" data-cut="${c.id}" aria-pressed="${S.cut === c.id}"><b>${c.name}</b><small>${c.text}</small></button>`).join('');
  $('#cutTip').textContent = S.head !== 'round' ? 'Yours has a tapered head, so try the punch.' : S.rg >= 54 ? 'Yours is a thick cigar, so try the V-cut.' : '';
}
function sizeNote(){ const v = vitola(); $('#sizeNote').innerHTML = v ? `<b>${v.name}.</b> ${v.note}.${v.time ? ` ${v.time}.` : ''}` : ''; }
function fill(el){ if (el) el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); }
function syncSlice(){ $('#sliceO').textContent = `${sliceX().toFixed(1)} in from the foot`; fill($('#sliceR')); }

/* ---------- smoking ---------- */
const SEC = 24, FLAME = 2.75; // the foot is felt in 24 slices; the flame sits below it and a little to the front
const burn = {toast:false, tk:0, heatAt:new Float32Array(SEC), mean:0, low:0, turn:0, edge:[0, 0, 0, 0], fix:false, lastX:0, lit:false, ignite:0, x:0, ashFrom:0, glow:0, pull:0, held:false, heldFor:0, heat:0, exhale:0, running:true};
const burnMax = () => cigar.P.bandX - .85;
const ashBits = []; let uiKey = '';
function renderSmoke(){
  const k = burn.lit ? burn.x / burnMax() : 0, third = Math.min(2, Math.floor(k * 3)), done = burn.lit && k >= .999, m = burn.toast ? 'ritual' : !burn.lit ? 'unlit' : burn.ignite < 1 ? 'toast' : done ? 'done' : 'lit' + third, key = m + S.vitola + S.L + S.rg;
  if (key !== uiKey){ uiKey = key; const ui = $('#smokeUI');
    ui.innerHTML = burn.toast ? `<h2>Toast the foot</h2><p id="tip" aria-live="polite"></p>
        <div class="toast"><button type="button" class="dial" id="dial" aria-label="The foot of the cigar. Hold Space for the flame and use the left and right arrow keys to turn it.">${dialSvg()}</button><p class="soft">Press and hold for the flame. Keep holding and drag round to turn the cigar.</p></div>
        <div class="acts"><button class="btn" type="button" data-act="first" id="first">Take the first draw</button></div>`
      : !burn.lit ? `<h2>Light it slowly</h2><p>Hold the foot an inch from the flame and rotate it to toast the edge evenly. Then draw gently while still rotating until the foot glows evenly.</p><p class="soft">Yours should last about ${smokeMins()} minutes.</p><div class="acts"><button class="btn" type="button" data-act="toast">Pick up the lighter</button><button class="btn plain" type="button" data-act="light">Light it for me</button></div>`
      : done ? `<h2>Down to the band</h2><p>Let it go out on its own in the ashtray.</p><div class="acts"><button class="btn" type="button" data-act="fresh">Smoke another</button><button class="btn plain" type="button" data-goto="yours">Change the cigar</button><button class="btn plain" type="button" data-act="share">Share it</button></div>`
      : `<h2>${m === 'toast' ? 'Toasting the foot' : THIRDS[third].name}</h2><div class="now"><p>${m === 'toast' ? 'Even heat, all the way round.' : THIRDS[third].text}</p><p class="soft" id="tip"></p></div>
        <div class="acts"><button class="btn draw" type="button" id="draw"><span>Hold to draw</span></button><button class="btn plain" type="button" data-act="tap" id="tap">Tap the ash</button><button class="btn plain fix" type="button" id="fix" hidden>Hold to touch up</button></div>
        <div class="pace" id="pace"><span>Heat</span><i></i></div><div class="slide"><label for="burnR">Skip ahead <output id="burnO"></output></label><input type="range" id="burnR" min="0" max="1000" value="0"></div>`;
    ui.innerHTML += `<details><summary>Smoking it well</summary><ul>${SMOKE_FACTS.map(f => `<li>${f}</li>`).join('')}</ul></details>`; }
  if (burn.lit && !done){
    const len = burn.x - burn.ashFrom, hot = burn.heat > .72, off = lag(), tip = burn.fix ? 'Holding the flame to the long side until it catches up.' : off > .16 ? 'It is canoeing: one side is burning faster. Touch up the long side with the flame.' : hot ? 'Too fast. Puffing faster makes it hot and bitter.' : len > .95 ? 'About an inch of ash. Time to tap it off.' : burn.x > .5 && len > .5 ? SMOKE_FACTS[3] : SMOKE_FACTS[0];
    const t = $('#tip'); if (t.textContent !== tip) t.textContent = tip; $('#pace').style.setProperty('--heat', clamp(burn.heat) * 100 + '%'); $('#draw').style.setProperty('--pull', burn.pull.toFixed(3)); $('#tap').disabled = len < .15; $('#fix').hidden = !(burn.fix || off > .12);
    const r = $('#burnR'); if (document.activeElement !== r || burn.held) r.value = k * 1000; fill(r); $('#burnO').textContent = `${Math.round(k * smokeMins())} of about ${smokeMins()} min`;
  }
}
/* ---------- lighting it yourself ---------- */
const wedge = i => { const a = (i - .5) / SEC * Math.PI * 2, b = (i + .5) / SEC * Math.PI * 2, p = (t, r) => `${(Math.sin(t) * r).toFixed(2)} ${(-Math.cos(t) * r).toFixed(2)}`; return `<path d="M${p(a, 25)}L${p(a, 46)}A46 46 0 0 1 ${p(b, 46)}L${p(b, 25)}A25 25 0 0 0 ${p(a, 25)}Z"/>`; };
const dialSvg = () => `<svg viewBox="-62 -56 124 136" aria-hidden="true"><g class="foot"><circle r="50"/><g class="ring">${Array.from({length:SEC}, (_, i) => wedge(i)).join('')}</g><path class="tick" d="M0 -23L6 -13H-6Z"/></g><path class="fl" d="M0 -26C10 -10 13 0 13 9A13 13 0 0 1 -13 9C-13 0 -8 -8 0 -26Z" transform="translate(${(Math.sin(FLAME) * 57).toFixed(1)} ${(-Math.cos(FLAME) * 57 + 10).toFixed(1)}) scale(.8)"/></svg>`;
const heatHex = h => { const a = C('#8a5a34'), b = C('#17100c'), c = C('#ff6a24'); return '#' + (h < .55 ? a.lerp(b, h / .55) : b.lerp(c, clamp((h - .55) / .45))).getHexString(); };
// the unevenness round the rim, kept as two waves so the burn line stays smooth
function waves(scale){ const e = [0, 0, 0, 0]; burn.heatAt.forEach((h, i) => { const a = i / SEC * Math.PI * 2; [Math.cos(a), Math.sin(a), Math.cos(2 * a), Math.sin(2 * a)].forEach((w, k) => { e[k] += Math.min(h, 1.1) * w * 2 / SEC * scale; }); }); return e; }
const edgeAt = a => burn.edge[0] * Math.cos(a) + burn.edge[1] * Math.sin(a) + burn.edge[2] * Math.cos(2 * a) + burn.edge[3] * Math.sin(2 * a);
function longSide(){ let low = 9, at = 0; for (let i = 0; i < 48; i++){ const a = i / 48 * Math.PI * 2, v = edgeAt(a); if (v < low){ low = v; at = a; } } return {low, at}; }
const lag = () => { let lo = 9, hi = -9; for (let i = 0; i < 24; i++){ const v = edgeAt(i / 24 * Math.PI * 2); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
function toast(){ fresh(); Object.assign(burn, {toast:true, turn:0, held:false}); burn.heatAt.fill(0); renderSmoke(); $('#dial')?.focus({preventScroll:true}); }
function heatFoot(dt){
  const h = burn.heatAt; if (burn.held) for (let i = 0; i < SEC; i++){ let d = i / SEC * Math.PI * 2 + burn.turn - FLAME; d = Math.atan2(Math.sin(d), Math.cos(d)); h[i] = Math.min(1.35, h[i] + dt * .85 * Math.exp(-d * d / .55)); }
  burn.mean = h.reduce((a, b) => a + Math.min(b, 1.1), 0) / SEC; burn.low = Math.min(...h); burn.edge = waves(1);
  const tip = burn.mean < .02 ? 'Hold the foot just above the flame and turn it, so the whole rim heats evenly.' : burn.low > .8 ? 'Even all the way round. Take the first draw.' : burn.mean < .5 ? 'It is starting to catch. Keep turning.' : burn.low < .35 ? 'One side is still cold. Turn that side to the flame, or it will burn crooked.' : 'Nearly there. Even up the last dark patches.';
  if ($('#tip').textContent !== tip) $('#tip').textContent = tip; $('#first').disabled = burn.mean < .5;
  $('.dial .foot').setAttribute('transform', `rotate(${(burn.turn * 180 / Math.PI).toFixed(1)})`); $('.dial').classList.toggle('lit', burn.held); $$('.dial .ring path').forEach((p, i) => { const c = heatHex(h[i]); if (p.dataset.c !== c){ p.dataset.c = c; p.style.fill = c; } });
}
function firstDraw(){
  if (!burn.toast || burn.mean < .5) return; const e = waves(.20);
  Object.assign(burn, {toast:false, lit:true, ignite:1, x:.09, lastX:.09, ashFrom:0, glow:.5, pull:.8, held:false, heat:.1, heldFor:0, edge:e, base:e, puff:.9, exhale:1.3}); sound.exhale(1); renderSmoke(); $('#draw')?.focus({preventScroll:true});
}
/* An uneven light gets worse as it burns; a small one sorts itself out. */
function canoe(dt){
  const dx = Math.max(0, burn.x - burn.lastX); burn.lastX = burn.x; const b = burn.base || NOEDGE, amp = Math.hypot(...b); let k = 1;
  if (dx) k = amp > .035 ? Math.min(Math.exp(dx * .75), Math.max(1, .30 / amp)) : Math.exp(-dx * 2);
  if (burn.fix) k *= Math.exp(-dt * 1.1);
  burn.base = b.map(v => v * k); const s = Math.min(1, burn.x * .8 / Math.max(amp * k, 1e-4)); burn.edge = burn.base.map(v => v * s);
  // turn the long side to face the reader and the flame, and settle again afterwards
  const near = (a, to) => a + Math.atan2(Math.sin(to - a), Math.cos(to - a)); if (burn.fix) burn.turn = lerp(burn.turn, near(burn.turn, 1.15 - longSide().at), 1 - Math.exp(-dt * 4)); else burn.turn = lerp(burn.turn, near(burn.turn, 0), 1 - Math.exp(-dt * 1.2));
}
function light(){ Object.assign(burn, {toast:false, edge:NOEDGE, base:NOEDGE, turn:0, lastX:.02, fix:false, lit:true, ignite:0, x:.02, ashFrom:0, glow:0, pull:0, held:false, heat:.1, exhale:0}); sound.lighter(); renderSmoke(); }
function fresh(){ Object.assign(burn, {lit:false, toast:false, held:false, fix:false, edge:NOEDGE, base:NOEDGE, turn:0, mean:0}); fluid.clear(); renderSmoke(); }
function dropAsh(){
  const len = burn.x - burn.ashFrom; if (!burn.lit || len < .15) return; sound.tap();
  const m = new THREE.Mesh(cigar.ash.geometry, cigar.ashMat.clone()); m.material.onBeforeCompile = () => {}; m.material.emissive.set(0); m.material.transparent = true;
  cigar.ash.updateWorldMatrix(true, false); cigar.ash.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = true; scene.add(m); ashBits.push({m, vy:0, wz:.6 + Math.random(), life:0, r:cigar.P.R}); burn.ashFrom = burn.x - .04;
  while (ashBits.length > 4){ const o = ashBits.shift(); scene.remove(o.m); o.m.material.dispose(); }
}
function putFlame(p, k, time, s = 1){ flame.visible = true; flame.position.copy(p); flame.scale.set(1.25 * s, 1.35 * s * (1 + .05 * Math.sin(time * 17)), 1); ember.color.set('#ff9a4a'); flame.quaternion.copy(camera.quaternion); flame.material.uniforms.k.value = k; flame.material.uniforms.t.value = time; ember.intensity += k * 9 * s * s; }
const uvp = new THREE.Vector3();
const toUV = v => { uvp.copy(v).project(camera); return [uvp.x * .5 + .5, uvp.y * .5 + .5]; };
function smokeFrame(dt, time){
  burn.tk = clamp(burn.tk + (burn.toast ? dt / .9 : -dt / .9));
  const f = post.final.uniforms, at = beat > N - 1.35, here = at && burn.lit; ember.intensity = 0; ember.color.set('#ff5a1a'); flame.visible = false;
  ashBits.forEach(b => { b.m.visible = beat > N - 1.35; if (b.rest) return; b.vy -= 22 * dt; b.m.position.y += b.vy * dt; b.m.rotation.z += b.wz * dt; const fl = .30 + b.r * .85; if (b.m.position.y < fl){ b.m.position.y = fl; b.rest = true; } });
  if (burn.toast && at){
    heatFoot(dt); cigar.point('foot', V); const R = cigar.P.R; ember.position.copy(V).add(V2.set(-.5, -.1, .5)); ember.intensity = burn.mean * 1.2;
    burn.fk = clamp((burn.fk || 0) + (burn.held ? dt / .15 : -dt / .12)); if (burn.fk > 0) putFlame(V2.set(V.x - .06, V.y - R - .30, V.z + R * .38), burn.fk, time, .62);
    f.uSmoke.value = Math.min(1, f.uSmoke.value + dt * 2); const [x, y] = toUV(V), sc = 10 / cam.d; f.uEmber.value.set(x, y); f.uEmberC.value.set(1, .3, .06).multiplyScalar(burn.mean * .3);
    fluid.ink(x, y + .02, dt * burn.mean * (burn.held ? 16 : 6), .00004 * sc); fluid.push(x, y + .02, Math.sin(time * 1.1) * 1.4, 240 * dt, .0005 * sc); fluid.step(Math.min(dt, 1 / 40), time); f.tS.value = fluid.texture; return;
  }
  if (!here){ f.uSmoke.value = Math.max(0, f.uSmoke.value - dt * 2); if (!burn.lit) return; }
  if (here){
    const max = burnMax(), lit = beat > N - 1.02;
    if (burn.ignite < 1) { burn.ignite = Math.min(1, burn.ignite + dt / 3.4); burn.x = .02 + .06 * burn.ignite; }
    else if (burn.x < max) burn.x = Math.min(max, burn.x + dt * max / 150 * (1 + burn.pull * 7));
    burn.pull = clamp(burn.pull + (burn.held ? dt / 1.6 : -dt / .7)); burn.heat = clamp(burn.heat + (burn.held ? dt * .20 : -dt * .055), 0, 1.15); if (burn.held) burn.heldFor += dt;
    canoe(dt); if (burn.x - burn.ashFrom > 1.25) dropAsh();
    burn.glow = clamp(.24 * smooth(.3, 1, burn.ignite) + .03 * Math.sin(time * 2.3) + burn.pull * .8);
    cigar.point('burn', V); ember.position.copy(V).add(V2.set(0, .5, 1.1)); ember.intensity = burn.glow * 2.2;
    burn.fk = clamp((burn.fk || 0) + (burn.fix ? dt / .15 : -dt / .12)); if (burn.fk > 0 && burn.ignite >= 1) putFlame(V2.set(V.x + .02, V.y - .06, V.z + cigar.P.R + .14), burn.fk * .9, time, .62);
    if (burn.ignite < 1){ const k = smooth(0, .12, burn.ignite) * (1 - smooth(.82, 1, burn.ignite)); putFlame(V2.set(V.x - .34, V.y - .42, V.z + .12), k, time); burn.auto = k; } else burn.auto = 0;
    f.uSmoke.value = Math.min(1, f.uSmoke.value + dt * 2); f.uEmberC.value.set(1, .30, .06).multiplyScalar(burn.glow * .9);
    // smoke leaves the hot edge in thin sheets
    const scale = 10 / cam.d, [ux, uy] = toUV(V); f.uEmber.value.set(ux, uy); const live = lit ? 1 : 0;
    for (const [o, w] of [[-.16, 1], [.09, .7]]){ V2.copy(V).setX(V.x + o); const [x, y] = toUV(V2); fluid.ink(x + Math.sin(time * 1.7 + o * 40) * .002, y, dt * live * w * (17 * burn.ignite + 24 * smooth(.02, .4, burn.pull) * +!burn.held), .000028 * scale); fluid.push(x, y, Math.sin(time * .9 + o * 9) * 1.2, 260 * dt, .0005 * scale); }
    if (burn.exhale > 0){ burn.exhale -= dt; cigar.point('head', V); const [x, y] = toUV(V), k = burn.puff * smooth(0, .3, burn.exhale); fluid.push(x + .01, y, 420 * dt * k * 3, 90 * dt * k, .0016); fluid.ink(x + .012, y, dt * k * 15, .0004); }
    fluid.step(Math.min(dt, 1 / 40), time); f.tS.value = fluid.texture; renderSmoke();
  }
}
function hold(on){ if (!burn.lit || burn.ignite < 1) return; if (on && !burn.held){ burn.held = true; burn.heldFor = 0; } else if (!on && burn.held){ burn.held = false; if (burn.heldFor > .25){ burn.puff = clamp(burn.heldFor / 1.4, .35, 1); burn.exhale = 1.1; sound.exhale(burn.puff); } } }
function flameOn(on){ if (!burn.toast) return; if (on && !burn.held) sound.lighter(); burn.held = on; }
function touchUp(on){ on = on && burn.lit; if (on && !burn.fix) sound.lighter(); burn.fix = on; }

/* ---------- pointer ---------- */
const drag = {on:false}, mouse = {x:0, y:0};
canvas.addEventListener('pointerdown', e => { if (e.button) return; drag.on = true; drag.x = e.clientX; drag.y = e.clientY; drag.touch = e.pointerType === 'touch'; if (burn.toast && beat > N - 1.1) flameOn(true); canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging'); });
addEventListener('pointermove', e => {
  if (beat > N - 1.3 && burn.lit && fluid.V){ const dx = e.clientX - mouse.x, dy = e.clientY - mouse.y; if (Math.abs(dx) + Math.abs(dy) < 200) fluid.push(e.clientX / innerWidth, 1 - e.clientY / stage.clientHeight, clamp(dx * 1.6, -70, 70), clamp(-dy * 1.6, -70, 70), .0016); }
  mouse.x = e.clientX; mouse.y = e.clientY; if (dial.on){ const a = dialAngle(e), d = a - dial.a; burn.turn += Math.atan2(Math.sin(d), Math.cos(d)); dial.a = a; return; } if (!drag.on) return;
  if (burn.toast && beat > N - 1.1){ burn.turn += (e.clientX - drag.x + e.clientY - drag.y) * .016; drag.x = e.clientX; drag.y = e.clientY; return; }
  orbit.az -= (e.clientX - drag.x) * .0055; if (!drag.touch) orbit.el += (e.clientY - drag.y) * .004; orbit.el = clamp(orbit.el, -.5, .9); drag.x = e.clientX; drag.y = e.clientY;
});
const drop = () => { drag.on = false; canvas.classList.remove('dragging'); dial.on = false; flameOn(false); touchUp(false); hold(false); };
const dial = {on:false, a:0}, dialAngle = e => { const r = $('#dial').getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height * 56 / 136)); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop); addEventListener('blur', drop);
document.addEventListener('pointerdown', e => { if (e.button) return; if (e.target.closest('#draw')) hold(true); else if (e.target.closest('#fix')) touchUp(true); else if (e.target.closest('#dial')){ dial.on = true; dial.a = dialAngle(e); flameOn(true); } });
document.addEventListener('keydown', e => { if (e.target.id === 'draw' && (e.key === ' ' || e.key === 'Enter')){ e.preventDefault(); if (!e.repeat) hold(true); } });
document.addEventListener('keydown', e => {
  const press = e.key === ' ' || e.key === 'Enter', id = e.target.id;
  if (id === 'dial'){ if (press){ e.preventDefault(); flameOn(true); } const d = {ArrowRight:1, ArrowLeft:-1}[e.key]; if (d){ e.preventDefault(); burn.turn += d * .2; } }
  else if (id === 'fix' && press){ e.preventDefault(); touchUp(true); }
  else if (id === 'brandI' && e.key === 'Enter') e.target.blur();
});
document.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter'){ hold(false); flameOn(false); touchUp(false); } });
document.addEventListener('contextmenu', e => { if (e.target.closest('#draw, #dial, #fix')) e.preventDefault(); });

/* ---------- choices ---------- */
function changed(){ renderAnatomy(); save(); fresh(); queueRebuild(); renderTicket(); renderCuts(); syncSlice(); sizeNote(); }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.goto) return goto(d.goto);
  if (d.part !== undefined){ part = d.part || null; const lab = b.classList.contains('lbl'); return refocus(renderAnatomy, lab ? `#partC [data-part="${d.part}"]` : `[data-part="${d.part}"]`); }
  if (d.pick !== undefined){ pickId = d.pick || null; return refocus(renderAnatomy, `[data-pick="${d.pick}"]`); }
  if (d.act === 'splitCut'){ splitCut = !splitCut; return renderAnatomy(); }
  if (d.vitola){ const v = VITOLAS.find(x => x.id === d.vitola); Object.assign(S, {vitola:v.id, L:v.len, rg:v.rg, head:v.head}); return changed(); }
  if (d.wrapper){ S.wrapper = d.wrapper; return refocus(changed, `[data-wrapper="${d.wrapper}"]`); }
  if (d.binder){ S.binder = d.binder; return refocus(changed, `[data-binder="${d.binder}"]`); }
  if (d.country){ S.country = d.country; return refocus(changed, `[data-country="${d.country}"]`); }
  if (d.head){ S.head = d.head; custom(); return refocus(changed, `[data-head="${d.head}"]`); }
  if (d.tab){ S.tab = d.tab; save(); return refocus(renderTicket, `[data-tab="${d.tab}"]`); }
  if (d.blend){ const [id, by] = d.blend.split(':'); S.blend[id] = clamp((S.blend[id] || 0) + +by, 0, 4); return refocus(changed, `[data-blend="${d.blend}"]`); }
  if (d.cut){ S.cut = d.cut; save(); return refocus(renderCuts, `[data-cut="${d.cut}"]`); }
  if (d.act === 'light') light(); else if (d.act === 'toast') toast(); else if (d.act === 'first') firstDraw(); else if (d.act === 'share'){ S.tab = 'name'; renderTicket(); goto('yours'); } else if (d.act === 'copy') copyLink(); else if (d.act === 'poster') makePoster(); else if (d.act === 'savePoster') savePoster(); else if (d.act === 'sound') setSound(!sound.on); else if (d.act === 'tap') dropAsh(); else if (d.act === 'fresh') fresh();
});
const refocus = (fn, sel) => { fn(); $(sel)?.focus({preventScroll:true}); };
function custom(){ S.vitola = (VITOLAS.find(v => v.len === S.L && v.rg === S.rg && v.head === S.head) || {}).id || null; }

/* ---------- name it, send it, print it ---------- */
let sayT = 0, nameT = 0, posterBlob = null;
function say(msg){ const n = $('#notice'); n.textContent = msg; n.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { n.hidden = true; }, 5200); }
function named(raw){ S.brand = cleanName(raw) || BRAND; save(); $('#linkI').value = linkFor(S); clearTimeout(nameT); nameT = setTimeout(queueRebuild, 350); }
async function copyLink(){ const i = $('#linkI'); try{ await navigator.clipboard.writeText(i.value); say('Link copied'); }catch(e){ i.focus(); i.select(); say('Could not copy it for you. The link is selected, so copy it from there.'); } }
function takePoster(){
  clearTimeout(nameT); rebuild(); const W = 1080, H = 1350, keepB = beat, keep = {az:orbit.az, el:orbit.el}, sh = post.final.uniforms.uSmoke.value;
  orbit.az = orbit.el = 0; portrait = {w:W, h:H, shot:{id:'poster', set:'bench', side:'p', t:[.05, .2, 0], hw:2.35, hh:2.1, az:.86, el:.74, fov:20, ap:15, B:4}};
  try{ beat = idx('yours'); post.final.uniforms.uSmoke.value = 0; jump = 0; renderer.setPixelRatio(1); renderer.setSize(W, H, false); post.size(W, H); direct(beat, 12); scene.updateMatrixWorld(); direct(beat, 12); post.render(scene, camera, cam.d, cam.ap, 12);
    return drawPoster(canvas, {brand:S.brand, lines:[`${sizeName()}, ${fmtIn(S.L)} × ${S.rg}`, `${wrapper().name} wrapper, ${binder().name} binder`, PRIMINGS.filter(p => S.blend[p.id]).map(p => `${S.blend[p.id]} ${p.name.toLowerCase()}`).join(', '), `Rolled in ${S.country === 'Dominican Republic' ? 'the ' : ''}${S.country}`]});
  } finally { portrait = null; beat = keepB; Object.assign(orbit, keep); post.final.uniforms.uSmoke.value = sh; resize(); paint(0, performance.now() / 1000); }
}
async function makePoster(){
  const box = $('#posterBox'), c = takePoster(); posterBlob = await new Promise(r => c.toBlob(r, 'image/png')); if (!posterBlob) return say('The poster could not be made. Try again.');
  const img = new Image(); img.alt = `Poster of ${S.brand}`; img.src = c.toDataURL('image/jpeg', .9); const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.dataset.act = 'savePoster'; b.textContent = 'Save the poster';
  box.replaceChildren(img, b); await img.decode().catch(() => {}); box.scrollIntoView({block:'nearest'}); b.focus({preventScroll:true});
}
async function savePoster(){
  if (!posterBlob) return; const filename = `${S.brand.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'cigar'}-poster.png`;
  if (window.claude?.use){ // inside a Claude artifact, saving goes through the viewer
    const d = await window.claude.use('downloads'); if (!d) return say('Saving is off in this view. Press and hold the picture, or right-click it, to keep it.');
    try{ await d.save({filename, data:posterBlob}); }catch(e){ say('The poster was not saved.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(posterBlob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- sound ---------- */
async function setSound(on){ try{ await sound.set(on); }catch(e){ sound.on = false; say('This browser could not start the sound.'); } const b = $('#sound'); b.setAttribute('aria-pressed', sound.on); b.querySelector('span').textContent = sound.on ? 'Sound on' : 'Sound off'; }
document.addEventListener('visibilitychange', () => { if (sound.ctx && sound.on) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
let lastB = 4;
function listen(dt){
  const set = BEATS[Math.round(beat)].set, B = beat > idx('roll') && beat < idx('parts') ? lerp(BEATS[Math.floor(beat)].B, BEATS[Math.min(N - 1, Math.floor(beat) + 1)].B ?? 4, beat % 1) : lastB, v = dt ? Math.abs(B - lastB) / dt : 0; lastB = B;
  const at = beat > N - 1.35, k = at ? 1 : 0; sound.frame(dt, {field:set === 'field' ? 1 : 0, day:set === 'field' ? 0 : 1 - night, night, rustle:v < 8 ? v * 1.1 : 0, flame:k * Math.max(burn.fk || 0, burn.lit ? burn.auto || 0 : 0), char:burn.mean, draw:burn.lit ? k * burn.pull : 0, lit:burn.lit ? k : 0});
}
$('#mark').addEventListener('click', e => { e.preventDefault(); goto('top'); });
document.addEventListener('input', e => {
  const t = e.target; fill(t);
  if (t.id === 'brandI') named(t.value);
  else if (t.id === 'peelR') peelK = t.value / 1000;
  else if (t.id === 'sliceR'){ sliceK = t.value / 1000; syncSlice(); }
  else if (t.id === 'burnR'){ burn.ignite = 1; burn.x = Math.max(.08, t.value / 1000 * burnMax()); burn.lastX = Math.min(burn.lastX, burn.x); if (burn.x < burn.ashFrom + .03) burn.ashFrom = Math.max(0, burn.x - .7); if (burn.x - burn.ashFrom > 1.2) burn.ashFrom = burn.x - .9; }
  else if (t.id === 'lenR'){ S.L = +t.value; $('#lenO').textContent = fmtIn(S.L) + ' in'; custom(); save(); fresh(); queueRebuild(); }
  else if (t.id === 'rgR'){ S.rg = +t.value; $('#rgO').textContent = S.rg; custom(); save(); fresh(); queueRebuild(); }
});
document.addEventListener('change', e => { if (e.target.id === 'lenR' || e.target.id === 'rgR') changed(); });

/* ---------- frame ---------- */
let near = -1;
function chrome(b){
  const i = Math.round(b); if (i === near) return; near = i; const A = BEATS[i]; orbit.home = true;
  document.body.className = (A.night ? 'night' : 'day') + (A.side === 't' ? ' top' : ''); let nav = null; for (let k = 0; k <= i; k++) if (BEATS[k].nav) nav = BEATS[k].id;
  $$('#chapters button').forEach(x => x.setAttribute('aria-current', x.dataset.goto === nav)); $('#mark').classList.toggle('on', i > 0);
  const s = document.body.style, w = A.set === 'field' ? '214,208,170' : A.night ? '8,9,11' : '176,191,178'; s.setProperty('--k', A.side === 'c' ? .55 : A.side === 'y' ? 0 : 1); s.setProperty('--dir', A.side === 'r' ? '270deg' : A.side === 't' ? '180deg' : '90deg');
  s.setProperty('--wash', `rgba(${w},${A.night ? .74 : .80})`); s.setProperty('--wash2', `rgba(${w},${A.night ? .42 : .50})`);
}
let q = 1;
function resize(){
  const w = innerWidth, h = stage.clientHeight; if (!w || !h) return; const pr = STILL ? +(Q.get('pr') || 1) : Math.min(devicePixelRatio, 2) * q;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.q = q; post.size(renderer.domElement.width, renderer.domElement.height); fluid.size(w / h); measure();
}
function paint(dt, time){
  if (Math.abs(beat - idx('sizes')) < 1) rebuildLineup();
  const ez = STILL ? 1 : 1 - Math.exp(-dt * (reduced ? 40 : 3.6)), pv = cigar.face.pick.value; pcam = pcam ? mixShot(pcam, partShot(), ez) : partShot();
  if (pickId) pv.x = PRIMINGS.findIndex(p => p.id === pickId); pv.y = lerp(pv.y, pickId ? 1 : 0, ez); airK = lerp(airK, splitCut ? 1 : 0, ez);
  direct(beat, time); scene.updateMatrixWorld(); smokeFrame(dt, time); placeLabels(beat); chrome(beat); listen(dt);
  post.render(scene, camera, cam.d, cam.ap, time);
}
let last = 0, slow = 0, frames = 0;
function frame(now){
  requestAnimationFrame(frame);
  const ms = now - last, dt = Math.min(.05, ms / 1000); last = now; if (!dt) return;
  readScroll(); jump = Math.max(0, jump - dt * 1.6); if (jump > .6) beat = goal; else { const d = goal - beat; beat += Math.abs(d) < .0004 ? d : d * (1 - Math.exp(-dt * (reduced ? 40 : 8))); }
  if (!drag.on && orbit.home){ const k = Math.exp(-dt * 3); orbit.az *= k; orbit.el *= k; if (Math.abs(orbit.az) + Math.abs(orbit.el) < .002) orbit.home = false; }
  paint(dt, now / 1000);
  // hold the frame rate: give up pixels before smoothness
  if (++frames > 40 && ms < 400){ slow = slow * .95 + ms * .05; if (slow > 27 && q > .5){ q = Math.max(.5, q - .17); slow = 16; frames = 0; resize(); } }
}
function still(b = beat, time = 12){ beat = goal = b; const i = Math.round(b); scrollTo(0, spots[i].a + 2); paint(1 / 60, time); }
async function start(){
  try{ await Promise.all([document.fonts.load('78px "Goblin One"'), document.fonts.load('600 25px "Archivo"')]); }catch(e){}
  renderTicket(); renderCuts(); renderSmoke(); sizeNote(); leafTextures('wrapper'); rebuild(); renderAnatomy(); fill($('#peelR')); syncSlice(); resize(); new ResizeObserver(resize).observe(stage); addEventListener('resize', resize);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (STILL){ $('#loading').remove(); still(0); return; }
  // draw each place once behind the loading screen, so nothing compiles mid-scroll
  for (const b of [1, 6, 9.5, idx('layers'), idx('inside'), idx('split'), idx('sizes'), N - 1.2]){ beat = b; paint(0, 0); await new Promise(r => setTimeout(r)); }
  if (shared){ scrollTo(0, spots[idx('yours')].a + 2); say(`This is ${S.brand}. Change anything to make it your own.`); }
  readScroll(); beat = goal; paint(0, 0); last = performance.now(); requestAnimationFrame(frame); $('#loading').classList.add('done');
}
if (DEBUG || STILL) window.__app = {S, burn, sound, toast, firstDraw, touchUp, flameOn, takePoster, lag, orbit, still, light, hold, changed, BEATS, post, get cigar(){ return cigar; }, setSlice(v){ sliceK = v; }, idx, act(o){ if ('part' in o) part = o.part; if ('pick' in o) pickId = o.pick; if ('split' in o) splitCut = o.split; renderAnatomy(); }, run(n, b = N - 1){ beat = goal = b; scrollTo(0, spots[Math.round(b)].a + 2); for (let i = 0; i < n; i++){ simT += 1 / 40; if (i === n - 1) paint(1 / 40, simT); else { direct(beat, simT); smokeFrame(1 / 40, simT); } } }, info:() => renderer.info.render};
let simT = 20;
start().then(() => { document.documentElement.dataset.ready = '1'; });
