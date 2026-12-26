import {useCallback, useEffect, useRef, useState} from 'react';
import {apiUrl} from '../lib/apiClient';
import type {VoiceOption, VoiceOptionId, VoiceState} from '../types';

export const VOICE_OPTIONS: VoiceOption[] = [
  {id: 'Kore', label: 'Sofia (Natural)', tone: 'Cálida, humana y expresiva', language: 'es-ES'},
  {id: 'Zephyr', label: 'Lucía (Clara)', tone: 'Luminosa, ágil y cercana', language: 'es-419'},
  {id: 'Puck', label: 'Mateo (Cercano)', tone: 'Conversacional y natural', language: 'es-ES'},
  {id: 'Charon', label: 'Diego (Sereno)', tone: 'Profunda, pausada y firme', language: 'es-419'},
  {id: 'Fenrir', label: 'Andrés (Dinámico)', tone: 'Expresiva y energética', language: 'es-ES'},
];

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: {results: ArrayLike<{isFinal: boolean; 0: {transcript: string}}>}) => void) | null;
  onerror: ((ev: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface UseVoiceEngineOptions {
  voiceId: VoiceOptionId;
  onFinalTranscript: (text: string) => void;
}

export function useVoiceEngine({voiceId, onFinalTranscript}: UseVoiceEngineOptions) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioEnergy, setAudioEnergy] = useState(0); // 0..1 overall RMS energy
  const [mouthOpen, setMouthOpen] = useState(0); // 0..1 speech-formant jaw opening

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const recognizedTextRef = useRef('');
  const isStoppingRef = useRef(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const currentAudioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const energySmoothRef = useRef(0);
  const mouthSmoothRef = useRef(0);

  const onFinalTranscriptRef = useRef(onFinalTranscript);
  onFinalTranscriptRef.current = onFinalTranscript;

  const ensureAudioContext = useCallback(() => {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const stopMeterLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    energySmoothRef.current = 0;
    mouthSmoothRef.current = 0;
    setAudioEnergy(0);
    setMouthOpen(0);
  }, []);

  const startMeterLoop = useCallback(
    (analyser: AnalyserNode, isSpeakingMode: boolean) => {
      stopMeterLoop();
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);

      const tick = () => {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        // RMS amplitude for responsive breathing/ring glow
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const clampedEnergy = Math.min(1, rms * 3.8);

        // Mid-band vowel formant bins (~300Hz–2800Hz) for natural human lip-sync
        let vowelSum = 0;
        const startBin = Math.min(freqData.length - 1, 3);
        const endBin = Math.min(freqData.length - 1, 34);
        for (let i = startBin; i <= endBin; i++) {
          vowelSum += freqData[i];
        }
        const avgVowel = endBin > startBin ? vowelSum / ((endBin - startBin + 1) * 255) : 0;
        const targetMouth = isSpeakingMode ? Math.min(1, Math.max(0, (avgVowel - 0.08) * 2.15)) : 0;

        // Smooth attack & fast natural release for 60fps realism
        energySmoothRef.current += (clampedEnergy - energySmoothRef.current) * 0.32;
        const mouthAlpha = targetMouth > mouthSmoothRef.current ? 0.45 : 0.24;
        mouthSmoothRef.current += (targetMouth - mouthSmoothRef.current) * mouthAlpha;

        setAudioEnergy(energySmoothRef.current);
        setMouthOpen(mouthSmoothRef.current);
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [stopMeterLoop]
  );

  const stopSpeaking = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (currentAudioElRef.current) {
      currentAudioElRef.current.pause();
      currentAudioElRef.current.src = '';
      currentAudioElRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    stopMeterLoop();
    setVoiceState((prev) => (prev === 'speaking' || prev === 'thinking' ? 'idle' : prev));
  }, [stopMeterLoop]);

  const cleanupRecordingStreams = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const cancelListening = useCallback(() => {
    isStoppingRef.current = true;
    cleanupRecordingStreams();
    stopMeterLoop();
    setLiveTranscript('');
    setVoiceState('idle');
  }, [cleanupRecordingStreams, stopMeterLoop]);

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        resolve(result.split(',')[1] || '');
      };
      reader.onerror = () => reject(new Error('No se pudo procesar el audio grabado.'));
      reader.readAsDataURL(blob);
    });

  const stopListening = useCallback(() => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    const capturedRecognition = recognizedTextRef.current.trim();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      setVoiceState('thinking');
      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, {type: mimeType});
        recordedChunksRef.current = [];
        cleanupRecordingStreams();
        stopMeterLoop();

        if (capturedRecognition.length > 1) {
          setLiveTranscript(capturedRecognition);
          onFinalTranscriptRef.current(capturedRecognition);
          return;
        }

        if (blob.size < 800) {
          setVoiceState('idle');
          setVoiceError('No se detectó voz clara. Mantén el botón o habla un poco más cerca del micrófono.');
          return;
        }

        try {
          const audioBase64 = await blobToBase64(blob);
          const resp = await fetch(apiUrl('/api/transcribe'), {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({audioBase64, mimeType}),
          });
          const data = (await resp.json()) as {text?: string; error?: string};
          if (!resp.ok || !data.text) {
            setVoiceState('idle');
            setVoiceError(data.error || 'No se pudo transcribir el audio. Intenta de nuevo.');
            return;
          }
          setLiveTranscript(data.text);
          onFinalTranscriptRef.current(data.text);
        } catch {
          setVoiceState('idle');
          setVoiceError('Error de conexión al transcribir tu voz.');
        }
      };
      recorder.stop();
    } else {
      cleanupRecordingStreams();
      stopMeterLoop();
      if (capturedRecognition.length > 1) {
        setVoiceState('thinking');
        onFinalTranscriptRef.current(capturedRecognition);
      } else {
        setVoiceState('idle');
      }
    }
  }, [cleanupRecordingStreams, stopMeterLoop]);

  const startListening = useCallback(async () => {
    setVoiceError(null);
    stopSpeaking();
    isStoppingRef.current = false;
    recognizedTextRef.current = '';
    recordedChunksRef.current = [];
    setLiveTranscript('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError('Tu navegador no permite acceso al micrófono. Prueba en Chrome o en la app instalada.');
      setVoiceState('error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const ctx = ensureAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyserRef.current = analyser;
      startMeterLoop(analyser, false);

      // Start MediaRecorder for reliable Gemini transcription fallback
      const mimeCandidate = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeCandidate ? new MediaRecorder(stream, {mimeType: mimeCandidate}) : new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.start(200);
      mediaRecorderRef.current = recorder;

      // Also attach Web Speech API if available for instant live Spanish captions
      const SpeechRecCtor =
        (window as unknown as {SpeechRecognition?: new () => BrowserSpeechRecognition}).SpeechRecognition ||
        (window as unknown as {webkitSpeechRecognition?: new () => BrowserSpeechRecognition}).webkitSpeechRecognition;

      if (SpeechRecCtor) {
        try {
          const rec = new SpeechRecCtor();
          rec.lang = 'es-ES';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let full = '';
            for (let i = 0; i < ev.results.length; i++) {
              full += ev.results[i][0].transcript + ' ';
            }
            const trimmed = full.trim();
            recognizedTextRef.current = trimmed;
            setLiveTranscript(trimmed);
          };
          rec.onerror = () => {
            // Silently rely on MediaRecorder + /api/transcribe
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Ignore if unavailable in iframe/device
        }
      }

      setVoiceState('listening');
    } catch {
      setVoiceError('Activa el permiso de micrófono para conversar por voz con AuraMind Nexus.');
      setVoiceState('error');
    }
  }, [ensureAudioContext, startMeterLoop, stopMeterLoop, stopSpeaking]);

  const speakText = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      stopSpeaking();
      setVoiceError(null);
      setVoiceState('thinking');

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      const selectedVoice = VOICE_OPTIONS.find((v) => v.id === voiceId) || VOICE_OPTIONS[0];

      try {
        const resp = await fetch(apiUrl('/api/tts'), {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: controller.signal,
          body: JSON.stringify({
            text: cleaned,
            voice: selectedVoice.id,
            language: selectedVoice.language,
            style: `Habla en español natural y humano con entonación ${selectedVoice.tone.toLowerCase()}, pausas reales y cercanía.`,
          }),
        });

        const data = (await resp.json()) as {audioBase64?: string; mimeType?: string; error?: string};
        if (controller.signal.aborted) return;

        if (!resp.ok || !data.audioBase64) {
          setVoiceError(data.error || 'No se pudo sintetizar la voz neuronal.');
          setVoiceState('idle');
          return;
        }

        const audioMime = data.mimeType || 'audio/wav';
        const binStr = atob(data.audioBase64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        const wavBlob = new Blob([bytes], {type: audioMime});
        const objectUrl = URL.createObjectURL(wavBlob);

        const audio = new Audio(objectUrl);
        audio.crossOrigin = 'anonymous';
        currentAudioElRef.current = audio;

        const ctx = ensureAudioContext();
        const mediaNode = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        mediaNode.connect(analyser);
        analyser.connect(ctx.destination);
        analyserRef.current = analyser;

        audio.onplay = () => {
          setVoiceState('speaking');
          startMeterLoop(analyser, true);
        };
        audio.onended = () => {
          URL.revokeObjectURL(objectUrl);
          currentAudioElRef.current = null;
          stopMeterLoop();
          setVoiceState('idle');
        };
        audio.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          currentAudioElRef.current = null;
          stopMeterLoop();
          setVoiceState('idle');
        };

        await audio.play();
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setVoiceError('No se pudo reproducir el audio. Toca para reintentar.');
        setVoiceState('idle');
      }
    },
    [ensureAudioContext, startMeterLoop, stopMeterLoop, stopSpeaking, voiceId]
  );

  useEffect(() => {
    return () => {
      cleanupRecordingStreams();
      stopSpeaking();
    };
  }, [cleanupRecordingStreams, stopSpeaking]);

  return {
    voiceState,
    setVoiceState,
    liveTranscript,
    setLiveTranscript,
    voiceError,
    setVoiceError,
    audioEnergy,
    mouthOpen,
    startListening,
    stopListening,
    cancelListening,
    speakText,
    stopSpeaking,
  };
}
