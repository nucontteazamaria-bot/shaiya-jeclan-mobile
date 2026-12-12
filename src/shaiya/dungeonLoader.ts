import * as THREE from 'three';
import { BinaryReader, DecodedTexture, readShaiya16Texture } from './binUtils';

export interface ShaiyaDungeonData {
  mapId: number;
  bmin: THREE.Vector3;
  bmax: THREE.Vector3;
  hHalf: number;
  group: THREE.Group;
  minimapUrl: string;
  getHeight: (x: number, z: number, refY?: number) => number;
  clampPos: (x: number, z: number) => { x: number; z: number };
  resolveMove: (ox: number, oz: number, nx: number, nz: number, refY?: number) => { x: number; z: number };
  dispose: () => void;
}

const DUN_VERT = /* glsl */ `
in vec4 aColor;
out vec2 vUv;
out vec3 vColor;
out float vLight;
out float vDist;

void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
  vUv = uv;
  vColor = aColor.rgb;
  vec3 n = normalize(normal);
  vLight = 0.62 + 0.38 * abs(dot(n, normalize(vec3(-0.35, 0.88, 0.32))));
  vDist = -mvPos.z;
}
`;

const DUN_FRAG = /* glsl */ `
precision mediump float;

in vec2 vUv;
in vec3 vColor;
in float vLight;
in float vDist;

uniform sampler2D uTex;
uniform float uUseTex;
uniform float uCut;
uniform vec3 uFog;

out vec4 fragColor;

void main() {
  vec4 tex = uUseTex > 0.5 ? texture(uTex, vUv) : vec4(0.55, 0.52, 0.48, 1.0);
  if (tex.a < uCut) discard;
  vec3 lit = tex.rgb * clamp(vColor * 1.45, vec3(0.38), vec3(1.15)) * vLight;
  float f = clamp((vDist - 85.0) / 240.0, 0.0, 1.0);
  fragColor = vec4(mix(lit, uFog, f * f), 1.0);
}
`;

interface ColTri {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  cyMean: number;
}

function pointInTriY(px: number, pz: number, t: ColTri, pad = 0.025): number | null {
  const v0x = t.cx - t.ax;
  const v0z = t.cz - t.az;
  const v1x = t.bx - t.ax;
  const v1z = t.bz - t.az;
  const v2x = px - t.ax;
  const v2z = pz - t.az;
  const dot00 = v0x * v0x + v0z * v0z;
  const dot01 = v0x * v1x + v0z * v1z;
  const dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z;
  const dot12 = v1x * v2x + v1z * v2z;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-7) return null;
  const inv = 1.0 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  if (u >= -pad && v >= -pad && u + v <= 1.0 + pad) {
    return t.ay + u * (t.cy - t.ay) + v * (t.by - t.ay);
  }
  return null;
}

function triNormalY(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number
): number {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  return len > 1e-6 ? ny / len : 0;
}

