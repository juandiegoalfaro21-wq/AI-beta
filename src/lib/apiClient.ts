const API_BASE_KEY = 'auramind_api_base_v1';

/** Detects when running inside a packaged Capacitor Android APK (https://localhost or capacitor://localhost) */
export function isRunningInNativeApk(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return (
    proto === 'capacitor:' ||
    proto === 'file:' ||
    (host === 'localhost' && window.location.port === '' && /android/i.test(navigator.userAgent))
  );
}

export function loadStoredApiBase(): string {
  try {
    return (localStorage.getItem(API_BASE_KEY) || '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function saveStoredApiBase(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (!clean) {
      localStorage.removeItem(API_BASE_KEY);
    } else if (/^https?:\/\/.+/i.test(clean)) {
      localStorage.setItem(API_BASE_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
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
