import React, {useEffect, useRef, useState} from 'react';
import {Maximize2, Mic, Minimize2, Square, UserRound, Volume2, X} from 'lucide-react';
import {ASSETS} from '../lib/assets';
import type {AvatarMode, VoiceOptionId, VoiceState} from '../types';
import {VOICE_OPTIONS} from '../hooks/useVoiceEngine';
import {NexusLogo} from './NexusLogo';

interface VoiceOrbOverlayProps {
  isOpen: boolean;
  isMinimized: boolean;
  avatarMode: AvatarMode;
  voiceState: VoiceState;
  voiceId: VoiceOptionId;
  audioEnergy: number;
  mouthOpen: number;
  liveTranscript: string;
  spokenPreview: string;
  voiceError: string | null;
  onClose: () => void;
  onToggleMinimize: () => void;
  onAvatarModeChange: (mode: AvatarMode) => void;
  onVoiceIdChange: (id: VoiceOptionId) => void;
  onStartListening: () => void;
  onStopListening: () => void;
  onStopSpeaking: () => void;
}

const STATE_LABELS: Record<VoiceState, string> = {
  idle: 'Listo para hablar',
  listening: 'Escuchando…',
  thinking: 'Pensando…',
  speaking: 'Hablando…',
  error: 'Revisa el micrófono',
};

/**
 * 60fps Hyperrealistic Avatar & Animated Logo Orb.
 * Calibrated directly against avatar_persona_real_1798238903057.jpg:
 * - Left eye center:  (42.1%, 30.8%)
 * - Right eye center: (57.6%, 30.8%)
 * - Mouth line:       center (50.2%, 41.9%), width ~14.5%
 */
