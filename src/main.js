import * as THREE from 'three';
import { VITOLAS, HEADS, WRAPPERS, BINDERS, COUNTRIES, TOP50, PRIMINGS, PARTS, STAGES, CUTS, THIRDS, SMOKE_FACTS } from './data.js';
import { Cigar, makeProfile } from './cigar.js';
import { buildPlant } from './plant.js';
import { Smoke } from './smoke.js';
import { studioEnvironment, leafTextures } from './textures.js';

const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmtIn = n => { const w = Math.floor(n + 1e-6), i = Math.round((n - w) * 8), fr = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][i % 8]; return i === 8 ? String(w + 1) : (w || !fr ? w : '') + fr; };

const CHAPTERS = [
  {id:'leaf', name:'Leaf'}, {id:'blend', name:'Blend'}, {id:'anatomy', name:'Anatomy'}, {id:'smoke', name:'Smoke'}, {id:'lineup', name:'Line-up'}
];

/* ---------- state ---------- */
const KEY = 'cigar-anatomy.v2';
const S = {chapter:'anatomy', vitola:'robusto', L:5, rg:50, head:'round', wrapper:'habano', binder:'nicaragua', blend:{volado:1, seco:3, viso:2, ligero:1}, country:'Nicaragua', labels:true, cut:'straight', tab:'size'};
try{ const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.assign(S, saved, {blend:Object.assign({}, S.blend, saved.blend)}); }catch(e){}
if (!CHAPTERS.some(c => c.id === S.chapter)) S.chapter = 'anatomy';
const save = () => { try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){} };
const wrapper = () => WRAPPERS.find(w => w.id === S.wrapper) || WRAPPERS[6];
const binder = () => BINDERS.find(b => b.id === S.binder) || BINDERS[1];
const vitola = () => VITOLAS.find(v => v.id === S.vitola);
const sizeName = () => vitola()?.name || 'Custom';
const leafCount = () => PRIMINGS.reduce((n, p) => n + (S.blend[p.id] || 0), 0);
const smokeMins = () => vitola()?.mins || Math.round(S.L * S.rg * .21);

let explode = 0, tween = null, sliceOn = false, sliceX = 2, selPart = null, selPriming = null;
const burn = {lit:false, ignite:0, x:0, ashFrom:0, boost:0, heat:0, playing:false};

/* ---------- renderer ---------- */
const canvas = $('#c'), stage = $('#stage');
let renderer;
try{ renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true, powerPreference:'high-performance'}); }
catch(e){ const l = $('#loading'); l.classList.add('failed'); l.textContent = 'This browser could not start WebGL, so the cigar cannot be drawn. Try another browser or turn on hardware acceleration.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
const scene = new THREE.Scene();
scene.environment = studioEnvironment(renderer); scene.environmentIntensity = .85;
const camera = new THREE.PerspectiveCamera(24, 1, .1, 300);
const key = new THREE.DirectionalLight(0xfff1df, 2.1);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 14; key.shadow.blurSamples = 20; key.shadow.bias = -.0006;
Object.assign(key.shadow.camera, {left:-11, right:11, top:11, bottom:-11, near:.5, far:50});
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xffcf9a, 1.1); rim.position.set(4, 3, -9); scene.add(rim);
const emberLight = new THREE.PointLight(0xff5a1a, 0, 6, 1.6); scene.add(emberLight);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.ShadowMaterial({opacity:.5}));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const root = new THREE.Group(); scene.add(root);
const holder = new THREE.Group(), lineup = new THREE.Group(); root.add(holder, lineup);
const plant = buildPlant(); plant.group.scale.setScalar(1.05); root.add(plant.group);
const smoke = new Smoke(); scene.add(smoke.points);
let cigar = null, lineCigars = [];
const ashBits = [];

const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const HOMES = {anatomy:Q(.3, .52, .04), apart:Q(.03, .1, 0), slice:Q(.2, 1.0, .02), blend:Q(.24, .38, .03), smoke:Q(.2, .62, -.05), smokeHead:Q(.16, -.82, .04), lineup:Q(0, -.22, 0), leaf:Q(0, -.5, 0)};
const homeKey = () => S.chapter === 'anatomy' ? (sliceOn ? 'slice' : explode > .3 ? 'apart' : 'anatomy') : S.chapter === 'smoke' && !burn.lit ? 'smokeHead' : S.chapter;
let qTarget = HOMES[homeKey()].clone(), grabbed = false, zoom = 1, dist = 30, lastHome = homeKey();
root.quaternion.copy(qTarget);
const upright = () => S.chapter === 'lineup' || S.chapter === 'leaf';

/* ---------- build ---------- */
function params(v){
  return {L:v ? v.len : S.L, rg:v ? v.rg : S.rg, head:v ? v.head : S.head, wrapper:wrapper(), binderHex:binder().hex, blend:S.blend, name:v ? v.name : sizeName(), country:S.country};
}
function rebuild(){
  if (cigar){ holder.remove(cigar.group); cigar.dispose(); }
  cigar = new Cigar(params());
  cigar.group.position.x = -S.L / 2; holder.add(cigar.group);
  applyChapterToCigar(); updateNow();
}
function rebuildLineup(){
  lineCigars.forEach(c => { lineup.remove(c.group); c.dispose(); }); lineCigars = [];
  const order = [...VITOLAS].sort((a, b) => a.len - b.len || a.rg - b.rg), gap = 1.12;
  order.forEach((v, i) => {
    const c = new Cigar(params(v), {lite:true});
    c.group.rotation.z = Math.PI / 2; c.group.position.set((i - (order.length - 1) / 2) * gap, 0, 0);
    c.group.traverse(o => { o.userData.vitola = v.id; }); c.vitola = v;
    lineup.add(c.group); lineCigars.push(c);
  });
}
let queued = false;
function queueRebuild(){ if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; rebuild(); if (S.chapter === 'lineup') rebuildLineup(); else lineupStale = true; }); }
let lineupStale = true;

