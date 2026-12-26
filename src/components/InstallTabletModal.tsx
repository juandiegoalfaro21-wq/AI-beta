import React, {useRef, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Package,
  Smartphone,
  Tablet,
  UploadCloud,
  X,
} from 'lucide-react';
import {apiUrl, loadStoredApiBase, saveStoredApiBase} from '../lib/apiClient';
import {NexusLogo} from './NexusLogo';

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

export const InstallTabletModal: React.FC<InstallTabletModalProps> = ({
  isOpen,
  isInstallable,
  isInstalled,
  hasServerGitHubToken,
  onClose,
  onNativeInstall,
  onOpenApkTab,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installMsg, setInstallMsg] = useState<string | null>(null);

  // Direct APK -> GitHub Releases uploader state (token kept strictly in memory)
  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedApk, setSelectedApk] = useState<File | null>(null);
  const [repoName, setRepoName] = useState('auramind-nexus');
  const [versionTag, setVersionTag] = useState('v1.0.0');
  const [ghToken, setGhToken] = useState('');
  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<{releaseUrl: string; downloadUrl: string; fileName: string} | null>(
    null
  );
  const [apiBaseInput, setApiBaseInput] = useState(() => loadStoredApiBase());
  const [apiSaved, setApiSaved] = useState(false);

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
        version: versionTag.trim() || 'v1.0.0',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar AuraMind Nexus en tablet Lenovo"
    >
      <div className="liquid-glass-elevated flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] animate-nexus-fade-up">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--glass-hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <NexusLogo size={28} />
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                APK e Instalación en Tablet Lenovo
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Instala como App ahora mismo, genera el .APK gratis o súbelo directo a GitHub Releases.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-white/10"
            aria-label="Cerrar ventana de instalación"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 overflow-y-auto p-5 nexus-scroll">
          {/* Server URL setting for the standalone bundled Android APK */}
          <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Servidor de IA para el APK (opcional)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              El APK ahora abre <strong>integrado localmente</strong> (sin “Página no disponible”). Para usar la IA y la voz neuronal dentro del APK, pega aquí tu enlace publicado de <strong>Publicar</strong> y guarda.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                type="url"
                value={apiBaseInput}
                onChange={(e) => {
                  setApiBaseInput(e.target.value);
                  setApiSaved(false);
                }}
                placeholder="https://tu-app-publicada.run.app"
                className="h-10 min-w-[200px] flex-1 rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3 text-xs text-[var(--text-primary)] outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => {
                  saveStoredApiBase(apiBaseInput);
                  setApiSaved(true);
                  setTimeout(() => setApiSaved(false), 2500);
                }}
                className="h-10 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
              >
                {apiSaved ? 'Guardado' : 'Guardar URL'}
              </button>
            </div>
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
                  Se instala con su ícono propio, pantalla completa, voz neuronal, chat y caché offline sin esperar compilaciones.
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
                  Copia el enlace, pégalo en <strong>pwabuilder.com</strong>, entra a <strong>Android → Package for stores</strong> y descarga tu <strong>.apk</strong> firmado listo para instalar en tu Lenovo o subir abajo a Lanzamientos.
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

          {/* Option 3: Upload ANY .APK directly to GitHub Releases (Lanzamientos) */}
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
                  Una vez descargado el <strong>.apk</strong> (desde PWABuilder o tu compu), súbelo aquí directamente para crear el <strong>Lanzamiento (Release)</strong> con enlace de descarga público en tu GitHub.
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
                    placeholder="Versión (ej. v1.0.0)"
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
                  4. Compilar .APK automático en GitHub Actions
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  En tu repo de GitHub activa <strong>Settings → Actions → General → Read and write permissions</strong> y ejecuta <strong>Actions → Compilar APK Android y Publicar en Releases</strong>.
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
        </div>
      </div>
    </div>
  );
};
