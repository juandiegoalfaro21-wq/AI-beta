import React, {useEffect, useState} from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderKanban,
  GitBranch,
  History,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Package,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Tablet,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {buildApkProjectFiles, downloadApkReadyZip, downloadStandaloneHtml} from '../lib/apkBuilder';
import {apiUrl} from '../lib/apiClient';
import {slugifyProjectName} from '../lib/appParser';
import type {BuildStatus, GitHubPublishInfo, PreviewDevice, RightPanelTab, StudioProject} from '../types';

interface StudioPanelProps {
  projects: StudioProject[];
  activeProject: StudioProject | null;
  activeTab: RightPanelTab;
  buildStatus: BuildStatus;
  streamingHtmlPreview: string;
  hasServerGitHubToken: boolean;
  isFullscreen: boolean;
  onTabChange: (tab: RightPanelTab) => void;
  onSelectProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onUpdateProjectHtml: (projectId: string, html: string, summary: string) => void;
  onRestoreVersion: (projectId: string, version: string) => void;
  onGitHubPublished: (projectId: string, info: GitHubPublishInfo) => void;
  onToggleFullscreen: () => void;
  onClosePanel: () => void;
}

export const StudioPanel: React.FC<StudioPanelProps> = ({
  projects,
  activeProject,
  activeTab,
  buildStatus,
  streamingHtmlPreview,
  hasServerGitHubToken,
  isFullscreen,
  onTabChange,
  onSelectProject,
  onDeleteProject,
  onUpdateProjectHtml,
  onRestoreVersion,
  onGitHubPublished,
  onToggleFullscreen,
  onClosePanel,
}) => {
  const [device, setDevice] = useState<PreviewDevice>('tablet-landscape');
  const [iframeKey, setIframeKey] = useState(0);
  const [editableCode, setEditableCode] = useState(activeProject?.html || '');
  const [zipFeedback, setZipFeedback] = useState<string | null>(null);

  // GitHub Sync / Publish form (token strictly kept in component memory, never saved to localStorage)
  const [repoName, setRepoName] = useState(activeProject ? slugifyProjectName(activeProject.title) : 'auramind-app');
  const [isPrivate, setIsPrivate] = useState(false);
  const [githubToken, setGithubToken] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);

  useEffect(() => {
    setEditableCode(activeProject?.html || '');
    if (activeProject) {
      setRepoName(activeProject.github?.repoName || slugifyProjectName(activeProject.title));
    }
    setPublishError(null);
    setPublishSuccess(null);
  }, [activeProject?.id, activeProject?.currentVersion]);

  const handleSaveCode = () => {
    if (!activeProject || !editableCode.trim()) return;
    onUpdateProjectHtml(activeProject.id, editableCode, 'Edición manual desde el editor de código');
    setIframeKey((k) => k + 1);
    onTabChange('preview');
  };

  const handleDownloadZip = async () => {
    if (!activeProject) return;
    setZipFeedback('Preparando paquete ZIP con Capacitor y GitHub Actions…');
    try {
      const fileName = await downloadApkReadyZip(activeProject);
      setZipFeedback(`Descargado: ${fileName}`);
    } catch {
      setZipFeedback('No se pudo generar el ZIP en este momento.');
    }
  };

  const handleDownloadHtml = () => {
    if (!activeProject) return;
    const fileName = downloadStandaloneHtml(activeProject);
    setZipFeedback(`HTML descargado: ${fileName}`);
  };

  const handlePublishToGitHub = async () => {
    if (!activeProject) return;
    setPublishing(true);
    setPublishError(null);
    setPublishSuccess(null);
    try {
      const bundle = buildApkProjectFiles(activeProject);
      const resp = await fetch(apiUrl('/api/github/publish'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          repoName: repoName.trim() || bundle.repoName,
          description: activeProject.description,
          version: activeProject.currentVersion,
          isPrivate,
          token: githubToken.trim() || undefined,
          files: bundle.files,
        }),
      });
      const data = (await resp.json()) as GitHubPublishInfo & {error?: string};
      if (!resp.ok || !data.repoUrl) {
        setPublishError(data.error || 'No se pudo publicar en GitHub.');
        return;
      }
      onGitHubPublished(activeProject.id, data);
      setPublishSuccess(`Publicado ${data.publishedVersion} en ${data.owner}/${data.repoName}. GitHub Actions compilará el APK.`);
      setGithubToken('');
    } catch {
      setPublishError('Error de conexión al publicar en GitHub.');
    } finally {
      setPublishing(false);
    }
  };

  const previewHtml =
    (buildStatus === 'creating' || buildStatus === 'improving') && streamingHtmlPreview.length > 100
      ? streamingHtmlPreview
      : activeProject?.html || '';

  const deviceWidthClass =
    device === 'mobile'
      ? 'max-w-[390px] mx-auto rounded-[28px] border border-white/20 shadow-2xl'
      : device === 'tablet-portrait'
      ? 'max-w-[680px] mx-auto rounded-[22px] border border-white/20 shadow-2xl'
      : 'w-full h-full rounded-2xl border border-white/10';

  const tabs: Array<{id: RightPanelTab; label: string; icon: React.ReactNode}> = [
    {id: 'preview', label: 'Vista previa', icon: <MonitorPlay className="h-4 w-4" />},
    {id: 'code', label: 'Código', icon: <Code2 className="h-4 w-4" />},
    {id: 'projects', label: 'Proyectos', icon: <FolderKanban className="h-4 w-4" />},
    {id: 'versions', label: 'Versiones', icon: <History className="h-4 w-4" />},
    {id: 'apk', label: 'APK / GitHub', icon: <Package className="h-4 w-4" />},
  ];

  return (
    <section className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-[26px]">
      {/* Header row with active project title, version, and window actions */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--glass-hairline)] px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <h2 className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
              {activeProject ? activeProject.title : 'Proyectos, HTML y Aplicaciones'}
            </h2>
            {activeProject && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
                  {activeProject.currentVersion}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-white/10"
            title={isFullscreen ? 'Volver a pantalla dividida' : 'Ampliar panel'}
            aria-label={isFullscreen ? 'Volver a pantalla dividida' : 'Ampliar panel'}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClosePanel}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-white/10"
            title="Cerrar panel derecho"
            aria-label="Cerrar panel derecho"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Prominent live build status banner */}
      {(buildStatus === 'creating' || buildStatus === 'improving') && (
        <div className="relative shrink-0 overflow-hidden border-b border-blue-400/25 bg-blue-600/18 px-4 py-2.5">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-sky-300/20 to-transparent animate-nexus-shimmer" />
          <div className="relative flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold text-blue-100">
              {buildStatus === 'creating' ? 'Creando HTML / Aplicación…' : 'Mejorando HTML / Aplicación…'}
            </span>
            <span className="text-xs text-blue-200/85">El chat sigue abierto</span>
          </div>
        </div>
      )}

      {/* Segmented panel tabs */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--glass-hairline)] px-3 py-2 nexus-scroll">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab contents */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {activeTab === 'preview' && (
          <div className="flex h-full flex-col">
            {/* Preview device toolbar */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--glass-hairline)] px-3 py-2">
              <div className="flex items-center gap-1 rounded-xl bg-black/15 p-1">
                <button
                  type="button"
                  onClick={() => setDevice('tablet-landscape')}
                  className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${
                    device === 'tablet-landscape' ? 'bg-white/18 text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                  title="Tablet horizontal"
                >
                  <Tablet className="h-3.5 w-3.5 rotate-90" />
                  <span className="hidden sm:inline">Horizontal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDevice('tablet-portrait')}
                  className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${
                    device === 'tablet-portrait' ? 'bg-white/18 text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                  title="Tablet vertical"
                >
                  <Tablet className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Vertical</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDevice('mobile')}
                  className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${
                    device === 'mobile' ? 'bg-white/18 text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                  title="Móvil"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Móvil</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIframeKey((k) => k + 1)}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-white/15"
                  title="Recargar vista previa interna"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Recargar
                </button>
                <button
                  type="button"
                  onClick={() => onTabChange('apk')}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-blue-600/20 px-3 text-xs font-semibold text-[var(--accent-text)] hover:bg-blue-600/30 whitespace-nowrap"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Sync GitHub / APK
                </button>
              </div>
            </div>

            {/* Internal Sandboxed HTML Runner (never leaves AuraMind Nexus) */}
            <div className="min-h-0 flex-1 overflow-auto bg-slate-950/35 p-2.5">
              {previewHtml ? (
                <div className={`h-full w-full overflow-hidden bg-slate-950 transition-all duration-200 ${deviceWidthClass}`}>
                  <iframe
                    key={`${activeProject?.id || 'live'}-${iframeKey}`}
                    title={activeProject?.title || 'Vista previa interna'}
                    srcDoc={previewHtml}
                    sandbox="allow-scripts allow-forms allow-modals allow-downloads"
                    className="h-full w-full border-0 bg-slate-950"
                  />
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-[var(--text-muted)]">
                  Pide en el chat crear una aplicación HTML y la probaremos aquí mismo sin salir de AuraMind Nexus.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'code' && (
          <div className="flex h-full flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--glass-hairline)] px-4 py-2">
              <span className="text-xs text-[var(--text-muted)]">
                Edita el HTML y pulsa ejecutar para probar tus cambios al instante
              </span>
              <button
                type="button"
                onClick={handleSaveCode}
                disabled={!activeProject}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap"
              >
                <MonitorPlay className="h-3.5 w-3.5" />
                Ejecutar cambios
              </button>
            </div>
            <textarea
              value={editableCode}
              onChange={(e) => setEditableCode(e.target.value)}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-slate-950/80 p-4 font-mono text-xs leading-relaxed text-slate-200 outline-none nexus-scroll"
              aria-label="Código HTML del proyecto"
            />
          </div>
        )}

        {activeTab === 'projects' && (
          <div className="h-full overflow-y-auto p-4 nexus-scroll">
            <div className="grid gap-3">
              {projects.map((p) => {
                const isActive = activeProject?.id === p.id;
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-4 transition ${
                      isActive
                        ? 'border-blue-500/50 bg-blue-600/12'
                        : 'border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(p.id);
                          onTabChange('preview');
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <h3 className="truncate font-display text-base font-semibold text-[var(--text-primary)]">
                            {p.title}
                          </h3>
                          <span className="font-mono text-xs text-[var(--accent-text)] tabular-nums">
                            {p.currentVersion}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{p.description}</p>
                        <p className="mt-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                          {p.versions.length} {p.versions.length === 1 ? 'versión' : 'versiones'} · Actualizado{' '}
                          {new Date(p.updatedAt).toLocaleString('es-ES', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {p.github ? ` · GitHub ${p.github.publishedVersion}` : ''}
                        </p>
                      </button>

                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(p.id)}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-rose-500/20 hover:text-rose-400"
                          aria-label={`Eliminar ${p.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'versions' && (
          <div className="h-full overflow-y-auto p-4 nexus-scroll">
            {activeProject ? (
              <div className="grid gap-3">
                <p className="text-xs text-[var(--text-muted)]">
                  Registro automático de cambios y versiones de <strong className="text-[var(--text-primary)]">{activeProject.title}</strong>
                </p>
                {[...activeProject.versions].reverse().map((v, idx) => (
                  <div
                    key={`${v.version}-${v.createdAt}`}
                    className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[var(--accent-text)] tabular-nums">
                          {v.version}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {new Date(v.createdAt).toLocaleString('es-ES', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreVersion(activeProject.id, v.version);
                            onTabChange('preview');
                          }}
                          className="flex h-9 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-white/15"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restaurar
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{v.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">Selecciona un proyecto para ver su historial.</p>
            )}
          </div>
        )}

        {activeTab === 'apk' && (
          <div className="h-full overflow-y-auto p-4 nexus-scroll">
            {activeProject ? (
              <div className="grid gap-4">
                <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                        Preparación de APK para tablet Lenovo
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        Este navegador no ejecuta Android Gradle localmente, así que AuraMind Nexus prepara la alternativa real completa: proyecto <strong>Capacitor + PWA</strong> en ZIP con flujo automático de <strong>GitHub Actions</strong> que compila y publica tu <code>.apk</code> en Releases.
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-[var(--accent-text)] tabular-nums">
                      {activeProject.currentVersion}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadZip}
                      className="flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 active:scale-[0.98]"
                    >
                      <Download className="h-4 w-4" />
                      Descargar ZIP para APK
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadHtml}
                      className="flex h-11 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-medium text-[var(--text-primary)] transition hover:bg-white/15"
                    >
                      <Code2 className="h-4 w-4" />
                      Descargar HTML
                    </button>
                  </div>
                  {zipFeedback && <p className="mt-2.5 text-xs text-sky-300">{zipFeedback}</p>}
                </div>

                {/* GitHub Sync / Publish real form */}
                <div className="rounded-2xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-4">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-blue-400" />
                    <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      Sync to GitHub / Publicar APK
                    </h3>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Crea o actualiza tu repositorio en GitHub, sube el flujo <code>.github/workflows/build-apk.yml</code> y genera la etiqueta <strong>{activeProject.currentVersion}</strong> para compilar tu APK automáticamente.
                  </p>

                  <div className="mt-4 grid gap-3">
                    <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
                      Nombre del repositorio en GitHub
                      <input
                        type="text"
                        value={repoName}
                        onChange={(e) => setRepoName(e.target.value)}
                        placeholder="mi-app-lenovo"
                        className="h-11 rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3.5 text-sm text-[var(--text-primary)] outline-none focus:border-blue-500"
                      />
                    </label>

                    {!hasServerGitHubToken && (
                      <label className="grid gap-1 text-xs font-medium text-[var(--text-secondary)]">
                        Token personal de GitHub (permisos: repo y workflow)
                        <input
                          type="password"
                          value={githubToken}
                          onChange={(e) => setGithubToken(e.target.value)}
                          placeholder="ghp_... (se usa solo en memoria y no se guarda)"
                          className="h-11 rounded-xl border border-[var(--glass-hairline)] bg-slate-950/50 px-3.5 text-sm text-[var(--text-primary)] outline-none focus:border-blue-500"
                        />
                      </label>
                    )}

                    {hasServerGitHubToken && (
                      <p className="text-xs text-emerald-300">
                        Token de GitHub configurado automáticamente en el servidor.
                      </p>
                    )}

                    <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={isPrivate}
                        onChange={(e) => setIsPrivate(e.target.checked)}
                        className="h-4 w-4 rounded accent-blue-600"
                      />
                      Crear repositorio privado en GitHub
                    </label>

                    <button
                      type="button"
                      onClick={handlePublishToGitHub}
                      disabled={publishing || (!hasServerGitHubToken && !githubToken.trim())}
                      className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--text-primary)] px-5 text-sm font-semibold text-[var(--canvas-bg)] transition hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <UploadCloud className="h-4 w-4" />
                      {publishing ? 'Publicando y configurando Actions…' : `Sync to GitHub / Publicar ${activeProject.currentVersion}`}
                    </button>

                    {publishError && <p className="text-xs text-rose-400">{publishError}</p>}
                    {publishSuccess && (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 p-3 text-xs text-emerald-200">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{publishSuccess}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Published GitHub / APK links when synced */}
                {activeProject.github && (
                  <div className="rounded-2xl border border-blue-500/30 bg-blue-600/10 p-4">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      Última publicación · {activeProject.github.publishedVersion}
                    </p>
                    <p className="mt-1 font-display text-sm font-semibold text-[var(--text-primary)]">
                      {activeProject.github.owner}/{activeProject.github.repoName}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={activeProject.github.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-white/12 px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-white/20"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Repositorio
                      </a>
                      <a
                        href={activeProject.github.actionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-white/12 px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-white/20"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Ver compilación APK
                      </a>
                      <a
                        href={activeProject.github.releasesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar APK / Release
                      </a>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">Crea o selecciona una aplicación para exportar su APK o publicarla en GitHub.</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