function applyChapterToCigar(){
  if (!cigar) return;
  const ch = S.chapter;
  cigar.setBurn(null); cigar.setCut(ch === 'smoke' ? S.cut : 'none');
  cigar.setExplode(ch === 'anatomy' ? explode : 0);
  cigar.setSlice(ch === 'anatomy' && sliceOn ? sliceX : null);
  if (ch === 'smoke' && burn.lit) cigar.setBurn(burn.x, burn.ashFrom, .4, 0);
}
function burnMax(){ return cigar.P.bandX - .31 - .3; }

/* ---------- chapters ---------- */
function setChapter(id){
  if (S.chapter === 'smoke' && id !== 'smoke'){ Object.assign(burn, {lit:false, ignite:0, x:0, ashFrom:0, boost:0, heat:0, playing:false}); smoke.clear(); }
  S.chapter = id; save(); selPart = selPriming = null; tween = null;
  ashBits.splice(0).forEach(b => { scene.remove(b.m); b.m.material.dispose(); });
  if (id !== 'anatomy'){ sliceOn = false; }
  if (id === 'lineup' && lineupStale){ rebuildLineup(); lineupStale = false; }
  holder.visible = id === 'blend' || id === 'anatomy' || id === 'smoke'; lineup.visible = id === 'lineup'; plant.group.visible = id === 'leaf';
  plant.highlight(null);
  applyChapterToCigar(); goHome(); zoom = 1;
  renderChapters(); renderTools(); renderDock(); renderPanel(); notice('');
  $('#panel').scrollTop = 0;
}
function goHome(){ qTarget = HOMES[homeKey()].clone(); grabbed = false; lastHome = homeKey(); }
function renderChapters(){
  $('#chapters').innerHTML = CHAPTERS.map(c => `<button type="button" data-chapter="${c.id}" aria-current="${c.id === S.chapter}">${c.name}</button>`).join('');
}
function updateNow(){ $('#now').textContent = `${sizeName()}, ${fmtIn(S.L)} × ${S.rg}, ${wrapper().name} wrapper, rolled in ${S.country}`; }
function renderTools(){
  const t = [];
  if (S.chapter === 'anatomy') t.push(`<button class="tool" type="button" data-act="slice" aria-pressed="${sliceOn}">Slice it open</button>`);
  t.push(`<button class="tool" type="button" data-act="labels" aria-pressed="${S.labels}">Labels</button>`, `<button class="tool" type="button" data-act="reset">Reset view</button>`);
  $('#tools').innerHTML = t.join('');
}
let noticeT;
function notice(msg, ms = 4200){ const n = $('#notice'); clearTimeout(noticeT); n.hidden = !msg; n.textContent = msg; if (msg) noticeT = setTimeout(() => { n.hidden = true; }, ms); }

/* ---------- dock ---------- */
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>', BACK = '<svg viewBox="0 0 24 24"><path d="M17 4v16L4 12z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
function renderDock(){
  const d = $('#dock'), ch = S.chapter;
  d.hidden = !(ch === 'anatomy' || ch === 'smoke');
  if (ch === 'anatomy' && sliceOn){
    d.innerHTML = `<div class="dock-row"><div class="dock-main"><div class="dock-head"><b>Cross-section</b><span id="dockHint"></span></div>
      <input type="range" id="sliceRange" min="${.25}" max="${(S.L - .35).toFixed(2)}" step=".01" value="${sliceX}" aria-label="Where to slice, in inches from the foot"></div></div>`;
  } else if (ch === 'anatomy'){
    d.innerHTML = `<div class="dock-row"><button class="round" type="button" data-act="play" id="playBtn" aria-label="Take the cigar apart">${PLAY}</button>
      <div class="dock-main"><div class="dock-head"><b id="dockName"></b><span id="dockHint"></span></div>
      <input type="range" id="explodeRange" min="0" max="1000" value="${Math.round(explode * 1000)}" aria-label="Take the cigar apart">
      <div class="ticks">${STAGES.map((s, i) => `<button type="button" data-stage="${i}">${['Whole', 'Band and cap', 'Wrapper', 'Binder', 'Filler'][i]}</button>`).join('')}</div></div></div>`;
  } else if (ch === 'smoke'){
    d.innerHTML = `<div class="dock-row"><button class="round fire" type="button" data-act="light" id="lightBtn" aria-label="Light the cigar">${PLAY}</button>
      <div class="dock-main"><div class="dock-head"><b id="dockName"></b><span id="dockHint"></span></div>
      <input type="range" id="burnRange" min="0" max="1000" value="0" aria-label="How far the cigar has burned" disabled>
      <div class="thirds">${THIRDS.map(t => `<span>${t.name}</span>`).join('')}</div></div></div>
      <div class="dock-acts"><button class="btn primary" type="button" data-act="puff" id="puffBtn" disabled>Take a puff</button><button class="btn" type="button" data-act="tap" id="tapBtn" disabled>Tap the ash</button>
      <button class="btn" type="button" data-act="relight" id="againBtn" hidden>Start a fresh one</button>
      <div class="pace" id="pace"><span id="paceText">Pace</span><i></i></div></div>`;
  }
  syncDock();
}
function fill(el){ if (el) el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); }
function syncDock(){
  const ch = S.chapter;
  if (ch === 'anatomy' && sliceOn){
    const r = $('#sliceRange'); fill(r);
    $('#dockHint').textContent = `${sliceX.toFixed(1)} in from the foot`;
  } else if (ch === 'anatomy'){
    const r = $('#explodeRange'); if (!r) return;
    if (document.activeElement !== r || tween) r.value = Math.round(explode * 1000); fill(r);
    let si = 0; STAGES.forEach((s, i) => { if (explode >= s.at - .06) si = i; });
    $('#dockName').textContent = STAGES[si].name; $('#dockHint').textContent = STAGES[si].hint;
    document.querySelectorAll('.ticks button').forEach((b, i) => b.classList.toggle('on', i === si));
    const pb = $('#playBtn'), fwd = explode < .5; pb.innerHTML = fwd ? PLAY : BACK; pb.setAttribute('aria-label', fwd ? 'Take the cigar apart' : 'Put the cigar back together');
  } else if (ch === 'smoke'){
    const r = $('#burnRange'); if (!r) return;
    const k = burn.x / burnMax(), done = burn.lit && k >= .999;
    r.disabled = !burn.lit; if (document.activeElement !== r || burn.playing) r.value = Math.round(k * 1000); fill(r);
    const mins = smokeMins(), third = Math.min(2, Math.floor(k * 3));
    $('#dockName').textContent = !burn.lit ? 'Unlit' : burn.ignite < 1 ? 'Toasting the foot' : done ? 'Down to the band' : THIRDS[third].name;
    $('#dockHint').textContent = !burn.lit ? `About ${mins} minutes of smoking` : `${Math.round(k * mins)} of about ${mins} min`;
    document.querySelectorAll('.thirds span').forEach((s, i) => s.classList.toggle('on', burn.lit && i === third));
    const lb = $('#lightBtn'); lb.innerHTML = burn.lit && burn.playing ? PAUSE : PLAY; lb.setAttribute('aria-label', !burn.lit ? 'Light the cigar' : burn.playing ? 'Pause' : 'Keep smoking');
    $('#puffBtn').disabled = !burn.lit || done; $('#tapBtn').disabled = !burn.lit || burn.x - burn.ashFrom < .15; $('#againBtn').hidden = !done;
    const pace = $('#pace'), hot = burn.heat > .72; pace.style.setProperty('--heat', Math.round(clamp(burn.heat) * 100) + '%'); pace.classList.toggle('hot', hot);
    $('#paceText').textContent = hot ? 'Running hot' : 'Pace';
  }
}
function animateExplode(to, ms){ tween = {from:explode, to, t0:null, ms:ms ?? 900 + Math.abs(to - explode) * 2600}; }
function setExplode(e){
  const before = homeKey();
  explode = clamp(e); cigar.setExplode(explode);
  if (homeKey() !== before && !grabbed) goHome();
  syncDock();
}

