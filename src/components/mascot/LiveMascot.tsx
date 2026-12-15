'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { JELLY_TAP, RELAXED_SPRING, SOFT_SPRING, WOBBLE_SPRING } from '@/lib/motion';
import {
  getMascotSkinStyle,
  getShopState,
  type MascotAccessoryId,
  type MascotSkinId,
} from '@/lib/shop';
import { playBounce } from '@/lib/sfx';

interface LiveMascotProps {
  state: 'idle' | 'connecting' | 'listening' | 'speaking' | 'paused' | 'panic';
  rmsRef?: React.MutableRefObject<number>;
  size?: 'sm' | 'md' | 'lg';
  darkBg?: boolean;
  skinOverride?: MascotSkinId;
  accessoryOverride?: MascotAccessoryId;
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
  skinOverride,
  accessoryOverride,
}: LiveMascotProps) {
  const ringRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const mouthRef = useRef<SVGRectElement>(null);
  const [equippedSkin, setEquippedSkin] = useState<MascotSkinId>('skin-sky');
  const [equippedAccessory, setEquippedAccessory] = useState<MascotAccessoryId>('acc-none');

  useEffect(() => {
    const syncCosmetics = () => {
      const shop = getShopState();
      setEquippedSkin(shop.equippedSkin);
      setEquippedAccessory(shop.equippedAccessory);
    };
    syncCosmetics();
    window.addEventListener('ngocehin:shop-updated', syncCosmetics);
    return () => window.removeEventListener('ngocehin:shop-updated', syncCosmetics);
  }, []);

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

  const activeSkin = skinOverride ?? equippedSkin;
  const activeAccessory = accessoryOverride ?? equippedAccessory;
  const skinStyle = getMascotSkinStyle(activeSkin);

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
              : `radial-gradient(circle, ${skinStyle.glowRgba} 0%, rgba(56,189,248,0) 70%)`,
        }}
      />

      {/* Wajah pill-face dengan skin & aksesori Shop + wobble saat diketuk */}
      <motion.div
        ref={faceRef}
        whileTap={JELLY_TAP}
        onTap={() => playBounce()}
        animate={{
          borderRadius: faceBorderRadius,
          scale: faceScale,
          rotate: faceRotate,
        }}
        transition={WOBBLE_SPRING}
        className={`relative z-10 flex cursor-pointer items-center justify-center bg-white transition-[border-color,box-shadow] duration-300 motion-reduce:transition-none will-change-transform ${sz.face} ${
          state === 'panic'
            ? 'border-red-500 shadow-[0_12px_28px_rgba(239,68,68,0.32)] animate-mascot-boop'
            : ''
        } ${state === 'connecting' ? 'animate-pulse' : ''}`}
        style={
          state === 'panic'
            ? undefined
            : {
                borderColor: skinStyle.borderHex,
                boxShadow: `0 12px 28px ${skinStyle.shadowRgba}`,
              }
        }
      >
        {/* Aksesori Topi / Mahkota / Headset di atas wajah */}
        {activeAccessory === 'acc-crown' && (
          <svg
            viewBox="0 0 60 32"
            className="pointer-events-none absolute -top-7 left-1/2 h-8 w-14 -translate-x-1/2 drop-shadow-sm"
            aria-hidden="true"
          >
            <path
              d="M6 27 L10 8 L22 18 L30 4 L38 18 L50 8 L54 27 Z"
              fill="#F59E0B"
              stroke="#B45309"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="30" cy="4" r="3" fill="#FDE047" />
            <circle cx="10" cy="8" r="2.5" fill="#FDE047" />
            <circle cx="50" cy="8" r="2.5" fill="#FDE047" />
          </svg>
        )}

        {activeAccessory === 'acc-grad' && (
          <svg
            viewBox="0 0 72 34"
            className="pointer-events-none absolute -top-7 left-1/2 h-8 w-16 -translate-x-1/2 drop-shadow-sm"
            aria-hidden="true"
          >
            <polygon points="36,3 68,14 36,24 4,14" fill="#1E293B" stroke="#0F172A" strokeWidth="2" />
            <path d="M18 19 L18 28 Q36 33 54 28 L54 19" fill="#334155" />
            <path d="M62 15 L62 28" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="62" cy="29" r="2.5" fill="#F59E0B" />
          </svg>
        )}

        {activeAccessory === 'acc-headset' && (
          <svg
            viewBox="0 0 120 70"
            className="pointer-events-none absolute -inset-x-3 -top-3.5 h-[calc(100%+14px)] w-[calc(100%+24px)]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M14 38 C14 10, 106 10, 106 38"
              stroke="#0284C7"
              strokeWidth="5.5"
              strokeLinecap="round"
            />
            <rect x="6" y="28" width="12" height="24" rx="6" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />
            <rect x="102" y="28" width="12" height="24" rx="6" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />
          </svg>
        )}

        <svg
          viewBox="0 0 96 52"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={sz.svg}
        >
          {/* Mata kiri & kanan */}
          <motion.rect
            animate={{
              x: eye.leftX,
              y: eye.y,
              width: eye.width,
              height: eye.height,
              rx: eye.rx,
            }}
            transition={RELAXED_SPRING}
            fill={skinStyle.eyeFill}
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
            fill={skinStyle.eyeFill}
          />
          <motion.circle
            cx={69.5}
            r={state === 'panic' ? 2.8 : 2.2}
            animate={{ cy: eye.glintY, opacity: eye.glintOpacity }}
            transition={RELAXED_SPRING}
            fill="#FFFFFF"
          />

          {/* Kacamata Cerdas */}
          {activeAccessory === 'acc-glasses' && (
            <g stroke="#0284C7" strokeWidth="2.8" fill="rgba(186,230,253,0.22)">
              <rect x="11" y="7" width="27" height="26" rx="8" />
              <rect x="58" y="7" width="27" height="26" rx="8" />
              <path d="M38 18 L58 18" strokeLinecap="round" fill="none" />
            </g>
          )}

          {/* Mulut terpusat di (48, 36) */}
          <g transform="translate(48, 36)">
            {state === 'panic' || state === 'speaking' ? (
              <motion.rect
                ref={mouthRef}
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  x: state === 'panic' ? -7 : -8,
                  y: state === 'panic' ? -8 : -6,
                  width: state === 'panic' ? 14 : 16,
                  height: state === 'panic' ? 16 : 12,
                  rx: state === 'panic' ? 7 : 6,
                  fill: state === 'panic' ? '#EF4444' : skinStyle.eyeFill,
                }}
                transition={RELAXED_SPRING}
              />
            ) : (
              <motion.path
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  d:
                    state === 'paused'
                      ? 'M -6 0 C -3 0 3 0 6 0'
                      : 'M -9 -2 C -6 4 6 4 9 -2',
                }}
                transition={RELAXED_SPRING}
                stroke={skinStyle.eyeFill}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            )}
          </g>
        </svg>
      </motion.div>
    </div>
  );
}
