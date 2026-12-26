import React, {useEffect, useRef, useState} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUp,
  AudioLines,
  History,
  Image as ImageIcon,
  MessageSquarePlus,
  Paperclip,
  PenTool,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {parseAssistantHtmlArtifact} from '../lib/appParser';
import type {AttachmentItem, ChatMessage, ConversationThread, VoiceState} from '../types';

interface ChatPanelProps {
  threads: ConversationThread[];
  activeThreadId: string;
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingText: string;
  autoSpeak: boolean;
  voiceState: VoiceState;
  hasActiveProject: boolean;
  onSelectThread: (id: string) => void;
  onNewThread: () => void;
  onDeleteThread: (id: string) => void;
  onSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  onStopStreaming: () => void;
  onOpenVoiceOrb: () => void;
  onOpenSketchPad: () => void;
  onToggleAutoSpeak: () => void;
  onSpeakMessage: (text: string) => void;
  onOpenProjectFromMessage: (projectId: string) => void;
  onOpenServerConfig?: () => void;
}

const QUICK_STARTERS = [
  {
    label: 'Crear app de hábitos',
    prompt: 'Crea una aplicación HTML moderna para tablet Lenovo que me permita registrar hábitos diarios con racha, progreso semanal y diseño Liquid Glass.',
  },
  {
    label: 'Calculadora financiera',
    prompt: 'Crea una calculadora HTML interactiva de presupuesto y ahorro mensual con gráficos claros en canvas y botones grandes para uso táctil.',
  },
  {
    label: 'Explicar un tema',
    prompt: 'Explícame de forma clara, humana y con ejemplos prácticos cómo funciona la inteligencia artificial multimodal.',
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      resolve(res.split(',')[1] || '');
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  threads,
  activeThreadId,
  messages,
  isStreaming,
  streamingText,
  autoSpeak,
  voiceState,
  hasActiveProject,
  onSelectThread,
  onNewThread,
  onDeleteThread,
  onSendMessage,
  onStopStreaming,
  onOpenVoiceOrb,
  onOpenSketchPad,
  onToggleAutoSpeak,
  onSpeakMessage,
  onOpenProjectFromMessage,
  onOpenServerConfig,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Exposed via custom event so stylus sketchpad can attach cleanly
  useEffect(() => {
    const onSketchAttach = (ev: Event) => {
      const detail = (ev as CustomEvent<AttachmentItem>).detail;
      if (detail) {
        setAttachments((prev) => [...prev.slice(-4), detail]);
      }
    };
    window.addEventListener('auramind:attach', onSketchAttach);
    return () => window.removeEventListener('auramind:attach', onSketchAttach);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [messages.length, streamingText]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAttachError(null);

    const added: AttachmentItem[] = [];
    for (const file of files.slice(0, 4)) {
      if (file.size > 6 * 1024 * 1024) {
        setAttachError(`"${file.name}" supera el límite de 6 MB.`);
        continue;
      }
      if (file.type.startsWith('image/')) {
        const base64 = await fileToBase64(file);
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type,
          kind: 'image',
          dataBase64: base64,
          previewUrl: `data:${file.type};base64,${base64}`,
          sizeBytes: file.size,
        });
      } else if (file.type === 'application/pdf') {
        const base64 = await fileToBase64(file);
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type,
          kind: 'document',
          dataBase64: base64,
          sizeBytes: file.size,
        });
      } else {
        const text = await file.text();
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          kind: 'text',
          textContent: text,
          sizeBytes: file.size,
        });
      }
    }
    setAttachments((prev) => [...prev, ...added].slice(-5));
    e.target.value = '';
  };

  const submit = () => {
    const trimmed = input.trim();
    if ((!trimmed && attachments.length === 0) || isStreaming) return;
    onSendMessage(trimmed || 'Analiza los archivos adjuntos.', attachments);
    setInput('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const renderMessageText = (msg: ChatMessage) => {
    if (msg.role === 'user') {
      return <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{msg.content}</p>;
    }
    const parsed = parseAssistantHtmlArtifact(msg.content, hasActiveProject);
    const body = parsed.hasHtmlBlock ? parsed.displayProse || `Listo: **${parsed.title}** está abierto en el panel derecho.` : msg.content;

    return (
      <div className="prose prose-sm max-w-none text-[15px] leading-relaxed text-[var(--text-primary)] dark:prose-invert prose-p:my-1.5 prose-pre:rounded-xl prose-pre:bg-slate-950/80 prose-pre:border prose-pre:border-white/10 prose-code:text-blue-400">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{body}</ReactMarkdown>
      </div>
    );
  };

  const streamingArtifact = isStreaming ? parseAssistantHtmlArtifact(streamingText, hasActiveProject) : null;

  return (
    <section className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-[26px]">
      {/* Compact panel header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--glass-hairline)] px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
              showHistory
                ? 'bg-blue-600 text-white'
                : 'bg-white/10 text-[var(--text-secondary)] hover:bg-white/15'
            }`}
            aria-label="Historial de conversaciones"
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Historial</span>
          </button>
          <span className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            Chat y contexto
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleAutoSpeak}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition whitespace-nowrap ${
              autoSpeak
                ? 'bg-blue-600/18 text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:bg-white/10'
            }`}
            title={autoSpeak ? 'Lectura por voz automática activada' : 'Lectura por voz automática desactivada'}
            aria-label="Activar o desactivar respuesta por voz automática"
          >
            {autoSpeak ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden xl:inline">{autoSpeak ? 'Voz activa' : 'Silencio'}</span>
          </button>

          <button
            type="button"
            onClick={onNewThread}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-white/15 whitespace-nowrap"
            aria-label="Nueva conversación"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span className="hidden sm:inline">Nuevo</span>
          </button>
        </div>
      </div>

      {/* Collapsible conversation history drawer */}
      {showHistory && (
        <div className="max-h-56 shrink-0 overflow-y-auto border-b border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] p-2.5 nexus-scroll">
          <p className="mb-2 px-2 text-xs font-medium text-[var(--text-muted)]">
            Conversaciones guardadas ({threads.length})
          </p>
          <div className="grid gap-1">
            {threads.map((t) => (
              <div
                key={t.id}
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                  t.id === activeThreadId ? 'bg-blue-600/20 text-[var(--text-primary)]' : 'hover:bg-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectThread(t.id);
                    setShowHistory(false);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">{t.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {t.messages.length} mensajes · {new Date(t.updatedAt).toLocaleDateString('es-ES')}
                  </p>
                </button>
                {threads.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteThread(t.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/20 hover:text-rose-400"
                    aria-label="Eliminar conversación"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Message stream */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 nexus-scroll">
        {messages.length === 0 && !isStreaming ? (
          <div className="flex h-full flex-col items-center justify-center px-3 py-6 text-center">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-[26px]">
              ¿Qué creamos hoy en tu Lenovo?
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              Pregunta lo que quieras, adjunta archivos o dibuja con tu lápiz óptico. Cuando me pidas una app o HTML, se construirá y abrirá en vivo en el panel derecho.
            </p>
            <div className="mt-6 grid w-full max-w-lg gap-2.5">
              {QUICK_STARTERS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => onSendMessage(s.prompt, [])}
                  className="liquid-glass-subtle flex min-h-[48px] items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition hover:border-blue-400/50 hover:bg-blue-600/10 active:scale-[0.99]"
                >
                  <span className="text-sm font-medium text-[var(--text-primary)]">{s.label}</span>
                  <ArrowUp className="h-4 w-4 shrink-0 rotate-45 text-blue-400" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <article
                  key={msg.id}
                  className={`flex flex-col gap-1.5 animate-nexus-fade-up ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[85%] ${
                      isUser
                        ? 'bg-blue-600 text-white shadow-sm'
                        : msg.isError
                        ? 'border border-rose-500/40 bg-rose-500/12 text-[var(--text-primary)]'
                        : 'liquid-glass-subtle text-[var(--text-primary)]'
                    }`}
                  >
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mb-2.5 flex flex-wrap gap-2">
                        {msg.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center gap-2 overflow-hidden rounded-xl border border-white/20 bg-black/20 px-2 py-1.5 text-xs"
                          >
                            {att.previewUrl ? (
                              <img
                                src={att.previewUrl}
                                alt={att.name}
                                className="h-9 w-9 rounded-lg object-cover"
                              />
                            ) : (
                              <Paperclip className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="max-w-[140px] truncate">{att.name}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {renderMessageText(msg)}

                    {!isUser && msg.linkedProjectId && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-hairline)] pt-2.5">
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          Aplicación lista · {msg.linkedVersion || 'v1.0.0'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenProjectFromMessage(msg.linkedProjectId!)}
                          className="flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white transition hover:bg-blue-500"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Probar en panel derecho
                        </button>
                      </div>
                    )}
                    {!isUser && msg.isError && onOpenServerConfig && /servidor|url|publicar|apk|404|conectar/i.test(msg.content) && (
                      <div className="mt-3 border-t border-rose-500/25 pt-2.5">
                        <button
                          type="button"
                          onClick={onOpenServerConfig}
                          className="flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white transition hover:bg-blue-500"
                        >
                          Configurar servidor IA
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 px-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>
                      {isUser ? 'Tú' : 'AuraMind'} ·{' '}
                      {new Date(msg.timestamp).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})}
                    </span>
                    {!isUser && !msg.isError && (
                      <button
                        type="button"
                        onClick={() => onSpeakMessage(msg.spokenSummary || msg.content)}
                        className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-[var(--text-primary)]"
                        aria-label="Escuchar respuesta en voz"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        Escuchar
                      </button>
                    )}
                  </div>
                </article>
              );
            })}

            {/* Live streaming response */}
            {isStreaming && (
              <article className="flex flex-col items-start gap-1.5">
                <div className="liquid-glass-subtle max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[85%]">
                  {streamingText ? (
                    <div className="prose prose-sm max-w-none text-[15px] leading-relaxed text-[var(--text-primary)] dark:prose-invert">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {streamingArtifact?.hasHtmlBlock
                          ? streamingArtifact.displayProse ||
                            (streamingArtifact.mode === 'improve'
                              ? 'Mejorando HTML / Aplicación en el panel derecho…'
                              : 'Creando HTML / Aplicación en el panel derecho…')
                          : streamingText}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                      <span className="h-2 w-2 rounded-full bg-blue-400 animate-pulse" />
                      Pensando respuesta…
                    </div>
                  )}
                </div>
              </article>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Attachment preview strip & error notice */}
      {(attachments.length > 0 || attachError) && (
        <div className="shrink-0 border-t border-[var(--glass-hairline)] px-4 py-2">
          {attachError && <p className="mb-1.5 text-xs text-rose-400">{attachError}</p>}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] py-1 pl-1.5 pr-2 text-xs text-[var(--text-primary)]"
                >
                  {att.previewUrl ? (
                    <img src={att.previewUrl} alt={att.name} className="h-7 w-7 rounded-lg object-cover" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-blue-400" />
                  )}
                  <span className="max-w-[130px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                    className="rounded-md p-0.5 text-[var(--text-muted)] hover:bg-white/15 hover:text-white"
                    aria-label={`Quitar ${att.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Touch & stylus optimized composer with dedicated side Talk button */}
      <div className="shrink-0 border-t border-[var(--glass-hairline)] p-3">
        <div className="flex items-end gap-2">
          <div className="liquid-glass-subtle flex min-w-0 flex-1 items-end gap-1 rounded-[22px] p-1.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.html,.css,.js,.ts,.json,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-[var(--text-primary)]"
              title="Adjuntar archivo o imagen"
              aria-label="Adjuntar archivo o imagen"
            >
              <Paperclip className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onOpenSketchPad}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-[var(--text-primary)]"
              title="Dibujar con lápiz óptico"
              aria-label="Abrir lienzo para lápiz óptico"
            >
              <PenTool className="h-5 w-5" />
            </button>

            <textarea
              ref={textareaRef}
              value={input}
              rows={1}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(132, e.target.scrollHeight)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder="Escribe o pide crear/mejorar una app…"
              className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-[15px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            />

            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500 text-white transition hover:bg-rose-400 active:scale-95"
                aria-label="Detener generación"
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={!input.trim() && attachments.length === 0}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white transition hover:bg-blue-500 active:scale-95 disabled:opacity-35"
                aria-label="Enviar mensaje"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Dedicated side Talk button (ChatGPT-style) that opens the central animated wheel */}
          <button
            type="button"
            onClick={onOpenVoiceOrb}
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white shadow-lg transition active:scale-95 ${
              voiceState === 'listening' || voiceState === 'speaking'
                ? 'bg-sky-500 shadow-sky-500/35'
                : 'bg-[var(--text-primary)] text-[var(--canvas-bg)] shadow-black/30 hover:opacity-90'
            }`}
            title="Abrir modo voz con avatar o logo"
            aria-label="Hablar con AuraMind Nexus"
          >
            <AudioLines className="h-6 w-6" />
          </button>
        </div>
      </div>
    </section>
  );
};