function buildFallbackDungeonMinimap(
  bmin: THREE.Vector3,
  bmax: THREE.Vector3,
  tris: ColTri[]
): string {
  const sz = 256;
  const canvas = document.createElement('canvas');
  canvas.width = sz;
  canvas.height = sz;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#121016';
  ctx.fillRect(0, 0, sz, sz);
  const spanX = Math.max(10, bmax.x - bmin.x);
  const spanZ = Math.max(10, bmax.z - bmin.z);
  const span = Math.max(spanX, spanZ);
  const ox = (bmin.x + bmax.x) * 0.5;
  const oz = (bmin.z + bmax.z) * 0.5;

  const toPx = (x: number, z: number): [number, number] => [
    ((x - ox) / span + 0.5) * (sz - 24) + 12,
    (0.5 - (z - oz) / span) * (sz - 24) + 12,
  ];

  ctx.fillStyle = '#474056';
  ctx.strokeStyle = '#7c6f96';
  ctx.lineWidth = 0.8;
  for (const t of tris) {
    const [x1, y1] = toPx(t.ax, t.az);
    const [x2, y2] = toPx(t.bx, t.bz);
    const [x3, y3] = toPx(t.cx, t.cz);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return canvas.toDataURL('image/png');
}

function buildProceduralDungeon(
  mapId: number,
  hHalf: number,
  fogColor: THREE.Color
): ShaiyaDungeonData {
  const half = Math.max(42, Math.min(130, hHalf * 0.72));
  const seed = Math.abs((mapId * 2654435761) >>> 0);
  const tintR = 0.24 + ((seed & 7) / 7) * 0.14;
  const tintG = 0.21 + (((seed >> 3) & 7) / 7) * 0.12;
  const tintB = 0.26 + (((seed >> 6) & 7) / 7) * 0.14;

  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Create procedural checkerboard stone floor texture
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 128;
  texCanvas.height = 128;
  const tctx = texCanvas.getContext('2d');
  if (tctx) {
    tctx.fillStyle = `rgb(${Math.round(tintR * 255)}, ${Math.round(tintG * 255)}, ${Math.round(tintB * 255)})`;
    tctx.fillRect(0, 0, 128, 128);
    tctx.strokeStyle = 'rgba(18, 14, 22, 0.55)';
    tctx.lineWidth = 3;
    tctx.strokeRect(2, 2, 60, 60);
    tctx.strokeRect(66, 2, 60, 60);
    tctx.strokeRect(2, 66, 60, 60);
    tctx.strokeRect(66, 66, 60, 60);
  }
  const stoneTex = new THREE.CanvasTexture(texCanvas);
  stoneTex.wrapS = THREE.RepeatWrapping;
  stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.repeat.set(Math.max(8, Math.round(half / 4)), Math.max(8, Math.round(half / 4)));

  const floorMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.88,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tintR * 0.75, tintG * 0.72, tintB * 0.82),
    roughness: 0.84,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.62, 0.48, 0.25),
    roughness: 0.45,
    metalness: 0.45,
  });
  materials.push(floorMat, wallMat, trimMat);

  const floorGeo = new THREE.PlaneGeometry(half * 2, half * 2);
  floorGeo.rotateX(-Math.PI / 2);
  geometries.push(floorGeo);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Perimeter stone walls
  const wallH = 14;
  const wallThick = 2.4;
  const wallDefs: [number, number, number, number][] = [
    [0, -half, half * 2, wallThick],
    [0, half, half * 2, wallThick],
    [-half, 0, wallThick, half * 2],
    [half, 0, wallThick, half * 2],
  ];
  for (const [wx, wz, sx, sz] of wallDefs) {
    const wg = new THREE.BoxGeometry(sx, wallH, sz);
    geometries.push(wg);
    const wm = new THREE.Mesh(wg, wallMat);
    wm.position.set(wx, wallH * 0.5, wz);
    group.add(wm);
  }

  // Symmetrical ancient dungeon pillars
  const pillarGeo = new THREE.CylinderGeometry(1.15, 1.45, wallH, 8);
  const capGeo = new THREE.BoxGeometry(3.1, 0.7, 3.1);
  geometries.push(pillarGeo, capGeo);
  const ringR = Math.max(16, half * 0.45);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const px = Math.cos(ang) * ringR;
    const pz = Math.sin(ang) * ringR;
    const pMesh = new THREE.Mesh(pillarGeo, wallMat);
    pMesh.position.set(px, wallH * 0.5, pz);
    group.add(pMesh);
    const cMesh = new THREE.Mesh(capGeo, trimMat);
    cMesh.position.set(px, 0.35, pz);
    group.add(cMesh);
  }

  // Central sanctum dais
  const daisGeo = new THREE.CylinderGeometry(6.2, 7.2, 0.45, 12);
  geometries.push(daisGeo);
  const daisMesh = new THREE.Mesh(daisGeo, trimMat);
  daisMesh.position.set(0, 0.22, 0);
  group.add(daisMesh);

  // Ambient + warm torch light inside procedural hall
  const hemi = new THREE.HemisphereLight(0xa3b4d8, 0x261d18, 0.95);
  group.add(hemi);
  if (fogColor) {
    floorMat.color.lerp(fogColor, 0.12);
  }

  const bmin = new THREE.Vector3(-half, -1, -half);
  const bmax = new THREE.Vector3(half, wallH, half);
  const colTris: ColTri[] = [
    { ax: -half, ay: 0, az: -half, bx: half, by: 0, bz: -half, cx: half, cy: 0, cz: half, cyMean: 0 },
    { ax: -half, ay: 0, az: -half, bx: half, by: 0, bz: half, cx: -half, cy: 0, cz: half, cyMean: 0 },
  ];

  return {
    mapId,
    bmin,
    bmax,
    hHalf: half,
    group,
    minimapUrl: buildFallbackDungeonMinimap(bmin, bmax, colTris),
    getHeight: (x: number, z: number) => (Math.hypot(x, z) < 6.4 ? 0.45 : 0),
    clampPos: (x: number, z: number) => ({
      x: Math.max(-half + 2.2, Math.min(half - 2.2, x)),
      z: Math.max(-half + 2.2, Math.min(half - 2.2, z)),
    }),
    resolveMove: (_ox: number, _oz: number, nx: number, nz: number) => ({
      x: Math.max(-half + 2.2, Math.min(half - 2.2, nx)),
      z: Math.max(-half + 2.2, Math.min(half - 2.2, nz)),
    }),
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      stoneTex.dispose();
    },
  };
}