/* ---------- panel ---------- */
function silhouette(v, hex){
  const P = makeProfile(v.head, v.len, v.rg / 128), k = 15.5, pts = [];
  for (let i = 0; i <= 28; i++){ const x = v.len * i / 28; pts.push([x * k, P.r(x) * k]); }
  const top = pts.map(p => `${p[0].toFixed(1)},${(10 - p[1]).toFixed(1)}`), bot = pts.reverse().map(p => `${p[0].toFixed(1)},${(10 + p[1]).toFixed(1)}`);
  return `<svg class="sil" viewBox="0 0 124 20" aria-hidden="true"><polygon points="${top.join(' ')} ${bot.join(' ')}" fill="${hex}"/></svg>`;
}
function blendBar(){
  return `<div class="blendbar" aria-hidden="true">${PRIMINGS.map(p => S.blend[p.id] ? `<i style="flex:${S.blend[p.id]};background:${p.hex}"></i>` : '').join('')}</div>`;
}
function blendNote(){
  const b = S.blend, n = leafCount();
  if (b.ligero / n >= .34) return 'Heavy on ligero: more power and a slower burn.';
  if ((b.volado + b.seco) / n >= .75) return 'Mostly volado and seco: milder, and it burns easily.';
  if ((b.viso + b.ligero) / n >= .5) return 'Leaning on the upper leaves: richer and stronger.';
  return 'A balanced bunch: volado to keep it burning, seco for aroma, viso and ligero for strength.';
}
const panels = {
  leaf(){
    const sel = selPriming, n = leafCount();
    return `<h2>The leaf decides the cigar</h2>
      <p>Leaf position on the plant changes strength: leaves higher on the plant get more sun and are stronger. Each position is picked, or primed, separately.</p>
      <ul class="rows">${[...PRIMINGS].reverse().map(p => `<li><button class="row" type="button" data-priming="${p.id}" aria-expanded="${sel === p.id}">
        <i class="dot" style="background:${p.hex}"></i><span><b>${p.name}</b><small>${p.where}</small></span><span class="end">${S.blend[p.id] || 0} of ${n}</span></button>
        ${sel === p.id ? `<div class="more"><p>${p.text}</p><p class="quiet">${S.blend[p.id] || 0} of the ${n} filler leaves in your cigar come from here.</p></div>` : ''}</li>`).join('')}</ul>
      <h3>In your filler</h3>${blendBar()}<p class="quiet">${blendNote()}</p>
      <p><button class="btn" type="button" data-go="blend:filler">Change the blend</button></p>`;
  },
  blend(){
    const tabs = [['size', 'Size'], ['wrapper', 'Wrapper'], ['filler', 'Filler'], ['origin', 'Origin']];
    const head = `<h2>Roll a different cigar</h2><div class="subtabs" role="tablist">${tabs.map(t => `<button type="button" role="tab" data-tab="${t[0]}" aria-selected="${S.tab === t[0]}">${t[1]}</button>`).join('')}</div>`;
    return head + panels['blend_' + S.tab]();
  },
  blend_size(){
    const v = vitola(), w = wrapper();
    return `<p class="rule">More length means more time; more ring gauge means cooler, milder-feeling smoke.</p>
      <ul class="rows">${VITOLAS.map(x => `<li><button class="row" type="button" data-vitola="${x.id}" aria-pressed="${S.vitola === x.id}">${silhouette(x, w.hex)}<span><b>${x.name}</b><small>${x.fam}</small></span><span class="end">${fmtIn(x.len)} × ${x.rg}</span></button></li>`).join('')}</ul>
      <p class="quiet" style="margin-top:8px">Drawn to scale. Parejos are straight-sided; figurados are tapered. Exact sizes vary by brand.</p>
      <h3>${v ? v.name : 'Custom size'}</h3>
      <dl class="facts"><dt>Length</dt><dd>${fmtIn(S.L)} in (${Math.round(S.L * 25.4)} mm)</dd>
        <dt>Ring gauge</dt><dd>${S.rg}, which is ${(S.rg / 64).toFixed(2)} in across (${(S.rg / 64 * 25.4).toFixed(1)} mm)</dd>
        ${v && v.time ? `<dt>Smoke time</dt><dd>${v.time}</dd>` : ''}</dl>
      ${v ? `<p>${v.note}.${v.src ? ' <span class="quiet">A typical size; the study guide does not list it.</span>' : ''}</p>` : ''}
      <h3>Or set your own</h3>
      <div class="field"><label for="lenR">Length</label><input type="range" id="lenR" min="4" max="8.5" step=".125" value="${S.L}"><output id="lenO">${fmtIn(S.L)} in</output></div>
      <div class="field"><label for="rgR">Ring gauge</label><input type="range" id="rgR" min="32" max="64" step="1" value="${S.rg}"><output id="rgO">${S.rg}</output></div>
      <p class="quiet" style="margin:10px 0 6px">Head shape</p>
      <div class="chips">${HEADS.map(h => `<button class="chip" type="button" data-head="${h.id}" aria-pressed="${S.head === h.id}">${h.name}</button>`).join('')}</div>`;
  },
  blend_wrapper(){
    const w = wrapper();
    return `<p>The wrapper is the outer leaf: the biggest contributor to visible flavor and color.</p>` +
      ['Light', 'Medium', 'Dark'].map(sh => `<p class="shade">${sh}</p><ul class="rows">${WRAPPERS.filter(x => x.shade === sh).map(x => `<li><button class="row" type="button" data-wrapper="${x.id}" aria-pressed="${w.id === x.id}">
        <i class="sw" style="background:${x.hex}"></i><span><b>${x.name}</b><small>${x.flavor}</small></span></button>
        ${w.id === x.id ? `<div class="more"><p>${x.what}.</p><p class="quiet">Grown: ${x.grown}.</p></div>` : ''}</li>`).join('')}</ul>`).join('');
  },
  blend_filler(){
    const n = leafCount();
    return `<p>Filler drives most of the flavor. It is a blend of leaves from different positions on the plant, folded accordion-style so air can flow.</p>
      <h3>Filler leaves</h3>
      <ul class="rows">${[...PRIMINGS].reverse().map(p => { const c = S.blend[p.id] || 0; return `<li><div class="row"><i class="dot" style="background:${p.hex}"></i><span><b>${p.name}</b><small>${p.where}. ${p.text}</small></span>
        <span class="step"><button type="button" data-blend="${p.id}:-1" aria-label="One less ${p.name} leaf" ${c <= 0 || n <= 3 ? 'disabled' : ''}>−</button><output>${c}</output><button type="button" data-blend="${p.id}:1" aria-label="One more ${p.name} leaf" ${c >= 4 || n >= 8 ? 'disabled' : ''}>+</button></span></div></li>`; }).join('')}</ul>
      ${blendBar()}<p class="quiet">${n} leaves. ${blendNote()}</p>
      <h3>Binder</h3><p>Holds the filler together and affects how the cigar burns.</p>
      <div class="chips">${BINDERS.map(b => `<button class="chip" type="button" data-binder="${b.id}" aria-pressed="${S.binder === b.id}">${b.name}</button>`).join('')}</div>
      <p style="margin-top:18px"><button class="btn" type="button" data-go="anatomy:apart">Take it apart to see the leaves</button></p>`;
  },
  blend_origin(){
    const c = COUNTRIES.find(x => x.id === S.country), list = TOP50.filter(t => t[1].includes(S.country));
    return `<p>Where the cigar is rolled. The band on the model changes with it.</p>
      <ul class="rows">${COUNTRIES.map(x => `<li><button class="row" type="button" data-country="${x.id}" aria-pressed="${S.country === x.id}"><i class="sw" style="background:${x.band[0]};border-radius:2px"></i><span><b>${x.id}</b><small>${x.profile}</small></span></button>
        ${S.country === x.id ? `<div class="more"><p>${x.known.replace(/\.$/, '')}.</p></div>` : ''}</li>`).join('')}</ul>
      <h3>Cigars from ${c.id} to know</h3><ul class="cigars">${list.map(t => `<li>${t[0]}<span>${t[2]}</span></li>`).join('')}</ul>
      <p class="quiet" style="margin-top:12px">From the study guide's top 50. Every name here belongs to its maker; the band on the model is made up.</p>`;
  },
  anatomy(){
    const order = ['head', 'cap', 'band', 'wrapper', 'binder', 'filler', 'foot'];
    return `<h2>${sliceOn ? 'Sliced clean through' : 'Three leaves and a band'}</h2>
      <p>${sliceOn ? 'Slide the cut along the cigar. The dark outer ring is the wrapper, the ring inside it is the binder, and the folds in the middle are the filler leaves.' : 'Drag the slider under the cigar to take it apart in the order it was built, backwards. Pick any part, here or on the cigar, to read about it.'}</p>
      <ul class="rows">${order.map(id => `<li><button class="row" type="button" data-part="${id}" aria-expanded="${selPart === id}"><span></span><span><b>${PARTS[id].name}</b></span></button>
        ${selPart === id ? `<div class="more">${PARTS[id].text.map(t => `<p>${t}</p>`).join('')}${partContext(id)}</div>` : ''}</li>`).join('')}</ul>
      <h3>This cigar</h3>
      <dl class="facts"><dt>Size</dt><dd>${sizeName()}, ${fmtIn(S.L)} × ${S.rg}</dd><dt>Wrapper</dt><dd>${wrapper().name}</dd><dt>Binder</dt><dd>${binder().name}</dd><dt>Filler</dt><dd>${PRIMINGS.filter(p => S.blend[p.id]).map(p => `${S.blend[p.id]} ${p.name.toLowerCase()}`).join(', ')}</dd><dt>Rolled in</dt><dd>${S.country}</dd></dl>
      <p><button class="btn" type="button" data-go="blend:size">Roll a different one</button></p>`;
  },
  smoke(){
    const k = burn.lit ? burn.x / burnMax() : 0, third = Math.min(2, Math.floor(k * 3)), tapered = S.head !== 'round';
    return `<h2>Cut it, toast it, take your time</h2>
      <h3 style="margin-top:14px">The cut</h3>
      <ul class="rows">${CUTS.filter(c => c.id !== 'none').map(c => `<li><button class="row" type="button" data-cut="${c.id}" aria-pressed="${S.cut === c.id}" ${burn.lit ? 'disabled' : ''}><span></span><span><b>${c.name}</b><small>${c.text}</small></span></button></li>`).join('')}</ul>
      <p class="quiet" style="margin-top:8px">${burn.lit ? 'The cut is made. Start a fresh cigar to try another.' : tapered ? 'This head is tapered, so the guide points you to a punch.' : S.rg >= 54 ? 'This is a thick cigar, so the guide points you to a V-cut.' : 'Straight is the default for most cigars.'}</p>
      <h3>Lighting</h3>
      <p>Hold the foot an inch from the flame and rotate it to toast the edge evenly. Then draw gently while still rotating until the foot glows evenly.</p>
      <div class="third" id="thirdBox">${burn.lit ? `<b>${THIRDS[third].name}</b><p>${THIRDS[third].text}</p>` : ''}</div>
      <h3>While it burns</h3><ul class="tips">${SMOKE_FACTS.map(f => `<li>${f}</li>`).join('')}</ul>`;
  },
  lineup(){
    const rows = [...VITOLAS].sort((a, b) => a.mins - b.mins);
    return `<h2>Twelve sizes, side by side</h2>
      <p class="rule">More length means more time; more ring gauge means cooler, milder-feeling smoke.</p>
      <p>All twelve are drawn to the same scale, shortest on the left. Pick one to roll it.</p>
      <h3>How long each one lasts</h3>
      <ul class="times">${rows.map(v => { const m = v.time.match(/(\d+)–(\d+)/); return `<li><button class="time" type="button" data-vitola="${v.id}" aria-pressed="${S.vitola === v.id}"><span>${v.name}</span>
        <span class="track">${m ? `<i style="left:${m[1] / 1.2}%;width:${(m[2] - m[1]) / 1.2}%"></i><em style="${m[2] > 70 ? `right:${100 - m[1] / 1.2}%;padding:0 6px 0 0` : `left:${m[2] / 1.2}%`}">${v.time}</em>` : `<em style="left:0;padding:0">Varies by brand</em>`}</span></button></li>`; }).join('')}</ul>
      <div class="axis"><span>0</span><span>1 hour</span><span>2 hours</span></div>`;
  }
};
function partContext(id){
  if (id === 'wrapper') return `<p class="quiet">On this cigar: ${wrapper().name}. ${wrapper().flavor}.</p>`;
  if (id === 'binder') return `<p class="quiet">On this cigar: ${binder().name}.</p>`;
  if (id === 'filler') return `<p class="quiet">On this cigar: ${leafCount()} leaves. ${blendNote()}</p>`;
  if (id === 'band') return `<p class="quiet">Milla Alta is a made-up marque for this model.</p>`;
  return '';
}
function renderPanel(){ $('#panel').innerHTML = panels[S.chapter](); document.querySelectorAll('.panel input[type=range]').forEach(fill); }

