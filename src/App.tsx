import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AudioLines,
  Columns2,
  Download,
  MessageSquare,
  MonitorPlay,
  Moon,
  Sun,
  WifiOff,
} from 'lucide-react';
import {ChatPanel} from './components/ChatPanel';
import {InstallTabletModal} from './components/InstallTabletModal';
import {NexusLogo} from './components/NexusLogo';
import {StudioPanel} from './components/StudioPanel';
import {StylusSketchModal} from './components/StylusSketchModal';
import {VoiceOrbOverlay} from './components/VoiceOrbOverlay';
import {useOnlineStatus, usePWAInstall} from './hooks/usePWAInstall';
import {useVoiceEngine} from './hooks/useVoiceEngine';
import {
  bumpMinorVersion,
  detectAppIntent,
  parseAssistantHtmlArtifact,
  STARTER_PROJECT,
} from './lib/appParser';
import {apiUrl, isApiBaseConfigured, isRunningInNativeApk} from './lib/apiClient';
import {ASSETS} from './lib/assets';
import {
  loadActiveIds,
  loadStoredAutoSpeak,
  loadStoredAvatarMode,
  loadStoredProjects,
  loadStoredTheme,
  loadStoredThreads,
  loadStoredVoiceId,
  saveActiveIds,
  saveStoredAutoSpeak,
  saveStoredAvatarMode,
  saveStoredProjects,
  saveStoredTheme,
  saveStoredThreads,
  saveStoredVoiceId,
} from './lib/storage';
import type {
  AttachmentItem,
  AvatarMode,
  BuildStatus,
  ChatMessage,
  ConversationThread,
  GitHubPublishInfo,
  LayoutMode,
  RightPanelTab,
  StudioProject,
  ThemeMode,
  VoiceOptionId,
} from './types';