export const VoiceOrbOverlay: React.FC<VoiceOrbOverlayProps> = ({
  isOpen,
  isMinimized,
  avatarMode,
  voiceState,
  voiceId,
  audioEnergy,
  mouthOpen,
  liveTranscript,
  spokenPreview,
  voiceError,
  onClose,
  onToggleMinimize,
  onAvatarModeChange,
  onVoiceIdChange,
  onStartListening,
  onStopListening,
  onStopSpeaking,
}) => {
  const [blinkAmount, setBlinkAmount] = useState(0); // 0 open, 1 closed
  const [motionPhase, setMotionPhase] = useState(0);
  const [dragOffset, setDragOffset] = useState({x: 0, y: 0});
  const dragStartRef = useRef<{px: number; py: number; ox: number; oy: number} | null>(null);
  const [imgError, setImgError] = useState(false);

  // Organic randomized natural eye blinking
  useEffect(() => {
    if (!isOpen || avatarMode !== 'persona') return;
    let timeoutId: number;
    let innerId: number;

    const scheduleBlink = () => {
      const waitMs = 2600 + Math.random() * 2800;
      timeoutId = window.setTimeout(() => {
        setBlinkAmount(1);
        innerId = window.setTimeout(() => {
          setBlinkAmount(0);
          // Occasional natural double blink
          if (Math.random() < 0.24) {
            window.setTimeout(() => {
              setBlinkAmount(1);
              window.setTimeout(() => setBlinkAmount(0), 120);
            }, 170);
          }
          scheduleBlink();
        }, 145);
      }, waitMs);
    };

    scheduleBlink();
    return () => {
      window.clearTimeout(timeoutId);
      window.clearTimeout(innerId);
    };
  }, [isOpen, avatarMode]);

  // Smooth 60fps head/shoulder breathing & conversational sway
  useEffect(() => {
    if (!isOpen) return;
    let raf: number;
    const start = performance.now();
    const loop = (now: number) => {
      setMotionPhase((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isOpen]);

  if (!isOpen) return null;

  const isSpeaking = voiceState === 'speaking';
  const isListening = voiceState === 'listening';
  const isThinking = voiceState === 'thinking';

  // Head tilt, gentle breathing & speaking cadence nod (compositor-only transform)
  const breathY = Math.sin(motionPhase * 1.15) * 2.2;
  const swayX = Math.sin(motionPhase * 0.55) * (isSpeaking ? 2.8 : 1.1);
  const headTilt =
    Math.sin(motionPhase * 0.72) * (isSpeaking ? 1.85 : 0.75) +
    (isSpeaking ? Math.sin(motionPhase * 4.2) * audioEnergy * 1.4 : 0);
  const speakScale = isSpeaking ? 1.035 + audioEnergy * 0.025 : isListening ? 1.028 + audioEnergy * 0.018 : 1.015;

  // Realistic mouth parting driven by real Gemini TTS formant energy
  const effectiveMouth = isSpeaking ? Math.max(0, Math.min(1, mouthOpen)) : 0;
  const jawDropPx = effectiveMouth * 8.5; // lower jaw/chin photo strip descends smoothly
  const mouthApertureH = effectiveMouth * 3.1; // percentage height of inner shadow aperture

  // Drag handlers for touch/stylus repositioning
  const onDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {px: e.clientX, py: e.clientY, ox: dragOffset.x, oy: dragOffset.y};
  };
  const onDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.px;
    const dy = e.clientY - dragStartRef.current.py;
    setDragOffset({x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy});
  };
  const onDragPointerUp = () => {
    dragStartRef.current = null;
  };

  // Ring styling reactive to real voice state & audio amplitude
  const ringScale = 1 + (isSpeaking || isListening ? audioEnergy * 0.14 : Math.sin(motionPhase * 1.6) * 0.012);
  const ringColor = isListening
    ? 'rgba(56, 189, 248, 0.78)'
    : isThinking
    ? 'rgba(147, 197, 253, 0.72)'
    : isSpeaking
    ? 'rgba(59, 130, 246, 0.85)'
    : 'rgba(148, 163, 184, 0.35)';

  const handleToggleMinimize = () => {
    setDragOffset({x: 0, y: 0});
    onToggleMinimize();
  };

  // Minimized floating dock pill so user can keep working freely across split panels
  if (isMinimized) {
    return (
      <div
        onPointerDown={onDragPointerDown}
        onPointerMove={onDragPointerMove}
        onPointerUp={onDragPointerUp}
        style={{transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`}}
        className="liquid-glass-elevated fixed bottom-24 right-5 z-40 flex items-center gap-3 rounded-full py-2 pl-2 pr-3 touch-none cursor-grab active:cursor-grabbing"
      >
        <button
          type="button"
          onClick={handleToggleMinimize}
          className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/25"
          aria-label="Expandir ventana de voz"
        >
          {avatarMode === 'persona' && !imgError ? (
            <img
              src={ASSETS.avatarPersona}
              alt="AuraMind Nexus"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover object-[50%_28%]"
              style={{transform: `scale(${speakScale}) translate3d(0, ${breathY * 0.3}px, 0)`}}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-slate-900">
              <NexusLogo size={36} state={voiceState} energy={audioEnergy} />
            </div>
          )}
          <span
            className="pointer-events-none absolute inset-0 rounded-full border-2 transition-opacity"
            style={{borderColor: ringColor, opacity: voiceState === 'idle' ? 0.35 : 0.95}}
          />
        </button>

        <div className="min-w-0 max-w-[140px]">
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            {STATE_LABELS[voiceState]}
          </p>
          <p className="truncate text-[11px] text-[var(--text-muted)]">
            {avatarMode === 'persona' ? 'Persona Real' : 'Modo Normal'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isListening) onStopListening();
            else if (isSpeaking) onStopSpeaking();
            else onStartListening();
          }}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 ${
            isListening || isSpeaking ? 'bg-rose-500 hover:bg-rose-400' : 'bg-blue-600 hover:bg-blue-500'
          }`}
          aria-label={isListening || isSpeaking ? 'Detener voz' : 'Hablar ahora'}
        >
          {isListening || isSpeaking ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={handleToggleMinimize}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-white/10"
          aria-label="Maximizar ventana de voz"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-white/10"
          aria-label="Cerrar ventana de voz"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-4">
      {/* Subtle scrim click-free so user can still interact if minimized, or click close */}
      <div
        onPointerDown={onDragPointerDown}
        onPointerMove={onDragPointerMove}
        onPointerUp={onDragPointerUp}
        style={{transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`}}
        className="pointer-events-auto liquid-glass-elevated flex w-full max-w-[390px] flex-col items-center gap-4 rounded-[32px] p-5 touch-none cursor-grab active:cursor-grabbing animate-nexus-fade-up"
        role="dialog"
        aria-label="Asistente de voz AuraMind Nexus"
      >
        {/* Top window controls */}
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-display text-sm font-semibold text-[var(--text-primary)]">AuraMind Voz</span>
            <span aria-hidden="true">·</span>
            <span>Español real</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToggleMinimize}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-white/10"
              title="Mantener flotante mientras usas la app"
              aria-label="Minimizar a burbuja flotante"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-white/10"
              aria-label="Cerrar ventana de voz"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Selector ABOVE the circular wheel: Modo Persona Real | Modo Normal */}
        <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-slate-900/40 p-1 dark:bg-black/30">
          <button
            type="button"
            onClick={() => onAvatarModeChange('persona')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
              avatarMode === 'persona'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <UserRound className="h-3.5 w-3.5" />
            Modo Persona Real
          </button>
          <button
            type="button"
            onClick={() => onAvatarModeChange('normal')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
              avatarMode === 'normal'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <NexusLogo size={16} state="idle" />
            Modo Normal
          </button>
        </div>

        {/* Central Animated Circular Wheel / Portal */}
        <div className="relative my-1 flex h-[236px] w-[236px] items-center justify-center">
          {/* Outer refractive harmonic ring */}
          <div
            className={`pointer-events-none absolute inset-0 rounded-full transition-opacity duration-200 ${
              isThinking ? 'animate-nexus-spin-fast' : 'animate-nexus-spin'
            }`}
            style={{
              transform: `scale(${ringScale})`,
              background: isListening
                ? 'conic-gradient(from 0deg, transparent 0%, #38bdf8 28%, transparent 56%, #2563eb 84%, transparent 100%)'
                : isThinking
                ? 'conic-gradient(from 0deg, transparent 0%, #93c5fd 35%, transparent 65%, #60a5fa 90%, transparent 100%)'
                : isSpeaking
                ? 'conic-gradient(from 0deg, #38bdf8 0%, #1d4ed8 32%, #e0f2fe 54%, #2563eb 82%, #38bdf8 100%)'
                : 'conic-gradient(from 0deg, rgba(148,163,184,0.35), rgba(59,130,246,0.22), rgba(148,163,184,0.35))',
              maskImage: 'radial-gradient(closest-side, transparent 88%, black 90%, black 98%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(closest-side, transparent 88%, black 90%, black 98%, transparent 100%)',
              opacity: voiceState === 'idle' ? 0.55 : 0.96,
            }}
          />

          {/* Secondary subtle counter-rotating optical rim */}
          <div
            className="pointer-events-none absolute inset-2.5 rounded-full border border-white/15 animate-nexus-spin-reverse"
            style={{
              boxShadow: isSpeaking || isListening ? `0 0 ${24 + audioEnergy * 28}px -6px ${ringColor}` : 'none',
            }}
          />

          {/* Inner Portrait / Logo Aperture */}
          <div className="relative h-[202px] w-[202px] overflow-hidden rounded-full border border-white/25 bg-slate-900 shadow-inner">
            {avatarMode === 'persona' && !imgError ? (
              <div
                className="relative h-full w-full will-change-transform"
                style={{
                  transform: `translate3d(${swayX}px, ${breathY}px, 0) rotate(${headTilt}deg) scale(${speakScale})`,
                  transition: 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {/* Base photorealistic studio portrait */}
                <img
                  src={ASSETS.avatarPersona}
                  alt="AuraMind Nexus — Persona Real"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="pointer-events-none h-full w-full select-none object-cover object-center"
                />

                {/* Soft organic inner mouth cavity revealed strictly during voiced speech */}
                {effectiveMouth > 0.04 && (
                  <div
                    className="pointer-events-none absolute"
                    style={{
                      left: '44.6%',
                      top: '41.4%',
                      width: '11.4%',
                      height: `${Math.max(0.4, mouthApertureH)}%`,
                      borderRadius: '45% 45% 55% 55%',
                      background: 'radial-gradient(ellipse at 50% 35%, #5c2a2c 0%, #2a1012 72%, #19090a 100%)',
                      boxShadow: 'inset 0 2px 3px rgba(255,245,240,0.45)',
                      opacity: Math.min(0.92, effectiveMouth * 1.15),
                    }}
                  />
                )}

                {/* Cloned lower-lip / chin photo region that descends naturally with audio formants */}
                {effectiveMouth > 0.02 && (
                  <img
                    src={ASSETS.avatarPersona}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center"
                    style={{
                      clipPath: 'ellipse(14.5% 11.5% at 50.2% 52.8%)',
                      transform: `translate3d(0, ${jawDropPx}px, 0) scaleY(${1 - effectiveMouth * 0.02})`,
                      transformOrigin: '50% 42%',
                      filter: `brightness(${1 - effectiveMouth * 0.03})`,
                    }}
                  />
                )}

                {/* Natural softly-feathered blinking upper eyelids aligned to her exact eyes */}
                <div
                  className="pointer-events-none absolute"
                  style={{
                    left: '37.8%',
                    top: '28.5%',
                    width: '8.7%',
                    height: '4.7%',
                    borderRadius: '50% 50% 42% 42%',
                    background: 'linear-gradient(180deg, #b88b73 0%, #cfa48b 62%, #4a3126 96%)',
                    transform: `scaleY(${blinkAmount})`,
                    transformOrigin: '50% 10%',
                    opacity: blinkAmount > 0 ? 0.94 : 0,
                    transition: 'transform 115ms ease-in-out, opacity 90ms ease-in-out',
                    filter: 'blur(0.45px)',
                  }}
                />
                <div
                  className="pointer-events-none absolute"
                  style={{
                    left: '53.4%',
                    top: '28.5%',
                    width: '8.7%',
                    height: '4.7%',
                    borderRadius: '50% 50% 42% 42%',
                    background: 'linear-gradient(180deg, #b68870 0%, #cda086 62%, #4a3126 96%)',
                    transform: `scaleY(${blinkAmount})`,
                    transformOrigin: '50% 10%',
                    opacity: blinkAmount > 0 ? 0.94 : 0,
                    transition: 'transform 115ms ease-in-out, opacity 90ms ease-in-out',
                    filter: 'blur(0.45px)',
                  }}
                />

                {/* Subtle glass depth vignette inside portal */}
                <div className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_-18px_28px_rgba(8,13,24,0.45)]" />
              </div>
            ) : (
              <div className="relative flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_38%,#1e3a5f_0%,#0f172a_62%,#070b14_100%)]">
                <NexusLogo size={108} state={voiceState} energy={audioEnergy} />
              </div>
            )}
          </div>
        </div>

        {/* Dynamic Spanish status label & live transcript */}
        <div className="w-full text-center">
          <p className="font-display text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {STATE_LABELS[voiceState]}
          </p>
          <p className="mt-1 min-h-[2.5rem] max-h-20 overflow-y-auto px-2 text-xs leading-relaxed text-[var(--text-secondary)] nexus-scroll">
            {voiceError
              ? voiceError
              : isListening
              ? liveTranscript || 'Habla con naturalidad en español. Pulsa enviar cuando termines.'
              : isSpeaking
              ? spokenPreview || 'Respondiendo con voz neuronal en español.'
              : isThinking
              ? 'Procesando tu consulta y preparando la respuesta…'
              : 'Pulsa el botón para hablar por micrófono o minimiza esta ventana.'}
          </p>
        </div>

        {/* Primary Voice Trigger Control */}
        <div className="flex w-full items-center justify-center gap-3">
          {isListening ? (
            <button
              type="button"
              onClick={onStopListening}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 active:scale-[0.98]"
            >
              <Square className="h-4 w-4 fill-current" />
              Enviar voz
            </button>
          ) : isSpeaking ? (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-5 text-sm font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:bg-rose-400 active:scale-[0.98]"
            >
              <Square className="h-4 w-4 fill-current" />
              Detener audio
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartListening}
              disabled={isThinking}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 active:scale-[0.98] disabled:opacity-50"
            >
              <Mic className="h-4 w-4" />
              Hablar ahora
            </button>
          )}
        </div>

        {/* Neural Spanish Voice selector */}
        <div className="flex w-full items-center justify-between gap-2 border-t border-[var(--glass-hairline)] pt-3">
          <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] whitespace-nowrap">
            <Volume2 className="h-3.5 w-3.5" />
            Voz neuronal
          </span>
          <select
            value={voiceId}
            onChange={(e) => onVoiceIdChange(e.target.value as VoiceOptionId)}
            aria-label="Seleccionar voz en español"
            className="h-9 max-w-[200px] rounded-xl border border-[var(--glass-hairline)] bg-[var(--glass-bg-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-blue-500"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id} className="bg-slate-900 text-slate-100">
                {v.label} · {v.tone}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
