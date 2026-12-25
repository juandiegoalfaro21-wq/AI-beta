import React, {useEffect, useRef, useState} from 'react';
import {Check, Eraser, PenTool, X} from 'lucide-react';
import type {AttachmentItem} from '../types';

interface StylusSketchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttach: (attachment: AttachmentItem) => void;
}

const COLORS = ['#38BDF8', '#F8FAFC', '#34D399', '#FBBF24', '#F87171'];

export const StylusSketchModal: React.FC<StylusSketchModalProps> = ({isOpen, onClose, onAttach}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [strokeColor, setStrokeColor] = useState(COLORS[0]);
  const [strokeSize, setStrokeSize] = useState(3.5);
  const [isEraser, setIsEraser] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [lastPointerType, setLastPointerType] = useState<string>('touch');

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Subtle optical guide grid for stylus sketching
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 40; x < canvas.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 40; y < canvas.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    setHasStrokes(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    setLastPointerType(e.pointerType || 'touch');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const {x, y} = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const {x, y} = getCoords(e);
    const pressureFactor = e.pointerType === 'pen' ? Math.max(0.45, (e.pressure || 0.5) * 1.7) : 1;
    ctx.strokeStyle = isEraser ? '#0F172A' : strokeColor;
    ctx.lineWidth = (isEraser ? strokeSize * 4.5 : strokeSize) * pressureFactor;
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasStrokes) setHasStrokes(true);
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 40; x < canvas.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 40; y < canvas.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    setHasStrokes(false);
  };

  const handleAttach = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] || '';
    onAttach({
      id: `sketch-${Date.now()}`,
      name: `boceto-lapiz-${new Date().toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'}).replace(':', '')}.png`,
      mimeType: 'image/png',
      kind: 'sketch',
      dataBase64: base64,
      previewUrl: dataUrl,
      sizeBytes: Math.round((base64.length * 3) / 4),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Lienzo para lápiz óptico"
    >
      <div className="liquid-glass-elevated flex w-full max-w-3xl flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-[var(--glass-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <PenTool className="h-5 w-5 text-blue-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Lienzo táctil y lápiz óptico
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Dibuja una interfaz, diagrama o cálculo ({lastPointerType === 'pen' ? 'presión de lápiz activa' : 'compatible con dedo y lápiz'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] transition hover:bg-white/10"
            aria-label="Cerrar lienzo"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <canvas
            ref={canvasRef}
            width={1120}
            height={620}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
            className="block aspect-[112/62] w-full touch-none rounded-2xl border border-white/15 bg-slate-900 cursor-crosshair"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-hairline)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setStrokeColor(c);
                    setIsEraser(false);
                  }}
                  aria-label={`Color ${c}`}
                  className={`h-9 w-9 rounded-full border-2 transition active:scale-95 ${
                    !isEraser && strokeColor === c ? 'border-white scale-105' : 'border-transparent opacity-80'
                  }`}
                  style={{backgroundColor: c}}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setIsEraser((v) => !v)}
              className={`flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium transition ${
                isEraser
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/10 text-[var(--text-secondary)] hover:bg-white/15'
              }`}
            >
              <Eraser className="h-4 w-4" />
              Borrador
            </button>
            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              Grosor
              <input
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={strokeSize}
                onChange={(e) => setStrokeSize(Number(e.target.value))}
                className="w-24 accent-blue-500"
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearCanvas}
              className="h-11 rounded-xl bg-white/10 px-4 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-white/15"
            >
              Limpiar
            </button>
            <button
              type="button"
              onClick={handleAttach}
              disabled={!hasStrokes}
              className="flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Check className="h-4 w-4" />
              Adjuntar al chat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
