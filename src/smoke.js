/* Smoke: soft sprites that rise, curl and thin out. Simulated in world space. */
import * as THREE from 'three';
import { smokeSprite } from './textures.js';

export class Smoke {
  constructor(max = 640){
    this.max = max; this.n = 0; this.cursor = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.size = new Float32Array(max); this.seed = new Float32Array(max);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms:{map:{value:smokeSprite()}, uScale:{value:600}},
      vertexShader:`attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;
        void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader:`uniform sampler2D map; varying float vA;
        void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < .003) discard; gl_FragColor = vec4(vec3(.78, .8, .84) * a, a); }`,
      transparent:true, depthWrite:false, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    for (let i = 0; i < max; i++) this.life[i] = 9;
  }
  emit(p, v, spread, size, span){
    const i = this.cursor; this.cursor = (i + 1) % this.max;
    this.pos[i * 3] = p.x + (Math.random() - .5) * spread; this.pos[i * 3 + 1] = p.y + (Math.random() - .5) * spread; this.pos[i * 3 + 2] = p.z + (Math.random() - .5) * spread;
    this.vel[i * 3] = v.x + (Math.random() - .5) * .12; this.vel[i * 3 + 1] = v.y + Math.random() * .12; this.vel[i * 3 + 2] = v.z + (Math.random() - .5) * .12;
    this.life[i] = 0; this.span[i] = span * (.7 + Math.random() * .6); this.size[i] = size; this.seed[i] = Math.random() * 40;
  }
  update(dt, t){
    const {pos, vel, life, span, size, alpha, seed} = this;
    for (let i = 0; i < this.max; i++){
      if (life[i] >= span[i]){ alpha[i] = 0; continue; }
      life[i] += dt; const k = life[i] / span[i], s = seed[i], y = pos[i * 3 + 1];
      // rise, with a slow curl that grows as the smoke climbs
      vel[i * 3] += (Math.sin(y * 1.3 + t * .7 + s) * .5 + Math.sin(y * 3.1 - t * 1.1 + s * 2) * .22) * dt * (.4 + k);
      vel[i * 3 + 2] += Math.cos(y * 1.7 + t * .5 + s * 1.3) * .4 * dt * (.4 + k);
      vel[i * 3 + 1] += (.55 - vel[i * 3 + 1]) * dt * .8;
      vel[i * 3] *= 1 - dt * .5; vel[i * 3 + 2] *= 1 - dt * .5;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      size[i] += dt * (.18 + k * .35);
      alpha[i] = Math.min(1, k * 9) * Math.pow(1 - k, 1.6) * .2;
    }
    const g = this.points.geometry; g.attributes.position.needsUpdate = g.attributes.aSize.needsUpdate = g.attributes.aAlpha.needsUpdate = true;
  }
  clear(){ this.life.fill(99); this.alpha.fill(0); }
}
