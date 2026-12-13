import * as THREE from 'three';
import { BinaryReader } from './binUtils';

export const WATER_Y = 0.0;
export const FX_VIEW_RANGE = 240;

export const FX_KIND = {
  FIRE: 1,
  PORTAL: 2,
  FALL: 3,
  SPLASH: 4,
  RIPPLE: 5,
  FIREFLY: 6,
} as const;

export interface FxInstance {
  kind: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  phase: number;
}

interface DynamicRipple {
  kind: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  bornSec: number;
  durationSec: number;
}

export type SkillFxPreset =
  | 'slash'
  | 'whirlwind'
  | 'fire'
  | 'hellfire'
  | 'ice'
  | 'lightning'
  | 'dark'
  | 'arrow'
  | 'heal'
  | 'buff'
  | 'mount_summon'
  | 'mount_step';

interface DynamicFxParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startSize: number;
  endSize: number;
  tile: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  bornSec: number;
  durationSec: number;
  flat: boolean;
  spin: number;
}

// Tile indices inside the 4x4 FX atlas (matches EffectRenderer.java)
const T_FIRE3 = 0;
const T_FIRE4 = 1;
const T_SMOKE = 3;
const T_BFIRE = 4;
const T_TWIST = 6;
const T_FALL = 7;
const T_WAVE = 9;
const T_PARTICLE = 10;
const T_GLOW = 12;
const T_RING = 13;
const T_SPA = 14;

const MAX_QUADS = 1400;

const WATER_VERT = /* glsl */ `
out vec2 vXZ;
out float vDist;

void main() {
  vec4 wp = vec4(position, 1.0);
  vec4 mv = modelViewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  vXZ = position.xz;
  vDist = -mv.z;
}
`;

const WATER_FRAG = /* glsl */ `
precision highp float;

in vec2 vXZ;
in float vDist;

uniform sampler2D uTex;
uniform vec3 uFog;
uniform vec4 uAnim; // x=frameA, y=frameB, z=time, w=mix

out vec4 fragColor;

vec3 sampleFrame(float f, vec2 uv) {
  float col = mod(f, 4.0);
  float row = floor(f / 4.0);
  vec2 t = 0.02 + 0.96 * fract(uv);
  return texture(uTex, (vec2(col, row) + t) * 0.25).rgb;
}

void main() {
  vec2 uv1 = vXZ / 14.0 + vec2(uAnim.z * 0.012, uAnim.z * 0.007);
  vec2 uv2 = (vXZ / 9.0) * vec2(1.0, -1.0) + vec2(-uAnim.z * 0.009, uAnim.z * 0.011);
  vec3 c1 = mix(sampleFrame(uAnim.x, uv1), sampleFrame(uAnim.y, uv1), uAnim.w);
  vec3 c2 = mix(sampleFrame(uAnim.y, uv2), sampleFrame(uAnim.x, uv2), uAnim.w);
  vec3 col = vec3(0.07, 0.27, 0.38) + (c1 + c2) * 0.40;
  float f = clamp((vDist - 350.0) / 1400.0, 0.0, 1.0);
  fragColor = vec4(mix(col, uFog, f * f), 0.68);
}
`;

const FX_VERT = /* glsl */ `
in vec4 aColor;
out vec2 vUv;
out vec4 vCol;
out float vDist;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = uv;
  vCol = aColor;
  vDist = -mv.z;
}
`;

const FX_FRAG = /* glsl */ `
precision mediump float;

in vec2 vUv;
in vec4 vCol;
in float vDist;

uniform sampler2D uTex;

out vec4 fragColor;

void main() {
  vec4 t = texture(uTex, vUv);
  float f = clamp((vDist - 150.0) / 100.0, 0.0, 1.0);
  fragColor = vec4(t.rgb * vCol.rgb, t.a * vCol.a * (1.0 - f));
}
`;

