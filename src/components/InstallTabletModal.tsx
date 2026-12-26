import React, {useRef, useState} from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Layers,
  Mic,
  Package,
  PenTool,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  apiUrl,
  isRunningInNativeApk,
  loadStoredApiBase,
  normalizeApiBase,
  saveStoredApiBase,
  testApiConnection,
} from '../lib/apiClient';
import {ASSETS} from '../lib/assets';

interface InstallTabletModalProps {
  isOpen: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  hasServerGitHubToken: boolean;
  onClose: () => void;
  onNativeInstall: () => Promise<boolean>;
  onOpenApkTab: () => void;
}

const LIVE_URL =
  typeof window !== 'undefined'
    ? window.location.origin
    : 'https://ais-pre-74dalmcvmvnz3tnpiquyvr-953952445980.us-east1.run.app';

const APP_FEATURES = [
  {
    icon: Sparkles,
    title: 'IA rápida con memoria',
    desc: 'Respuestas en streaming en español con contexto de toda la conversación y respaldo automático para Android.',
  },
  {
    icon: Mic,
    title: 'Voz neuronal y lip-sync',
    desc: 'Habla y escucha en español con Modo Persona Real (parpadeo y movimiento labial) o Modo Normal animado.',
  },
  {
    icon: Layers,
    title: 'Pantalla dividida táctil',
    desc: 'Ajusta el ancho entre el chat y el estudio arrastrando el divisor con el dedo o el lápiz óptico.',
  },
  {
    icon: Code2,
    title: 'Probador HTML / PPT interno',
    desc: 'Ejecuta, edita y versiona aplicaciones web o presentaciones directamente dentro del panel derecho.',
  },
  {
    icon: PenTool,
    title: 'Pizarra para lápiz óptico',
    desc: 'Dibuja bocetos o diagramas con sensibilidad táctil y adjúntalos al chat para que la IA los entienda.',
  },
  {
    icon: ShieldCheck,
    title: 'APK firmado y PWA offline',
    desc: 'Interfaz empaquetada localmente con firma v1/v2/v3, ícono 4K adaptativo y caché sin conexión.',
  },
] as const;

const CHANGELOG = [
  {
    version: 'v1.2.0',
    date: 'Actual',
    tag: 'Arreglo APK + Diseño',
    items: [
      'APK Release alineado con zipalign y firmado con RSA-2048 (v1 + v2 + v3) verificado por apksigner.',
      'Versión numérica (versionCode / versionName) incremental y compatibilidad Android 5.1 a 15 (SDK 22–34).',
      'Nuevo ícono 4K de cristal de zafiro y titanio aplicado también a los íconos nativos Android adaptativos.',
      'Nuevo fondo Liquid Glass 4K y esta sección de Detalles y Arreglos con guía para instalar sin errores.',
      'Botón APK · Info visible siempre en la barra superior, incluso dentro de la app instalada.',
    ],
  },
  {
    version: 'v1.1.0',
    date: 'Anterior',
    tag: 'Velocidad y WebView',
    items: [
      'Interfaz embebida directamente dentro del APK para eliminar el error "Página no disponible".',
      'Chat acelerado (< 2 s) con gemini-3.5-flash-lite y respaldo automático /api/chat-json.',
      'CORS seguro para orígenes Capacitor y exclusión de /api/ en la caché del Service Worker.',
    ],
  },
  {
    version: 'v1.0.0',
    date: 'Inicial',
    tag: 'Lanzamiento',
    items: [
      'Interfaz Liquid Glass en modo oscuro y claro adaptada a tablet Lenovo horizontal y vertical.',
      'Voz neuronal en español, avatar interactivo, pizarra táctil y exportación a ZIP / GitHub Releases.',
    ],
  },
] as const;

