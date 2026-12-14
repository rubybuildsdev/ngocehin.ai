'use client';

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RELAXED_SPRING, SOFT_SPRING } from '@/lib/motion';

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

const EYE_STATE = {
  idle: { y: 11, height: 21, width: 13, rx: 6.5, leftX: 18, rightX: 65, glintOpacity: 1, glintY: 16 },
  connecting: { y: 15, height: 14, width: 13, rx: 7, leftX: 18, rightX: 65, glintOpacity: 0.7, glintY: 19 },
  listening: { y: 9.5, height: 24, width: 13.5, rx: 6.75, leftX: 17.75, rightX: 64.75, glintOpacity: 1, glintY: 15 },
  speaking: { y: 11, height: 21, width: 13, rx: 6.5, leftX: 18, rightX: 65, glintOpacity: 1, glintY: 16 },
  paused: { y: 21, height: 4.5, width: 14, rx: 2.25, leftX: 17.5, rightX: 64.5, glintOpacity: 0, glintY: 22 },
  panic: { y: 12, height: 18, width: 18, rx: 9, leftX: 16, rightX: 62, glintOpacity: 1, glintY: 18 },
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
  const eye = EYE_STATE[state];

  const faceBorderRadius =
    state === 'panic' ? '36px' : state === 'speaking' ? '46px' : '9999px';
  const faceScale =
    state === 'listening' ? 1.04 : state === 'paused' ? 0.96 : state === 'panic' ? 1.03 : 1;
  const faceRotate = state === 'panic' ? -2.5 : state === 'listening' ? 1 : 0;

  return (
    <div className={`relative flex items-center justify-center select-none ${sz.wrap}`}>
      {/* Cincin denyut reaktif */}
      <motion.div
        ref={ringRef}
        animate={{
          opacity: state === 'paused' ? 0.45 : 1,
          scale: state === 'panic' ? 1.15 : state === 'listening' ? 1.06 : 1,
        }}
        transition={SOFT_SPRING}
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

      {/* Wajah pill-face Sky Blue & White dengan morph & spring antar-state */}
      <motion.div
        ref={faceRef}
        animate={{
          borderRadius: faceBorderRadius,
          scale: faceScale,
          rotate: faceRotate,
        }}
        transition={RELAXED_SPRING}
        className={`relative z-10 flex items-center justify-center bg-white transition-[border-color,box-shadow] duration-300 motion-reduce:transition-none will-change-transform ${sz.face} ${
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
          {/* Mata kiri & kanan bermorfing halus dengan spring */}
          <motion.rect
            animate={{
              x: eye.leftX,
              y: eye.y,
              width: eye.width,
              height: eye.height,
              rx: eye.rx,
            }}
            transition={RELAXED_SPRING}
            fill="#0F172A"
          />
          <motion.circle
            cx={22.5}
            r={state === 'panic' ? 2.8 : 2.2}
            animate={{ cy: eye.glintY, opacity: eye.glintOpacity }}
            transition={RELAXED_SPRING}
            fill="#FFFFFF"
          />
          <motion.rect
            animate={{
              x: eye.rightX,
              y: eye.y,
              width: eye.width,
              height: eye.height,
              rx: eye.rx,
            }}
            transition={RELAXED_SPRING}
            fill="#0F172A"
          />
          <motion.circle
            cx={69.5}
            r={state === 'panic' ? 2.8 : 2.2}
            animate={{ cy: eye.glintY, opacity: eye.glintOpacity }}
            transition={RELAXED_SPRING}
            fill="#FFFFFF"
          />

          {/* Mulut bermorfing antara mode terbuka (speaking/panic) dan garis (smile/paused) */}
          <AnimatePresence mode="wait" initial={false}>
            {state === 'panic' || state === 'speaking' ? (
              <motion.rect
                key="mouth-open"
                ref={mouthRef}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: state === 'panic' ? 41 : 40,
                  y: state === 'panic' ? 29 : 30,
                  width: state === 'panic' ? 14 : 16,
                  height: state === 'panic' ? 16 : 12,
                  rx: state === 'panic' ? 8 : 6,
                  fill: state === 'panic' ? '#EF4444' : '#0F172A',
                }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={RELAXED_SPRING}
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              />
            ) : (
              <motion.path
                key="mouth-line"
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  d:
                    state === 'paused'
                      ? 'M 42 36 C 45 36 51 36 54 36'
                      : 'M 39 34 C 42 40 54 40 57 34',
                }}
                exit={{ opacity: 0 }}
                transition={RELAXED_SPRING}
                stroke="#0F172A"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            )}
          </AnimatePresence>
        </svg>
      </motion.div>
    </div>
  );
}