function decode16BitTexture(
  bytes: Uint8Array,
  w: number,
  h: number,
  rgba4444: boolean
): THREE.DataTexture {
  const rgba = new Uint8Array(w * h * 4);
  if (rgba4444) {
    for (let i = 0; i < w * h; i++) {
      const v = bytes[i * 2] | (bytes[i * 2 + 1] << 8);
      const o = i * 4;
      rgba[o] = ((v >> 12) & 0xf) * 17;
      rgba[o + 1] = ((v >> 8) & 0xf) * 17;
      rgba[o + 2] = ((v >> 4) & 0xf) * 17;
      rgba[o + 3] = (v & 0xf) * 17;
    }
  } else {
    for (let i = 0; i < w * h; i++) {
      const v = bytes[i * 2] | (bytes[i * 2 + 1] << 8);
      const r5 = (v >> 11) & 0x1f;
      const g6 = (v >> 5) & 0x3f;
      const b5 = v & 0x1f;
      const o = i * 4;
      rgba[o] = (r5 << 3) | (r5 >> 2);
      rgba[o + 1] = (g6 << 2) | (g6 >> 4);
      rgba[o + 2] = (b5 << 3) | (b5 >> 2);
      rgba[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function frac(v: number): number {
  return v - Math.floor(v);
}

export class ShaiyaEffectsWorld {
  public readonly group = new THREE.Group();
  public readonly instances: FxInstance[];
  public readonly waterFrames: number;

  private readonly texFx: THREE.DataTexture;
  private readonly texWater: THREE.DataTexture;
  private readonly waterMesh: THREE.Mesh;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly fxMesh: THREE.Mesh;
  private readonly fxMat: THREE.ShaderMaterial;
  private readonly fxGeo: THREE.BufferGeometry;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly uvAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly posBuf = new Float32Array(MAX_QUADS * 4 * 3);
  private readonly uvBuf = new Float32Array(MAX_QUADS * 4 * 2);
  private readonly colBuf = new Float32Array(MAX_QUADS * 4 * 4);
  private quads = 0;
  private time = 0;
  private readonly dynamicRipples: DynamicRipple[] = [];
  private readonly dynamicParticles: DynamicFxParticle[] = [];

  constructor(
    texFx: THREE.DataTexture,
    texWater: THREE.DataTexture,
    waterFrames: number,
    instances: FxInstance[],
    hHalf: number,
    fogColor: THREE.Color,
    showWater = true
  ) {
    this.texFx = texFx;
    this.texWater = texWater;
    this.waterFrames = Math.max(1, waterFrames);
    this.instances = instances;

    // 1. Water plane at WATER_Y = 0.0 inside worldRoot
    const waterSize = (hHalf + 400) * 2;
    const waterGeo = new THREE.PlaneGeometry(waterSize, waterSize, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    waterGeo.translate(0, WATER_Y, 0);

    this.waterMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: this.texWater },
        uFog: { value: fogColor },
        uAnim: { value: new THREE.Vector4(0, 1, 0, 0) },
      },
    });

    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.frustumCulled = false;
    this.waterMesh.renderOrder = 2;
    this.waterMesh.visible = showWater;
    this.group.add(this.waterMesh);

    // 2. Dynamic additive particle quad batch
    const indices = new Uint16Array(MAX_QUADS * 6);
    for (let q = 0; q < MAX_QUADS; q++) {
      const v = q * 4;
      const o = q * 6;
      indices[o] = v;
      indices[o + 1] = v + 1;
      indices[o + 2] = v + 2;
      indices[o + 3] = v;
      indices[o + 4] = v + 2;
      indices[o + 5] = v + 3;
    }

    this.fxGeo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.posBuf, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(this.uvBuf, 2);
    this.uvAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colBuf, 4);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);

    this.fxGeo.setAttribute('position', this.posAttr);
    this.fxGeo.setAttribute('uv', this.uvAttr);
    this.fxGeo.setAttribute('aColor', this.colAttr);
    this.fxGeo.setIndex(new THREE.BufferAttribute(indices, 1));
    this.fxGeo.setDrawRange(0, 0);

    this.fxMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FX_VERT,
      fragmentShader: FX_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: this.texFx },
      },
    });

    this.fxMesh = new THREE.Mesh(this.fxGeo, this.fxMat);
    this.fxMesh.frustumCulled = false;
    this.fxMesh.renderOrder = 3;
    this.group.add(this.fxMesh);
  }

  public spawnSwimBurst(x: number, z: number, splash = false): void {
    this.dynamicRipples.push({
      kind: FX_KIND.RIPPLE,
      x,
      y: WATER_Y + 0.04,
      z,
      scale: splash ? 2.4 : 1.55,
      bornSec: this.time,
      durationSec: splash ? 1.4 : 1.1,
    });
    if (splash) {
      this.dynamicRipples.push({
        kind: FX_KIND.SPLASH,
        x,
        y: WATER_Y + 0.05,
        z,
        scale: 1.5,
        bornSec: this.time,
        durationSec: 0.95,
      });
    }
    if (this.dynamicRipples.length > 48) {
      this.dynamicRipples.splice(0, this.dynamicRipples.length - 48);
    }
  }

  private pushParticle(p: Omit<DynamicFxParticle, 'bornSec'>): void {
    this.dynamicParticles.push({ ...p, bornSec: this.time });
    if (this.dynamicParticles.length > 260) {
      this.dynamicParticles.splice(0, this.dynamicParticles.length - 260);
    }
  }

  public spawnTrailMote(
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    preset: 'fire' | 'ice' | 'lightning' | 'dark' | 'arrow' | 'magic' = 'magic'
  ): void {
    const tile =
      preset === 'fire'
        ? T_FIRE4
        : preset === 'dark'
          ? T_BFIRE
          : preset === 'ice'
            ? T_SPA
            : T_PARTICLE;
    this.pushParticle({
      x: x + (Math.random() - 0.5) * 0.14,
      y: y + (Math.random() - 0.5) * 0.14,
      z: z + (Math.random() - 0.5) * 0.14,
      vx: (Math.random() - 0.5) * 0.45,
      vy: 0.3 + Math.random() * 0.5,
      vz: (Math.random() - 0.5) * 0.45,
      startSize: preset === 'arrow' ? 0.2 : 0.34,
      endSize: 0.06,
      tile,
      r,
      g,
      b,
      alpha: 0.85,
      durationSec: 0.32,
      flat: false,
      spin: 4.5,
    });
  }

  public spawnSkillBurst(
    preset: SkillFxPreset,
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    scale = 1
  ): void {
    if (preset === 'mount_step') {
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 0.35,
        y: y + 0.12,
        z: z + (Math.random() - 0.5) * 0.35,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.4 + Math.random() * 0.5,
        vz: (Math.random() - 0.5) * 0.6,
        startSize: 0.28 * scale,
        endSize: 0.68 * scale,
        tile: r > 0.85 && g < 0.5 ? T_FIRE4 : b > 0.75 && r > 0.45 ? T_PARTICLE : T_SMOKE,
        r,
        g,
        b,
        alpha: 0.58,
        durationSec: 0.55,
        flat: false,
        spin: 1.5,
      });
      return;
    }

    // Ground rune / shockwave ring
    this.pushParticle({
      x,
      y: y + 0.08,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      startSize: 0.45 * scale,
      endSize: (preset === 'hellfire' || preset === 'whirlwind' || preset === 'mount_summon' ? 2.6 : 1.75) * scale,
      tile: T_RING,
      r,
      g,
      b,
      alpha: 0.92,
      durationSec: 0.62,
      flat: true,
      spin: 2.2,
    });

    if (preset === 'mount_summon' || preset === 'whirlwind' || preset === 'buff' || preset === 'heal' || preset === 'dark' || preset === 'ice') {
      this.pushParticle({
        x,
        y: y + (preset === 'heal' || preset === 'buff' ? 0.65 : 0.25),
        z,
        vx: 0,
        vy: preset === 'heal' || preset === 'buff' ? 1.4 : 0.35,
        vz: 0,
        startSize: 0.65 * scale,
        endSize: 1.55 * scale,
        tile: T_TWIST,
        r,
        g,
        b,
        alpha: 0.9,
        durationSec: 0.72,
        flat: preset === 'mount_summon',
        spin: 6.0,
      });
    }

    if (preset === 'fire' || preset === 'hellfire') {
      const flames = preset === 'hellfire' ? 7 : 4;
      for (let i = 0; i < flames; i++) {
        const ang = (i / flames) * Math.PI * 2;
        const rad = preset === 'hellfire' ? 0.65 * scale : 0.25 * scale;
        this.pushParticle({
          x: x + Math.cos(ang) * rad,
          y: y + 0.3,
          z: z + Math.sin(ang) * rad,
          vx: Math.cos(ang) * 0.7,
          vy: 1.8 + Math.random() * 1.4,
          vz: Math.sin(ang) * 0.7,
          startSize: 0.55 * scale,
          endSize: 1.15 * scale,
          tile: i % 2 === 0 ? T_FIRE3 : T_FIRE4,
          r: 1,
          g: 0.72,
          b: 0.35,
          alpha: 0.95,
          durationSec: 0.68,
          flat: false,
          spin: 0,
        });
      }
    }

    if (preset === 'lightning') {
      this.pushParticle({
        x,
        y: y + 1.4 * scale,
        z,
        vx: 0,
        vy: -0.6,
        vz: 0,
        startSize: 0.95 * scale,
        endSize: 0.45 * scale,
        tile: T_FALL,
        r: 0.7,
        g: 0.95,
        b: 1,
        alpha: 1,
        durationSec: 0.42,
        flat: false,
        spin: 0,
      });
    }

    // Core flash + radial sparks
    this.pushParticle({
      x,
      y: y + 0.75,
      z,
      vx: 0,
      vy: 0.3,
      vz: 0,
      startSize: 0.85 * scale,
      endSize: 1.55 * scale,
      tile: T_GLOW,
      r,
      g,
      b,
      alpha: 0.85,
      durationSec: 0.38,
      flat: false,
      spin: 2.5,
    });

    const sparks = preset === 'arrow' ? 4 : 7;
    for (let i = 0; i < sparks; i++) {
      const ang = (i / sparks) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (1.1 + Math.random() * 1.8) * scale;
      this.pushParticle({
        x,
        y: y + 0.65,
        z,
        vx: Math.cos(ang) * spd,
        vy: (preset === 'heal' || preset === 'buff' ? 1.8 : 0.9) + Math.random() * 1.2,
        vz: Math.sin(ang) * spd,
        startSize: 0.32 * scale,
        endSize: 0.08 * scale,
        tile: preset === 'arrow' ? T_WAVE : preset === 'ice' ? T_SPA : T_PARTICLE,
        r,
        g,
        b,
        alpha: 0.95,
        durationSec: 0.55 + Math.random() * 0.25,
        flat: false,
        spin: 5,
      });
    }
  }

  public nearestEmitterDist(x: number, z: number, kinds: number[]): number {
    let bestSq = 1e12;
    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      if (!kinds.includes(inst.kind)) continue;
      const dx = x - inst.x;
      const dz = z - inst.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestSq) bestSq = d2;
    }
    return bestSq >= 1e12 ? 9999 : Math.sqrt(bestSq);
  }

  public update(dt: number, camX: number, camZ: number, camera: THREE.Camera): void {
    this.time += dt;

    // Update animated water uniforms
    const ft = this.time * 12;
    const fl = Math.floor(ft);
    const fa = ((fl % this.waterFrames) + this.waterFrames) % this.waterFrames;
    const fb = (fa + 1) % this.waterFrames;
    this.waterMat.uniforms.uAnim.value.set(fa, fb, this.time, ft - fl);

    // Camera right/up converted from Three.js world space to worldRoot-local space (x is negated)
    const m = camera.matrixWorld.elements;
    const rx = -m[0];
    const ry = m[1];
    const rz = m[2];
    const ux = -m[4];
    const uy = m[5];
    const uz = m[6];

    this.quads = 0;

    // 1) Map FX instances
    for (let i = 0; i < this.instances.length && this.quads < MAX_QUADS - 12; i++) {
      const inst = this.instances[i];
      const dx = inst.x - camX;
      const dz = inst.z - camZ;
      if (dx * dx + dz * dz > FX_VIEW_RANGE * FX_VIEW_RANGE) continue;
      this.emitInstance(inst.kind, inst.x, inst.y, inst.z, inst.scale, inst.phase, rx, ry, rz, ux, uy, uz, 1);
    }

    // 2) Live player swim ripples & water splashes
    for (let i = this.dynamicRipples.length - 1; i >= 0; i--) {
      const rp = this.dynamicRipples[i];
      const age = this.time - rp.bornSec;
      if (age >= rp.durationSec) {
        this.dynamicRipples.splice(i, 1);
        continue;
      }
      if (this.quads >= MAX_QUADS - 8) continue;
      const p = age / rp.durationSec;
      const alpha = Math.max(0, 1 - p);
      if (rp.kind === FX_KIND.RIPPLE) {
        const sz = (0.35 + p * 1.45) * rp.scale * 0.65;
        this.billboard(rp.x, rp.y, rp.z, sz, sz, 1, 0, 0, 0, 0, 1, T_RING, 0.85, 0.96, 1.0, 0.72 * alpha);
        const sz2 = (0.2 + p * 1.1) * rp.scale * 0.55;
        this.billboard(rp.x, rp.y + 0.02, rp.z, sz2, sz2, 1, 0, 0, 0, 0, 1, T_WAVE, 0.75, 0.94, 1.0, 0.55 * alpha);
      } else {
        for (let j = 0; j < 3; j++) {
          const jp = Math.min(1, p * 1.2 + j * 0.08);
          const sz = (0.22 + 0.45 * jp) * rp.scale;
          this.billboard(
            rp.x + rx * 0.25 * (j - 1),
            rp.y + Math.sin(jp * Math.PI) * 0.85 * rp.scale,
            rp.z + rz * 0.25 * (j - 1),
            sz,
            sz,
            rx,
            ry,
            rz,
            ux,
            uy,
            uz,
            j === 1 ? T_SPA : T_SMOKE,
            0.85,
            0.96,
            1.0,
            0.55 * alpha
          );
        }
      }
    }

    // 3) Live combat, skill, heal, buff & mount FX particles
    for (let i = this.dynamicParticles.length - 1; i >= 0; i--) {
      const dp = this.dynamicParticles[i];
      const age = this.time - dp.bornSec;
      if (age >= dp.durationSec) {
        this.dynamicParticles.splice(i, 1);
        continue;
      }
      if (this.quads >= MAX_QUADS - 2) continue;
      const p = age / dp.durationSec;
      const alpha = Math.max(0, (1 - p) * dp.alpha);
      const sz = dp.startSize + (dp.endSize - dp.startSize) * p;
      const px = dp.x + dp.vx * age;
      const py = dp.y + dp.vy * age;
      const pz = dp.z + dp.vz * age;
      if (dp.flat) {
        const ang = dp.spin * age;
        this.rotQuad(px, py, pz, sz, ang, 1, 0, 0, 0, 0, 1, dp.tile, dp.r, dp.g, dp.b, alpha);
      } else if (dp.spin !== 0) {
        this.rotQuad(px, py, pz, sz, dp.spin * age, rx, ry, rz, ux, uy, uz, dp.tile, dp.r, dp.g, dp.b, alpha);
      } else {
        this.billboard(px, py, pz, sz, sz, rx, ry, rz, ux, uy, uz, dp.tile, dp.r, dp.g, dp.b, alpha);
      }
    }

    if (this.quads > 0) {
      this.posAttr.needsUpdate = true;
      this.uvAttr.needsUpdate = true;
      this.colAttr.needsUpdate = true;
    }
    this.fxGeo.setDrawRange(0, this.quads * 6);
  }

  private emitInstance(
    k: number,
    x: number,
    y: number,
    z: number,
    s: number,
    ph: number,
    rx: number,
    ry: number,
    rz: number,
    ux: number,
    uy: number,
    uz: number,
    alphaMul: number
  ) {
    const t = this.time;
    switch (k) {
      case FX_KIND.FIRE: {
        const fl = 1 + 0.13 * Math.sin(t * 17 + ph) + 0.07 * Math.sin(t * 29 + ph * 2);
        const sway = 0.06 * s * Math.sin(t * 5 + ph);
        this.billboard(x, y + 0.35 * s, z, 0.9 * s, 0.9 * s, rx, ry, rz, ux, uy, uz, T_GLOW, 1, 0.5, 0.15, 0.45 * fl * alphaMul);
        const h1 = 0.65 * s * fl;
        const w1 = 0.38 * s;
        this.billboard(x + rx * sway, y + h1, z + rz * sway, w1, h1, rx, ry, rz, ux, uy, uz, T_FIRE3, 1, 0.85, 0.6, 0.95 * alphaMul);
        const h2 = 0.5 * s * (2 - fl);
        this.billboard(x - rx * sway, y + h2, z - rz * sway, 0.3 * s, h2, rx, ry, rz, ux, uy, uz, T_FIRE4, 1, 0.65, 0.25, 0.85 * alphaMul);
        break;
      }
      case FX_KIND.PORTAL: {
        const a = t * 1.1;
        this.rotQuad(x, y, z, 0.5 * s, a, rx, ry, rz, ux, uy, uz, T_TWIST, 0.45, 0.7, 1, 0.9 * alphaMul);
        this.rotQuad(x, y, z, 0.36 * s, -a * 1.7, rx, ry, rz, ux, uy, uz, T_BFIRE, 0.7, 0.45, 1, 0.85 * alphaMul);
        this.billboard(x, y, z, 0.8 * s, 0.8 * s, rx, ry, rz, ux, uy, uz, T_GLOW, 0.4, 0.5, 1, (0.35 + 0.1 * Math.sin(t * 3 + ph)) * alphaMul);
        break;
      }
      case FX_KIND.FALL: {
        const h = 0.9 * s;
        const sw = 0.04 * s * Math.sin(t * 2.3 + ph);
        this.billboard(x + rx * sw, y + h, z + rz * sw, 0.3 * s, h, rx, ry, rz, ux, uy, uz, T_FALL, 0.9, 0.95, 1, (0.55 + 0.1 * Math.sin(t * 6 + ph)) * alphaMul);
        const pu = frac(t * 0.7 + ph);
        this.billboard(x, y + 0.25 * s + pu * 0.2 * s, z, (0.35 + 0.35 * pu) * s, (0.25 + 0.25 * pu) * s, rx, ry, rz, ux, uy, uz, T_SMOKE, 0.9, 0.97, 1, 0.35 * (1 - pu) * alphaMul);
        break;
      }
      case FX_KIND.SPLASH: {
        for (let j = 0; j < 3; j++) {
          const p = frac(t * 0.55 + ph + j / 3);
          const sz = (0.25 + 0.55 * p) * s;
          this.billboard(
            x + rx * 0.15 * s * (j - 1),
            y + p * 0.9 * s,
            z + rz * 0.15 * s * (j - 1),
            sz,
            sz,
            rx,
            ry,
            rz,
            ux,
            uy,
            uz,
            j === 1 ? T_SPA : T_SMOKE,
            0.85,
            0.95,
            1,
            0.4 * (1 - p) * Math.min(1, p * 6) * alphaMul
          );
        }
        break;
      }
      case FX_KIND.RIPPLE: {
        for (let j = 0; j < 2; j++) {
          const p = frac(t * 0.35 + ph + j * 0.5);
          const sz = (0.15 + 0.85 * p) * s * 0.5;
          this.billboard(x, y + 0.03, z, sz, sz, 1, 0, 0, 0, 0, 1, j === 0 ? T_RING : T_WAVE, 0.8, 0.95, 1, 0.55 * (1 - p) * alphaMul);
        }
        break;
      }
      case FX_KIND.FIREFLY: {
        for (let j = 0; j < 3; j++) {
          const px = x + Math.sin(t * 0.7 + j * 2.1 + ph) * 2.2 * s;
          const py = y + Math.sin(t * 0.9 + j * 1.3 + ph) * 0.8;
          const pz = z + Math.cos(t * 0.6 + j * 1.7 + ph) * 2.2 * s;
          const tw = 0.5 + 0.5 * Math.sin(t * 4 + j * 2 + ph);
          this.billboard(px, py, pz, 0.22, 0.22, rx, ry, rz, ux, uy, uz, T_PARTICLE, 0.8, 1, 0.4, (0.35 + 0.65 * tw) * alphaMul);
        }
        break;
      }
    }
  }

  private rotQuad(
    x: number, y: number, z: number, r: number, ang: number,
    rx: number, ry: number, rz: number, ux: number, uy: number, uz: number,
    tile: number, cr: number, cg: number, cb: number, ca: number
  ) {
    const c = Math.cos(ang) * r;
    const sn = Math.sin(ang) * r;
    const ax = rx * c + ux * sn;
    const ay = ry * c + uy * sn;
    const az = rz * c + uz * sn;
    const bx = -rx * sn + ux * c;
    const by = -ry * sn + uy * c;
    const bz = -rz * sn + uz * c;
    this.emitQuad(x, y, z, ax, ay, az, bx, by, bz, tile, cr, cg, cb, ca);
  }

  private billboard(
    x: number, y: number, z: number, w: number, h: number,
    rx: number, ry: number, rz: number, ux: number, uy: number, uz: number,
    tile: number, cr: number, cg: number, cb: number, ca: number
  ) {
    this.emitQuad(x, y, z, rx * w, ry * w, rz * w, ux * h, uy * h, uz * h, tile, cr, cg, cb, ca);
  }

  private emitQuad(
    cx: number, cy: number, cz: number,
    rx: number, ry: number, rz: number,
    ux: number, uy: number, uz: number,
    tile: number, cr: number, cg: number, cb: number, ca: number
  ) {
    if (this.quads >= MAX_QUADS) return;
    const c0 = (tile % 4) + 0.01;
    const r0 = Math.floor(tile / 4) + 0.01;
    const u0 = c0 * 0.25;
    const u1 = (c0 + 0.98) * 0.25;
    const v0 = r0 * 0.25;
    const v1 = (r0 + 0.98) * 0.25;

    const vi = this.quads * 4;
    this.putVert(vi, cx - rx + ux, cy - ry + uy, cz - rz + uz, u0, v0, cr, cg, cb, ca);
    this.putVert(vi + 1, cx + rx + ux, cy + ry + uy, cz + rz + uz, u1, v0, cr, cg, cb, ca);
    this.putVert(vi + 2, cx + rx - ux, cy + ry - uy, cz + rz - uz, u1, v1, cr, cg, cb, ca);
    this.putVert(vi + 3, cx - rx - ux, cy - ry - uy, cz - rz - uz, u0, v1, cr, cg, cb, ca);
    this.quads++;
  }

  private putVert(
    idx: number,
    x: number, y: number, z: number,
    u: number, v: number,
    r: number, g: number, b: number, a: number
  ) {
    const p3 = idx * 3;
    this.posBuf[p3] = x;
    this.posBuf[p3 + 1] = y;
    this.posBuf[p3 + 2] = z;
    const p2 = idx * 2;
    this.uvBuf[p2] = u;
    this.uvBuf[p2 + 1] = v;
    const p4 = idx * 4;
    this.colBuf[p4] = r;
    this.colBuf[p4 + 1] = g;
    this.colBuf[p4 + 2] = b;
    this.colBuf[p4 + 3] = a;
  }

  public dispose(): void {
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.fxGeo.dispose();
    this.fxMat.dispose();
    this.texFx.dispose();
    this.texWater.dispose();
  }
}