function buildGardenOfGoddessSanctuary(
  mapId: number,
  hHalf: number
): ShaiyaDungeonData {
  const half = Math.max(72, Math.min(130, hHalf * 0.85));
  const isFury = mapId === 61;
  const isEtain = mapId === 34;

  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Emerald grass canvas texture
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 128;
  gCanvas.height = 128;
  const gctx = gCanvas.getContext('2d');
  if (gctx) {
    gctx.fillStyle = isFury ? '#243c2c' : '#2f5e36';
    gctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      gctx.fillStyle = i % 3 === 0 ? '#3f7b45' : i % 3 === 1 ? '#234a29' : '#4a8d52';
      gctx.fillRect((i * 37) % 126, (i * 53) % 126, 3, 3);
    }
  }
  const grassTex = new THREE.CanvasTexture(gCanvas);
  grassTex.wrapS = THREE.RepeatWrapping;
  grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(Math.round(half / 3), Math.round(half / 3));

  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.9,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: isFury ? new THREE.Color(0.55, 0.50, 0.58) : new THREE.Color(0.84, 0.82, 0.77),
    roughness: 0.52,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: isFury ? new THREE.Color(0.85, 0.42, 0.36) : new THREE.Color(0.88, 0.74, 0.35),
    roughness: 0.35,
    metalness: 0.55,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: isFury ? new THREE.Color(0.85, 0.35, 0.75) : isEtain ? new THREE.Color(0.42, 0.92, 0.88) : new THREE.Color(0.45, 0.84, 0.98),
    emissive: isFury ? new THREE.Color(0.32, 0.08, 0.28) : new THREE.Color(0.12, 0.34, 0.42),
    roughness: 0.22,
    metalness: 0.2,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.34, 0.23, 0.14),
    roughness: 0.92,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: isFury ? new THREE.Color(0.56, 0.28, 0.46) : new THREE.Color(0.36, 0.74, 0.45),
    roughness: 0.78,
  });
  const flowerMat = new THREE.MeshStandardMaterial({
    color: isFury ? new THREE.Color(0.92, 0.45, 0.62) : new THREE.Color(0.98, 0.84, 0.42),
    roughness: 0.65,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: isFury ? new THREE.Color(0.24, 0.22, 0.44) : new THREE.Color(0.16, 0.54, 0.68),
    roughness: 0.18,
    metalness: 0.35,
  });
  materials.push(grassMat, marbleMat, goldMat, crystalMat, trunkMat, blossomMat, flowerMat, waterMat);

  // Main emerald garden floor
  const floorGeo = new THREE.PlaneGeometry(half * 2, half * 2);
  floorGeo.rotateX(-Math.PI / 2);
  geometries.push(floorGeo);
  const floorMesh = new THREE.Mesh(floorGeo, grassMat);
  group.add(floorMesh);

  // Crossed sacred marble walkways
  const walkNSGeo = new THREE.BoxGeometry(10.5, 0.16, half * 1.65);
  const walkEWGeo = new THREE.BoxGeometry(half * 1.65, 0.16, 10.5);
  geometries.push(walkNSGeo, walkEWGeo);
  const walkNS = new THREE.Mesh(walkNSGeo, marbleMat);
  walkNS.position.set(0, 0.08, 0);
  const walkEW = new THREE.Mesh(walkEWGeo, marbleMat);
  walkEW.position.set(0, 0.08, 0);
  group.add(walkNS, walkEW);

  // Reflecting pool ring around center altar
  const poolGeo = new THREE.RingGeometry(12.2, 16.4, 36);
  poolGeo.rotateX(-Math.PI / 2);
  geometries.push(poolGeo);
  const poolMesh = new THREE.Mesh(poolGeo, waterMat);
  poolMesh.position.set(0, 0.12, 0);
  group.add(poolMesh);

  // Central Goddess Sanctum Dais (3 marble tiers)
  const dais1 = new THREE.CylinderGeometry(11.5, 12.2, 0.36, 24);
  const dais2 = new THREE.CylinderGeometry(7.6, 8.3, 0.42, 24);
  const pedestal = new THREE.CylinderGeometry(1.4, 1.9, 2.2, 12);
  const statueBody = new THREE.CylinderGeometry(0.65, 1.15, 3.6, 12);
  const statueHead = new THREE.OctahedronGeometry(0.95, 1);
  const haloGeo = new THREE.TorusGeometry(2.1, 0.12, 8, 28);
  geometries.push(dais1, dais2, pedestal, statueBody, statueHead, haloGeo);

  const mDais1 = new THREE.Mesh(dais1, marbleMat);
  mDais1.position.set(0, 0.18, 0);
  const mDais2 = new THREE.Mesh(dais2, marbleMat);
  mDais2.position.set(0, 0.56, 0);
  const mPed = new THREE.Mesh(pedestal, goldMat);
  mPed.position.set(0, 1.85, 0);
  const mBody = new THREE.Mesh(statueBody, marbleMat);
  mBody.position.set(0, 4.75, 0);
  const mHead = new THREE.Mesh(statueHead, crystalMat);
  mHead.position.set(0, 7.1, 0);
  const mHalo = new THREE.Mesh(haloGeo, goldMat);
  mHalo.position.set(0, 6.2, 0);
  group.add(mDais1, mDais2, mPed, mBody, mHead, mHalo);

  // Marble Colonnade Pillars + Crystal Obelisks
  const colGeo = new THREE.CylinderGeometry(0.85, 1.05, 9.2, 10);
  const capGeo = new THREE.BoxGeometry(2.5, 0.65, 2.5);
  const gemGeo = new THREE.OctahedronGeometry(0.8, 0);
  geometries.push(colGeo, capGeo, gemGeo);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const r = 24;
    const px = Math.cos(ang) * r;
    const pz = Math.sin(ang) * r;
    const col = new THREE.Mesh(colGeo, marbleMat);
    col.position.set(px, 4.6, pz);
    const base = new THREE.Mesh(capGeo, goldMat);
    base.position.set(px, 0.32, pz);
    const gem = new THREE.Mesh(gemGeo, crystalMat);
    gem.position.set(px, 10.1, pz);
    group.add(col, base, gem);
  }

  // Garden Trees & Flowering Groves
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.72, 4.8, 7);
  const crownGeo = new THREE.DodecahedronGeometry(2.9, 1);
  const flowerGeo = new THREE.SphereGeometry(0.48, 6, 5);
  geometries.push(trunkGeo, crownGeo, flowerGeo);
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + 0.13;
    const r = 34 + (i % 3) * 18;
    if (r > half - 6) continue;
    const tx = Math.cos(ang) * r;
    const tz = Math.sin(ang) * r;
    if (Math.abs(tx) < 8 || Math.abs(tz) < 8) continue;
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.set(tx, 2.4, tz);
    const cr = new THREE.Mesh(crownGeo, blossomMat);
    cr.position.set(tx, 6.0, tz);
    const fl = new THREE.Mesh(flowerGeo, flowerMat);
    fl.position.set(tx + (i % 2 === 0 ? 1.8 : -1.8), 0.35, tz + 1.2);
    group.add(tr, cr, fl);
  }

  // Perimeter sacred garden wall
  const wallH = 10;
  const wallThick = 2.5;
  const wallDefs: [number, number, number, number][] = [
    [0, -half, half * 2, wallThick],
    [0, half, half * 2, wallThick],
    [-half, 0, wallThick, half * 2],
    [half, 0, wallThick, half * 2],
  ];
  for (const [wx, wz, sx, sz] of wallDefs) {
    const wg = new THREE.BoxGeometry(sx, wallH, sz);
    geometries.push(wg);
    const wm = new THREE.Mesh(wg, marbleMat);
    wm.position.set(wx, wallH * 0.5, wz);
    group.add(wm);
  }

  const hemi = new THREE.HemisphereLight(0xd9f9ff, 0x26402a, 1.15);
  const sun = new THREE.DirectionalLight(0xfff4d6, 0.85);
  sun.position.set(35, 65, 25);
  group.add(hemi, sun);

  const bmin = new THREE.Vector3(-half, -1, -half);
  const bmax = new THREE.Vector3(half, 14, half);
  const colTris: ColTri[] = [
    { ax: -half, ay: 0, az: -half, bx: half, by: 0, bz: -half, cx: half, cy: 0, cz: half, cyMean: 0 },
    { ax: -half, ay: 0, az: -half, bx: half, by: 0, bz: half, cx: -half, cy: 0, cz: half, cyMean: 0 },
  ];

  return {
    mapId,
    bmin,
    bmax,
    hHalf: half,
    group,
    minimapUrl: buildFallbackDungeonMinimap(bmin, bmax, colTris),
    getHeight: (x: number, z: number) => {
      const r = Math.hypot(x, z);
      if (r < 7.8) return 0.78;
      if (r < 11.8) return 0.36;
      if (Math.abs(x) < 5.3 || Math.abs(z) < 5.3) return 0.16;
      return 0;
    },
    clampPos: (x: number, z: number) => ({
      x: Math.max(-half + 2.4, Math.min(half - 2.4, x)),
      z: Math.max(-half + 2.4, Math.min(half - 2.4, z)),
    }),
    resolveMove: (_ox: number, _oz: number, nx: number, nz: number) => ({
      x: Math.max(-half + 2.4, Math.min(half - 2.4, nx)),
      z: Math.max(-half + 2.4, Math.min(half - 2.4, nz)),
    }),
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      grassTex.dispose();
    },
  };
}