/* ---------- labels ---------- */
const labelsEl = $('#labels'), leaders = $('#leaders'), live = new Map(), V = new THREE.Vector3(), V2 = new THREE.Vector3();
const NS = 'http://www.w3.org/2000/svg';
function label(id, text, world, dx, dy, o = {}){
  let L = live.get(id);
  if (!L){
    const el = document.createElement('div'); el.className = 'lbl'; labelsEl.append(el);
    const line = document.createElementNS(NS, 'line'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 2.5); leaders.append(line, dot);
    L = {el, line, dot, text:null}; live.set(id, L);
  }
  L.used = true;
  const cls = 'lbl' + (o.cls ? ' ' + o.cls : '');
  if (L.text !== text || L.cls !== cls){ L.el.innerHTML = text; L.text = text; L.el.className = L.cls = cls; L.w = L.el.offsetWidth; }
  V2.copy(world).project(camera);
  const w = stage.clientWidth, h = stage.clientHeight, ax = (V2.x * .5 + .5) * w, ay = (-V2.y * .5 + .5) * h, lx = ax + dx, ly = ay + dy;
  const pad = o.center ? 0 : dx < 0 ? -6 : 6, left = clamp(lx + pad - (o.center ? L.w / 2 : dx < 0 ? L.w : 0), 4, Math.max(4, w - L.w - 4));
  L.el.style.transform = `translate(${left.toFixed(1)}px,${ly.toFixed(1)}px) translate(0,${o.center ? '0' : '-50%'})`;
  const showLine = !o.noLine;
  L.line.style.display = L.dot.style.display = showLine ? '' : 'none';
  if (showLine){ L.line.setAttribute('x1', ax); L.line.setAttribute('y1', ay); L.line.setAttribute('x2', lx); L.line.setAttribute('y2', ly); L.dot.setAttribute('cx', ax); L.dot.setAttribute('cy', ay); }
}
let dimEls = null;
function dimension(a, b, text){
  if (!dimEls){ dimEls = [0, 1, 2].map(() => { const l = document.createElementNS(NS, 'line'); l.setAttribute('class', 'dim'); leaders.append(l); return l; }); }
  const w = stage.clientWidth, h = stage.clientHeight, pa = a.clone().project(camera), pb = b.clone().project(camera);
  const ax = (pa.x * .5 + .5) * w, ay = (-pa.y * .5 + .5) * h, bx = (pb.x * .5 + .5) * w, by = (-pb.y * .5 + .5) * h, len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len * 6, ny = (bx - ax) / len * 6;
  const set = (l, x1, y1, x2, y2) => { l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); l.style.display = ''; };
  set(dimEls[0], ax, ay, bx, by); set(dimEls[1], ax - nx, ay - ny, ax + nx, ay + ny); set(dimEls[2], bx - nx, by - ny, bx + nx, by + ny);
  label('dim', text, a.clone().lerp(b, .5), 0, 10, {noLine:true, center:true});
}
function placeLabels(){
  live.forEach(L => { L.used = false; });
  if (dimEls) dimEls.forEach(l => { l.style.display = 'none'; });
  const ch = S.chapter, narrow = stage.clientWidth < 620, k = narrow ? .6 : 1;
  if (S.labels && cigar){
    const pt = n => cigar.point(n, V), P = cigar.P, on = id => ({cls:selPart === id ? 'on' : ''});
    if (ch === 'anatomy' && sliceOn){
      const r = P.r(sliceX), m = cigar.group.matrixWorld, at = (f, a) => V.set(sliceX, Math.cos(a) * r * f, Math.sin(a) * r * f).applyMatrix4(m);
      label('wrapper', 'Wrapper', at(.985, -.5), -70 * k, -46 * k, on('wrapper')); label('binder', 'Binder', at(.93, -1.9), -76 * k, 10, on('binder')); label('filler', 'Filler', at(.3, 2.2), -60 * k, 62 * k, on('filler'));
    } else if (ch === 'anatomy'){
      const E = explode;
      if (E < .12){ label('head', 'Head', pt('head'), 44 * k, 26 * k, on('head')); label('foot', 'Foot', pt('foot'), -40 * k, 44 * k, on('foot')); label('filler', 'Filler', pt('filler'), -64 * k, -12, on('filler')); }
      label('cap', 'Cap', pt('cap'), 30 * k, -52 * k, on('cap')); label('band', 'Band', pt('band'), 6, -62 * k, on('band'));
      label('wrapper', 'Wrapper', pt('wrapper'), -18 * k, -64 * k, on('wrapper'));
      if (E > .52) label('binder', 'Binder', pt('binder'), -70 * k, -30 * k, on('binder'));
      if (E > .86){ const seen = new Set(); cigar.leaves.forEach(l => { if (seen.has(l.pr.id)) return; seen.add(l.pr.id); V.fromBufferAttribute(l.mesh.geometry.attributes.position, l.tip).applyMatrix4(l.mesh.matrixWorld); label('p' + l.pr.id, narrow ? l.pr.name : `${l.pr.name}<small>${l.pr.where}</small>`, V, -84 * k, 0); }); }
    } else if (ch === 'blend'){
      const m = cigar.group.matrixWorld, y = -P.R - .3;
      dimension(new THREE.Vector3(0, y, 0).applyMatrix4(m), new THREE.Vector3(P.L, y, 0).applyMatrix4(m), `${fmtIn(P.L)} in long`);
      label('ring', `${S.rg} ring<small>${(S.rg / 64).toFixed(2)} in across</small>`, V.set(0, P.footR, 0).applyMatrix4(m), -50 * k, -44 * k);
    } else if (ch === 'smoke' && burn.lit){
      label('ember', burn.ignite < 1 ? 'Toasting the edge' : 'Burn line', pt('burn').add(V2.set(0, P.R, 0).applyQuaternion(root.quaternion)), 22, -58 * k);
      if (cigar.ash.visible && burn.x - burn.ashFrom > .3) label('ash', `Ash<small>${(burn.x - burn.ashFrom).toFixed(1)} in</small>`, pt('ashTip'), -54 * k, 34 * k);
    }
  }
  if (S.labels && ch === 'leaf'){
    [...PRIMINGS].forEach(p => { label('z' + p.id, `${p.name}<small>${p.where}</small>`, plant.zonePoint(p.id, V).add(V2.set(-1.9, 0, 0)), narrow ? -6 : -70, 0, {cls:selPriming === p.id ? 'on' : '', noLine:narrow}); });
  }
  if (ch === 'lineup'){
    lineCigars.forEach(c => { if (narrow && S.vitola !== c.vitola.id) return; V.set(c.group.position.x, -.25, 0).applyMatrix4(lineup.matrixWorld); label('l' + c.vitola.id, `${narrow ? c.vitola.name : c.vitola.name.replace(' ', '<br>')}<small>${fmtIn(c.vitola.len)} × ${c.vitola.rg}</small>`, V, 0, 8, {noLine:true, center:true, cls:'name' + (S.vitola === c.vitola.id ? ' on' : '')}); });
  }
  live.forEach((L, id) => { if (!L.used){ L.el.remove(); L.line.remove(); L.dot.remove(); live.delete(id); } });
}

