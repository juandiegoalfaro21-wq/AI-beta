import React, {useState} from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Package,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import {NexusLogo} from './NexusLogo';

interface InstallTabletModalProps {
  isOpen: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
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
  onClose,
  onNativeInstall,
  onOpenApkTab,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installMsg, setInstallMsg] = useState<string | null>(null);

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Instalar AuraMind Nexus en tablet Lenovo"
    >
      <div className="liquid-glass-elevated flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] animate-nexus-fade-up">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--glass-hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <NexusLogo size={28} />
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Instalar en tu Tablet Lenovo (Android)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Este entorno no compila binarios Android localmente; aquí tienes las 3 alternativas reales.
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
          {/* Option 1: Instant App / PWA Installation (zero wait) */}
          <div className="rounded-2xl border border-blue-500/35 bg-blue-600/10 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Tablet className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  1. Instalar al instante como App (sin esperar APK)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  AuraMind Nexus ya es una <strong>PWA completa</strong>: se instala en la pantalla de inicio de tu Lenovo con su ícono propio, pantalla completa sin barra del navegador, voz, chat y modo offline.
                </p>

                {isInstalled ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Check className="h-4 w-4" />
                    Ya está instalada en modo aplicación en este dispositivo.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {isInstallable && (
                      <button
                        type="button"
                        onClick={handleDirectInstall}
                        className="flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-500 active:scale-[0.98]"
                      >
                        <Download className="h-4 w-4" />
                        Instalar ahora en mi tablet
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="flex h-11 items-center gap-2 rounded-xl bg-white/12 px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-white/20"
                    >
                      {copiedUrl ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      {copiedUrl ? 'Enlace copiado' : 'Copiar enlace para Chrome'}
                    </button>
                  </div>
                )}

                <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  En tu tablet Lenovo: abre el enlace en <strong>Google Chrome</strong>, toca el menú <strong>⋮</strong> (arriba a la derecha) y pulsa <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Option 2: Real .APK in 2 minutes using PWABuilder (free, zero coding) */}
          <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-300">
                <Smartphone className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  2. Obtener un archivo .APK real gratis en 2 minutos (PWABuilder)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Si necesitas el archivo <strong>.apk</strong> descargable para enviarlo o instalarlo sin usar el menú de Chrome, <strong>PWABuilder</strong> (herramienta gratuita de Microsoft) lo genera en la nube desde la URL de AuraMind Nexus:
                </p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                  <li>Copia la dirección de la app publicada aquí arriba.</li>
                  <li>Abre <strong>pwabuilder.com</strong>, pega la dirección y pulsa <strong>Start</strong>.</li>
                  <li>En <strong>Android</strong>, elige <strong>Package for stores / Generate</strong> y descarga el paquete con tu archivo <strong>.apk</strong> firmado.</li>
                </ol>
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

          {/* Option 3: GitHub Actions Automatic APK Compiler */}
          <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-blue-300">
                <GitBranch className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  3. Descargar .APK desde GitHub Lanzamientos (Releases)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  El flujo <code>.github/workflows/build-android-apk.yml</code> ya está listo para compilar y publicar automáticamente <strong>AuraMind-Nexus-Android.apk</strong> en la sección <strong>Lanzamientos (Releases → Latest)</strong> de tu repositorio. En GitHub verifica <strong>Settings → Actions → General → Read and write permissions</strong>.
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
