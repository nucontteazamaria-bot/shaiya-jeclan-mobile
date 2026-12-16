import * as THREE from 'three';
import { BinaryReader, DecodedTexture, float16ToFloat32, readShaiya16Texture } from './binUtils';

export const MAX_BONES = 144;
export const ANIM_FPS = 30;

function makeSkinVert(boneLimit: number): string {
  const maxIdx = boneLimit - 1;
  return /* glsl */ `
uniform mat4 uBones[${boneLimit}];

in vec3 aWeight;
in vec3 aBoneIdx;

out vec2 vUv;
out float vLight;
out float vDist;

void main() {
  int i0 = clamp(int(aBoneIdx.x + 0.5), 0, ${maxIdx});
  int i1 = clamp(int(aBoneIdx.y + 0.5), 0, ${maxIdx});
  int i2 = clamp(int(aBoneIdx.z + 0.5), 0, ${maxIdx});

  mat4 skin = aWeight.x * uBones[i0] + aWeight.y * uBones[i1] + aWeight.z * uBones[i2];
  vec4 wp = skin * vec4(position, 1.0);
  vec4 mvPos = modelViewMatrix * wp;
  gl_Position = projectionMatrix * mvPos;

  vec3 n = normalize(mat3(skin) * normal);
  vLight = 0.55 + 0.45 * abs(dot(n, normalize(vec3(-0.45, 0.80, 0.35))));
  vUv = uv;
  vDist = -mvPos.z;
}
`;
}

const SKIN_VERT_72 = makeSkinVert(72);
const SKIN_VERT_144 = makeSkinVert(144);

const SKIN_FRAG = /* glsl */ `
precision mediump float;

in vec2 vUv;
in float vLight;
in float vDist;

uniform sampler2D uTex;
uniform float uUseTex;
uniform float uCut;
uniform vec3 uFog;
uniform vec3 uTint;
uniform float uBrightness;
uniform float uContrast;
uniform float uSaturation;
uniform vec3 uColorAdj;

out vec4 fragColor;

void main() {
  vec4 c = uUseTex > 0.5 ? texture(uTex, vUv) : vec4(0.7, 0.6, 0.5, 1.0);
  if (c.a < uCut) discard;
  vec3 lit = c.rgb * vLight * uTint;
  lit = lit * uBrightness + vec3(max(0.0, uBrightness - 1.0) * 0.065);
  lit = (lit - 0.5) * uContrast + 0.5;
  float lum = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  lit = mix(vec3(lum), lit, uSaturation);
  lit *= uColorAdj;
  lit = clamp(lit, 0.0, 1.0);
  float f = clamp((vDist - 350.0) / 1400.0, 0.0, 1.0);
  fragColor = vec4(mix(lit, uFog, f * f), 1.0);
}
`;

const WPN_VERT = /* glsl */ `
out vec2 vUv;
out float vLight;
out float vDist;

void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
  vec3 n = normalize(normal);
  vLight = 0.58 + 0.42 * abs(dot(n, normalize(vec3(-0.45, 0.80, 0.35))));
  vUv = uv;
  vDist = -mvPos.z;
}
`;

export interface ChrClip {
  name: string;
  frameIni: number;
  frameFin: number;
  rotF: Float32Array[];   // per bone: [frame, x, y, z, w, ...]
  transF: Float32Array[]; // per bone: [frame, x, y, z, ...]
}

export interface ChrPart {
  boneCount: number;
  invBind: Float32Array;
  texIndex: number;
  ownTexture: DecodedTexture | null;
  geometry: THREE.BufferGeometry;
}

export interface HandGripInfo {
  thumbSign: 1 | -1;
  palmX: number;
  palmZ: number;
}

export interface ChrModelData {
  boneCount: number;
  parent: Int32Array;
  tBind: Float32Array;
  qBind: Float32Array;
  clips: Map<string, ChrClip>;
  parts: ChrPart[];
  textures: (DecodedTexture | null)[];
  height: number;
  rightHand: number;
  leftHand: number;
  rightHandInfo: HandGripInfo | null;
  leftHandInfo: HandGripInfo | null;
  poseHands: Map<string, Float32Array>; // 32 floats: right(0..15), left(16..31)
  pelvisSeatOffset: { x: number; y: number; z: number };
  chestBackAnchor: { bone: number; x: number; y: number; z: number };
  adjCache: Map<string, Float32Array>;
  dispose: () => void;
}

export interface WeaponModelData {
  geometry: THREE.BufferGeometry;
  texture: DecodedTexture | null;
  dispose: () => void;
}

export type ArmorSlotId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ArmorSlots {
  0?: ChrPart;
  1?: ChrPart;
  2?: ChrPart;
  3?: ChrPart;
  4?: ChrPart;
  5?: ChrPart;
  6?: ChrPart;
  hidden?: ArmorSlotId[];
}

function mat4Rotation(m: Float32Array): [number, number, number, number] {
  const m00 = m[0], m10 = m[1], m20 = m[2];
  const m01 = m[4], m11 = m[5], m21 = m[6];
  const m02 = m[8], m12 = m[9], m22 = m[10];
  const tr = m00 + m11 + m22;
  let x: number, y: number, z: number, w: number;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1.0) * 2;
    w = 0.25 * s; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1.0 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1.0 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1.0 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s;
  }
  return [x, y, z, w];
}

function mulMat4Col(
  a: Float32Array, aOff: number,
  b: Float32Array, bOff: number,
  out: Float32Array, oOff: number
) {
  for (let col = 0; col < 4; col++) {
    const b0 = b[bOff + col * 4];
    const b1 = b[bOff + col * 4 + 1];
    const b2 = b[bOff + col * 4 + 2];
    const b3 = b[bOff + col * 4 + 3];
    out[oOff + col * 4] = a[aOff] * b0 + a[aOff + 4] * b1 + a[aOff + 8] * b2 + a[aOff + 12] * b3;
    out[oOff + col * 4 + 1] = a[aOff + 1] * b0 + a[aOff + 5] * b1 + a[aOff + 9] * b2 + a[aOff + 13] * b3;
    out[oOff + col * 4 + 2] = a[aOff + 2] * b0 + a[aOff + 6] * b1 + a[aOff + 10] * b2 + a[aOff + 14] * b3;
    out[oOff + col * 4 + 3] = a[aOff + 3] * b0 + a[aOff + 7] * b1 + a[aOff + 11] * b2 + a[aOff + 15] * b3;
  }
}

function sampleTrans(trn: Float32Array, frame: number, tb: Float32Array, o: number, out: Float32Array) {
  if (trn.length === 0) {
    out[0] = tb[o]; out[1] = tb[o + 1]; out[2] = tb[o + 2];
    return;
  }
  const n = trn.length / 4;
  const last = (n - 1) * 4;
  if (frame <= trn[0]) { out[0] = trn[1]; out[1] = trn[2]; out[2] = trn[3]; return; }
  if (frame >= trn[last]) { out[0] = trn[last + 1]; out[1] = trn[last + 2]; out[2] = trn[last + 3]; return; }
  for (let i = 0; i + 1 < n; i++) {
    const f0 = trn[i * 4];
    const f1 = trn[(i + 1) * 4];
    if (frame >= f0 && frame <= f1) {
      const t = f1 > f0 ? (frame - f0) / (f1 - f0) : 0;
      out[0] = trn[i * 4 + 1] + (trn[(i + 1) * 4 + 1] - trn[i * 4 + 1]) * t;
      out[1] = trn[i * 4 + 2] + (trn[(i + 1) * 4 + 2] - trn[i * 4 + 2]) * t;
      out[2] = trn[i * 4 + 3] + (trn[(i + 1) * 4 + 3] - trn[i * 4 + 3]) * t;
      return;
    }
  }
  out[0] = trn[last + 1]; out[1] = trn[last + 2]; out[2] = trn[last + 3];
}