export async function loadShaiyaDungeon(
  dungeonUrl: string,
  mapId: number,
  hHalf: number,
  fogColor = new THREE.Color(0.1, 0.12, 0.16),
  hasMinimapPng = false
): Promise<ShaiyaDungeonData> {
  const buildFallback = () =>
    mapId === 34 || mapId === 59 || mapId === 61
      ? buildGardenOfGoddessSanctuary(mapId, hHalf)
      : buildProceduralDungeon(mapId, hHalf, fogColor);

  const res = await fetch(dungeonUrl);
  const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
  if (!res.ok || contentType.includes('text/html')) {
    return buildFallback();
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 12) {
    return buildFallback();
  }
  const r = new BinaryReader(buf);

  const magic = r.readTag(4);
  if (magic !== 'DUN1') {
    return buildFallback();
  }

  const bmin = new THREE.Vector3(r.readFloat32(), r.readFloat32(), r.readFloat32());
  const bmax = new THREE.Vector3(r.readFloat32(), r.readFloat32(), r.readFloat32());

  const nt = r.readInt32();
  const textures: (DecodedTexture | null)[] = [];
  for (let i = 0; i < nt; i++) {
    textures.push(readShaiya16Texture(r, THREE.RepeatWrapping, true));
  }

  const nm = r.readInt32();
  const fallbackTex = new THREE.DataTexture(new Uint8Array([140, 134, 128, 255]), 1, 1, THREE.RGBAFormat);
  fallbackTex.needsUpdate = true;

  const matCache = new Map<number, THREE.ShaderMaterial>();
  const getMat = (texIdx: number): THREE.ShaderMaterial => {
    const cached = matCache.get(texIdx);
    if (cached) return cached;
    const dt = texIdx >= 0 && texIdx < nt ? textures[texIdx] : null;
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: DUN_VERT,
      fragmentShader: DUN_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: dt ? dt.texture : fallbackTex },
        uUseTex: { value: dt ? 1.0 : 0.0 },
        uCut: { value: dt && dt.cutout ? 0.34 : 0.0 },
        uFog: { value: fogColor },
      },
    });
    matCache.set(texIdx, mat);
    return mat;
  };

  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const ceilingTris: ColTri[] = [];
  const extraFloors: ColTri[] = [];

  for (let m = 0; m < nm; m++) {
    const texIdx = r.readInt32();
    const nv = r.readInt32();
    const ni = r.readInt32();

    const pos = new Float32Array(nv * 3);
    const norm = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const col = new Float32Array(nv * 4);

    for (let i = 0; i < nv; i++) {
      pos[i * 3] = r.readFloat32();
      pos[i * 3 + 1] = r.readFloat32();
      pos[i * 3 + 2] = r.readFloat32();
      norm[i * 3] = r.readFloat32();
      norm[i * 3 + 1] = r.readFloat32();
      norm[i * 3 + 2] = r.readFloat32();
      uv[i * 2] = r.readFloat32();
      uv[i * 2 + 1] = r.readFloat32();
      const b0 = r.readUint8();
      const b1 = r.readUint8();
      const b2 = r.readUint8();
      const b3 = r.readUint8();
      // BGRA in D3D9 vertex diffuse
      col[i * 4] = b2 / 255;
      col[i * 4 + 1] = b1 / 255;
      col[i * 4 + 2] = b0 / 255;
      col[i * 4 + 3] = b3 / 255;
    }

    const idx = new Uint16Array(ni);
    for (let i = 0; i < ni; i++) {
      idx[i] = r.readUint16();
    }

    // Collect downward-facing ceiling triangles from visual mesh to reject roof caps
    for (let k = 0; k + 2 < ni; k += 3) {
      const ia = idx[k] * 3;
      const ib = idx[k + 1] * 3;
      const ic = idx[k + 2] * 3;
      const ax = pos[ia], ay = pos[ia + 1], az = pos[ia + 2];
      const bx = pos[ib], by = pos[ib + 1], bz = pos[ib + 2];
      const cx = pos[ic], cy = pos[ic + 1], cz = pos[ic + 2];
      const ny = triNormalY(ax, ay, az, bx, by, bz, cx, cy, cz);
      if (ny < -0.35) {
        ceilingTris.push({
          ax, ay, az, bx, by, bz, cx, cy, cz,
          cyMean: (ay + by + cy) / 3,
        });
      } else if (mapId === 42 && ny > 0.85) {
        // Ensure Map 42's visual 2nd-floor balcony decks (incl. South wooden balcony omitted from col_tris) are walkable
        const cyMean = (ay + by + cy) / 3;
        const czMean = (az + bz + cz) / 3;
        if (cyMean > 10.9 && cyMean < 11.8 && czMean > -3.0 && czMean < 13.5) {
          extraFloors.push({
            ax, ay, az, bx, by, bz, cx, cy, cz,
            cyMean,
          });
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geom.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
    geom.setIndex(new THREE.BufferAttribute(idx, 1));
    geom.computeBoundingSphere();
    geometries.push(geom);

    const mesh = new THREE.Mesh(geom, getMat(texIdx));
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // Map 42 (Mercado Negro): add connecting staircases between ground floor (Y=0.95) and 2nd-floor balconies (Y=11.34)
  if (mapId === 42) {
    interface StairSpec {
      cx: number;
      width: number;
      zStart: number;
      zEnd: number;
      yStart: number;
      yEnd: number;
      steps: number;
      treadTex: number;
      sideTex: number;
      railWidth: number;
    }

    const stairs: StairSpec[] = [
      // 1. North-East Grand Stone Staircase -> North Stone Balcony (exact 2.21m railing opening at X=14.0, Z=-21.28)
      {
        cx: 14.0,
        width: 2.08,
        zStart: -5.4,
        zEnd: -21.05,
        yStart: 0.95,
        yEnd: 11.34,
        steps: 26,
        treadTex: Math.min(19, Math.max(0, nt - 1)),
        sideTex: Math.min(6, Math.max(0, nt - 1)),
        railWidth: 0.14,
      },
      // 2. West Wing Stone Staircase -> West Stone Balcony (exact 1.46m railing opening at X=-35.01, Z=-11.80)
      {
        cx: -35.01,
        width: 1.4,
        zStart: 2.85,
        zEnd: -11.55,
        yStart: 0.95,
        yEnd: 11.34,
        steps: 24,
        treadTex: Math.min(19, Math.max(0, nt - 1)),
        sideTex: Math.min(6, Math.max(0, nt - 1)),
        railWidth: 0.12,
      },
      // 3. South Wooden Balcony Staircase -> South Wooden Balcony (opening at X=1.78, Z=-2.31)
      {
        cx: 1.78,
        width: 1.84,
        zStart: -17.35,
        zEnd: -2.45,
        yStart: 0.95,
        yEnd: 11.34,
        steps: 25,
        treadTex: Math.min(7, Math.max(0, nt - 1)),
        sideTex: Math.min(6, Math.max(0, nt - 1)),
        railWidth: 0.13,
      },
    ];

    const addBoxToBuffers = (
      positions: number[],
      normals: number[],
      uvs: number[],
      colors: number[],
      indices: number[],
      x0: number, x1: number,
      y0: number, y1: number,
      z0: number, z1: number,
      cr: number, cg: number, cb: number
    ) => {
      const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
      const minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
      const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
      const dx = Math.max(0.2, (maxX - minX) * 0.45);
      const dy = Math.max(0.2, (maxY - minY) * 0.45);
      const dz = Math.max(0.2, (maxZ - minZ) * 0.45);

      const pushQuad = (
        p0: [number, number, number],
        p1: [number, number, number],
        p2: [number, number, number],
        p3: [number, number, number],
        nx: number, ny: number, nz: number,
        uSpan: number, vSpan: number
      ) => {
        const base = positions.length / 3;
        positions.push(...p0, ...p1, ...p2, ...p3);
        normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
        uvs.push(0, 0, uSpan, 0, uSpan, vSpan, 0, vSpan);
        for (let k = 0; k < 4; k++) colors.push(cr, cg, cb, 1.0);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };

      // Top
      pushQuad([minX, maxY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], 0, 1, 0, dx, dz);
      // Front (+Z)
      pushQuad([minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ], 0, 0, 1, dx, dy);
      // Back (-Z)
      pushQuad([maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ], 0, 0, -1, dx, dy);
      // Left (-X)
      pushQuad([minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ], -1, 0, 0, dz, dy);
      // Right (+X)
      pushQuad([maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], 1, 0, 0, dz, dy);
    };

    const addSlopedPrism = (
      positions: number[],
      normals: number[],
      uvs: number[],
      colors: number[],
      indices: number[],
      x0: number, x1: number,
      zA: number, yAtop: number, yAbot: number,
      zB: number, yBtop: number, yBbot: number,
      cr: number, cg: number, cb: number
    ) => {
      const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
      const dz = Math.max(0.5, Math.abs(zB - zA) * 0.45);
      const dy = Math.max(0.5, Math.abs(yBtop - yAbot) * 0.45);
      const sx = Math.max(0.2, (maxX - minX) * 0.45);
      const pushQuad = (
        p0: [number, number, number],
        p1: [number, number, number],
        p2: [number, number, number],
        p3: [number, number, number],
        nx: number, ny: number, nz: number,
        uSpan: number, vSpan: number
      ) => {
        const base = positions.length / 3;
        positions.push(...p0, ...p1, ...p2, ...p3);
        normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
        uvs.push(0, 0, uSpan, 0, uSpan, vSpan, 0, vSpan);
        for (let k = 0; k < 4; k++) colors.push(cr, cg, cb, 1.0);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      const len = Math.hypot(yBtop - yAbot, zB - zA) || 1;
      const nyTop = Math.abs(zB - zA) / len;
      const nzTop = -Math.sign(zB - zA) * ((yBtop - yAbot) / len);
      // Top ramp
      pushQuad([minX, yAtop, zA], [maxX, yAtop, zA], [maxX, yBtop, zB], [minX, yBtop, zB], 0, nyTop, nzTop, sx, dz);
      // Left (-X)
      pushQuad([minX, yAbot, zA], [minX, yBbot, zB], [minX, yBtop, zB], [minX, yAtop, zA], -1, 0, 0, dz, dy);
      // Right (+X)
      pushQuad([maxX, yBbot, zB], [maxX, yAbot, zA], [maxX, yAtop, zA], [maxX, yBtop, zB], 1, 0, 0, dz, dy);
    };

    const addWalkQuad = (
      x0: number, y0: number, z0: number,
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      x3: number, y3: number, z3: number
    ) => {
      extraFloors.push(
        { ax: x0, ay: y0, az: z0, bx: x1, by: y1, bz: z1, cx: x2, cy: y2, cz: z2, cyMean: (y0 + y1 + y2) / 3 },
        { ax: x0, ay: y0, az: z0, bx: x2, by: y2, bz: z2, cx: x3, cy: y3, cz: z3, cyMean: (y0 + y2 + y3) / 3 }
      );
    };

    for (const st of stairs) {
      const tPos: number[] = [], tNorm: number[] = [], tUv: number[] = [], tCol: number[] = [], tIdx: number[] = [];
      const sPos: number[] = [], sNorm: number[] = [], sUv: number[] = [], sCol: number[] = [], sIdx: number[] = [];
      const xL = st.cx - st.width * 0.5;
      const xR = st.cx + st.width * 0.5;
      const totalDz = st.zEnd - st.zStart;
      const totalDy = st.yEnd - st.yStart;
      const dirZ = Math.sign(totalDz) || 1;

      for (let i = 0; i < st.steps; i++) {
        const f0 = i / st.steps;
        const f1 = (i + 1) / st.steps;
        const z0 = st.zStart + totalDz * f0;
        const z1 = st.zStart + totalDz * f1;
        const yTop = st.yStart + totalDy * f1;
        const yBase = Math.max(st.yStart - 0.05, yTop - 1.15);
        addBoxToBuffers(tPos, tNorm, tUv, tCol, tIdx, xL, xR, yBase, yTop, z0, z1, 0.72, 0.68, 0.63);
      }

      // Solid sloped stringer balustrades + corner newel posts
      addSlopedPrism(
        sPos, sNorm, sUv, sCol, sIdx,
        xL - st.railWidth, xL,
        st.zStart, st.yStart + 1.05, st.yStart,
        st.zEnd, st.yEnd + 1.05, st.yStart,
        0.65, 0.62, 0.58
      );
      addSlopedPrism(
        sPos, sNorm, sUv, sCol, sIdx,
        xR, xR + st.railWidth,
        st.zStart, st.yStart + 1.05, st.yStart,
        st.zEnd, st.yEnd + 1.05, st.yStart,
        0.65, 0.62, 0.58
      );
      // Solid masonry core under the stairs so underside looks supported from ground floor
      addSlopedPrism(
        sPos, sNorm, sUv, sCol, sIdx,
        xL, xR,
        st.zStart, st.yStart + 0.05, st.yStart,
        st.zEnd, st.yEnd - 0.15, st.yStart,
        0.58, 0.55, 0.52
      );
      // Entry & top stone newel posts
      addBoxToBuffers(
        sPos, sNorm, sUv, sCol, sIdx,
        xL - st.railWidth - 0.04, xL + 0.02,
        st.yStart, st.yStart + 1.25,
        st.zStart - 0.14, st.zStart + 0.14,
        0.68, 0.65, 0.60
      );
      addBoxToBuffers(
        sPos, sNorm, sUv, sCol, sIdx,
        xR - 0.02, xR + st.railWidth + 0.04,
        st.yStart, st.yStart + 1.25,
        st.zStart - 0.14, st.zStart + 0.14,
        0.68, 0.65, 0.60
      );

      for (const [arrP, arrN, arrU, arrC, arrI, tex] of [
        [tPos, tNorm, tUv, tCol, tIdx, st.treadTex] as const,
        [sPos, sNorm, sUv, sCol, sIdx, st.sideTex] as const,
      ]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(arrP, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(arrN, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(arrU, 2));
        g.setAttribute('aColor', new THREE.Float32BufferAttribute(arrC, 4));
        g.setIndex(arrI);
        g.computeBoundingSphere();
        geometries.push(g);
        const stairMesh = new THREE.Mesh(g, getMat(tex));
        stairMesh.frustumCulled = false;
        group.add(stairMesh);
      }

      // Smooth walkable collision ramp + entry apron + top landing overlapping 2nd floor
      const zEntry = st.zStart - dirZ * 0.55;
      const zTopOver = st.zEnd + dirZ * 0.45;
      addWalkQuad(xL, st.yStart, zEntry, xR, st.yStart, zEntry, xR, st.yStart, st.zStart, xL, st.yStart, st.zStart);
      addWalkQuad(xL, st.yStart, st.zStart, xR, st.yStart, st.zStart, xR, st.yEnd, st.zEnd, xL, st.yEnd, st.zEnd);
      addWalkQuad(xL, st.yEnd, st.zEnd, xR, st.yEnd, st.zEnd, xR, st.yEnd, zTopOver, xL, st.yEnd, zTopOver);
    }
  }

  // Parse collision triangles & keep ONLY walkable interior floor triangles
  // (exclude vertical walls |ny| <= 0.35, ceilings ny < -0.35, and exterior roof caps above ceilings)
  const nc = r.readInt32();
  const rawFloors: ColTri[] = [...extraFloors];
  const CELL = 6.0;
  const indexToGrid = (tris: ColTri[]): Map<string, number[]> => {
    const g = new Map<string, number[]>();
    for (let ti = 0; ti < tris.length; ti++) {
      const t = tris[ti];
      const minGx = Math.floor(Math.min(t.ax, t.bx, t.cx) / CELL);
      const maxGx = Math.floor(Math.max(t.ax, t.bx, t.cx) / CELL);
      const minGz = Math.floor(Math.min(t.az, t.bz, t.cz) / CELL);
      const maxGz = Math.floor(Math.max(t.az, t.bz, t.cz) / CELL);
      for (let gx = minGx; gx <= maxGx; gx++) {
        for (let gz = minGz; gz <= maxGz; gz++) {
          const key = `${gx},${gz}`;
          let list = g.get(key);
          if (!list) {
            list = [];
            g.set(key, list);
          }
          list.push(ti);
        }
      }
    }
    return g;
  };

  for (let i = 0; i < nc; i++) {
    const ax = r.readFloat32();
    const ay = r.readFloat32();
    const az = r.readFloat32();
    const bx = r.readFloat32();
    const by = r.readFloat32();
    const bz = r.readFloat32();
    const cx = r.readFloat32();
    const cy = r.readFloat32();
    const cz = r.readFloat32();
    const ny = triNormalY(ax, ay, az, bx, by, bz, cx, cy, cz);
    const tri: ColTri = {
      ax, ay, az, bx, by, bz, cx, cy, cz,
      cyMean: (ay + by + cy) / 3,
    };
    if (ny > 0.35) {
      rawFloors.push(tri);
    } else if (ny < -0.35) {
      ceilingTris.push(tri);
    }
  }

  const rawFloorGrid = indexToGrid(rawFloors);
  const ceilGrid = indexToGrid(ceilingTris);

  const floorTris: ColTri[] = [];
  let sumY = 0;
  let minFloorY = Infinity;
  for (const t of rawFloors) {
    const mx = (t.ax + t.bx + t.cx) / 3;
    const my = t.cyMean;
    const mz = (t.az + t.bz + t.cz) / 3;
    const gx = Math.floor(mx / CELL);
    const gz = Math.floor(mz / CELL);
    const cList = ceilGrid.get(`${gx},${gz}`);
    const fList = rawFloorGrid.get(`${gx},${gz}`);

    let hasCeilingBelowWithRoom = false;
    let hasCeilingAbove = false;
    if (cList) {
      for (const ci of cList) {
        const cy = pointInTriY(mx, mz, ceilingTris[ci], 0.04);
        if (cy === null) continue;
        if (cy > my + 1.5) {
          hasCeilingAbove = true;
        } else if (cy < my - 0.1 && fList && !hasCeilingBelowWithRoom) {
          for (const fi of fList) {
            const fy = pointInTriY(mx, mz, rawFloors[fi], 0.04);
            if (fy !== null && fy < cy - 2.2) {
              hasCeilingBelowWithRoom = true;
              break;
            }
          }
        }
      }
    }
    // Exterior roof cap sits above a ceiling with a room below it AND has no building ceiling above it
    const isRoofCap = hasCeilingBelowWithRoom && !hasCeilingAbove;
    if (!isRoofCap) {
      floorTris.push(t);
      sumY += my;
      if (my < minFloorY) minFloorY = my;
    }
  }

  const activeFloors = floorTris.length > 0 ? floorTris : rawFloors;
  if (!Number.isFinite(minFloorY)) minFloorY = 0;
  const grid = indexToGrid(activeFloors);
  const fallbackY =
    activeFloors.length > 0
      ? (floorTris.length > 0 ? sumY / activeFloors.length : activeFloors[0].cyMean)
      : (bmin.y + bmax.y) * 0.15;

  const getSpawnCeilingCap = (x: number, z: number): number => {
    const gx = Math.floor(x / CELL);
    const gz = Math.floor(z / CELL);
    let minInteriorCeil = Infinity;
    const cSeen = new Set<number>();
    const floorVals: number[] = [];
    const fSeen = new Set<number>();

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const fList = grid.get(`${gx + dx},${gz + dz}`);
        if (fList) {
          for (const fi of fList) {
            if (fSeen.has(fi)) continue;
            fSeen.add(fi);
            const fy = pointInTriY(x, z, activeFloors[fi], 0.04);
            if (fy !== null) floorVals.push(fy);
          }
        }
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cList = ceilGrid.get(`${gx + dx},${gz + dz}`);
        if (!cList) continue;
        for (const ci of cList) {
          if (cSeen.has(ci)) continue;
          cSeen.add(ci);
          const cy = pointInTriY(x, z, ceilingTris[ci], 0.04);
          if (cy === null) continue;
          if (floorVals.some((fy) => fy < cy - 2.2) && cy < minInteriorCeil) {
            minInteriorCeil = cy;
          }
        }
      }
    }
    return minInteriorCeil < Infinity ? minInteriorCeil - 0.1 : Infinity;
  };

  const getHeight = (x: number, z: number, refY?: number): number => {
    if (activeFloors.length === 0) return fallbackY;
    const gx = Math.floor(x / CELL);
    const gz = Math.floor(z / CELL);
    let bestBelow = -Infinity;
    let bestAny = -Infinity;
    let bestAnyDist = Infinity;
    const maxHead = refY !== undefined ? refY + 2.2 : getSpawnCeilingCap(x, z);
    const seen = new Set<number>();

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = grid.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (const ti of list) {
          if (seen.has(ti)) continue;
          seen.add(ti);
          const y = pointInTriY(x, z, activeFloors[ti]);
          if (y === null) continue;
          if (y <= maxHead && y > bestBelow) {
            bestBelow = y;
          }
          const d = refY !== undefined ? Math.abs(y - refY) : 0;
          if (bestAny === -Infinity || d < bestAnyDist) {
            bestAny = y;
            bestAnyDist = d;
          }
        }
      }
    }
    if (bestBelow > -Infinity) return bestBelow;
    if (bestAny > -Infinity) return bestAny;

    // Fallback: nearest interior floor triangle centroid
    let minD2 = Infinity;
    let ny = fallbackY;
    for (const t of activeFloors) {
      const tx = (t.ax + t.bx + t.cx) / 3 - x;
      const tz = (t.az + t.bz + t.cz) / 3 - z;
      const d2 = tx * tx + tz * tz;
      if (d2 < minD2) {
        minD2 = d2;
        ny = t.cyMean;
      }
    }
    return ny;
  };

  const hasFloorAt = (x: number, z: number, refY?: number): boolean => {
    if (activeFloors.length === 0) return true;
    const gx = Math.floor(x / CELL);
    const gz = Math.floor(z / CELL);
    const maxHead = refY !== undefined ? refY + 2.4 : Infinity;
    // When elevated high on an upper floor or staircase, block sudden sheer drops (>2.4m) so balcony railings act solid
    const minFoot = refY !== undefined && refY > minFloorY + 4.5 ? refY - 2.4 : -Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = grid.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (const ti of list) {
          const y = pointInTriY(x, z, activeFloors[ti], 0.005);
          if (y !== null && y <= maxHead && y >= minFoot) return true;
        }
      }
    }
    return false;
  };

  const clampPos = (x: number, z: number) => ({
    x: Math.max(bmin.x + 1.2, Math.min(bmax.x - 1.2, x)),
    z: Math.max(bmin.z + 1.2, Math.min(bmax.z - 1.2, z)),
  });

  const resolveMove = (ox: number, oz: number, nx: number, nz: number, refY?: number) => {
    const c = clampPos(nx, nz);
    if (!hasFloorAt(ox, oz, refY)) {
      return c;
    }
    if (hasFloorAt(c.x, c.z, refY)) return c;
    if (hasFloorAt(c.x, oz, refY)) return { x: c.x, z: oz };
    if (hasFloorAt(ox, c.z, refY)) return { x: ox, z: c.z };
    return { x: ox, z: oz };
  };

  const minimapUrl = hasMinimapPng
    ? `/shaiya/minimap_d_${mapId}.png`
    : buildFallbackDungeonMinimap(bmin, bmax, activeFloors);

  return {
    mapId,
    bmin,
    bmax,
    hHalf,
    group,
    minimapUrl,
    getHeight,
    clampPos,
    resolveMove,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of matCache.values()) m.dispose();
      for (const dt of textures) dt?.texture.dispose();
      fallbackTex.dispose();
    },
  };
}
