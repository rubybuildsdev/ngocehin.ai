'use client';

import { useEffect, useRef } from 'react';
import type { AiPersona } from '@/lib/schemas';

interface AudioSpectrumProps {
  rmsRef: React.MutableRefObject<number>;
  active: boolean;
  isAiSpeaking: boolean;
  isMuted?: boolean;
  persona?: AiPersona;
}

const BAR_WEIGHTS = [0.4, 0.7, 0.92, 1, 0.92, 0.7, 0.4];

export function AudioSpectrum({
  rmsRef,
  active,
  isAiSpeaking,
  isMuted = false,
  persona = 'baik',
}: AudioSpectrumProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const smoothedRef = useRef<number[]>(BAR_WEIGHTS.map(() => 0.16));

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resetBars = () => {
      barRefs.current.forEach((el, idx) => {
        if (!el) return;
        const base = active ? 0.22 + BAR_WEIGHTS[idx] * 0.12 : 0.16;
        el.style.transform = `scaleY(${base})`;
      });
    };

    if (!active || prefersReduced) {
      resetBars();
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      const raw = !isAiSpeaking && isMuted ? 0 : rmsRef.current || 0;
      const t = now / 1000;

      for (let i = 0; i < BAR_WEIGHTS.length; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const ripple = raw > 0.03 ? 0.78 + 0.22 * Math.sin(t * 8.5 + i * 0.9) : 1;
        const target = Math.min(1, 0.18 + raw * BAR_WEIGHTS[i] * ripple * 0.95);
        const prev = smoothedRef.current[i];
        const next = prev + (target - prev) * 0.28;
        smoothedRef.current[i] = next;
        el.style.transform = `scaleY(${next.toFixed(3)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      resetBars();
    };
  }, [active, isAiSpeaking, isMuted, rmsRef]);

  const barColorClass = !active || (!isAiSpeaking && isMuted)
    ? 'bg-slate-300'
    : isAiSpeaking
      ? persona === 'marah'
        ? 'bg-rose-500'
        : 'bg-[#0284C7]'
      : 'bg-[#38BDF8]';

  return (
    <div
      aria-hidden="true"
      className="mx-auto mb-2 flex h-7 items-center justify-center gap-1.5"
    >
      {BAR_WEIGHTS.map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          style={{ transform: 'scaleY(0.18)' }}
          className={`h-7 w-1.5 origin-center rounded-full transition-colors duration-200 will-change-transform ${barColorClass}`}
        />
      ))}
    </div>
  );
}