export const InstallTabletModal: React.FC<InstallTabletModalProps> = ({
  isOpen,
  isInstallable,
  isInstalled,
  hasServerGitHubToken,
  onClose,
  onNativeInstall,
  onOpenApkTab,
}) => {
  const [activeTab, setActiveTab] = useState<'install' | 'details'>('install');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installMsg, setInstallMsg] = useState<string | null>(null);

  // Direct APK -> GitHub Releases uploader state (token kept strictly in memory)
  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedApk, setSelectedApk] = useState<File | null>(null);
  const [repoName, setRepoName] = useState('auramind-nexus');
  const [versionTag, setVersionTag] = useState('v1.2.0');
  const [ghToken, setGhToken] = useState('');
  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<{releaseUrl: string; downloadUrl: string; fileName: string} | null>(
    null
  );
  const [apiBaseInput, setApiBaseInput] = useState(() => loadStoredApiBase());
  const [apiSaved, setApiSaved] = useState(false);
  const [apiTesting, setApiTesting] = useState(false);
  const [apiCheckResult, setApiCheckResult] = useState<{ok: boolean; message: string} | null>(null);
  const inNativeApk = isRunningInNativeApk();

  if (!isOpen) return null;

  const isDevIframe =
    LIVE_URL.includes('ais-dev-') || (typeof window !== 'undefined' && window.self !== window.top);
  const targetInstallUrl = isDevIframe
    ? 'https://ais-pre-74dalmcvmvnz3tnpiquyvr-953952445980.us-east1.run.app'
    : LIVE_URL;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetInstallUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setInstallMsg(`Copia manualmente esta dirección: ${targetInstallUrl}`);
    }
  };

  const handleDirectInstall = async () => {
    const ok = await onNativeInstall();
    if (ok) {
      setInstallMsg('¡Listo! AuraMind Nexus se está instalando en tu tablet Lenovo.');
    } else {
      setInstallMsg('Si no apareció el aviso, abre la dirección en Chrome y pulsa Menú (⋮) → Instalar aplicación.');
    }
  };

  const handleUploadApkToRelease = async () => {
    if (!selectedApk) return;
    setUploadingApk(true);
    setUploadError(null);
    setUploadResult(null);

    try {
      const qs = new URLSearchParams({
        repoName: repoName.trim() || 'auramind-nexus',
        version: versionTag.trim() || 'v1.2.0',
        fileName: selectedApk.name || 'AuraMind-Nexus-Android.apk',
      });
      const headers: Record<string, string> = {
        'Content-Type': 'application/vnd.android.package-archive',
      };
      if (ghToken.trim()) {
        headers['x-github-token'] = ghToken.trim();
      }

      const resp = await fetch(apiUrl(`/api/github/upload-release-apk?${qs.toString()}`), {
        method: 'POST',
        headers,
        body: selectedApk,
      });
      const data = (await resp.json()) as {
        releaseUrl?: string;
        downloadUrl?: string;
        fileName?: string;
        error?: string;
      };
      if (!resp.ok || !data.releaseUrl) {
        setUploadError(data.error || 'No se pudo subir el APK a GitHub Releases.');
        return;
      }
      setUploadResult({
        releaseUrl: data.releaseUrl,
        downloadUrl: data.downloadUrl || data.releaseUrl,
        fileName: data.fileName || selectedApk.name,
      });
      setGhToken('');
    } catch {
      setUploadError('Error de red al subir el APK a GitHub Releases.');
    } finally {
      setUploadingApk(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AuraMind Nexus — APK, instalación, detalles y arreglos"
    >
      <div className="liquid-glass-elevated flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] animate-nexus-fade-up">
        {/* Hero header showcasing the new 4K sapphire/titanium icon & liquid glass backdrop */}
        <div className="relative shrink-0 overflow-hidden border-b border-[var(--glass-hairline)]">
          <img
            src={ASSETS.backdropDark}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-slate-950/55" />

          <div className="relative flex items-center justify-between gap-3 px-5 py-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <img
                src={ASSETS.appIcon}
                alt="Ícono AuraMind Nexus"
                className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-white/25 shadow-lg shadow-blue-950/60"
              />
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg font-semibold tracking-tight text-white">
                  AuraMind Nexus
                </h2>
                <p className="mt-0.5 truncate text-xs text-slate-300 tabular-nums">
                  v1.2.0 · Android 5.1 – 15 · Firma v1/v2/v3
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
              aria-label="Cerrar ventana"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Clean 2-tab switcher */}
          <div className="relative flex gap-1 px-5 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('install')}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'install'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Download className="h-4 w-4" />
              APK e Instalación
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'details'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              Detalles y Arreglos
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="grid gap-4 overflow-y-auto p-5 nexus-scroll">
          {activeTab === 'install' ? (
            <>
              {/* Fix guidance for "El paquete no se pudo instalar" */}
              <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/25 text-amber-300">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      ¿Te salió “El paquete no se pudo instalar”?
                    </h3>
                    <ol className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      <li>
                        <strong className="text-[var(--text-primary)]">1. Desinstala primero</strong> cualquier versión anterior de AuraMind Nexus (Android bloquea actualizaciones si cambia la firma).
                      </li>
                      <li>
                        <strong className="text-[var(--text-primary)]">2. Activa permisos</strong> de “Instalar apps desconocidas” en tu navegador o gestor de archivos.
                      </li>
                      <li>
                        <strong className="text-[var(--text-primary)]">3. Instala el nuevo v1.2.x</strong> desde GitHub Releases: ahora va alineado (<code className="font-mono">zipalign</code>) y firmado con <code className="font-mono">apksigner</code> (v1+v2+v3).
                      </li>
                    </ol>
                  </div>
                </div>
              </div>

              {/* Server URL setting for the standalone bundled Android APK */}
              <div
                className={`rounded-2xl border p-4 ${
                  inNativeApk && !apiBaseInput.trim()
                    ? 'border-blue-400/50 bg-blue-600/12'
                    : 'border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)]'
                }`}
              >
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Servidor de IA para el APK {inNativeApk ? '(requerido para chat y voz)' : '(opcional)'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  El APK abre <strong>integrado localmente</strong> (sin “Página no disponible”). Para que el chat y la voz neuronal respondan dentro del APK, pulsa <strong>Publicar</strong> en AI Studio, pega aquí ese enlace activo, guarda y pulsa <strong>Probar</strong>.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={apiBaseInput}
                    onChange={(e) => {
                      setApiBaseInput(e.target.value);
                      setApiSaved(false);
                      setApiCheckResult(null);
                    }}
                    placeholder="https://tu-app-publicada.run.app"
                    className="h-10 min-w-[200px] flex-1 rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3 text-xs text-[var(--text-primary)] outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    disabled={apiTesting}
                    onClick={async () => {
                      setApiTesting(true);
                      setApiCheckResult(null);
                      const cleaned = normalizeApiBase(apiBaseInput);
                      setApiBaseInput(cleaned);
                      const result = await testApiConnection(cleaned);
                      setApiCheckResult({ok: result.ok, message: result.message});
                      setApiTesting(false);
                    }}
                    className="h-10 rounded-xl bg-white/15 px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-white/25 disabled:opacity-50 whitespace-nowrap"
                  >
                    {apiTesting ? 'Probando…' : 'Probar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = saveStoredApiBase(apiBaseInput);
                      setApiBaseInput(cleaned);
                      setApiSaved(true);
                      setTimeout(() => setApiSaved(false), 2500);
                    }}
                    className="h-10 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-500 whitespace-nowrap"
                  >
                    {apiSaved ? 'Guardado' : 'Guardar URL'}
                  </button>
                </div>
                {apiCheckResult && (
                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      apiCheckResult.ok ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {apiCheckResult.message}
                  </p>
                )}
              </div>

              {/* Option 1: Instant App / PWA Installation */}
              <div className="rounded-2xl border border-blue-500/35 bg-blue-600/10 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                    <Tablet className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      1. Instalar al instante en tu Tablet Lenovo (PWA)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Se instala con el nuevo ícono 4K, pantalla completa, voz neuronal, chat y caché offline sin esperar compilaciones.
                    </p>

                    {isInstalled ? (
                      <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                        <Check className="h-4 w-4" />
                        Ya está instalada en modo aplicación.
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {isInstallable && (
                          <button
                            type="button"
                            onClick={handleDirectInstall}
                            className="flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-500"
                          >
                            <Download className="h-4 w-4" />
                            Instalar ahora
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleCopyUrl}
                          className="flex h-10 items-center gap-2 rounded-xl bg-white/12 px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-white/20"
                        >
                          {copiedUrl ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                          {copiedUrl ? 'Enlace copiado' : 'Copiar enlace para Chrome'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Option 2: Real .APK in 2 minutes using PWABuilder */}
              <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-300">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      2. Generar el archivo .APK gratis en 2 min (PWABuilder)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Copia el enlace, pégalo en <strong>pwabuilder.com</strong>, entra a <strong>Android → Package for stores</strong> y descarga tu <strong>.apk</strong> firmado listo para tu Lenovo.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-white/18"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar enlace
                      </button>
                      <a
                        href="https://www.pwabuilder.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-4 text-xs font-semibold text-[var(--canvas-bg)] hover:opacity-90"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir PWABuilder
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Option 3: Upload ANY .APK directly to GitHub Releases */}
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600/25 text-emerald-300">
                    <UploadCloud className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      3. Publicar tu archivo .APK directo en GitHub Releases
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Sube aquí cualquier <strong>.apk</strong> para crear el <strong>Lanzamiento (Release)</strong> con enlace de descarga público en tu repositorio de GitHub.
                    </p>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={repoName}
                        onChange={(e) => setRepoName(e.target.value)}
                        placeholder="Nombre del repo (ej. auramind-nexus)"
                        className="h-10 rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3 text-xs text-[var(--text-primary)] outline-none focus:border-emerald-400"
                      />
                      <input
                        type="text"
                        value={versionTag}
                        onChange={(e) => setVersionTag(e.target.value)}
                        placeholder="Versión (ej. v1.2.0)"
                        className="h-10 rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-emerald-400"
                      />
                    </div>

                    {!hasServerGitHubToken && (
                      <input
                        type="password"
                        value={ghToken}
                        onChange={(e) => setGhToken(e.target.value)}
                        placeholder="Token de GitHub (permiso repo — solo en memoria, no se guarda)"
                        className="mt-2.5 h-10 w-full rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3 text-xs text-[var(--text-primary)] outline-none focus:border-emerald-400"
                      />
                    )}

                    <input
                      ref={apkInputRef}
                      type="file"
                      accept=".apk,application/vnd.android.package-archive"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setSelectedApk(f);
                        setUploadError(null);
                        setUploadResult(null);
                      }}
                      className="hidden"
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => apkInputRef.current?.click()}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-white/12 px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-white/20"
                      >
                        <Package className="h-3.5 w-3.5" />
                        {selectedApk ? selectedApk.name : 'Elegir archivo .apk'}
                      </button>
                      <button
                        type="button"
                        onClick={handleUploadApkToRelease}
                        disabled={uploadingApk || !selectedApk || (!hasServerGitHubToken && !ghToken.trim())}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <UploadCloud className="h-3.5 w-3.5" />
                        {uploadingApk ? 'Subiendo a Releases…' : 'Subir APK a Releases'}
                      </button>
                    </div>

                    {uploadError && <p className="mt-2 text-xs text-rose-400">{uploadError}</p>}
                    {uploadResult && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2.5 text-xs text-emerald-100">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          Publicado: <strong>{uploadResult.fileName}</strong>
                        </span>
                        <div className="flex items-center gap-2">
                          <a
                            href={uploadResult.releaseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-white"
                          >
                            Ver Lanzamiento
                          </a>
                          <a
                            href={uploadResult.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
                          >
                            Descargar APK
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Option 4: Automatic GitHub Actions workflow */}
              <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-blue-300">
                    <GitBranch className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      4. Compilar .APK automático en GitHub Actions (v1.2.x)
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      En tu repo activa <strong>Settings → Actions → General → Read and write permissions</strong> y ejecuta <strong>Actions → Compilar APK Android y Publicar en Releases</strong>.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenApkTab();
                        }}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-white/18"
                      >
                        <Package className="h-3.5 w-3.5" />
                        Ir a ZIP / GitHub de proyectos
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {installMsg && (
                <p className="rounded-xl border border-blue-400/25 bg-blue-600/12 px-3.5 py-2.5 text-xs text-blue-100">
                  {installMsg}
                </p>
              )}
            </>
          ) : (
            <>
              {/* App identity & technical summary */}
              <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      Qué tiene AuraMind Nexus
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Asistente de inteligencia artificial Liquid Glass diseñado para tablets Lenovo Android y navegador.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium text-[var(--text-muted)] tabular-nums">
                    com.auramind.nexus
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {APP_FEATURES.map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <div
                        key={feat.title}
                        className="flex items-start gap-3 rounded-xl border border-[var(--glass-hairline)] bg-white/5 p-3"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-sky-300">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-[var(--text-primary)]">{feat.title}</h4>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            {feat.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Technical specs strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  {label: 'Versión', value: 'v1.2.0'},
                  {label: 'Compatibilidad', value: 'Android 5.1 – 15'},
                  {label: 'Firma APK', value: 'v1 + v2 + v3'},
                  {label: 'Motor', value: 'Capacitor 6'},
                ].map((spec) => (
                  <div
                    key={spec.label}
                    className="rounded-xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] px-3 py-2.5"
                  >
                    <p className="text-[11px] text-[var(--text-muted)]">{spec.label}</p>
                    <p className="mt-0.5 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                      {spec.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Changelog / Arreglos */}
              <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Registro de arreglos y mejoras
                </h3>
                <div className="mt-3 grid gap-3">
                  {CHANGELOG.map((entry) => (
                    <div
                      key={entry.version}
                      className="rounded-xl border border-[var(--glass-hairline)] bg-white/5 p-3.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-display text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                          {entry.version} · {entry.tag}
                        </p>
                        <span className="text-[11px] text-[var(--text-muted)]">{entry.date}</span>
                      </div>
                      <ul className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {entry.items.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
