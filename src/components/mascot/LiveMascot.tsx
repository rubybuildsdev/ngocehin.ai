'use client';

import { useEffect, useRef } from 'react';

interface LiveMascotProps {
  state: 'idle' | 'connecting' | 'listening' | 'speaking' | 'paused' | 'panic';
  rmsRef?: React.MutableRefObject<number>;
  size?: 'sm' | 'md' | 'lg';
  darkBg?: boolean;
}

const SIZE_CLASSES = {
  sm: {
    wrap: 'py-3',
    ring: 'h-28 w-40',
    face: 'h-20 w-32 border-[5px]',
    svg: 'h-10 w-20',
  },
  md: {
    wrap: 'py-6',
    ring: 'h-36 w-52',
    face: 'h-24 w-40 border-[6px]',
    svg: 'h-[52px] w-24',
  },
  lg: {
    wrap: 'py-7',
    ring: 'h-40 w-56',
    face: 'h-28 w-44 border-[6px]',
    svg: 'h-14 w-28',
  },
} as const;

export function LiveMascot({
  state,
  rmsRef,
  size = 'md',
  darkBg = false,
}: LiveMascotProps) {
  const ringRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const mouthRef = useRef<SVGRectElement>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resetStatic = () => {
      if (ringRef.current) {
        ringRef.current.style.transform = state === 'panic' ? 'scale(1.15)' : 'scale(1)';
      }
      if (faceRef.current) {
        faceRef.current.style.transform = 'scale(1)';
      }
      if (mouthRef.current) {
        mouthRef.current.style.transform = 'scaleY(1)';
      }
    };

    if (prefersReduced || !rmsRef || (state !== 'speaking' && state !== 'listening')) {
      resetStatic();
      return;
    }

    let rafId = 0;
    const tick = () => {
      const rms = rmsRef.current || 0;
      if (ringRef.current) {
        ringRef.current.style.transform = `scale(${1 + Math.min(0.24, rms * 0.3)})`;
      }
      if (faceRef.current) {
        faceRef.current.style.transform =
          state === 'speaking' ? `scale(${1 + Math.min(0.05, rms * 0.06)})` : 'scale(1)';
      }
      if (mouthRef.current) {
        const sy = Math.max(0.45, Math.min(1.6, 0.45 + rms * 1.4));
        mouthRef.current.style.transform = `scaleY(${sy})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      resetStatic();
    };
  }, [state, rmsRef]);

  const sz = SIZE_CLASSES[size];

  return (
    <div className={`relative flex items-center justify-center select-none ${sz.wrap}`}>
      {/* Cincin denyut reaktif */}
      <div
        ref={ringRef}
        className={`absolute rounded-full will-change-transform ${sz.ring} ${
          state === 'panic' ? 'animate-pulse' : ''
        }`}
        style={{
          background:
            state === 'panic'
              ? 'radial-gradient(circle, rgba(239,68,68,0.38) 0%, rgba(239,68,68,0) 70%)'
              : state === 'speaking'
                ? darkBg
                  ? 'radial-gradient(circle, rgba(56,189,248,0.34) 0%, rgba(56,189,248,0) 70%)'
                  : 'radial-gradient(circle, rgba(2,132,199,0.24) 0%, rgba(56,189,248,0) 70%)'
                : state === 'listening'
                  ? 'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(56,189,248,0) 70%)'
                  : darkBg
                    ? 'radial-gradient(circle, rgba(56,189,248,0.2) 0%, rgba(56,189,248,0) 70%)'
                    : 'radial-gradient(circle, rgba(56,189,248,0.14) 0%, rgba(56,189,248,0) 70%)',
        }}
      />

      {/* Wajah pill-face Sky Blue & White (berubah merah saat panic) */}
      <div
        ref={faceRef}
        className={`relative z-10 flex items-center justify-center rounded-full bg-white transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none will-change-transform ${sz.face} ${
          state === 'panic'
            ? 'border-red-500 shadow-[0_12px_28px_rgba(239,68,68,0.32)] animate-mascot-boop'
            : darkBg
              ? 'border-[#38BDF8] shadow-[0_12px_28px_rgba(56,189,248,0.22)]'
              : 'border-[#38BDF8] shadow-[0_12px_28px_rgba(2,132,199,0.14)]'
        } ${state === 'connecting' ? 'animate-pulse' : ''}`}
      >
        <svg
          viewBox="0 0 96 52"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={sz.svg}
        >
          {state === 'paused' ? (
            <>
              <path
                d="M18 22C21 26 27 26 30 22"
                stroke="#0F172A"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M66 22C69 26 75 26 78 22"
                stroke="#0F172A"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            </>
          ) : state === 'panic' ? (
            <>
              <circle cx="25" cy="21" r="9" fill="#0F172A" />
              <circle cx="22" cy="18" r="2.8" fill="#FFFFFF" />
              <circle cx="71" cy="21" r="9" fill="#0F172A" />
              <circle cx="68" cy="18" r="2.8" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <rect
                x="18"
                y={state === 'listening' ? '10' : '11'}
                width="13"
                height={state === 'listening' ? '23' : '21'}
                rx="6.5"
                fill="#0F172A"
              />
              <circle cx="22.5" cy="16" r="2.2" fill="#FFFFFF" />
              <rect
                x="65"
                y={state === 'listening' ? '10' : '11'}
                width="13"
                height={state === 'listening' ? '23' : '21'}
                rx="6.5"
                fill="#0F172A"
              />
              <circle cx="69.5" cy="16" r="2.2" fill="#FFFFFF" />
            </>
          )}

          {state === 'panic' ? (
            <ellipse cx="48" cy="37" rx="7" ry="8.5" fill="#EF4444" />
          ) : state === 'speaking' ? (
            <rect
              ref={mouthRef}
              x="40"
              y="30"
              width="16"
              height="12"
              rx="6"
              fill="#0F172A"
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            />
          ) : state === 'paused' ? (
            <path
              d="M42 36H54"
              stroke="#0F172A"
              strokeWidth="4"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M39 34C42 40 54 40 57 34"
              stroke="#0F172A"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