/* ---------- pointer: turn, zoom, pick ---------- */
const pointers = new Map(); let moved = 0, pinch = 0, vx = 0, vy = 0;
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), QT = new THREE.Quaternion();
function turn(dx, dy){
  grabbed = true;
  root.quaternion.premultiply(QT.setFromAxisAngle(AY, dx * .0065));
  if (!upright()) root.quaternion.premultiply(QT.setFromAxisAngle(AX, dy * .0065));
  qTarget.copy(root.quaternion);
}
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, {x:e.clientX, y:e.clientY}); moved = 0; vx = vy = 0; canvas.classList.add('dragging'); });
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p){ canvas.classList.toggle('hovering', !!hit(e)); return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 2){ const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom = clamp(zoom * pinch / d, .45, 2.2); pinch = d; moved = 99; return; }
  moved += Math.abs(dx) + Math.abs(dy); turn(dx, dy); vx = dx; vy = dy;
});
const up = e => { if (!pointers.has(e.pointerId)) return; pointers.delete(e.pointerId); pinch = 0; canvas.classList.remove('dragging'); if (moved < 6 && e.type === 'pointerup') pick(e); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.exp(e.deltaY * .0012), .45, 2.2); }, {passive:false});
canvas.addEventListener('keydown', e => { const d = {ArrowLeft:[-24, 0], ArrowRight:[24, 0], ArrowUp:[0, -24], ArrowDown:[0, 24]}[e.key]; if (d){ e.preventDefault(); turn(d[0], d[1]); } });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hit(e){
  const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  const target = S.chapter === 'lineup' ? lineup : S.chapter === 'leaf' ? plant.group : S.chapter === 'anatomy' ? holder : null;
  if (!target) return null;
  const h = ray.intersectObject(target, true).find(i => i.object.visible && (i.object.userData.part || i.object.userData.priming || i.object.userData.vitola));
  return h ? h.object.userData : null;
}
function pick(e){
  const u = hit(e); if (!u) return;
  if (S.chapter === 'lineup' && u.vitola) chooseVitola(u.vitola);
  else if (S.chapter === 'leaf' && u.priming) choosePriming(u.priming);
  else if (S.chapter === 'anatomy' && u.part){ selPart = selPart === u.part ? null : u.part; renderPanel(); document.querySelector('.panel [aria-expanded="true"]')?.scrollIntoView({block:'nearest', behavior:reduced ? 'auto' : 'smooth'}); }
}

