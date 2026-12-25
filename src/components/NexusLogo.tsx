import React from 'react';
import type {VoiceState} from '../types';

interface NexusLogoProps {
  size?: number;
  state?: VoiceState;
  energy?: number;
  className?: string;
}

export const NexusLogo: React.FC<NexusLogoProps> = ({
  size = 28,
  state = 'idle',
  energy = 0,
  className = '',
}) => {
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';
  const isListening = state === 'listening';
  const scale = isSpeaking || isListening ? 1 + Math.min(0.14, energy * 0.22) : 1;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{
        transform: `scale(${scale})`,
        transition: 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <defs>
        <linearGradient id="nm-silver" x1="16" y1="26" x2="108" y2="102" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="48%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id="nm-sapphire" x1="20" y1="92" x2="108" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <g className={isThinking ? 'origin-center animate-nexus-spin-fast' : undefined}>
        <circle
          cx="48"
          cy="64"
          r="25"
          stroke="url(#nm-silver)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={isThinking ? '110 47' : undefined}
          opacity="0.95"
        />
        <circle
          cx="80"
          cy="64"
          r="25"
          stroke="url(#nm-sapphire)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={isListening ? '120 37' : undefined}
          opacity="0.95"
        />
      </g>
      <path
        d="M64 44A25 25 0 0 1 72.5 64A25 25 0 0 1 64 84"
        stroke="#F8FAFC"
        strokeWidth="5.5"
        strokeLinecap="round"
        opacity="0.88"
      />
      <circle
        cx="64"
        cy="64"
        r={isSpeaking ? 6.5 + energy * 4 : 6}
        fill={isListening ? '#7DD3FC' : '#E0F2FE'}
        opacity="0.95"
      />
    </svg>
  );
};
