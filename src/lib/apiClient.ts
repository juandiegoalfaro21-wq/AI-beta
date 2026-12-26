const API_BASE_KEY = 'auramind_api_base_v1';

/** Detects when running inside a packaged Capacitor Android APK (https://localhost or capacitor://localhost) */
export function isRunningInNativeApk(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return (
    proto === 'capacitor:' ||
    proto === 'ionic:' ||
    proto === 'file:' ||
    (host === 'localhost' && window.location.port === '' && /android/i.test(navigator.userAgent))
  );
}

/** Normalizes a user-provided server URL (adds https:// if omitted, removes trailing slashes) */
export function normalizeApiBase(raw: string): string {
  let clean = raw.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(clean)) {
    clean = `https://${clean}`;
  }
  return clean;
}

export function loadStoredApiBase(): string {
  try {
    return normalizeApiBase(localStorage.getItem(API_BASE_KEY) || '');
  } catch {
    return '';
  }
}

export function isApiBaseConfigured(): boolean {
  return Boolean(loadStoredApiBase());
}

export function saveStoredApiBase(url: string): string {
  const clean = normalizeApiBase(url);
  try {
    if (!clean) {
      localStorage.removeItem(API_BASE_KEY);
    } else if (/^https?:\/\/.+/i.test(clean)) {
      localStorage.setItem(API_BASE_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

/** Resolves an /api/* endpoint safely for both web hosting and bundled Android APK */
export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const customBase = loadStoredApiBase();
  if (customBase) {
    return `${customBase}${cleanPath}`;
  }
  return cleanPath;
}

export interface ApiHealthCheckResult {
  ok: boolean;
  hasGeminiKey?: boolean;
  message: string;
}

/** Tests whether a backend URL actually serves the AuraMind Nexus JSON API */
export async function testApiConnection(candidateUrl?: string): Promise<ApiHealthCheckResult> {
  const normalized = candidateUrl !== undefined ? normalizeApiBase(candidateUrl) : loadStoredApiBase();
  if (candidateUrl !== undefined && candidateUrl.trim() && !/^https?:\/\/.+/i.test(normalized)) {
    return {ok: false, message: 'Escribe una URL válida que empiece con https://'};
  }
  const target = normalized ? `${normalized}/api/health` : '/api/health';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(target, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok) {
      if (resp.status === 404) {
        return {
          ok: false,
          message: 'El enlace respondió HTTP 404. Pulsa primero "Publicar" en AI Studio y usa la URL publicada activa.',
        };
      }
      return {ok: false, message: `El servidor respondió con error HTTP ${resp.status}.`};
    }
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        message: 'Esa URL devolvió una página HTML en vez del servidor de IA. Revisa que sea la URL publicada de AuraMind Nexus.',
      };
    }
    const data = (await resp.json()) as {ok?: boolean; hasGeminiKey?: boolean};
    if (!data.ok) {
      return {ok: false, message: 'El servidor no confirmó estado activo.'};
    }
    if (!data.hasGeminiKey) {
      return {
        ok: false,
        hasGeminiKey: false,
        message: 'Conectado al servidor, pero falta configurar GEMINI_API_KEY en Settings > Secrets.',
      };
    }
    return {ok: true, hasGeminiKey: true, message: 'Conectado correctamente. IA y voz neuronal listas.'};
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return {ok: false, message: 'Tiempo de espera agotado. Revisa tu conexión o la URL.'};
    }
    return {
      ok: false,
      message: 'No se pudo conectar con ese servidor. Verifica el enlace HTTPS y tu conexión a internet.',
    };
  } finally {
    clearTimeout(timer);
  }
}