function createInitialThread(): ConversationThread {
  return {
    id: `thread-${Date.now()}`,
    title: 'Nueva conversación',
    messages: [],
    updatedAt: Date.now(),
  };
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadStoredTheme());
  const [avatarMode, setAvatarMode] = useState<AvatarMode>(() => loadStoredAvatarMode());
  const [voiceId, setVoiceId] = useState<VoiceOptionId>(() => loadStoredVoiceId());
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => loadStoredAutoSpeak());

  const [threads, setThreads] = useState<ConversationThread[]>(() => {
    const stored = loadStoredThreads();
    return stored.length > 0 ? stored : [createInitialThread()];
  });
  const [projects, setProjects] = useState<StudioProject[]>(() => loadStoredProjects());

  const initialIds = useMemo(() => loadActiveIds(), []);
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const stored = loadStoredThreads();
    if (initialIds.threadId && stored.some((t) => t.id === initialIds.threadId)) {
      return initialIds.threadId;
    }
    return stored[0]?.id || threads[0].id;
  });
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const stored = loadStoredProjects();
    if (initialIds.projectId && stored.some((p) => p.id === initialIds.projectId)) {
      return initialIds.projectId;
    }
    return stored[0]?.id || STARTER_PROJECT.id;
  });

  // Layout & panel states (auto-adapts cleanly to Lenovo tablet landscape vs portrait)
  const [isLandscape, setIsLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [splitRatio, setSplitRatio] = useState(46); // percentage for left panel
  const [rightTab, setRightTab] = useState<RightPanelTab>('preview');
  const [buildStatus, setBuildStatus] = useState<BuildStatus>('idle');
  const [streamingHtmlPreview, setStreamingHtmlPreview] = useState('');

  // Floating voice orb & stylus modal
  const [voiceOrbOpen, setVoiceOrbOpen] = useState(false);
  const [voiceOrbMinimized, setVoiceOrbMinimized] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [spokenPreview, setSpokenPreview] = useState('');

  // Streaming chat state
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const chatAbortRef = useRef<AbortController | null>(null);

  // Server capability flags (no secrets exposed)
  const [hasServerGitHubToken, setHasServerGitHubToken] = useState(false);

  // Drag resizer ref
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const resizingRef = useRef(false);

  const {isInstallable, isInstalled, install} = usePWAInstall();
  const isOnline = useOnlineStatus();

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveStoredTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveStoredAvatarMode(avatarMode);
  }, [avatarMode]);
  useEffect(() => {
    saveStoredVoiceId(voiceId);
  }, [voiceId]);
  useEffect(() => {
    saveStoredAutoSpeak(autoSpeak);
  }, [autoSpeak]);
  useEffect(() => {
    saveStoredThreads(threads);
  }, [threads]);
  useEffect(() => {
    saveStoredProjects(projects);
  }, [projects]);
  useEffect(() => {
    saveActiveIds(activeThreadId, activeProjectId);
  }, [activeThreadId, activeProjectId]);

  useEffect(() => {
    const onResize = () => setIsLandscape(window.innerWidth >= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    fetch(apiUrl('/api/health'))
      .then((r) => r.json())
      .then((d: {hasServerGitHubToken?: boolean}) => {
        setHasServerGitHubToken(Boolean(d.hasServerGitHubToken));
      })
      .catch(() => {});
  }, []);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  // Stable callback ref for voice transcript -> sends straight into chat & auto-speaks reply
  const sendMessageRef = useRef<(text: string, attachments: AttachmentItem[], fromVoice?: boolean) => void>(
    () => {}
  );

  const voice = useVoiceEngine({
    voiceId,
    onFinalTranscript: (transcript) => {
      sendMessageRef.current(transcript, [], true);
    },
  });

  const handleSpeakText = useCallback(
    (text: string) => {
      const cleaned = text.replace(/```[\s\S]*?```/g, '').trim();
      const snippet = cleaned.slice(0, 160) + (cleaned.length > 160 ? '…' : '');
      setSpokenPreview(snippet);
      if (!voiceOrbOpen) {
        setVoiceOrbOpen(true);
        setVoiceOrbMinimized(true);
      }
      voice.speakText(text);
    },
    [voice, voiceOrbOpen]
  );

  const handleSendMessage = useCallback(
    async (text: string, attachments: AttachmentItem[], fromVoice = false) => {
      const trimmed = text.trim();
      if ((!trimmed && attachments.length === 0) || isStreaming) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmed || 'Analiza los archivos adjuntos.',
        timestamp: Date.now(),
        attachments: attachments.length > 0 ? attachments : undefined,
      };

      const updatedMessages = [...(activeThread?.messages || []), userMsg];
      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== activeThread.id) return t;
          const isFirst = t.messages.length === 0;
          return {
            ...t,
            title: isFirst ? (trimmed || 'Boceto o archivo').slice(0, 38) : t.title,
            messages: updatedMessages,
            updatedAt: Date.now(),
          };
        })
      );

      // Detect whether user is creating or improving an HTML app
      const intent = detectAppIntent(trimmed, Boolean(activeProject));
      if (intent === 'create') {
        setBuildStatus('creating');
        setStreamingHtmlPreview('');
        if (layoutMode === 'chat') setLayoutMode('split');
        setRightTab('preview');
      } else if (intent === 'improve') {
        setBuildStatus('improving');
        setStreamingHtmlPreview('');
        if (layoutMode === 'chat') setLayoutMode('split');
        setRightTab('preview');
      }

      setIsStreaming(true);
      setStreamingText('');
      if (fromVoice) voice.setVoiceState('thinking');

      const controller = new AbortController();
      chatAbortRef.current = controller;

      let fullReply = '';
      const requestPayload = {
        messages: updatedMessages.map((m) => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments?.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            kind: a.kind,
            dataBase64: a.dataBase64,
            textContent: a.textContent,
          })),
        })),
        // Only send the active project's full HTML when the user actually asks to modify/improve it
        activeProject:
          intent === 'improve' && activeProject
            ? {
                title: activeProject.title,
                currentVersion: activeProject.currentVersion,
                html: activeProject.html,
              }
            : null,
        preferCode: Boolean(intent),
      };

      try {
        // Guard inside standalone Android APK: if no published HTTPS backend URL is saved yet, explain clearly instead of hitting https://localhost/api/chat
        if (isRunningInNativeApk() && !isApiBaseConfigured()) {
          throw new Error(
            'El APK todavía no tiene conectada la URL del servidor de IA. Toca "Configurar servidor IA", pega el enlace activo que obtienes al pulsar Publicar y guarda para activar el chat y la voz.'
          );
        }

        const resp = await fetch(apiUrl('/api/chat'), {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: controller.signal,
          body: JSON.stringify(requestPayload),
        });

        const sseContentType = (resp.headers.get('content-type') || '').toLowerCase();

        if (resp.ok && resp.body && sseContentType.includes('text/event-stream')) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, {stream: true});
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              let parsedEvt: {type?: string; text?: string; message?: string};
              try {
                parsedEvt = JSON.parse(jsonStr) as {type?: string; text?: string; message?: string};
              } catch {
                continue;
              }
              if (parsedEvt.type === 'delta' && parsedEvt.text) {
                fullReply += parsedEvt.text;
                setStreamingText(fullReply);

                // Flip right panel indicator immediately when HTML block starts streaming
                const liveParsed = parseAssistantHtmlArtifact(fullReply, Boolean(activeProject));
                if (liveParsed.hasHtmlBlock) {
                  setBuildStatus(liveParsed.mode === 'improve' && activeProject ? 'improving' : 'creating');
                  if (liveParsed.html.length > 120) {
                    setStreamingHtmlPreview(liveParsed.html);
                  }
                  if (layoutMode === 'chat') setLayoutMode('split');
                }
              } else if (parsedEvt.type === 'error') {
                throw new Error(parsedEvt.message || 'Error en la respuesta de IA.');
              }
            }
          }
        } else if (!resp.ok) {
          if (sseContentType.includes('application/json')) {
            const errData = (await resp.json().catch(() => ({}))) as {error?: string};
            if (resp.status >= 400 && resp.status < 500) {
              throw new Error(errData.error || 'No se pudo conectar con el asistente.');
            }
          } else if (resp.status === 404) {
            throw new Error(
              'El servidor de IA respondió HTTP 404. Pulsa "Publicar" en AI Studio y conecta esa URL activa en "Configurar servidor IA".'
            );
          }
        }

        // Automatic fallback to non-streaming JSON for Android WebViews / proxies that buffer SSE
        if (!fullReply.trim() && !controller.signal.aborted) {
          const fbResp = await fetch(apiUrl('/api/chat-json'), {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            signal: controller.signal,
            body: JSON.stringify(requestPayload),
          });
          const fbType = (fbResp.headers.get('content-type') || '').toLowerCase();
          if (!fbType.includes('application/json')) {
            throw new Error(
              isRunningInNativeApk()
                ? 'La URL configurada devolvió una página web en vez del servidor de IA. Abre "Configurar servidor IA", pega tu URL publicada activa y pulsa Probar conexión.'
                : 'El servidor no respondió en formato JSON válido. Verifica que la app esté publicada y recarga la página.'
            );
          }
          const fbData = (await fbResp.json().catch(() => ({}))) as {text?: string; error?: string};
          if (!fbResp.ok || !fbData.text?.trim()) {
            throw new Error(fbData.error || 'El motor de IA devolvió una respuesta vacía. Inténtalo de nuevo.');
          }
          fullReply = fbData.text;
          setStreamingText(fullReply);
        }

        // Persist finished assistant response + any generated/improved app version
        const finalArtifact = parseAssistantHtmlArtifact(fullReply, Boolean(activeProject));
        let linkedProjectId: string | undefined;
        let linkedVersion: string | undefined;

        if (finalArtifact.hasHtmlBlock && finalArtifact.html.length > 60) {
          if (finalArtifact.mode === 'improve' && activeProject) {
            const nextVer = bumpMinorVersion(activeProject.currentVersion);
            const updatedProj: StudioProject = {
              ...activeProject,
              title: finalArtifact.title || activeProject.title,
              description: finalArtifact.description || activeProject.description,
              html: finalArtifact.html,
              currentVersion: nextVer,
              updatedAt: Date.now(),
              versions: [
                ...activeProject.versions,
                {
                  version: nextVer,
                  html: finalArtifact.html,
                  summary: finalArtifact.summary,
                  createdAt: Date.now(),
                },
              ],
            };
            setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? updatedProj : p)));
            setActiveProjectId(activeProject.id);
            linkedProjectId = activeProject.id;
            linkedVersion = nextVer;
          } else {
            const newId = `proj-${Date.now()}`;
            const newProj: StudioProject = {
              id: newId,
              title: finalArtifact.title,
              description: finalArtifact.description,
              html: finalArtifact.html,
              currentVersion: 'v1.0.0',
              createdAt: Date.now(),
              updatedAt: Date.now(),
              versions: [
                {
                  version: 'v1.0.0',
                  html: finalArtifact.html,
                  summary: finalArtifact.summary,
                  createdAt: Date.now(),
                },
              ],
            };
            setProjects((prev) => [newProj, ...prev]);
            setActiveProjectId(newId);
            linkedProjectId = newId;
            linkedVersion = 'v1.0.0';
          }
          setRightTab('preview');
          setBuildStatus('ready');
          setStreamingHtmlPreview('');
        } else {
          setBuildStatus('idle');
          setStreamingHtmlPreview('');
        }

        const spokenSummary =
          finalArtifact.hasHtmlBlock
            ? finalArtifact.displayProse ||
              (finalArtifact.mode === 'improve'
                ? `Ya mejoré ${finalArtifact.title} a la versión ${linkedVersion} y la dejé abierta en el panel derecho para que la pruebes.`
                : `Ya creé ${finalArtifact.title} y la abrí en el panel derecho para que la pruebes directamente aquí.`)
            : fullReply;

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: fullReply || 'Listo.',
          timestamp: Date.now(),
          linkedProjectId,
          linkedVersion,
          spokenSummary,
        };

        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? {...t, messages: [...t.messages, assistantMsg], updatedAt: Date.now()}
              : t
          )
        );

        // Speak aloud when requested via voice OR autoSpeak toggle
        if (fromVoice || autoSpeak) {
          const snippet = spokenSummary.replace(/```[\s\S]*?```/g, '').trim();
          setSpokenPreview(snippet.slice(0, 160) + (snippet.length > 160 ? '…' : ''));
          voice.speakText(spokenSummary);
        } else if (fromVoice) {
          voice.setVoiceState('idle');
        }
      } catch (err) {
        setBuildStatus('idle');
        setStreamingHtmlPreview('');
        if ((err as Error)?.name !== 'AbortError') {
          const rawErr = (err as Error)?.message || '';
          const errMsg =
            rawErr === 'Failed to fetch' || rawErr.includes('NetworkError') || rawErr.includes('Load failed')
              ? 'No se pudo conectar con el servidor de IA. Revisa tu conexión o toca "Configurar servidor IA" para verificar la URL publicada.'
              : rawErr || 'No se pudo completar la respuesta.';
          setThreads((prev) =>
            prev.map((t) =>
              t.id === activeThread.id
                ? {
                    ...t,
                    messages: [
                      ...t.messages,
                      {
                        id: `e-${Date.now()}`,
                        role: 'assistant',
                        content: errMsg,
                        timestamp: Date.now(),
                        isError: true,
                      },
                    ],
                    updatedAt: Date.now(),
                  }
                : t
            )
          );
          if (fromVoice) voice.setVoiceState('idle');
        }
      } finally {
        setIsStreaming(false);
        setStreamingText('');
        chatAbortRef.current = null;
      }
    },
    [activeProject, activeThread, autoSpeak, isStreaming, layoutMode, voice]
  );

  sendMessageRef.current = handleSendMessage;

  // Touch & stylus drag resizer between Left & Right panels
  const startSplitResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    resizingRef.current = true;
  };
  const onSplitResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingRef.current || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitRatio(Math.min(68, Math.max(28, pct)));
  };
  const endSplitResize = () => {
    resizingRef.current = false;
  };

  const handleNewThread = () => {
    const next = createInitialThread();
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    if (layoutMode === 'preview') setLayoutMode('split');
  };

  const handleDeleteThread = (id: string) => {
    setThreads((prev) => {
      const filtered = prev.filter((t) => t.id !== id);
      if (filtered.length === 0) {
        const fresh = createInitialThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === id) setActiveThreadId(filtered[0].id);
      return filtered;
    });
  };

  const handleUpdateProjectHtml = (projectId: string, html: string, summary: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const nextVer = bumpMinorVersion(p.currentVersion);
        return {
          ...p,
          html,
          currentVersion: nextVer,
          updatedAt: Date.now(),
          versions: [...p.versions, {version: nextVer, html, summary, createdAt: Date.now()}],
        };
      })
    );
  };

  const handleRestoreVersion = (projectId: string, version: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const found = p.versions.find((v) => v.version === version);
        if (!found) return p;
        return {...p, html: found.html, currentVersion: found.version, updatedAt: Date.now()};
      })
    );
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const filtered = prev.filter((p) => p.id !== id);
      if (activeProjectId === id) setActiveProjectId(filtered[0]?.id || null);
      return filtered;
    });
  };

  const handleGitHubPublished = (projectId: string, info: GitHubPublishInfo) => {
    setProjects((prev) => prev.map((p) => (p.id === projectId ? {...p, github: info} : p)));
  };

  const handleOpenVoiceOrb = () => {
    setVoiceOrbOpen(true);
    setVoiceOrbMinimized(false);
    if (voice.voiceState === 'idle') {
      voice.startListening();
    }
  };

  const handleAttachSketch = (attachment: AttachmentItem) => {
    window.dispatchEvent(new CustomEvent('auramind:attach', {detail: attachment}));
  };

  const showLeft = layoutMode === 'split' || layoutMode === 'chat';
  const showRight = layoutMode === 'split' || layoutMode === 'preview';

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--canvas-bg)] text-[var(--text-primary)]">
      {/* 4K Realistic Liquid Glass ambient backdrop */}
      <img
        src={theme === 'dark' ? ASSETS.backdropDark : ASSETS.backdropLight}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover opacity-90 transition-opacity duration-500"
      />
      <div
        className="pointer-events-none absolute inset-0 transition-colors duration-300"
        style={{backgroundColor: 'var(--canvas-overlay)'}}
      />

      {/* Top Bar Contract: clean single-row, 3 ergonomic zones */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--glass-hairline)] bg-[var(--glass-bg)] px-4 backdrop-blur-2xl pt-safe sm:px-5">
        {/* Zone 1: Brand mark & single-line wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <NexusLogo size={26} state={voice.voiceState} energy={voice.audioEnergy} />
          <span className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 sm:text-lg">
            AuraMind Nexus
          </span>
        </div>

        {/* Zone 2: Clean layout mode switcher (single-line controls) */}
        <nav
          aria-label="Distribución de paneles"
          className="flex items-center gap-1 rounded-xl bg-black/15 p-1 dark:bg-black/30"
        >
          <button
            type="button"
            onClick={() => setLayoutMode('chat')}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap shrink-0 sm:px-3 ${
              layoutMode === 'chat'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('split')}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap shrink-0 sm:px-3 ${
              layoutMode === 'split'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dividida</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('preview')}
            className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap shrink-0 sm:px-3 ${
              layoutMode === 'preview'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MonitorPlay className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Estudio</span>
          </button>
        </nav>

        {/* Zone 3: Theme, Install App / APK guide, and primary Hablar trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setInstallModalOpen(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-white/25 whitespace-nowrap shrink-0"
            title="APK, instalación, detalles y registro de arreglos"
          >
            <Download className="h-3.5 w-3.5" />
            <span>APK · Info</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-white/12 hover:text-[var(--text-primary)]"
            title={theme === 'dark' ? 'Cambiar a modo claro cristal' : 'Cambiar a modo oscuro cristal'}
            aria-label="Cambiar tema claro u oscuro"
          >
            {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
          </button>
          <button
            type="button"
            onClick={handleOpenVoiceOrb}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-500 active:scale-95 whitespace-nowrap shrink-0 sm:px-4"
          >
            <AudioLines className="h-4 w-4" />
            <span>Hablar</span>
          </button>
        </div>
      </header>

      {/* Main Split-Panel Workspace (landscape horizontal / portrait vertical) */}
      <main
        ref={splitContainerRef}
        className={`relative z-10 flex min-h-0 flex-1 gap-3 p-3 pb-safe sm:p-4 ${
          isLandscape ? 'flex-row' : 'flex-col'
        }`}
      >
        {/* Left Panel: Chat & Context */}
        {showLeft && (
          <div
            className="min-h-0 min-w-0 flex-1"
            style={
              isLandscape && layoutMode === 'split'
                ? {flex: `0 0 ${splitRatio}%`}
                : !isLandscape && layoutMode === 'split'
                ? {flex: '1 1 52%'}
                : {flex: '1 1 100%'}
            }
          >
            <ChatPanel
              threads={threads}
              activeThreadId={activeThread.id}
              messages={activeThread.messages}
              isStreaming={isStreaming}
              streamingText={streamingText}
              autoSpeak={autoSpeak}
              voiceState={voice.voiceState}
              hasActiveProject={Boolean(activeProject)}
              onSelectThread={setActiveThreadId}
              onNewThread={handleNewThread}
              onDeleteThread={handleDeleteThread}
              onSendMessage={(txt, atts) => handleSendMessage(txt, atts, false)}
              onStopStreaming={() => chatAbortRef.current?.abort()}
              onOpenVoiceOrb={handleOpenVoiceOrb}
              onOpenSketchPad={() => setSketchOpen(true)}
              onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
              onSpeakMessage={handleSpeakText}
              onOpenProjectFromMessage={(pid) => {
                setActiveProjectId(pid);
                setRightTab('preview');
                if (layoutMode === 'chat') setLayoutMode('split');
              }}
              onOpenServerConfig={() => setInstallModalOpen(true)}
            />
          </div>
        )}

        {/* Touch & Stylus Resizable Divider Handle in landscape split mode */}
        {isLandscape && layoutMode === 'split' && (
          <div
            onPointerDown={startSplitResize}
            onPointerMove={onSplitResizeMove}
            onPointerUp={endSplitResize}
            onPointerCancel={endSplitResize}
            role="separator"
            aria-orientation="vertical"
            aria-label="Redimensionar paneles"
            title="Arrastra para ajustar el ancho de los paneles"
            className="group flex w-2.5 shrink-0 cursor-col-resize items-center justify-center touch-none select-none"
          >
            <span className="h-14 w-1 rounded-full bg-white/20 transition group-hover:h-20 group-hover:bg-blue-400" />
          </div>
        )}

        {/* Right Panel: Projects, Live HTML Sandbox, Code, Versions & APK/GitHub */}
        {showRight && (
          <div
            className="min-h-0 min-w-0 flex-1"
            style={!isLandscape && layoutMode === 'split' ? {flex: '1 1 48%'} : {flex: '1 1 0%'}}
          >
            <StudioPanel
              projects={projects}
              activeProject={activeProject}
              activeTab={rightTab}
              buildStatus={buildStatus}
              streamingHtmlPreview={streamingHtmlPreview}
              hasServerGitHubToken={hasServerGitHubToken}
              isFullscreen={layoutMode === 'preview'}
              onTabChange={setRightTab}
              onSelectProject={setActiveProjectId}
              onDeleteProject={handleDeleteProject}
              onUpdateProjectHtml={handleUpdateProjectHtml}
              onRestoreVersion={handleRestoreVersion}
              onGitHubPublished={handleGitHubPublished}
              onToggleFullscreen={() => setLayoutMode((m) => (m === 'preview' ? 'split' : 'preview'))}
              onClosePanel={() => setLayoutMode('chat')}
            />
          </div>
        )}
      </main>

      {/* Central Floating Circular Voice Wheel / Avatar Portal */}
      <VoiceOrbOverlay
        isOpen={voiceOrbOpen}
        isMinimized={voiceOrbMinimized}
        avatarMode={avatarMode}
        voiceState={voice.voiceState}
        voiceId={voiceId}
        audioEnergy={voice.audioEnergy}
        mouthOpen={voice.mouthOpen}
        liveTranscript={voice.liveTranscript}
        spokenPreview={spokenPreview}
        voiceError={voice.voiceError}
        onClose={() => {
          voice.cancelListening();
          voice.stopSpeaking();
          setVoiceOrbOpen(false);
        }}
        onToggleMinimize={() => setVoiceOrbMinimized((v) => !v)}
        onAvatarModeChange={setAvatarMode}
        onVoiceIdChange={setVoiceId}
        onStartListening={voice.startListening}
        onStopListening={voice.stopListening}
        onStopSpeaking={voice.stopSpeaking}
      />

      {/* Stylus & Touch Sketchpad Modal */}
      <StylusSketchModal
        isOpen={sketchOpen}
        onClose={() => setSketchOpen(false)}
        onAttach={handleAttachSketch}
      />

      {/* Lenovo Tablet Install & Real APK Alternatives Modal */}
      <InstallTabletModal
        isOpen={installModalOpen}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        hasServerGitHubToken={hasServerGitHubToken}
        onClose={() => setInstallModalOpen(false)}
        onNativeInstall={install}
        onOpenApkTab={() => {
          setRightTab('apk');
          if (layoutMode === 'chat') setLayoutMode('split');
        }}
      />

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
          <WifiOff className="h-4 w-4" />
          Sin conexión — Usando datos guardados localmente
        </div>
      )}
    </div>
  );
}
