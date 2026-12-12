export interface ShaiyaEndpointConfig {
  host: string;
  loginPort: number;
  gamePort: number;
}

const ENDPOINT_STORAGE_KEY = 'shaiya_server_endpoint_v1';

export const DEFAULT_SHAIYA_ENDPOINT: ShaiyaEndpointConfig = {
  host: (import.meta.env.VITE_SHAIYA_HOST || '100.100.143.4').trim(),
  loginPort: Number(import.meta.env.VITE_SHAIYA_LOGIN_PORT || 30800),
  gamePort: Number(import.meta.env.VITE_SHAIYA_GAME_PORT || 30810),
};

export function loadShaiyaEndpoint(): ShaiyaEndpointConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SHAIYA_ENDPOINT };
  }
  try {
    const raw = window.localStorage.getItem(ENDPOINT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHAIYA_ENDPOINT };
    const parsed = JSON.parse(raw) as Partial<ShaiyaEndpointConfig>;
    const host =
      typeof parsed.host === 'string' && parsed.host.trim().length > 0
        ? parsed.host.trim()
        : DEFAULT_SHAIYA_ENDPOINT.host;
    const loginPort =
      typeof parsed.loginPort === 'number' && parsed.loginPort >= 1 && parsed.loginPort <= 65535
        ? parsed.loginPort
        : DEFAULT_SHAIYA_ENDPOINT.loginPort;
    const gamePort =
      typeof parsed.gamePort === 'number' && parsed.gamePort >= 1 && parsed.gamePort <= 65535
        ? parsed.gamePort
        : DEFAULT_SHAIYA_ENDPOINT.gamePort;
    return { host, loginPort, gamePort };
  } catch {
    return { ...DEFAULT_SHAIYA_ENDPOINT };
  }
}

export function saveShaiyaEndpoint(cfg: ShaiyaEndpointConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ENDPOINT_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}
