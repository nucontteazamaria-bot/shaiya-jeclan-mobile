import { loadShaiyaEndpoint } from '../net/shaiyaConfig';
import { upsertPatchGlbBuffer } from './glbCostumeStore';

export interface PatchMobileFileEntry {
  name: string;
  size: number;
  mtime: number;
  source?: 'remote' | 'local';
}

export interface PatchMobileSyncResult {
  ok: boolean;
  host: string;
  remoteReachable: boolean;
  totalFiles: number;
  updatedFiles: string[];
  glbUpdated: string[];
  assetUpdated: string[];
  error?: string;
}

const PATCH_STATE_KEY = 'shaiya_patch_mobile_manifest_v1';

function loadCachedVersions(host: string): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${PATCH_STATE_KEY}:${host}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveCachedVersions(host: string, data: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${PATCH_STATE_KEY}:${host}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export async function syncPatchMobileFromServer(
  explicitHost?: string,
  onProgress?: (label: string, pct: number) => void
): Promise<PatchMobileSyncResult> {
  const host = (explicitHost || loadShaiyaEndpoint().host || '').trim() || '127.0.0.1';
  try {
    onProgress?.(`Conectando a patch_mobile (${host})...`, 5);
    const manRes = await fetch(`/api/patch-mobile/manifest?host=${encodeURIComponent(host)}`);
    if (!manRes.ok) {
      throw new Error(`HTTP ${manRes.status}`);
    }
    const manData = (await manRes.json()) as {
      ok: boolean;
      host?: string;
      remoteReachable?: boolean;
      files?: PatchMobileFileEntry[];
      error?: string;
    };
    if (!manData.ok) {
      throw new Error(manData.error || 'Error leyendo patch_mobile');
    }

    const files = Array.isArray(manData.files) ? manData.files : [];
    const prevVersions = loadCachedVersions(host);
    const nextVersions: Record<string, string> = { ...prevVersions };
    const updatedFiles: string[] = [];
    const glbUpdated: string[] = [];
    const assetUpdated: string[] = [];

    let cache: Cache | null = null;
    if (typeof caches !== 'undefined') {
      try {
        cache = await caches.open('shaiya-patch-mobile-v1');
      } catch {
        cache = null;
      }
    }

    const toDownload = files.filter((f) => {
      const sig = `${f.size}:${f.mtime}`;
      return prevVersions[f.name] !== sig || f.size === 0;
    });

    if (toDownload.length === 0) {
      onProgress?.('Cliente actualizado (sin cambios)', 100);
      return {
        ok: true,
        host,
        remoteReachable: Boolean(manData.remoteReachable),
        totalFiles: files.length,
        updatedFiles: [],
        glbUpdated: [],
        assetUpdated: [],
      };
    }

    for (let i = 0; i < toDownload.length; i++) {
      const f = toDownload[i];
      const pct = Math.round(((i + 1) / toDownload.length) * 95);
      onProgress?.(`Actualizando ${f.name} (${i + 1}/${toDownload.length})...`, pct);
      try {
        const fUrl = `/api/patch-mobile/file/${encodeURIComponent(f.name)}?host=${encodeURIComponent(host)}`;
        const fRes = await fetch(fUrl);
        if (!fRes.ok) continue;
        const buf = await fRes.arrayBuffer();
        if (buf.byteLength < 4) continue;

        if (/\.glb$/i.test(f.name)) {
          const id = `patch_${f.name.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase()}`;
          await upsertPatchGlbBuffer({
            id,
            fileName: f.name,
            buffer: buf,
          });
          glbUpdated.push(f.name);
        } else {
          if (cache) {
            try {
              const resp = new Response(buf, {
                headers: {
                  'Content-Type': fRes.headers.get('content-type') || 'application/octet-stream',
                },
              });
              await cache.put(`/shaiya/${f.name}`, resp.clone());
              await cache.put(`/patch_mobile/${f.name}`, resp);
            } catch {
              // ignore cache API error
            }
          }
          assetUpdated.push(f.name);
        }
        updatedFiles.push(f.name);
        nextVersions[f.name] = `${f.size || buf.byteLength}:${f.mtime}`;
      } catch {
        // continue downloading remaining patch files
      }
    }

    saveCachedVersions(host, nextVersions);
    onProgress?.(
      updatedFiles.length > 0
        ? `Actualizados ${updatedFiles.length} archivos (${glbUpdated.length} GLB)`
        : 'Actualización completada',
      100
    );

    return {
      ok: true,
      host,
      remoteReachable: Boolean(manData.remoteReachable),
      totalFiles: files.length,
      updatedFiles,
      glbUpdated,
      assetUpdated,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error de actualización';
    onProgress?.(msg, 0);
    return {
      ok: false,
      host,
      remoteReachable: false,
      totalFiles: 0,
      updatedFiles: [],
      glbUpdated: [],
      assetUpdated: [],
      error: msg,
    };
  }
}