function sampleRot(rot: Float32Array, frame: number, qb: Float32Array, o: number, out: Float32Array) {
  if (rot.length === 0) {
    out[0] = qb[o]; out[1] = qb[o + 1]; out[2] = qb[o + 2]; out[3] = qb[o + 3];
    return;
  }
  const n = rot.length / 5;
  const last = (n - 1) * 5;
  if (frame <= rot[0]) { out[0] = rot[1]; out[1] = rot[2]; out[2] = rot[3]; out[3] = rot[4]; return; }
  if (frame >= rot[last]) { out[0] = rot[last + 1]; out[1] = rot[last + 2]; out[2] = rot[last + 3]; out[3] = rot[last + 4]; return; }
  for (let i = 0; i + 1 < n; i++) {
    const f0 = rot[i * 5];
    const f1 = rot[(i + 1) * 5];
    if (frame >= f0 && frame <= f1) {
      const t = f1 > f0 ? (frame - f0) / (f1 - f0) : 0;
      const ia = i * 5 + 1;
      const ib = (i + 1) * 5 + 1;
      const ax = rot[ia], ay = rot[ia + 1], az = rot[ia + 2], aw = rot[ia + 3];
      let bx = rot[ib], by = rot[ib + 1], bz = rot[ib + 2], bw = rot[ib + 3];
      let dot = ax * bx + ay * by + az * bz + aw * bw;
      if (dot < 0) {
        bx = -bx; by = -by; bz = -bz; bw = -bw; dot = -dot;
      }
      if (dot > 0.9995) {
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        const z = az + (bz - az) * t;
        const w = aw + (bw - aw) * t;
        const l = Math.hypot(x, y, z, w);
        if (l < 1e-8) { out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 1; }
        else { out[0] = x / l; out[1] = y / l; out[2] = z / l; out[3] = w / l; }
      } else {
        const theta0 = Math.acos(Math.min(1, Math.max(-1, dot)));
        const theta = theta0 * t;
        const st0 = Math.sin(theta0);
        const s0 = Math.cos(theta) - (dot * Math.sin(theta)) / st0;
        const s1 = Math.sin(theta) / st0;
        out[0] = ax * s0 + bx * s1;
        out[1] = ay * s0 + by * s1;
        out[2] = az * s0 + bz * s1;
        out[3] = aw * s0 + bw * s1;
      }
      return;
    }
  }
  out[0] = rot[last + 1]; out[1] = rot[last + 2]; out[2] = rot[last + 3]; out[3] = rot[last + 4];
}

function quatToMat4(q: Float32Array, t: Float32Array, o: Float32Array) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  o[0] = 1 - 2 * (yy + zz); o[1] = 2 * (xy + wz); o[2] = 2 * (xz - wy); o[3] = 0;
  o[4] = 2 * (xy - wz); o[5] = 1 - 2 * (xx + zz); o[6] = 2 * (yz + wx); o[7] = 0;
  o[8] = 2 * (xz + wy); o[9] = 2 * (yz - wx); o[10] = 1 - 2 * (xx + yy); o[11] = 0;
  o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
}

function evaluateClipWorld(
  model: ChrModelData,
  clip: ChrClip,
  tSec: number,
  loop: boolean,
  reverse: boolean,
  worldOut: Float32Array,
  scT: Float32Array,
  scQ: Float32Array,
  scLocal: Float32Array
) {
  const span = clip.frameFin - clip.frameIni;
  let f = tSec * ANIM_FPS;
  if (loop) {
    f = span > 0 ? ((f % span) + span) % span : 0;
  } else {
    f = Math.min(Math.max(0, f), span);
  }
  if (reverse) f = span - f;
  const frame = clip.frameIni + f;

  for (let i = 0; i < model.boneCount; i++) {
    sampleTrans(clip.transF[i], frame, model.tBind, i * 3, scT);
    sampleRot(clip.rotF[i], frame, model.qBind, i * 4, scQ);
    quatToMat4(scQ, scT, scLocal);
    const p = model.parent[i];
    if (p >= 0 && p < i) {
      mulMat4Col(worldOut, p * 16, scLocal, 0, worldOut, i * 16);
    } else {
      worldOut.set(scLocal, i * 16);
    }
  }
}

