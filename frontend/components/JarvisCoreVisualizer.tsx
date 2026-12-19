'use client';

import { motion } from 'framer-motion';

export type CoreState = 'idle' | 'listening' | 'thinking' | 'executing' | 'speaking';

interface Props {
  state: CoreState;
  assistantName?: string;
  compact?: boolean;
}

const STATE_META: Record<CoreState, { label: string; ringColor: string; glow: string }> = {
  idle: {
    label: 'STANDBY • READY FOR COMMAND',
    ringColor: 'border-cyan-400/50',
    glow: 'from-cyan-500/30 via-blue-500/20 to-transparent',
  },
  listening: {
    label: 'LISTENING • VOICE CAPTURE ACTIVE',
    ringColor: 'border-emerald-400/80',
    glow: 'from-emerald-400/40 via-cyan-500/25 to-transparent',
  },
  thinking: {
    label: 'ANALYZING INTENT • PLANNING ACTION',
    ringColor: 'border-blue-400/80',
    glow: 'from-blue-500/40 via-cyan-400/25 to-transparent',
  },
  executing: {
    label: 'EXECUTING AUTOMATION • WINDOWS AGENT',
    ringColor: 'border-amber-400/80',
    glow: 'from-amber-400/35 via-cyan-500/20 to-transparent',
  },
  speaking: {
    label: 'SPEAKING • VOICE SYNTHESIS',
    ringColor: 'border-cyan-300/90',
    glow: 'from-cyan-400/45 via-sky-500/30 to-transparent',
  },
};

export function JarvisCoreVisualizer({ state, assistantName = 'JARVIS', compact = false }: Props) {
  const meta = STATE_META[state];
  const isActive = state !== 'idle';
  const size = compact ? 'h-24 w-24' : 'h-36 w-36';

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div className={`relative flex items-center justify-center ${size}`}>
        {/* Outer ambient halo */}
        <motion.div
          animate={{ scale: isActive ? [1, 1.15, 1] : [1, 1.05, 1], opacity: isActive ? [0.55, 0.9, 0.55] : [0.3, 0.5, 0.3] }}
          transition={{ duration: isActive ? 1.4 : 3.2, repeat: Infinity, ease: 'easeInOut' }}
          className={`absolute inset-0 rounded-full bg-gradient-radial ${meta.glow} blur-xl`}
        />

        {/* Rotating dashed outer ring */}
        <div
          className={`absolute inset-0 rounded-full border border-dashed ${meta.ringColor} animate-spin-slow`}
        />

        {/* Counter-rotating inner ring */}
        <div
          className={`absolute inset-3 rounded-full border-2 border-t-cyan-400 border-r-transparent border-b-blue-500/70 border-l-transparent animate-spin-reverse`}
        />

        {/* Inner Core */}
        <motion.div
          animate={{ scale: state === 'listening' || state === 'speaking' ? [0.95, 1.06, 0.95] : 1 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
          className="relative flex h-16 w-16 flex-col items-center justify-center rounded-full border border-cyan-300/40 bg-slate-950/90 shadow-cyan-glow"
        >
          <span className="text-[11px] font-bold tracking-[0.22em] text-cyan-300">{assistantName}</span>
          <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
        </motion.div>
      </div>

      {/* Animated Voice Waveform */}
      <div className="mt-3 flex h-5 items-center gap-1">
        {Array.from({ length: 13 }).map((_, idx) => {
          const baseHeight = isActive ? 6 + ((idx * 7) % 14) : 4;
          return (
            <motion.span
              key={idx}
              animate={
                isActive
                  ? { height: [4, baseHeight, 5, Math.max(6, baseHeight - 3), 4] }
                  : { height: 4 }
              }
              transition={{
                duration: 0.8 + (idx % 4) * 0.14,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: idx * 0.04,
              }}
              className={`w-1 rounded-full ${
                state === 'listening'
                  ? 'bg-emerald-400'
                  : state === 'executing'
                  ? 'bg-amber-400'
                  : 'bg-cyan-400/80'
              }`}
            />
          );
        })}
      </div>

      <p className="mt-1.5 text-[10px] font-medium tracking-[0.2em] text-cyan-300/80 uppercase">
        {meta.label}
      </p>
    </div>
  );
}