/* ---------- choices ---------- */
function chooseVitola(id){ const v = VITOLAS.find(x => x.id === id); Object.assign(S, {vitola:id, L:v.len, rg:v.rg, head:v.head}); sliceX = Math.min(sliceX, v.len - .5); save(); queueRebuild(); renderPanel(); if (S.chapter === 'anatomy') renderDock(); }
function choosePriming(id){ selPriming = selPriming === id ? null : id; plant.highlight(selPriming); renderPanel(); }
function custom(){ S.vitola = (VITOLAS.find(v => v.len === S.L && v.rg === S.rg && v.head === S.head) || {}).id || null; save(); queueRebuild(); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.chapter) return setChapter(d.chapter);
  if (d.vitola) return chooseVitola(d.vitola);
  if (d.wrapper){ S.wrapper = d.wrapper; save(); queueRebuild(); return renderPanel(); }
  if (d.binder){ S.binder = d.binder; save(); queueRebuild(); return renderPanel(); }
  if (d.country){ S.country = d.country; save(); queueRebuild(); return renderPanel(); }
  if (d.head){ S.head = d.head; custom(); return renderPanel(); }
  if (d.tab){ S.tab = d.tab; save(); return renderPanel(); }
  if (d.blend){ const [id, by] = d.blend.split(':'); S.blend[id] = clamp((S.blend[id] || 0) + +by, 0, 4); save(); queueRebuild(); return renderPanel(); }
  if (d.priming) return choosePriming(d.priming);
  if (d.part){ selPart = selPart === d.part ? null : d.part; return renderPanel(); }
  if (d.stage) return animateExplode(STAGES[+d.stage].at);
  if (d.go){ const [ch, sub] = d.go.split(':'); if (ch === 'blend') S.tab = sub; setChapter(ch); if (sub === 'apart') animateExplode(1); return; }
  if (d.cut){ S.cut = d.cut; save(); cigar.setCut(S.cut); goHomeHead(); return renderPanel(); }
  switch (d.act){
    case 'labels': S.labels = !S.labels; save(); return renderTools();
    case 'reset': goHome(); zoom = 1; return;
    case 'slice': sliceOn = !sliceOn; tween = null; if (sliceOn){ explode = 0; sliceX = clamp(sliceX, .4, S.L - .5); } applyChapterToCigar(); goHome(); renderTools(); renderDock(); return renderPanel();
    case 'play': return animateExplode(explode < .5 ? 1 : 0);
    case 'light': return light();
    case 'puff': return puff();
    case 'tap': return dropAsh();
    case 'relight': Object.assign(burn, {lit:false, ignite:0, x:0, ashFrom:0, boost:0, heat:0, playing:false}); smoke.clear(); applyChapterToCigar(); goHome(); renderPanel(); return syncDock();
  }
});
document.addEventListener('input', e => {
  const t = e.target; fill(t);
  if (t.id === 'explodeRange'){ tween = null; setExplode(t.value / 1000); }
  else if (t.id === 'sliceRange'){ sliceX = +t.value; cigar.setSlice(sliceX); syncDock(); }
  else if (t.id === 'burnRange'){ burn.playing = false; burn.x = t.value / 1000 * burnMax(); if (burn.x < burn.ashFrom + .03) burn.ashFrom = Math.max(0, burn.x - .7); if (burn.x - burn.ashFrom > 1.2) burn.ashFrom = burn.x - .9; thirdCheck(); syncDock(); }
  else if (t.id === 'lenR'){ S.L = +t.value; $('#lenO').textContent = fmtIn(S.L) + ' in'; custom(); }
  else if (t.id === 'rgR'){ S.rg = +t.value; $('#rgO').textContent = S.rg; custom(); }
});
document.addEventListener('change', e => { if (e.target.id === 'lenR' || e.target.id === 'rgR') renderPanel(); });