function parseSkinnedPart(r: BinaryReader, ownTexture: DecodedTexture | null = null): {
  part: ChrPart;
  texIdx: number;
  rawPos: Float32Array;
  rawWeight: Float32Array;
  rawBoneIdx: Float32Array;
  maxY: number;
} {
  const boneCount = r.readInt32();
  const invBind = new Float32Array(boneCount * 16);
  for (let i = 0; i < boneCount * 16; i++) {
    invBind[i] = r.readFloat32();
  }
  const texIdx = r.readInt32();
  const nv = r.readInt32();

  const pos = new Float32Array(nv * 3);
  const norm = new Float32Array(nv * 3);
  const weight = new Float32Array(nv * 3);
  const boneIdx = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);

  let maxY = -1e9;
  for (let i = 0; i < nv; i++) {
    const px = r.readFloat32();
    const py = r.readFloat32();
    const pz = r.readFloat32();
    if (py > maxY) maxY = py;
    pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz;

    norm[i * 3] = r.readFloat32();
    norm[i * 3 + 1] = r.readFloat32();
    norm[i * 3 + 2] = r.readFloat32();

    weight[i * 3] = r.readFloat32();
    weight[i * 3 + 1] = r.readFloat32();
    weight[i * 3 + 2] = r.readFloat32();

    boneIdx[i * 3] = r.readUint8();
    boneIdx[i * 3 + 1] = r.readUint8();
    boneIdx[i * 3 + 2] = r.readUint8();
    r.skip(1);

    uv[i * 2] = r.readFloat32();
    uv[i * 2 + 1] = r.readFloat32();
  }

  const ni = r.readInt32();
  const indices = new Uint16Array(ni);
  for (let i = 0; i < ni; i++) {
    indices[i] = r.readUint16();
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geom.setAttribute('aWeight', new THREE.BufferAttribute(weight, 3));
  geom.setAttribute('aBoneIdx', new THREE.BufferAttribute(boneIdx, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeBoundingSphere();

  return {
    part: {
      boneCount,
      invBind,
      texIndex: texIdx,
      ownTexture,
      geometry: geom,
    },
    texIdx,
    rawPos: pos,
    rawWeight: weight,
    rawBoneIdx: boneIdx,
    maxY,
  };
}

export async function loadChrModel(url: string): Promise<ChrModelData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo cargar ${url} (${res.status})`);
  const buf = await res.arrayBuffer();
  const r = new BinaryReader(buf);

  const magic = r.readTag(4);
  if (magic !== 'CHR1') throw new Error(`CHR1 magic inválido en ${url}: ${magic}`);

  const boneCount = r.readInt32();
  if (boneCount > MAX_BONES) throw new Error(`${url}: ${boneCount} huesos > ${MAX_BONES}`);

  const parent = new Int32Array(boneCount);
  const tBind = new Float32Array(boneCount * 3);
  const qBind = new Float32Array(boneCount * 4);
  const rawBindMats = new Float32Array(boneCount * 16);
  const tmpM = new Float32Array(16);

  for (let i = 0; i < boneCount; i++) {
    parent[i] = r.readInt32();
    for (let k = 0; k < 16; k++) tmpM[k] = r.readFloat32();
    rawBindMats.set(tmpM, i * 16);
    tBind[i * 3] = tmpM[12];
    tBind[i * 3 + 1] = tmpM[13];
    tBind[i * 3 + 2] = tmpM[14];
    const [qx, qy, qz, qw] = mat4Rotation(tmpM);
    qBind[i * 4] = qx; qBind[i * 4 + 1] = qy; qBind[i * 4 + 2] = qz; qBind[i * 4 + 3] = qw;
  }

  const nClips = r.readInt32();
  const clips = new Map<string, ChrClip>();
  for (let c = 0; c < nClips; c++) {
    const name = r.readTag(4);
    const frameIni = r.readInt32();
    const frameFin = r.readInt32();
    const rotF: Float32Array[] = new Array(boneCount);
    const transF: Float32Array[] = new Array(boneCount);

    for (let b = 0; b < boneCount; b++) {
      const nr = r.readInt32();
      const rot = new Float32Array(nr * 5);
      for (let k = 0; k < nr; k++) {
        rot[k * 5] = r.readInt32();
        rot[k * 5 + 1] = r.readFloat32();
        rot[k * 5 + 2] = r.readFloat32();
        rot[k * 5 + 3] = r.readFloat32();
        rot[k * 5 + 4] = r.readFloat32();
      }
      rotF[b] = rot;

      const nt = r.readInt32();
      const trn = new Float32Array(nt * 4);
      for (let k = 0; k < nt; k++) {
        trn[k * 4] = r.readInt32();
        trn[k * 4 + 1] = r.readFloat32();
        trn[k * 4 + 2] = r.readFloat32();
        trn[k * 4 + 3] = r.readFloat32();
      }
      transF[b] = trn;
    }
    clips.set(name, { name, frameIni, frameFin, rotF, transF });
  }

  const children: number[][] = Array.from({ length: boneCount }, () => []);
  for (let i = 0; i < boneCount; i++) {
    const p = parent[i];
    if (p >= 0 && p < boneCount) children[p].push(i);
  }

  const nParts = r.readInt32();
  const parts: ChrPart[] = [];
  let maxY = -1e9;
  let rightHand = -1;
  let leftHand = -1;
  let upperParsed: ReturnType<typeof parseSkinnedPart> | null = null;
  let lowerParsed: ReturnType<typeof parseSkinnedPart> | null = null;

  for (let p = 0; p < nParts; p++) {
    const parsed = parseSkinnedPart(r);
    parts.push(parsed.part);
    if (parsed.maxY > maxY) maxY = parsed.maxY;
    if (p === 2) upperParsed = parsed;
    if (p === 3) lowerParsed = parsed;

    if (p === 4) {
      const posW = new Float32Array(boneCount);
      const negW = new Float32Array(boneCount);
      const nv = parsed.rawPos.length / 3;
      for (let i = 0; i < nv; i++) {
        const acc = parsed.rawPos[i * 3] > 0 ? posW : negW;
        for (let k = 0; k < 3; k++) {
          const b = parsed.rawBoneIdx[i * 3 + k] | 0;
          if (b >= 0 && b < boneCount) acc[b] += parsed.rawWeight[i * 3 + k];
        }
      }
      // Prefer wrist fork bones (2 children: thumb chain + finger chain, each with 1 child)
      for (let b = 0; b < boneCount; b++) {
        const ch = children[b];
        if (ch.length === 2 && children[ch[0]].length === 1 && children[ch[1]].length === 1) {
          if (posW[b] > 0 && (rightHand < 0 || posW[b] > posW[rightHand])) rightHand = b;
          if (negW[b] > 0 && (leftHand < 0 || negW[b] > negW[leftHand])) leftHand = b;
        }
      }
      // Fallback for skeletons without finger-fork hierarchy
      if (rightHand < 0 || leftHand < 0) {
        let bestPos = -1;
        let bestNeg = -1;
        for (let b = 0; b < boneCount; b++) {
          if (posW[b] > 0 && (bestPos < 0 || posW[b] > posW[bestPos])) bestPos = b;
          if (negW[b] > 0 && (bestNeg < 0 || negW[b] > negW[bestNeg])) bestNeg = b;
        }
        if (rightHand < 0) rightHand = bestPos;
        if (leftHand < 0) leftHand = bestNeg;
      }
    }
  }

  // Self-heal CHR1 files whose bindM header stored world matrices inv(invBind[i]) instead of local parent-relative matrices
  if (parts.length > 0 && parts[0].boneCount >= boneCount && boneCount > 1) {
    const invBind0 = parts[0].invBind;
    const prod = new Float32Array(16);
    let maxWorldProdErr = 0;
    let hasAccumChildErr = false;
    for (let i = 0; i < boneCount; i++) {
      mulMat4Col(rawBindMats, i * 16, invBind0, i * 16, prod, 0);
      for (let rIdx = 0; rIdx < 4; rIdx++) {
        for (let cIdx = 0; cIdx < 4; cIdx++) {
          const e = Math.abs(prod[cIdx * 4 + rIdx] - (rIdx === cIdx ? 1 : 0));
          if (e > maxWorldProdErr) maxWorldProdErr = e;
        }
      }
      if (parent[i] >= 0) {
        const pOff = parent[i] * 16;
        const pLen = Math.hypot(rawBindMats[pOff + 12], rawBindMats[pOff + 13], rawBindMats[pOff + 14]);
        if (pLen > 0.05) hasAccumChildErr = true;
      }
    }
    if (hasAccumChildErr && maxWorldProdErr < 0.02) {
      const localM = new Float32Array(16);
      for (let i = 0; i < boneCount; i++) {
        const pr = parent[i];
        if (pr >= 0 && pr < boneCount) {
          mulMat4Col(invBind0, pr * 16, rawBindMats, i * 16, localM, 0);
        } else {
          localM.set(rawBindMats.subarray(i * 16, i * 16 + 16));
        }
        tBind[i * 3] = localM[12];
        tBind[i * 3 + 1] = localM[13];
        tBind[i * 3 + 2] = localM[14];
        const [qx, qy, qz, qw] = mat4Rotation(localM);
        qBind[i * 4] = qx;
        qBind[i * 4 + 1] = qy;
        qBind[i * 4 + 2] = qz;
        qBind[i * 4 + 3] = qw;
      }
    }
  }

  const isPlayableChar = url.includes('character_');
  const isNpc = url.includes('npc_');
  const nt = r.readInt32();
  const textures: (DecodedTexture | null)[] = [];
  for (let i = 0; i < nt; i++) {
    // Playable character parts 0(face), 2..5(body/armor) store specular/gloss in alpha, never transparency; only hair(1) uses cutout
    const allowTexCutout = isPlayableChar ? i === 1 : !isNpc;
    textures.push(readShaiya16Texture(r, THREE.ClampToEdgeWrapping, allowTexCutout));
  }

  const height = maxY > -1e8 ? Math.max(0.3, Math.min(40, maxY)) : 2.0;

  const modelData: ChrModelData = {
    boneCount,
    parent,
    tBind,
    qBind,
    clips,
    parts,
    textures,
    height,
    rightHand,
    leftHand,
    rightHandInfo: null,
    leftHandInfo: null,
    poseHands: new Map(),
    pelvisSeatOffset: { x: 0, y: -0.055, z: 0 },
    chestBackAnchor: { bone: 4, x: 0, y: 1.44, z: 0.1 },
    adjCache: new Map(),
    dispose: () => {
      for (const p of parts) {
        p.geometry.dispose();
        p.ownTexture?.texture.dispose();
      }
      for (const t of textures) t?.texture.dispose();
    },
  };

  // Extract hand grip geometry & thumb orientation directly from the character's IDLE animation
  const idleClip = clips.get('IDLE') ?? clips.values().next().value;
  const idleWorld =
    idleClip && (rightHand >= 0 || leftHand >= 0 || isPlayableChar)
      ? new Float32Array(boneCount * 16)
      : null;
  if (idleClip && idleWorld) {
    evaluateClipWorld(
      modelData,
      idleClip,
      0,
      false,
      false,
      idleWorld,
      new Float32Array(3),
      new Float32Array(4),
      new Float32Array(16)
    );

    const extractHandInfo = (wb: number): HandGripInfo | null => {
      if (wb < 0 || wb >= boneCount) return null;
      const ch = children[wb];
      if (ch.length !== 2 || children[ch[0]].length !== 1 || children[ch[1]].length !== 1) {
        return null;
      }
      const o = wb * 16;
      const toLocal = (cb: number): [number, number, number] => {
        const co = cb * 16;
        const dx = idleWorld[co + 12] - idleWorld[o + 12];
        const dy = idleWorld[co + 13] - idleWorld[o + 13];
        const dz = idleWorld[co + 14] - idleWorld[o + 14];
        return [
          idleWorld[o] * dx + idleWorld[o + 1] * dy + idleWorld[o + 2] * dz,
          idleWorld[o + 4] * dx + idleWorld[o + 5] * dy + idleWorld[o + 6] * dz,
          idleWorld[o + 8] * dx + idleWorld[o + 9] * dy + idleWorld[o + 10] * dz,
        ];
      };
      const l0 = toLocal(ch[0]);
      const l1 = toLocal(ch[1]);
      const thIs0 = Math.abs(l0[1]) > Math.abs(l1[1]);
      const thLoc = thIs0 ? l0 : l1;
      const fgChild = thIs0 ? ch[1] : ch[0];
      const fgLoc = toLocal(fgChild);
      const ftLoc = toLocal(children[fgChild][0]);
      return {
        thumbSign: thLoc[1] >= 0 ? 1 : -1,
        palmX: fgLoc[0] > 0.01 ? fgLoc[0] * 0.72 : 0.075,
        palmZ: ftLoc[2] > 0.005 ? Math.max(0.014, ftLoc[2] * 0.42) : 0.02,
      };
    };

    modelData.rightHandInfo = rightHand >= 0 ? extractHandInfo(rightHand) : null;
    modelData.leftHandInfo = leftHand >= 0 ? extractHandInfo(leftHand) : null;

    if (isPlayableChar && boneCount > 1) {
      const m4 = new THREE.Matrix4();
      const m4Rot = new THREE.Matrix4();
      const qFromWorld = (arr: Float32Array, idx: number): THREE.Quaternion => {
        m4.fromArray(arr, idx * 16);
        m4Rot.extractRotation(m4);
        return new THREE.Quaternion().setFromRotationMatrix(m4Rot);
      };
      const vFromWorld = (arr: Float32Array, idx: number): THREE.Vector3 =>
        new THREE.Vector3(arr[idx * 16 + 12], arr[idx * 16 + 13], arr[idx * 16 + 14]);

      const legChains: number[][] = [];
      for (const c1 of children[1] ?? []) {
        let cur = c1;
        const chain = [cur];
        while (children[cur] && children[cur].length === 1) {
          cur = children[cur][0];
          chain.push(cur);
        }
        if (chain.length >= 4 && idleWorld[cur * 16 + 13] < 0.25) {
          legChains.push(chain);
        }
      }

      if (legChains.length >= 2) {
        const idleHipYaw = Math.atan2(idleWorld[16 + 8], -idleWorld[16 + 10]);
        const idleHipPos = vFromWorld(idleWorld, 1);
        const yAxis = new THREE.Vector3(0, 1, 0);
        const qNegIdleYaw = new THREE.Quaternion().setFromAxisAngle(yAxis, idleHipYaw);

        const legConfigs = legChains
          .slice(0, 2)
          .map((chain) => {
            const p0Rel = vFromWorld(idleWorld, chain[0]).sub(idleHipPos).applyQuaternion(qNegIdleYaw);
            const side: 1 | -1 = p0Rel.x >= 0 ? 1 : -1;
            const d0 = vFromWorld(idleWorld, chain[1]).sub(vFromWorld(idleWorld, chain[0])).normalize();
            const d1 = vFromWorld(idleWorld, chain[2]).sub(vFromWorld(idleWorld, chain[1])).normalize();
            const d2 = vFromWorld(idleWorld, chain[3]).sub(vFromWorld(idleWorld, chain[2])).normalize();
            const q0 = qFromWorld(idleWorld, chain[0]);
            const q1 = qFromWorld(idleWorld, chain[1]);
            const q2 = qFromWorld(idleWorld, chain[2]);
            const d1Local = d1.clone().applyQuaternion(q1.clone().invert());
            const d2Local = d2.clone().applyQuaternion(q2.clone().invert());
            return { chain, side, d0, q0, q1, q2, d1Local, d2Local };
          });

        const rideWorldTmp = new Float32Array(boneCount * 16);
        const scT = new Float32Array(3);
        const scQ = new Float32Array(4);
        const scLocal = new Float32Array(16);

        for (const clipName of ['VIDL', 'VRUN'] as const) {
          const clip = modelData.clips.get(clipName);
          if (!clip) continue;
          const span = Math.max(0, clip.frameFin - clip.frameIni);
          const frames: number[] = [];
          for (let f = clip.frameIni; f < clip.frameFin; f += 2) {
            frames.push(f);
          }
          frames.push(clip.frameFin);

          const rotAccum = legConfigs.map(() => [
            new Float32Array(frames.length * 5),
            new Float32Array(frames.length * 5),
            new Float32Array(frames.length * 5),
          ]);

          for (let fi = 0; fi < frames.length; fi++) {
            const f = frames[fi];
            const tSec = (f - clip.frameIni) / ANIM_FPS;
            evaluateClipWorld(modelData, clip, tSec, false, false, rideWorldTmp, scT, scQ, scLocal);

            const yawRide = Math.atan2(rideWorldTmp[16 + 8], -rideWorldTmp[16 + 10]);
            const qAlignIdleToRide = new THREE.Quaternion().setFromAxisAngle(
              yAxis,
              -yawRide - -idleHipYaw
            );
            const qPF2W = new THREE.Quaternion().setFromAxisAngle(yAxis, -yawRide);
            const phase = span > 0 ? ((f - clip.frameIni) / span) * Math.PI * 2 : 0;
            const flex = clipName === 'VRUN' ? Math.sin(phase) * 0.035 : Math.sin(phase) * 0.008;

            for (let li = 0; li < legConfigs.length; li++) {
              const lc = legConfigs[li];
              const [b0, b1, b2] = lc.chain;
              const s = lc.side;

              const dThighPF = new THREE.Vector3(s * 0.25, -0.225 + flex * 0.4, -0.28 - flex * 0.35).normalize();
              const dShinPF = new THREE.Vector3(s * 0.05, -0.4, 0.13 + flex * 0.5).normalize();
              const dFootPF = new THREE.Vector3(s * 0.24, -0.15 - flex * 0.25, -0.96).normalize();

              const dThighW = dThighPF.applyQuaternion(qPF2W);
              const dShinW = dShinPF.applyQuaternion(qPF2W);
              const dFootW = dFootPF.applyQuaternion(qPF2W);

              const q0IdleW = qAlignIdleToRide.clone().multiply(lc.q0);
              const q1IdleW = qAlignIdleToRide.clone().multiply(lc.q1);
              const q2IdleW = qAlignIdleToRide.clone().multiply(lc.q2);

              const qOutYaw = new THREE.Quaternion().setFromAxisAngle(yAxis, (-s * 14 * Math.PI) / 180);
              const qYawTotal = qOutYaw.clone().multiply(qAlignIdleToRide);
              const q0Yawed = qOutYaw.clone().multiply(q0IdleW);
              const d0Yawed = lc.d0.clone().applyQuaternion(qYawTotal);
              const q0TargetW = new THREE.Quaternion().setFromUnitVectors(d0Yawed, dThighW).multiply(q0Yawed);

              const q01Idle = q0IdleW.clone().invert().multiply(q1IdleW);
              const q1PreW = q0TargetW.clone().multiply(q01Idle);
              const d1PreW = lc.d1Local.clone().applyQuaternion(q1PreW);
              const q1TargetW = new THREE.Quaternion().setFromUnitVectors(d1PreW, dShinW).multiply(q1PreW);

              const q12Idle = q1IdleW.clone().invert().multiply(q2IdleW);
              const q2PreW = q1TargetW.clone().multiply(q12Idle);
              const d2PreW = lc.d2Local.clone().applyQuaternion(q2PreW);
              const q2TargetW = new THREE.Quaternion().setFromUnitVectors(d2PreW, dFootW).multiply(q2PreW);

              const pIdx = parent[b0] >= 0 ? parent[b0] : 1;
              const qParentW = qFromWorld(rideWorldTmp, pIdx);
              const q0Loc = qParentW.invert().multiply(q0TargetW).normalize();
              const q1Loc = q0TargetW.clone().invert().multiply(q1TargetW).normalize();
              const q2Loc = q1TargetW.clone().invert().multiply(q2TargetW).normalize();

              const outIdx = fi * 5;
              const [r0, r1, r2] = rotAccum[li];
              r0[outIdx] = f; r0[outIdx + 1] = q0Loc.x; r0[outIdx + 2] = q0Loc.y; r0[outIdx + 3] = q0Loc.z; r0[outIdx + 4] = q0Loc.w;
              r1[outIdx] = f; r1[outIdx + 1] = q1Loc.x; r1[outIdx + 2] = q1Loc.y; r1[outIdx + 3] = q1Loc.z; r1[outIdx + 4] = q1Loc.w;
              r2[outIdx] = f; r2[outIdx + 1] = q2Loc.x; r2[outIdx + 2] = q2Loc.y; r2[outIdx + 3] = q2Loc.z; r2[outIdx + 4] = q2Loc.w;
            }
          }

          for (let li = 0; li < legConfigs.length; li++) {
            const [b0, b1, b2] = legConfigs[li].chain;
            clip.rotF[b0] = rotAccum[li][0];
            clip.rotF[b1] = rotAccum[li][1];
            clip.rotF[b2] = rotAccum[li][2];
          }
        }
      }
    }
  }

  const rideClip = clips.get('VIDL') ?? clips.get('SIT_') ?? idleClip;
  if (isPlayableChar && rideClip && lowerParsed && boneCount > 1) {
    const rideWorld = new Float32Array(boneCount * 16);
    evaluateClipWorld(
      modelData,
      rideClip,
      0,
      false,
      false,
      rideWorld,
      new Float32Array(3),
      new Float32Array(4),
      new Float32Array(16)
    );
    const invBind = lowerParsed.part.invBind;
    const pbc = Math.min(boneCount, lowerParsed.part.boneCount);
    const skins = new Float32Array(pbc * 16);
    for (let b = 0; b < pbc; b++) {
      mulMat4Col(rideWorld, b * 16, invBind, b * 16, skins, b * 16);
    }
    const { rawPos, rawWeight, rawBoneIdx } = lowerParsed;
    const nv = rawPos.length / 3;
    let sumX = 0;
    let sumZ = 0;
    const ys: number[] = [];
    for (let i = 0; i < nv; i++) {
      let pw = 0;
      for (let k = 0; k < 3; k++) {
        const b = rawBoneIdx[i * 3 + k] | 0;
        if (b === 0 || b === 1) pw += rawWeight[i * 3 + k];
      }
      if (pw < 0.55) continue;
      const px = rawPos[i * 3];
      const py = rawPos[i * 3 + 1];
      const pz = rawPos[i * 3 + 2];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = 0; k < 3; k++) {
        const w = rawWeight[i * 3 + k];
        const b = rawBoneIdx[i * 3 + k] | 0;
        if (w > 0 && b >= 0 && b < pbc) {
          const m = b * 16;
          x += w * (skins[m] * px + skins[m + 4] * py + skins[m + 8] * pz + skins[m + 12]);
          y += w * (skins[m + 1] * px + skins[m + 5] * py + skins[m + 9] * pz + skins[m + 13]);
          z += w * (skins[m + 2] * px + skins[m + 6] * py + skins[m + 10] * pz + skins[m + 14]);
        }
      }
      sumX += x;
      sumZ += z;
      ys.push(y);
    }
    if (ys.length > 0) {
      ys.sort((a, b) => a - b);
      const seatY = ys[Math.max(0, Math.floor(ys.length * 0.08))];
      const hx = rideWorld[16 + 12];
      const hy = rideWorld[16 + 13];
      const hz = rideWorld[16 + 14];
      modelData.pelvisSeatOffset = {
        x: sumX / ys.length - hx,
        y: seatY - hy,
        z: sumZ / ys.length - hz,
      };
    }
  }

  if (isPlayableChar && upperParsed && boneCount > 4) {
    const { rawPos, rawWeight, rawBoneIdx } = upperParsed;
    const nv = rawPos.length / 3;
    const pbc = Math.min(boneCount, upperParsed.part.boneCount);
    const invBind = upperParsed.part.invBind;
    const skins = new Float32Array(pbc * 16);
    if (idleWorld) {
      for (let b = 0; b < pbc; b++) {
        mulMat4Col(idleWorld, b * 16, invBind, b * 16, skins, b * 16);
      }
    } else {
      for (let b = 0; b < pbc; b++) {
        skins[b * 16] = 1;
        skins[b * 16 + 5] = 1;
        skins[b * 16 + 10] = 1;
        skins[b * 16 + 15] = 1;
      }
    }

    const skinnedPts: { x: number; y: number; z: number }[] = new Array(nv);
    let minY = Infinity;
    let maxY = -Infinity;
    let sumAllX = 0;
    for (let i = 0; i < nv; i++) {
      const px = rawPos[i * 3];
      const py = rawPos[i * 3 + 1];
      const pz = rawPos[i * 3 + 2];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = 0; k < 3; k++) {
        const w = rawWeight[i * 3 + k];
        const b = rawBoneIdx[i * 3 + k] | 0;
        if (w > 0 && b >= 0 && b < pbc) {
          const m = b * 16;
          x += w * (skins[m] * px + skins[m + 4] * py + skins[m + 8] * pz + skins[m + 12]);
          y += w * (skins[m + 1] * px + skins[m + 5] * py + skins[m + 9] * pz + skins[m + 13]);
          z += w * (skins[m + 2] * px + skins[m + 6] * py + skins[m + 10] * pz + skins[m + 14]);
        }
      }
      skinnedPts[i] = { x, y, z };
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumAllX += x;
    }

    const midX = nv > 0 ? sumAllX / nv : 0;
    const span = Math.max(0.01, maxY - minY);
    const yLo = minY + span * 0.56;
    const yHi = minY + span * 0.84;

    const spineBand: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < nv; i++) {
      const pt = skinnedPts[i];
      if (pt.y < yLo || pt.y > yHi || pt.z <= 0.01) continue;
      if (Math.abs(pt.x - midX) < 0.09) {
        spineBand.push(pt);
      }
    }
    const candidates =
      spineBand.length >= 3
        ? spineBand
        : skinnedPts.filter((pt) => pt.y >= yLo && pt.y <= yHi && pt.z > 0);

    if (candidates.length > 0) {
      let sumX = 0;
      let sumY = 0;
      const zs: number[] = [];
      for (const v of candidates) {
        sumX += v.x;
        sumY += v.y;
        zs.push(v.z);
      }
      zs.sort((a, b) => a - b);
      const backZ = zs[Math.min(zs.length - 1, Math.floor(zs.length * 0.9))];
      const worldAnchor = new THREE.Vector3(
        sumX / candidates.length,
        sumY / candidates.length,
        backZ
      );
      if (pbc > 4) {
        const skin4 = new THREE.Matrix4().fromArray(skins, 4 * 16);
        const det = skin4.determinant();
        if (Math.abs(det) > 1e-6) {
          worldAnchor.applyMatrix4(skin4.invert());
        }
      }
      modelData.chestBackAnchor = {
        bone: 4,
        x: worldAnchor.x,
        y: worldAnchor.y,
        z: worldAnchor.z,
      };
    }
  }

  return modelData;
}

export async function loadArmorPiece(url: string): Promise<ChrPart | null> {
  const candidates = [url];
  if (url.endsWith('_20.bin')) {
    candidates.push(url.replace(/_20\.bin$/, '_10.bin'), url.replace(/_20\.bin$/, '_1.bin'));
  } else if (url.endsWith('_10.bin')) {
    candidates.push(url.replace(/_10\.bin$/, '_1.bin'));
  }

  let buf: ArrayBuffer | null = null;
  for (const cand of candidates) {
    try {
      const res = await fetch(cand);
      const ctype = res.headers.get('content-type')?.toLowerCase() ?? '';
      if (res.ok && !ctype.includes('text/html')) {
        const ab = await res.arrayBuffer();
        if (ab.byteLength >= 8) {
          const head = String.fromCharCode(...new Uint8Array(ab, 0, 3));
          if (head === 'ARM') {
            buf = ab;
            break;
          }
        }
      }
    } catch {
      // try next fallback tier
    }
  }
  if (!buf) return null;

  const r = new BinaryReader(buf);
  const magic = r.readTag(3);
  if (magic !== 'ARM') return null;
  r.skip(1); // '1'
  const count = r.readInt32();
  if (count < 1) return null;
  const parsed = parseSkinnedPart(r);
  const nt = r.readInt32();
  if (parsed.texIdx >= 0 && nt >= 1) {
    // Shaiya armor RGBA4444 alpha is a specular/gloss mask, never cutout transparency
    parsed.part.ownTexture = readShaiya16Texture(r, THREE.ClampToEdgeWrapping, false);
  }
  return parsed.part;
}

function evaluateModelIdleWorld(model: ChrModelData): Float32Array {
  const out = new Float32Array(model.boneCount * 16);
  const idleClip = model.clips.get('IDLE') ?? model.clips.values().next().value;
  if (idleClip) {
    evaluateClipWorld(
      model,
      idleClip,
      0,
      false,
      false,
      out,
      new Float32Array(3),
      new Float32Array(4),
      new Float32Array(16)
    );
    return out;
  }
  const scLocal = new Float32Array(16);
  const scT = new Float32Array(3);
  const scQ = new Float32Array(4);
  for (let i = 0; i < model.boneCount; i++) {
    scT[0] = model.tBind[i * 3];
    scT[1] = model.tBind[i * 3 + 1];
    scT[2] = model.tBind[i * 3 + 2];
    scQ[0] = model.qBind[i * 4];
    scQ[1] = model.qBind[i * 4 + 1];
    scQ[2] = model.qBind[i * 4 + 2];
    scQ[3] = model.qBind[i * 4 + 3];
    quatToMat4(scQ, scT, scLocal);
    const p = model.parent[i];
    if (p >= 0 && p < i) {
      mulMat4Col(out, p * 16, scLocal, 0, out, i * 16);
    } else {
      out.set(scLocal, i * 16);
    }
  }
  return out;
}

export function remapArmorPartToModel(
  part: ChrPart,
  sourceModel: ChrModelData,
  targetModel: ChrModelData
): ChrPart {
  if (
    sourceModel === targetModel ||
    (part.boneCount === targetModel.boneCount &&
      sourceModel.boneCount === targetModel.boneCount &&
      sourceModel.parent.every((v, i) => v === targetModel.parent[i]))
  ) {
    return part;
  }

  const srcWorld = evaluateModelIdleWorld(sourceModel);
  const tgtWorld = evaluateModelIdleWorld(targetModel);

  const measureSpan = (world: Float32Array, bc: number) => {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < bc; i++) {
      const x = world[i * 16 + 12];
      const y = world[i * 16 + 13];
      const z = world[i * 16 + 14];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return {
      minY: Number.isFinite(minY) ? minY : 0,
      spanX: Math.max(0.2, (maxX - minX) * 0.5),
      spanY: Math.max(0.4, maxY - minY),
      spanZ: Math.max(0.2, (maxZ - minZ) * 0.5),
    };
  };

  const srcSpan = measureSpan(srcWorld, sourceModel.boneCount);
  const tgtSpan = measureSpan(tgtWorld, targetModel.boneCount);

  const boneMap = new Int32Array(Math.max(part.boneCount, sourceModel.boneCount));
  for (let sb = 0; sb < boneMap.length; sb++) {
    if (sb === 0) {
      boneMap[sb] = 0;
      continue;
    }
    if (sb === 1 && targetModel.boneCount > 1) {
      boneMap[sb] = 1;
      continue;
    }
    if (sb === sourceModel.rightHand && targetModel.rightHand >= 0) {
      boneMap[sb] = targetModel.rightHand;
      continue;
    }
    if (sb === sourceModel.leftHand && targetModel.leftHand >= 0) {
      boneMap[sb] = targetModel.leftHand;
      continue;
    }
    const clampedSb = Math.min(sb, sourceModel.boneCount - 1);
    const sx = srcWorld[clampedSb * 16 + 12];
    const sy = srcWorld[clampedSb * 16 + 13];
    const sz = srcWorld[clampedSb * 16 + 14];
    const side = Math.abs(sx) < 0.045 ? 0 : sx > 0 ? 1 : -1;

    const nsx = sx / srcSpan.spanX;
    const nsy = (sy - srcSpan.minY) / srcSpan.spanY;
    const nsz = sz / srcSpan.spanZ;

    let bestTb = Math.min(clampedSb, targetModel.boneCount - 1);
    let bestScore = Infinity;

    for (let pass = 0; pass < 2; pass++) {
      for (let tb = 0; tb < targetModel.boneCount; tb++) {
        const tx = tgtWorld[tb * 16 + 12];
        const tSide = Math.abs(tx) < 0.055 ? 0 : tx > 0 ? 1 : -1;
        if (pass === 0 && tSide !== side) continue;
        const ty = tgtWorld[tb * 16 + 13];
        const tz = tgtWorld[tb * 16 + 14];
        const ntx = tx / tgtSpan.spanX;
        const nty = (ty - tgtSpan.minY) / tgtSpan.spanY;
        const ntz = tz / tgtSpan.spanZ;
        const dx = ntx - nsx;
        const dy = nty - nsy;
        const dz = ntz - nsz;
        const score = dx * dx * 1.4 + dy * dy * 2.2 + dz * dz * 1.1;
        if (score < bestScore) {
          bestScore = score;
          bestTb = tb;
        }
      }
      if (bestScore < Infinity) break;
    }
    boneMap[sb] = bestTb;
  }

  const pbc = Math.min(part.boneCount, sourceModel.boneCount);
  const srcSkin = new Float32Array(pbc * 16);
  for (let b = 0; b < pbc; b++) {
    mulMat4Col(srcWorld, b * 16, part.invBind, b * 16, srcSkin, b * 16);
  }

  const newInvBind = new Float32Array(targetModel.boneCount * 16);
  const tmpM = new THREE.Matrix4();
  const invM = new THREE.Matrix4();
  for (let b = 0; b < targetModel.boneCount; b++) {
    tmpM.fromArray(tgtWorld, b * 16);
    if (Math.abs(tmpM.determinant()) > 1e-8) {
      invM.copy(tmpM).invert();
      newInvBind.set(invM.elements, b * 16);
    } else {
      newInvBind[b * 16] = 1;
      newInvBind[b * 16 + 5] = 1;
      newInvBind[b * 16 + 10] = 1;
      newInvBind[b * 16 + 15] = 1;
    }
  }

  const posAttr = part.geometry.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = part.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const weightAttr = part.geometry.getAttribute('aWeight') as THREE.BufferAttribute;
  const boneIdxAttr = part.geometry.getAttribute('aBoneIdx') as THREE.BufferAttribute;
  const uvAttr = part.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const idxAttr = part.geometry.getIndex();

  const nv = posAttr.count;
  const posScale = targetModel.height / Math.max(0.3, sourceModel.height);
  const newPos = new Float32Array(nv * 3);
  const newNorm = new Float32Array(nv * 3);
  const newWeight = new Float32Array(weightAttr.array as Float32Array);
  const newBoneIdx = new Float32Array(nv * 3);

  for (let i = 0; i < nv; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const nx = normAttr ? normAttr.getX(i) : 0;
    const ny = normAttr ? normAttr.getY(i) : 1;
    const nz = normAttr ? normAttr.getZ(i) : 0;

    let wx = 0, wy = 0, wz = 0;
    let rnx = 0, rny = 0, rnz = 0;
    let wSum = 0;

    for (let k = 0; k < 3; k++) {
      const w = weightAttr.getComponent(i, k);
      const sb = Math.max(0, Math.min(part.boneCount - 1, Math.round(boneIdxAttr.getComponent(i, k))));
      newBoneIdx[i * 3 + k] = boneMap[sb] ?? 0;
      if (w > 0 && sb < pbc) {
        const m = sb * 16;
        wx += w * (srcSkin[m] * px + srcSkin[m + 4] * py + srcSkin[m + 8] * pz + srcSkin[m + 12]);
        wy += w * (srcSkin[m + 1] * px + srcSkin[m + 5] * py + srcSkin[m + 9] * pz + srcSkin[m + 13]);
        wz += w * (srcSkin[m + 2] * px + srcSkin[m + 6] * py + srcSkin[m + 10] * pz + srcSkin[m + 14]);
        rnx += w * (srcSkin[m] * nx + srcSkin[m + 4] * ny + srcSkin[m + 8] * nz);
        rny += w * (srcSkin[m + 1] * nx + srcSkin[m + 5] * ny + srcSkin[m + 9] * nz);
        rnz += w * (srcSkin[m + 2] * nx + srcSkin[m + 6] * ny + srcSkin[m + 10] * nz);
        wSum += w;
      }
    }

    if (wSum > 0.001) {
      newPos[i * 3] = (wx / wSum) * posScale;
      newPos[i * 3 + 1] = (wy / wSum) * posScale;
      newPos[i * 3 + 2] = (wz / wSum) * posScale;
      const nl = Math.hypot(rnx, rny, rnz) || 1;
      newNorm[i * 3] = rnx / nl;
      newNorm[i * 3 + 1] = rny / nl;
      newNorm[i * 3 + 2] = rnz / nl;
    } else {
      newPos[i * 3] = px * posScale;
      newPos[i * 3 + 1] = py * posScale;
      newPos[i * 3 + 2] = pz * posScale;
      newNorm[i * 3] = nx;
      newNorm[i * 3 + 1] = ny;
      newNorm[i * 3 + 2] = nz;
    }
  }

  const newGeom = new THREE.BufferGeometry();
  newGeom.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
  newGeom.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
  newGeom.setAttribute('aWeight', new THREE.BufferAttribute(newWeight, 3));
  newGeom.setAttribute('aBoneIdx', new THREE.BufferAttribute(newBoneIdx, 3));
  if (uvAttr) {
    newGeom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvAttr.array as Float32Array), 2));
  }
  if (idxAttr) {
    newGeom.setIndex(idxAttr.clone());
  }
  newGeom.computeBoundingSphere();

  part.geometry.dispose();
  return {
    boneCount: targetModel.boneCount,
    invBind: newInvBind,
    texIndex: part.texIndex,
    ownTexture: part.ownTexture,
    geometry: newGeom,
  };
}

export async function loadWeaponModel(url: string): Promise<WeaponModelData | null> {
  const res = await fetch(url);
  const ctype = res.headers.get('content-type')?.toLowerCase() ?? '';
  if (!res.ok || ctype.includes('text/html')) return null;
  const buf = await res.arrayBuffer();
  const r = new BinaryReader(buf);
  const magic = r.readTag(4);
  if (magic !== 'WPN1') return null;

  const nv = r.readInt32();
  const pos = new Float32Array(nv * 3);
  const norm = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);

  for (let i = 0; i < nv; i++) {
    pos[i * 3] = r.readFloat32();
    pos[i * 3 + 1] = r.readFloat32();
    pos[i * 3 + 2] = r.readFloat32();
    norm[i * 3] = r.readInt8() / 127;
    norm[i * 3 + 1] = r.readInt8() / 127;
    norm[i * 3 + 2] = r.readInt8() / 127;
    r.skip(1);
    uv[i * 2] = float16ToFloat32(r.readUint16());
    uv[i * 2 + 1] = float16ToFloat32(r.readUint16());
  }

  const ni = r.readInt32();
  const indices = new Uint16Array(ni);
  for (let i = 0; i < ni; i++) {
    indices[i] = r.readUint16();
  }

  const tex = readShaiya16Texture(r, THREE.RepeatWrapping, false);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.computeBoundingSphere();

  return {
    geometry: geom,
    texture: tex,
    dispose: () => {
      geom.dispose();
      tex?.texture.dispose();
    },
  };
}

function getHandPoseIdle(model: ChrModelData): Float32Array {
  const cached = model.poseHands.get('IDLE');
  if (cached) return cached;
  const p = new Float32Array(32);
  const clip = model.clips.get('IDLE');
  if (clip) {
    const tmpWorld = new Float32Array(model.boneCount * 16);
    evaluateClipWorld(
      model,
      clip,
      0,
      false,
      false,
      tmpWorld,
      new Float32Array(3),
      new Float32Array(4),
      new Float32Array(16)
    );
    if (model.rightHand >= 0) p.set(tmpWorld.subarray(model.rightHand * 16, model.rightHand * 16 + 16), 0);
    if (model.leftHand >= 0) p.set(tmpWorld.subarray(model.leftHand * 16, model.leftHand * 16 + 16), 16);
  }
  model.poseHands.set('IDLE', p);
  return p;
}

export function readyClipFor(cls: string): string {
  switch (cls) {
    case '13':
    case '14':
      return 'BRDY';
    case '12':
      return 'MRDY';
    case '02':
    case '04':
    case '06':
    case '08':
    case '11':
      return 'SRDY';
    case '05':
    case '09':
    case '15':
      return 'NRDY';
    default:
      return 'RDY_';
  }
}

export function attackPrefixFor(cls: string): string {
  switch (cls) {
    case '13':
    case '14':
      return 'BAT';
    case '12':
      return 'MAT';
    case '02':
    case '04':
    case '06':
    case '08':
    case '11':
      return 'SAT';
    case '05':
    case '09':
    case '15':
      return 'NAT';
    default:
      return 'ATK';
  }
}

function computeWeaponAdj(model: ChrModelData, weaponClass: string, leftBone: boolean): Float32Array {
  const key = `v55_idle_${weaponClass}_${leftBone ? 'L' : 'R'}`;
  const cached = model.adjCache.get(key);
  if (cached) return cached;

  const info = leftBone ? model.leftHandInfo : model.rightHandInfo;
  if (info) {
    const { thumbSign, palmX, palmZ } = info;
    let adj: Float32Array;
    if (weaponClass === '19') {
      // Escudo: +X_wpn hacia el codo (-X_w), +Y_wpn hacia afuera del dorso (-Z_w), +Z_wpn ancho (+Y_w)
      adj = new Float32Array([
        -1, 0, 0, 0,
        0, 0, -1, 0,
        0, 1, 0, 0,
        0.02, 0, -0.02, 1,
      ]);
    } else if (weaponClass === '13' || weaponClass === '14') {
      // Arco: palas (+Y_wpn) alineadas con el pulgar en IDLE, vientre (-Z_wpn) hacia los nudillos (+X_w)
      adj = new Float32Array([
        0, 0, thumbSign, 0,
        0, thumbSign, 0, 0,
        -1, 0, 0, 0,
        palmX, 0, palmZ, 1,
      ]);
    } else {
      // Baculos (12) inclinados hacia arriba (-X_w); espadas/hachas/dagas alineadas al agarre natural del pulgar
      const tilt = weaponClass === '12' ? -1.05 : -0.18;
      let yx = tilt;
      let yy = thumbSign;
      let yz = 0;
      const yl = Math.hypot(yx, yy, yz) || 1;
      yx /= yl;
      yy /= yl;
      yz /= yl;

      let zx = -1 + yx * yx;
      let zy = yx * yy;
      let zz = 0;
      const zl = Math.hypot(zx, zy, zz) || 1;
      zx /= zl;
      zy /= zl;
      zz /= zl;

      const xx = yy * zz - yz * zy;
      const xy = yz * zx - yx * zz;
      const xz = yx * zy - yy * zx;

      // Centrar la empuñadura local (0.017, 0, 0.017) dentro del puño medido en IDLE
      const gx = 0.017;
      const gz = 0.017;
      const tx = palmX - (xx * gx + zx * gz);
      const ty = -(xy * gx + zy * gz);
      const tz = palmZ - (xz * gx + zz * gz);

      adj = new Float32Array([
        xx, xy, xz, 0,
        yx, yy, yz, 0,
        zx, zy, zz, 0,
        tx, ty, tz, 1,
      ]);
    }
    model.adjCache.set(key, adj);
    return adj;
  }

  // Fallback for skeletons without wrist-fork hierarchy
  const idle = getHandPoseIdle(model);
  const o = leftBone ? 16 : 0;
  let adj = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  if (idle[o + 15] !== 0) {
    const s = leftBone ? -1 : 1;
    const isBow = weaponClass === '13' || weaponClass === '14';
    const e: number[][] = isBow
      ? [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ]
      : weaponClass === '19'
        ? [
            [0, 1, 0],
            [s, 0, 0],
            [0, 0, -s],
          ]
        : [
            [1, 0, 0],
            [0, 0.45, -0.89],
            [0, 0.89, 0.45],
          ];
    const a2 = new Float32Array(16);
    for (let k = 0; k < 3; k++) {
      a2[k * 4] = idle[o] * e[k][0] + idle[o + 1] * e[k][1] + idle[o + 2] * e[k][2];
      a2[k * 4 + 1] = idle[o + 4] * e[k][0] + idle[o + 5] * e[k][1] + idle[o + 6] * e[k][2];
      a2[k * 4 + 2] = idle[o + 8] * e[k][0] + idle[o + 9] * e[k][1] + idle[o + 10] * e[k][2];
    }
    a2[15] = 1;
    adj = a2;
  }

  model.adjCache.set(key, adj);
  return adj;
}

export class ChrEntityInstance {
  public readonly group = new THREE.Group();
  public readonly model: ChrModelData;
  private readonly fogColor: THREE.Color;
  private readonly fallbackTex: THREE.DataTexture;

  private readonly world: Float32Array;
  private readonly scLocal = new Float32Array(16);
  private readonly scT = new Float32Array(3);
  private readonly scQ = new Float32Array(4);
  private readonly boneMatScratch = new Float32Array(16);

  private partEntries: {
    slot: ArmorSlotId;
    part: ChrPart;
    mesh: THREE.Mesh;
    material: THREE.ShaderMaterial;
    bones: THREE.Matrix4[];
  }[] = [];

  private armor: ArmorSlots = {};
  private weaponMesh: THREE.Mesh | null = null;
  private weaponMat: THREE.ShaderMaterial | null = null;
  private weaponClass = '12';
  private weaponLeft = false;

  private shieldMesh: THREE.Mesh | null = null;
  private shieldMat: THREE.ShaderMaterial | null = null;
  private shieldClass = '19';
  private shieldLeft = true;

  private tintColor = new THREE.Color(1, 1, 1);

  constructor(model: ChrModelData, fogColor: THREE.Color) {
    this.model = model;
    this.fogColor = fogColor;
    this.world = new Float32Array(model.boneCount * 16);
    this.fallbackTex = new THREE.DataTexture(new Uint8Array([178, 153, 128, 255]), 1, 1, THREE.RGBAFormat);
    this.fallbackTex.needsUpdate = true;
    this.rebuildParts();
  }

  public setArmor(armor: ArmorSlots): void {
    this.armor = armor;
    this.rebuildParts();
  }

  public getBoneWorldMatrix(boneIdx: number, out: THREE.Matrix4): boolean {
    if (boneIdx < 0 || boneIdx >= this.model.boneCount) return false;
    out.fromArray(this.world, boneIdx * 16);
    return true;
  }

  public getBoneSkinMatrix(boneIdx: number, out: THREE.Matrix4, partIdx = 2): boolean {
    if (boneIdx < 0 || boneIdx >= this.model.boneCount) return false;
    const part = this.model.parts[partIdx] ?? this.model.parts[0];
    if (!part || boneIdx >= part.boneCount) {
      return this.getBoneWorldMatrix(boneIdx, out);
    }
    mulMat4Col(this.world, boneIdx * 16, part.invBind, boneIdx * 16, this.boneMatScratch, 0);
    out.fromArray(this.boneMatScratch);
    return true;
  }

  public getWorldMatrices(): Float32Array {
    return this.world;
  }

  public getBindPoseInvBind(): Float32Array | null {
    const part = this.model.parts[2] ?? this.model.parts[0];
    return part ? part.invBind : null;
  }

  public setTint(r: number, g: number, b: number): void {
    this.tintColor.setRGB(r, g, b);
    for (const entry of this.partEntries) {
      entry.material.uniforms.uTint.value.copy(this.tintColor);
    }
    if (this.weaponMat) {
      this.weaponMat.uniforms.uTint.value.copy(this.tintColor);
    }
    if (this.shieldMat) {
      this.shieldMat.uniforms.uTint.value.copy(this.tintColor);
    }
  }

  public setHeadVisualAdjust(
    brightness: number,
    contrast: number,
    saturation: number,
    r: number,
    g: number,
    b: number
  ): void {
    for (const entry of this.partEntries) {
      if (entry.slot === 0 || entry.slot === 1) {
        entry.material.uniforms.uBrightness.value = brightness;
        entry.material.uniforms.uContrast.value = contrast;
        entry.material.uniforms.uSaturation.value = saturation;
        (entry.material.uniforms.uColorAdj.value as THREE.Vector3).set(r, g, b);
      }
    }
  }

  private createHandMesh(
    weapon: WeaponModelData
  ): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
    const dt = weapon.texture;
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: WPN_VERT,
      fragmentShader: SKIN_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: dt ? dt.texture : this.fallbackTex },
        uUseTex: { value: dt ? 1.0 : 0.0 },
        uCut: { value: dt && dt.cutout ? 0.5 : 0.0 },
        uFog: { value: this.fogColor },
        uTint: { value: this.tintColor.clone() },
        uBrightness: { value: 1.0 },
        uContrast: { value: 1.0 },
        uSaturation: { value: 1.0 },
        uColorAdj: { value: new THREE.Vector3(1, 1, 1) },
      },
    });
    const mesh = new THREE.Mesh(weapon.geometry, mat);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    return { mesh, mat };
  }

  public attachWeapon(weapon: WeaponModelData | null, weaponClass = '12', left = false): void {
    if (this.weaponMesh) {
      this.group.remove(this.weaponMesh);
      this.weaponMesh = null;
    }
    if (this.weaponMat) {
      this.weaponMat.dispose();
      this.weaponMat = null;
    }
    if (!weapon) return;

    this.weaponClass = weaponClass;
    this.weaponLeft = left;

    const { mesh, mat } = this.createHandMesh(weapon);
    this.weaponMesh = mesh;
    this.weaponMat = mat;
    this.group.add(mesh);
  }

  public attachShield(shield: WeaponModelData | null, shieldClass = '19', left = true): void {
    if (this.shieldMesh) {
      this.group.remove(this.shieldMesh);
      this.shieldMesh = null;
    }
    if (this.shieldMat) {
      this.shieldMat.dispose();
      this.shieldMat = null;
    }
    if (!shield) return;

    this.shieldClass = shieldClass;
    this.shieldLeft = left;

    const { mesh, mat } = this.createHandMesh(shield);
    this.shieldMesh = mesh;
    this.shieldMat = mat;
    this.group.add(mesh);
  }

  private rebuildParts(): void {
    for (const entry of this.partEntries) {
      this.group.remove(entry.mesh);
      entry.material.dispose();
    }
    this.partEntries = [];

    const hasHelmet = Boolean(this.armor[6]);
    const totalParts = this.model.parts.length + (hasHelmet ? 1 : 0);

    for (let pi = 0; pi < totalParts; pi++) {
      let part: ChrPart | undefined;
      let resolvedSlot: ArmorSlotId = (pi < this.model.parts.length ? pi : 6) as ArmorSlotId;
      if (pi < this.model.parts.length) {
        if (pi === 1 && hasHelmet) continue; // helmet hides hair
        const slot = pi as ArmorSlotId;
        resolvedSlot = slot;
        const replacement = this.armor[slot];
        if (!replacement && this.armor.hidden?.includes(slot)) {
          continue;
        }
        part = pi >= 2 && pi <= 5 && replacement ? replacement : this.model.parts[pi];
      } else {
        if (this.armor.hidden?.includes(6)) continue;
        part = this.armor[6];
      }
      if (!part) continue;

      const texObj = part.ownTexture
        ? part.ownTexture
        : part.texIndex >= 0 && part.texIndex < this.model.textures.length
          ? this.model.textures[part.texIndex]
          : null;

      const boneLimit = Math.max(part.boneCount, this.model.boneCount) > 72 ? 144 : 72;
      const bones: THREE.Matrix4[] = [];
      for (let i = 0; i < boneLimit; i++) {
        bones.push(new THREE.Matrix4());
      }

      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: boneLimit > 72 ? SKIN_VERT_144 : SKIN_VERT_72,
        fragmentShader: SKIN_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uBones: { value: bones },
          uTex: { value: texObj ? texObj.texture : this.fallbackTex },
          uUseTex: { value: texObj ? 1.0 : 0.0 },
          uCut: { value: texObj && texObj.cutout ? 0.5 : 0.0 },
          uFog: { value: this.fogColor },
          uTint: { value: this.tintColor.clone() },
          uBrightness: { value: 1.0 },
          uContrast: { value: 1.0 },
          uSaturation: { value: 1.0 },
          uColorAdj: { value: new THREE.Vector3(1, 1, 1) },
        },
      });

      const mesh = new THREE.Mesh(part.geometry, mat);
      mesh.frustumCulled = false;
      mesh.userData = { chrPart: true };
      this.group.add(mesh);
      this.partEntries.push({ slot: resolvedSlot, part, mesh, material: mat, bones });
    }
  }

  public hasClip(name: string): boolean {
    return this.model.clips.has(name);
  }

  public clipDuration(name: string): number {
    const c = this.model.clips.get(name);
    return c ? Math.max(0.05, (c.frameFin - c.frameIni) / ANIM_FPS) : 0.5;
  }

  public updateAnimation(clipName: string, timeSec: number, loop: boolean, reverse = false): void {
    const clip =
      this.model.clips.get(clipName) ??
      this.model.clips.get('IDLE') ??
      this.model.clips.values().next().value;
    if (!clip) return;

    evaluateClipWorld(
      this.model,
      clip,
      timeSec,
      loop,
      reverse,
      this.world,
      this.scT,
      this.scQ,
      this.scLocal
    );

    const bcModel = this.model.boneCount;
    for (const entry of this.partEntries) {
      const bc = Math.min(entry.bones.length, entry.part.boneCount);
      for (let i = 0; i < bc; i++) {
        if (i >= bcModel) {
          entry.bones[i].identity();
        } else {
          mulMat4Col(this.world, i * 16, entry.part.invBind, i * 16, this.boneMatScratch, 0);
          entry.bones[i].fromArray(this.boneMatScratch);
        }
      }
    }

    if (this.weaponMesh) {
      const leftBone = !this.weaponLeft;
      const b = leftBone ? this.model.leftHand : this.model.rightHand;
      if (b >= 0 && b < bcModel) {
        const adj = computeWeaponAdj(this.model, this.weaponClass, leftBone);
        mulMat4Col(this.world, b * 16, adj, 0, this.boneMatScratch, 0);
        this.weaponMesh.matrix.fromArray(this.boneMatScratch);
        this.weaponMesh.matrixWorldNeedsUpdate = true;
      }
    }

    if (this.shieldMesh) {
      const leftBone = !this.shieldLeft;
      const b = leftBone ? this.model.leftHand : this.model.rightHand;
      if (b >= 0 && b < bcModel) {
        const adj = computeWeaponAdj(this.model, this.shieldClass, leftBone);
        mulMat4Col(this.world, b * 16, adj, 0, this.boneMatScratch, 0);
        this.shieldMesh.matrix.fromArray(this.boneMatScratch);
        this.shieldMesh.matrixWorldNeedsUpdate = true;
      }
    }
  }

  public getWeaponAttachmentContext(): {
    weaponMesh: THREE.Mesh | null;
    weaponClass: string;
    weaponBoneIdx: number;
    weaponLeftBone: boolean;
    shieldMesh: THREE.Mesh | null;
    shieldClass: string;
    shieldBoneIdx: number;
    shieldLeftBone: boolean;
  } {
    const weaponLeftBone = !this.weaponLeft;
    const shieldLeftBone = !this.shieldLeft;
    return {
      weaponMesh: this.weaponMesh,
      weaponClass: this.weaponClass,
      weaponBoneIdx: weaponLeftBone ? this.model.leftHand : this.model.rightHand,
      weaponLeftBone,
      shieldMesh: this.shieldMesh,
      shieldClass: this.shieldClass,
      shieldBoneIdx: shieldLeftBone ? this.model.leftHand : this.model.rightHand,
      shieldLeftBone,
    };
  }

  public computeEquippedBaseMatrix(
    targetLeftBone: boolean,
    itemClass: string,
    overridePosChr: THREE.Vector3 | null,
    outMatrix: THREE.Matrix4
  ): boolean {
    const b = targetLeftBone ? this.model.leftHand : this.model.rightHand;
    if (b < 0 || b >= this.model.boneCount) return false;
    const adj = computeWeaponAdj(this.model, itemClass, targetLeftBone);
    mulMat4Col(this.world, b * 16, adj, 0, this.boneMatScratch, 0);
    if (overridePosChr) {
      const handX = this.world[b * 16 + 12];
      const handY = this.world[b * 16 + 13];
      const handZ = this.world[b * 16 + 14];
      this.boneMatScratch[12] = overridePosChr.x + (this.boneMatScratch[12] - handX);
      this.boneMatScratch[13] = overridePosChr.y + (this.boneMatScratch[13] - handY);
      this.boneMatScratch[14] = overridePosChr.z + (this.boneMatScratch[14] - handZ);
    }
    outMatrix.fromArray(this.boneMatScratch);
    return true;
  }

  public dispose(): void {
    for (const entry of this.partEntries) {
      this.group.remove(entry.mesh);
      entry.material.dispose();
    }
    this.partEntries = [];
    if (this.weaponMesh) {
      this.group.remove(this.weaponMesh);
      this.weaponMesh = null;
    }
    if (this.weaponMat) {
      this.weaponMat.dispose();
      this.weaponMat = null;
    }
    if (this.shieldMesh) {
      this.group.remove(this.shieldMesh);
      this.shieldMesh = null;
    }
    if (this.shieldMat) {
      this.shieldMat.dispose();
      this.shieldMat = null;
    }
    this.fallbackTex.dispose();
  }
}

