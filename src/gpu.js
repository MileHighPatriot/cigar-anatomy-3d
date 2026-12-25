/* Full-screen passes: texture baking and a small GLSL noise library. */
import * as THREE from 'three';

export const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/* value noise that repeats every 'per' cells, -1..1 */
float vn(vec2 p, vec2 per){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y) * 2. - 1.; }
float fbm(vec2 uv, vec2 fr, int oct){ float s = 0., a = .5; for (int i = 0; i < 7; i++){ if (i >= oct) break; s += a * vn(uv * fr + float(i) * 0., fr); a *= .5; fr *= 2.; } return s; }
/* distance to the nearest cell border */
float cells(vec2 uv, vec2 fr){ vec2 p = uv * fr, n = floor(p), f = p - n, mg, mr; float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i, j), r = g + h22(mod(n + g, fr)) - f; float d = dot(r, r); if (d < md){ md = d; mr = r; mg = g; } }
  md = 8.; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){ vec2 g = mg + vec2(i, j), r = g + h22(mod(n + g, fr)) - f; if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(r - mr))); }
  return md; }
`;

const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false;
const holder = new THREE.Scene(); holder.add(mesh);

export function pass(fragmentShader, uniforms = {}, o = {}){
  return new THREE.ShaderMaterial({uniforms, fragmentShader, vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', depthTest:false, depthWrite:false, toneMapped:false, ...o});
}
export function draw(renderer, material, target){
  mesh.material = material; renderer.setRenderTarget(target); renderer.render(holder, cam);
}
export function target(w, h, o = {}){
  return new THREE.WebGLRenderTarget(w, h, {type:THREE.HalfFloatType, depthBuffer:false, minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, ...o});
}

let R = null, SCALE = 1;
export function setBaker(renderer, scale = 1){ R = renderer; SCALE = scale; }
export function bake(w, h, frag, {uniforms = {}, float = false, repeat = true, clamp = false} = {}){
  w = Math.max(64, w * SCALE | 0); h = Math.max(64, h * SCALE | 0);
  const wrap = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  const rt = target(w, h, {type:float ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter, wrapS:wrap, wrapT:wrap, anisotropy:8});
  const m = pass(frag, uniforms), old = R.getRenderTarget(); draw(R, m, rt); R.setRenderTarget(old); m.dispose();
  rt.texture.userData = {rt};
  return rt.texture;
}
/* color(uv), height(uv) and rough(uv) become a map, a normal map and a roughness map. */
export function bakeSurface(w, h, body, {uniforms = {}, bump = 1, repeat = true} = {}){
  const head = `varying vec2 vUv;\n${NOISE}\n${body}\n`, o = {uniforms, repeat};
  return {
    map:bake(w, h, head + 'void main(){ gl_FragColor = vec4(max(color(vUv), 0.), 1.); }', {...o, float:true}),
    normalMap:bake(w, h, head + `void main(){ vec2 e = 1. / vec2(${w}., ${h}.); float a = height(vUv - vec2(e.x, 0.)), b = height(vUv + vec2(e.x, 0.)), c = height(vUv - vec2(0., e.y)), d = height(vUv + vec2(0., e.y));
      gl_FragColor = vec4(normalize(vec3(vec2(a - b, c - d) * ${(bump * w / 1024).toFixed(4)}, 1.)) * .5 + .5, 1.); }`, o),
    roughnessMap:bake(w, h, head + 'void main(){ float r = clamp(rough(vUv), .04, 1.); gl_FragColor = vec4(r, r, r, 1.); }', o)
  };
}
