import * as THREE from 'three';
import { BinaryReader } from './binUtils';

export interface ShaiyaTerrainData {
  dim: number;
  cell: number;
  hHalf: number;
  heights: Float32Array;
  mesh: THREE.Mesh;
  minimapUrl: string;
  getHeight: (x: number, z: number) => number;
  dispose: () => void;
}

const TERRAIN_VERT = /* glsl */ `
uniform float uHalf;
out vec2 vUv;
out vec2 vWorldXZ;
out float vDist;

void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
  vWorldXZ = position.xz + vec2(uHalf);
  vUv = vWorldXZ / (2.0 * uHalf);
  vDist = -mvPos.z;
}
`;

const TERRAIN_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2DArray;

in vec2 vUv;
in vec2 vWorldXZ;
in float vDist;

uniform sampler2DArray uDetail;
uniform sampler2DArray uAlpha;
uniform sampler2D uLight;
uniform float uTile[8];
uniform vec3 uFog;

out vec4 fragColor;

void main() {
  vec3 baseSum = vec3(0.0);
  vec3 detailSum = vec3(0.0);
  float weight = 0.0;

  for (int i = 0; i < 8; i++) {
    vec4 layer = texture(uAlpha, vec3(vUv, float(i)));
    float w = layer.a;
    vec3 d = texture(uDetail, vec3(vWorldXZ / max(uTile[i], 0.001), float(i))).rgb;
    baseSum += layer.rgb * w;
    detailSum += d * w;
    weight += w;
  }

  vec3 base = weight > 0.001 ? baseSum / weight : texture(uAlpha, vec3(vUv, 0.0)).rgb;
  vec3 detail = weight > 0.001 ? detailSum / weight : vec3(0.5);
  vec3 light = texture(uLight, vUv).rgb;
  vec3 albedo = clamp(2.0 * base * detail, 0.0, 1.0) * light;
  float f = clamp((vDist - 350.0) / 1400.0, 0.0, 1.0);
  fragColor = vec4(mix(albedo, uFog, f * f), 1.0);
}
`;

export function sampleTerrainHeight(
  heights: Float32Array,
  dim: number,
  cell: number,
  hHalf: number,
  x: number,
  z: number
): number {
  const fx = (x + hHalf) / cell;
  const fz = (z + hHalf) / cell;
  const x0 = Math.max(0, Math.min(dim - 2, Math.floor(fx)));
  const z0 = Math.max(0, Math.min(dim - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - x0));
  const tz = Math.max(0, Math.min(1, fz - z0));
  const h00 = heights[z0 * dim + x0];
  const h10 = heights[z0 * dim + x0 + 1];
  const h01 = heights[(z0 + 1) * dim + x0];
  const h11 = heights[(z0 + 1) * dim + x0 + 1];
  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * tz;
}

function buildMinimapDataUrl(
  alphaBytes: Uint8Array,
  aSize: number,
  aCount: number,
  lightBytes: Uint8Array,
  lSize: number
): string {
  const outSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(outSize, outSize);
  const dst = img.data;
  const layerStride = aSize * aSize * 4;

  for (let py = 0; py < outSize; py++) {
    // py=0 -> north (+Z => v=1.0), py=outSize-1 -> south (-Z => v=0.0)
    const vNorm = 1 - py / (outSize - 1);
    const ay = Math.min(aSize - 1, Math.floor(vNorm * (aSize - 1)));
    const ly = Math.min(lSize - 1, Math.floor(vNorm * (lSize - 1)));

    for (let px = 0; px < outSize; px++) {
      const uNorm = px / (outSize - 1);
      const ax = Math.min(aSize - 1, Math.floor(uNorm * (aSize - 1)));
      const lx = Math.min(lSize - 1, Math.floor(uNorm * (lSize - 1)));
      const aOff = (ay * aSize + ax) * 4;

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;
      for (let layer = 0; layer < aCount; layer++) {
        const idx = layer * layerStride + aOff;
        const w = alphaBytes[idx + 3] / 255;
        rSum += alphaBytes[idx] * w;
        gSum += alphaBytes[idx + 1] * w;
        bSum += alphaBytes[idx + 2] * w;
        wSum += w;
      }

      let r = wSum > 0.001 ? rSum / wSum : alphaBytes[aOff];
      let g = wSum > 0.001 ? gSum / wSum : alphaBytes[aOff + 1];
      let b = wSum > 0.001 ? bSum / wSum : alphaBytes[aOff + 2];

      const lOff = (ly * lSize + lx) * 4;
      const lr = lightBytes[lOff] / 255;
      const lg = lightBytes[lOff + 1] / 255;
      const lb = lightBytes[lOff + 2] / 255;

      // Boost contrast slightly like Shaiya's parchment minimap overlay
      r = Math.min(255, r * lr * 1.25);
      g = Math.min(255, g * lg * 1.25);
      b = Math.min(255, b * lb * 1.25);

      const dOff = (py * outSize + px) * 4;
      dst[dOff] = r;
      dst[dOff + 1] = g;
      dst[dOff + 2] = b;
      dst[dOff + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function buildProceduralTerrain(
  terrainUrl: string,
  fogColor: THREE.Color
): ShaiyaTerrainData {
  const m = terrainUrl.match(/terrain_(\d+)/);
  const mapId = m ? Number.parseInt(m[1], 10) : 99;
  const dim = 129;
  const cell = 8;
  const hHalf = ((dim - 1) * cell) / 2; // 512m half-extent
  const heights = new Float32Array(dim * dim);
  const positions = new Float32Array(dim * dim * 3);
  const colors = new Float32Array(dim * dim * 3);

  const seed = Math.abs((mapId * 1103515245 + 12345) >>> 0);
  const phaseA = (seed % 360) * 0.01745;
  const phaseB = ((seed >> 4) % 360) * 0.01745;

  // MiniMap 256x256
  const mmSize = 256;
  const mmCanvas = document.createElement('canvas');
  mmCanvas.width = mmSize;
  mmCanvas.height = mmSize;
  const mmCtx = mmCanvas.getContext('2d');
  const mmImg = mmCtx ? mmCtx.createImageData(mmSize, mmSize) : null;

  for (let iz = 0; iz < dim; iz++) {
    const wz = iz * cell - hHalf;
    for (let ix = 0; ix < dim; ix++) {
      const wx = ix * cell - hHalf;
      const dist0 = Math.hypot(wx, wz);
      const flatBlend = Math.min(1, Math.max(0, (dist0 - 45) / 140));
      const h =
        8.5 +
        flatBlend *
          (6.5 * Math.sin(wx * 0.012 + phaseA) * Math.cos(wz * 0.011 + phaseB) +
            3.5 * Math.sin((wx + wz) * 0.025 + phaseB));
      const idx = iz * dim + ix;
      heights[idx] = h;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = wz;

      // Natural biome gradient blended toward zone fog hue
      const gVar = Math.min(1, Math.max(0, (h - 2) / 18));
      colors[idx * 3] = 0.24 + gVar * 0.22 + fogColor.r * 0.14;
      colors[idx * 3 + 1] = 0.34 + (1 - gVar * 0.4) * 0.2 + fogColor.g * 0.12;
      colors[idx * 3 + 2] = 0.20 + gVar * 0.16 + fogColor.b * 0.15;
    }
  }

  if (mmCtx && mmImg) {
    for (let py = 0; py < mmSize; py++) {
      const vNorm = 1 - py / (mmSize - 1);
      const iz = Math.min(dim - 1, Math.floor(vNorm * (dim - 1)));
      for (let px = 0; px < mmSize; px++) {
        const uNorm = px / (mmSize - 1);
        const ix = Math.min(dim - 1, Math.floor(uNorm * (dim - 1)));
        const idx = iz * dim + ix;
        const pOff = (py * mmSize + px) * 4;
        mmImg.data[pOff] = Math.min(255, Math.round(colors[idx * 3] * 285));
        mmImg.data[pOff + 1] = Math.min(255, Math.round(colors[idx * 3 + 1] * 285));
        mmImg.data[pOff + 2] = Math.min(255, Math.round(colors[idx * 3 + 2] * 285));
        mmImg.data[pOff + 3] = 255;
      }
    }
    mmCtx.putImageData(mmImg, 0, 0);
  }

  const quads = (dim - 1) * (dim - 1);
  const indices = new Uint32Array(quads * 6);
  let ptr = 0;
  for (let iz = 0; iz < dim - 1; iz++) {
    for (let ix = 0; ix < dim - 1; ix++) {
      const a = iz * dim + ix;
      const b = a + 1;
      const c = a + dim;
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  return {
    dim,
    cell,
    hHalf,
    heights,
    mesh,
    minimapUrl: mmCanvas.toDataURL('image/png'),
    getHeight: (x: number, z: number) => sampleTerrainHeight(heights, dim, cell, hHalf, x, z),
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

export async function loadShaiyaTerrain(
  terrainUrl = '/shaiya/terrain_1.bin',
  texUrl = '/shaiya/terrain_tex_1.bin',
  fogColor = new THREE.Color(0.3, 0.46, 0.62)
): Promise<ShaiyaTerrainData> {
  const [terRes, texRes] = await Promise.all([fetch(terrainUrl), fetch(texUrl)]);
  const terType = terRes.headers.get('content-type')?.toLowerCase() ?? '';
  const texType = texRes.headers.get('content-type')?.toLowerCase() ?? '';
  if (
    !terRes.ok ||
    !texRes.ok ||
    terType.includes('text/html') ||
    texType.includes('text/html')
  ) {
    return buildProceduralTerrain(terrainUrl, fogColor);
  }
  const [terBuf, texBuf] = await Promise.all([terRes.arrayBuffer(), texRes.arrayBuffer()]);
  if (terBuf.byteLength < 16 || texBuf.byteLength < 32) {
    return buildProceduralTerrain(terrainUrl, fogColor);
  }

  // Parse terrain_1.bin
  const tr = new BinaryReader(terBuf);
  const dim = tr.readInt32();
  const cell = tr.readFloat32();
  const indexCount = tr.readInt32();
  if (!Number.isFinite(cell) || dim < 2 || dim > 2049 || indexCount <= 0) {
    return buildProceduralTerrain(terrainUrl, fogColor);
  }
  const hHalf = ((dim - 1) * cell) / 2;

  const tx = new BinaryReader(texBuf);
  const magic = tx.readTag(4);
  if (magic !== 'STX1') {
    return buildProceduralTerrain(terrainUrl, fogColor);
  }

  const vertCount = dim * dim;
  const positions = new Float32Array(vertCount * 3);
  const heights = new Float32Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    const x = tr.readFloat32();
    const y = tr.readFloat32();
    const z = tr.readFloat32();
    tr.skip(16); // r, g, b, shade (4 floats)
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    heights[i] = y;
  }

  const indices = new Uint32Array(indexCount);
  for (let i = 0; i < indexCount; i++) {
    indices[i] = tr.readInt32();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  // Parse terrain_tex_1.bin (STX1)
  const dSize = tx.readInt32();
  const dCount = tx.readInt32();
  const aSize = tx.readInt32();
  const aCount = tx.readInt32();
  const lSize = tx.readInt32();
  const tiles: number[] = [];
  for (let i = 0; i < 8; i++) tiles.push(tx.readFloat32());

  const detailLen = dSize * dSize * 4 * dCount;
  const detailBytes = new Uint8Array(texBuf, tx.offset, detailLen);
  tx.skip(detailLen);

  const alphaLen = aSize * aSize * 4 * aCount;
  const alphaBytes = new Uint8Array(texBuf, tx.offset, alphaLen);
  tx.skip(alphaLen);

  const lightLen = lSize * lSize * 4;
  const lightBytes = new Uint8Array(texBuf, tx.offset, lightLen);

  const texDetail = new THREE.DataArrayTexture(detailBytes, dSize, dSize, dCount);
  texDetail.format = THREE.RGBAFormat;
  texDetail.wrapS = THREE.RepeatWrapping;
  texDetail.wrapT = THREE.RepeatWrapping;
  texDetail.magFilter = THREE.LinearFilter;
  texDetail.minFilter = THREE.LinearMipmapLinearFilter;
  texDetail.generateMipmaps = true;
  texDetail.needsUpdate = true;

  const texAlpha = new THREE.DataArrayTexture(alphaBytes, aSize, aSize, aCount);
  texAlpha.format = THREE.RGBAFormat;
  texAlpha.wrapS = THREE.ClampToEdgeWrapping;
  texAlpha.wrapT = THREE.ClampToEdgeWrapping;
  texAlpha.magFilter = THREE.LinearFilter;
  texAlpha.minFilter = THREE.LinearMipmapLinearFilter;
  texAlpha.generateMipmaps = true;
  texAlpha.needsUpdate = true;

  const texLight = new THREE.DataTexture(lightBytes, lSize, lSize, THREE.RGBAFormat);
  texLight.wrapS = THREE.ClampToEdgeWrapping;
  texLight.wrapT = THREE.ClampToEdgeWrapping;
  texLight.magFilter = THREE.LinearFilter;
  texLight.minFilter = THREE.LinearMipmapLinearFilter;
  texLight.generateMipmaps = true;
  texLight.needsUpdate = true;

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: TERRAIN_VERT,
    fragmentShader: TERRAIN_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uHalf: { value: hHalf },
      uDetail: { value: texDetail },
      uAlpha: { value: texAlpha },
      uLight: { value: texLight },
      uTile: { value: tiles },
      uFog: { value: fogColor },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  const minimapUrl = buildMinimapDataUrl(alphaBytes, aSize, aCount, lightBytes, lSize);

  return {
    dim,
    cell,
    hHalf,
    heights,
    mesh,
    minimapUrl,
    getHeight: (x: number, z: number) => sampleTerrainHeight(heights, dim, cell, hHalf, x, z),
    dispose: () => {
      geometry.dispose();
      material.dispose();
      texDetail.dispose();
      texAlpha.dispose();
      texLight.dispose();
    },
  };
}