/* ---------- smoking ---------- */
function goHomeHead(){ goHome(); }
function light(){
  if (!burn.lit){
    if (S.cut === 'none'){ notice('Cut the cap first so the cigar can draw.'); return; }
    Object.assign(burn, {lit:true, ignite:0, x:.02, ashFrom:0, boost:.6, heat:.15, playing:true}); goHome(); renderPanel();
  } else if (burn.x >= burnMax() * .999) return;
  else burn.playing = !burn.playing;
  syncDock();
}
let exhaleAt = 0;
function puff(){
  if (!burn.lit) return;
  burn.boost = 1; burn.heat = Math.min(1.2, burn.heat + .3); burn.playing = true; exhaleAt = performance.now() + 650;
  if (burn.heat > .72) notice('Slow down. Puffing faster makes it hot and bitter.');
}
function dropAsh(){
  const len = burn.x - burn.ashFrom; if (!burn.lit || len < .15) return;
  const m = new THREE.Mesh(cigar.ash.geometry, new THREE.MeshStandardMaterial({map:cigar.ash.material.map, normalMap:cigar.ash.material.normalMap, color:0xe9e6e1, roughness:1, transparent:true}));
  cigar.ash.updateWorldMatrix(true, false); cigar.ash.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = true;
  scene.add(m); ashBits.push({m, vy:0, spin:new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(3), life:0});
  burn.ashFrom = burn.x - .04;
}
let lastThird = -1;
function thirdCheck(){
  const third = burn.lit ? Math.min(2, Math.floor(burn.x / burnMax() * 3)) : -1;
  if (third !== lastThird){ lastThird = third; const box = $('#thirdBox'); if (box) box.innerHTML = third < 0 ? '' : `<b>${THIRDS[third].name}</b><p>${THIRDS[third].text}</p>`; }
}
const headDir = new THREE.Vector3(), tmp = new THREE.Vector3();
function smokeFrame(dt, t){
  if (S.chapter !== 'smoke' || !cigar){ emberLight.intensity = 0; return; }
  if (burn.lit){
    const max = burnMax();
    if (burn.ignite < 1){ burn.ignite = Math.min(1, burn.ignite + dt / 2.6); burn.x = .02 + .05 * burn.ignite; }
    else if (burn.playing){ burn.x = Math.min(max, burn.x + dt * max / 60 * (1 + burn.boost * .6)); if (burn.x >= max){ burn.playing = false; notice('Smoked down to the band. Let it go out on its own in the ashtray.', 6000); } }
    if (burn.x - burn.ashFrom > 1.12) dropAsh();
    burn.boost = Math.max(0, burn.boost - dt * .55); burn.heat = Math.max(0, burn.heat - dt * .11);
    const glow = clamp(.3 * burn.ignite + .08 * Math.sin(t * 2.3) + burn.boost * .7);
    cigar.setBurn(burn.x, burn.ashFrom, glow, t);
    cigar.point('burn', V); emberLight.position.copy(V); emberLight.intensity = glow * 5;
    headDir.set(1, 0, 0).applyQuaternion(root.quaternion);
    // a thin ribbon off the foot, thicker right after a puff
    const rate = (burn.playing || burn.boost > .05 ? 24 : 8) + burn.boost * 70; smokeAcc += rate * dt;
    while (smokeAcc > 1){ smokeAcc--; cigar.point(cigar.ash.visible ? 'burn' : 'burn', V); smoke.emit(V, tmp.copy(headDir).multiplyScalar(-.05).setY(.42), cigar.P.R * .9, .1 + burn.boost * .12, 5.5); }
    if (exhaleAt && performance.now() > exhaleAt){ exhaleAt = 0; cigar.point('head', V); for (let i = 0; i < 46; i++) smoke.emit(V, tmp.copy(headDir).multiplyScalar(.8 + Math.random() * .9).setY(.2 + Math.random() * .3), .08, .16 + Math.random() * .1, 4.5); }
    thirdCheck(); syncDock();
  } else { emberLight.intensity = 0; if (lastThird !== -1) thirdCheck(); }
}
let smokeAcc = 0;