export async function loadShaiyaEffects(
  fxUrl = '/shaiya/fx_1.bin',
  hHalf = 1024,
  fogColor = new THREE.Color(0.3, 0.46, 0.62),
  options?: { showWater?: boolean; loadMapFx?: boolean }
): Promise<ShaiyaEffectsWorld> {
  const res = await fetch(fxUrl);
  if (!res.ok) throw new Error(`No se pudo cargar ${fxUrl} (${res.status})`);
  const buf = await res.arrayBuffer();
  const r = new BinaryReader(buf);

  const magic = r.readTag(4);
  if (magic !== 'FXD1') {
    throw new Error(`FXD1 magic inválido en ${fxUrl}: ${magic}`);
  }

  const fw = r.readUint16();
  const fh = r.readUint16();
  const fxBytes = r.readBytes(fw * fh * 2);
  const texFx = decode16BitTexture(fxBytes, fw, fh, true);

  const ww = r.readUint16();
  const wh = r.readUint16();
  const waterFrames = r.readUint16();
  r.skip(2);
  const waterBytes = r.readBytes(ww * wh * 2);
  const texWater = decode16BitTexture(waterBytes, ww, wh, false);

  const n = r.readInt32();
  const instances: FxInstance[] = [];
  if (options?.loadMapFx !== false) {
    for (let i = 0; i < n; i++) {
      const kind = r.readUint8();
      r.skip(3);
      const x = r.readFloat32();
      const y = r.readFloat32();
      const z = r.readFloat32();
      const scale = r.readFloat32();
      const ph = frac(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) * Math.PI * 2;
      instances.push({ kind, x, y, z, scale, phase: ph });
    }
  }

  return new ShaiyaEffectsWorld(
    texFx,
    texWater,
    waterFrames,
    instances,
    hHalf,
    fogColor,
    options?.showWater ?? true
  );
}