/* ---------- frame ---------- */
function resize(){
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  smoke.points.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
}
new ResizeObserver(resize).observe(stage);

/* What the camera has to fit, in inches: half width, half height, center y. */
function framing(){
  const ch = S.chapter, L = S.L, R = S.rg / 128;
  if (ch === 'leaf') return {hw:4.6, hh:5, cy:4.2, gy:0, lift:.1};
  if (ch === 'lineup') return {hw:7.5, hh:4.9, cy:3.6, gy:0, lift:.08};
  if (ch === 'anatomy' && !sliceOn){
    const e = smooth(explode * 2.4), long = cigar ? cigar.wrap.length / 2 + .5 : 4.5;
    return {hw:lerp(L / 2 + .9, Math.max(long, L / 2 + 2.9), e), hh:lerp(1.6, 5.3, e), cy:lerp(0, -.35, e), gy:lerp(-R - 1.15, -6.4, e), lift:0, ex:lerp(0, .7, e)};
  }
  if (ch === 'anatomy') return {hw:L / 2 + .2, hh:1.3, cy:0, gy:-R - 1.15, lift:0};
  if (ch === 'smoke') return {hw:L / 2 + 1.2, hh:2.6, cy:.7, gy:-R - 1.3, lift:0};
  return {hw:L / 2 + .9, hh:1.75, cy:0, gy:-R - 1.15, lift:0};
}
let last = performance.now(), camY = 0, camX = 0, gY = -1.5;
function frame(now){
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000), t = now / 1000; last = now;
  if (tween){ if (tween.t0 == null) tween.t0 = now; const k = clamp((now - tween.t0) / tween.ms); setExplode(lerp(tween.from, tween.to, ease(k))); if (k >= 1) tween = null; }
  if (!pointers.size){
    if (Math.abs(vx) + Math.abs(vy) > .2){ turn(vx, vy); vx *= .92; vy *= .92; }
    else if (!grabbed) root.quaternion.slerp(qTarget, 1 - Math.exp(-dt * 4.5));
  }
  const f = framing(), th = Math.tan(camera.fov * Math.PI / 360), dk = $('#dock'), df = dk.hidden ? 0 : Math.min(.5, (dk.offsetHeight + 22) / stage.clientHeight), hh = f.hh / (1 - df);
  const want = Math.max(hh / th, f.hw / (th * camera.aspect)) * 1.06 * zoom, a = 1 - Math.exp(-dt * 5);
  dist = lerp(dist, want, a); camY = lerp(camY, f.cy - want / 1.06 * th * df, a); camX = lerp(camX, f.ex || 0, a); gY = lerp(gY, f.gy, a);
  camera.position.set(camX, camY + dist * f.lift, dist); camera.lookAt(camX, camY, 0);
  ground.position.y = gY; key.position.set(-3, 13 + Math.max(0, camY), 5); key.target.position.set(0, camY * .5, 0);
  ground.material.opacity = S.chapter === 'anatomy' ? lerp(.5, .28, explode) : .5;
  smokeFrame(dt, t); smoke.update(dt, t);
  for (let i = ashBits.length - 1; i >= 0; i--){
    const b = ashBits[i]; b.life += dt; b.vy -= 14 * dt; b.m.position.y += b.vy * dt;
    b.m.rotation.x += b.spin.x * dt; b.m.rotation.z += b.spin.z * dt;
    if (b.m.position.y < gY + .15){ b.m.position.y = gY + .15; b.vy = 0; b.spin.set(0, 0, 0); b.m.material.opacity -= dt * .7; }
    if (b.m.material.opacity <= 0 || b.life > 8){ scene.remove(b.m); b.m.material.dispose(); ashBits.splice(i, 1); }
  }
  root.updateMatrixWorld(true); camera.updateMatrixWorld();
  placeLabels();
  renderer.render(scene, camera);
}

/* ---------- start ---------- */
async function start(){
  try{ await Promise.all([document.fonts.load('italic 600 68px "Bodoni Moda"'), document.fonts.load('600 25px "Archivo"')]); }catch(e){}
  leafTextures('wrapper');
  rebuild(); resize();
  const opening = S.chapter === 'anatomy' && !reduced;
  if (opening){ explode = 1; }
  setChapter(S.chapter);
  dist = Math.max(framing().hh / Math.tan(camera.fov * Math.PI / 360), 20); gY = framing().gy; camY = framing().cy;
  requestAnimationFrame(frame);
  requestAnimationFrame(() => { $('#loading').classList.add('done'); if (opening) setTimeout(() => animateExplode(0, 3600), 700); });
}
start();
if (location.search.includes('debug')) window.__app = {S, burn, get explode(){ return explode; }, set zoom(v){ zoom = v; }, turn, dropAsh, step(n){ let t = performance.now() / 1000; for (let i = 0; i < n; i++){ t += 1 / 60; smokeFrame(1 / 60, t); smoke.update(1 / 60, t); } }, setChapter, setExplode, animateExplode, get cigar(){ return cigar; }, light, puff};
