'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import { JELLY_TAP, RELAXED_SPRING, SOFT_SPRING, WOBBLE_SPRING } from '@/lib/motion';
import {
  computeSpeechMorph,
  resolveMascotExpression,
  type MascotSize,
  type MascotState,
  type MouthVariant,
} from '@/lib/mascot';
import type { AiPersona } from '@/lib/schemas';
import {
  getPersonaMascotStyle,
  getShopState,
  type MascotAccessoryId,
} from '@/lib/shop';
import { playBounce } from '@/lib/sfx';

export interface LiveMascotProps {
  state: MascotState;
  persona?: AiPersona;
  rmsRef?: React.MutableRefObject<number>;
  size?: MascotSize;
  darkBg?: boolean;
  accessoryOverride?: MascotAccessoryId;
  previewBurstKey?: number;
  pttMode?: boolean;
  isPttActive?: boolean;
  onPttStart?: () => void;
  onPttEnd?: () => void;
  interactive?: boolean;
  onMascotTap?: () => void;
}

const SIZE_CLASSES: Record<
  MascotSize,
  { wrap: string; ring: string; face: string; svg: string; flame: string }
> = {
  sm: {
    wrap: 'py-3',
    ring: 'h-28 w-40',
    face: 'h-20 w-32 border-[5px]',
    svg: 'h-11 w-20',
    flame: '-top-5 h-10 w-28',
  },
  md: {
    wrap: 'py-6',
    ring: 'h-36 w-52',
    face: 'h-24 w-40 border-[6px]',
    svg: 'h-[56px] w-24',
    flame: '-top-7 h-12 w-36',
  },
  lg: {
    wrap: 'py-7',
    ring: 'h-40 w-56',
    face: 'h-28 w-44 border-[6px]',
    svg: 'h-16 w-28',
    flame: '-top-8 h-14 w-40',
  },
};

const MOUTH_PATHS: Record<Exclude<MouthVariant, 'speakSoft' | 'speakAngry'>, string> = {
  smile: 'M -9 -2 Q 0 5 9 -2',
  bigSmile: 'M -11 -3 Q 0 8.5 11 -3',
  neutralLine: 'M -7 0 Q 0 1 7 0',
  smirk: 'M -9 1.5 Q 1 4.5 10 -3',
  angryFrown: 'M -9 3 Q 0 -3.5 9 3',
  sleepy: 'M -6 0 Q 0 0 6 0',
  thinking: 'M -4.5 0 Q 0 0 4.5 0',
};

export function LiveMascot({
  state,
  persona = 'baik',
  rmsRef,
  size = 'md',
  darkBg = false,
  accessoryOverride,
  previewBurstKey = 0,
  pttMode = false,
  isPttActive = false,
  onPttStart,
  onPttEnd,
  interactive = true,
  onMascotTap,
}: LiveMascotProps) {
  const ringRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const mouthRef = useRef<SVGGElement>(null);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const smoothRmsRef = useRef<number>(0);

  const [equippedAccessory, setEquippedAccessory] = useState<MascotAccessoryId>('acc-none');
  const [isBlinking, setIsBlinking] = useState(false);
  const [saccade, setSaccade] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [tapReaction, setTapReaction] = useState(false);
  const [previewBurst, setPreviewBurst] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const syncCosmetics = () => {
      const shop = getShopState();
      setEquippedAccessory(shop.equippedAccessory);
    };
    syncCosmetics();
    window.addEventListener('ngocehin:shop-updated', syncCosmetics);
    return () => window.removeEventListener('ngocehin:shop-updated', syncCosmetics);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  // Trigger short ~1.4s preview burst when persona is switched in Shop/Onboarding
  useEffect(() => {
    if (previewBurstKey <= 0) return;
    setPreviewBurst(true);
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => {
      setPreviewBurst(false);
    }, 1400);
  }, [previewBurstKey]);

  // Safety cleanup so Push-to-Talk never gets stuck if pointer leaves/window blurs
  useEffect(() => {
    if (!pttMode || !isPttActive) return;
    const stop = () => onPttEnd?.();
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
    };
  }, [pttMode, isPttActive, onPttEnd]);

  const expr = useMemo(
    () =>
      resolveMascotExpression({
        state,
        persona,
        isPttActive,
        tapReaction,
        previewBurst,
      }),
    [state, persona, isPttActive, tapReaction, previewBurst]
  );

  // Natural randomized eye blinking (with occasional double blink)
  useEffect(() => {
    if (reducedMotion || state === 'paused' || expr.eyeShape === 'happyArc') {
      setIsBlinking(false);
      return;
    }

    let cancelled = false;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;
    let t3: ReturnType<typeof setTimeout> | null = null;

    const scheduleBlink = () => {
      const delay = 2300 + Math.random() * 2600;
      t1 = setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);
        t2 = setTimeout(() => {
          if (cancelled) return;
          setIsBlinking(false);
          if (Math.random() < 0.22) {
            t3 = setTimeout(() => {
              if (cancelled) return;
              setIsBlinking(true);
              t2 = setTimeout(() => {
                if (!cancelled) {
                  setIsBlinking(false);
                  scheduleBlink();
                }
              }, 120);
            }, 140);
          } else {
            scheduleBlink();
          }
        }, 135);
      }, delay);
    };

    scheduleBlink();
    return () => {
      cancelled = true;
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
      if (t3) clearTimeout(t3);
    };
  }, [reducedMotion, state, expr.eyeShape]);

  // Subtle organic gaze shifts while idle or listening
  useEffect(() => {
    if (reducedMotion || (state !== 'idle' && state !== 'listening')) {
      setSaccade({ x: 0, y: 0 });
      return;
    }

    let cancelled = false;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;

    const scheduleLook = () => {
      const waitMs = 2000 + Math.random() * 2400;
      t1 = setTimeout(() => {
        if (cancelled) return;
        const dx = (Math.random() - 0.5) * 4.2;
        const dy = (Math.random() - 0.5) * 2.0;
        setSaccade({ x: Number(dx.toFixed(2)), y: Number(dy.toFixed(2)) });
        t2 = setTimeout(() => {
          if (cancelled) return;
          setSaccade({ x: 0, y: 0 });
          scheduleLook();
        }, 950 + Math.random() * 700);
      }, waitMs);
    };

    scheduleLook();
    return () => {
      cancelled = true;
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [reducedMotion, state]);

  // Real-time RMS organic lip-sync + squash-and-stretch + reactive aura
  useEffect(() => {
    const resetStatic = () => {
      smoothRmsRef.current = 0;
      if (ringRef.current) {
        ringRef.current.style.transform =
          expr.isFiery && state === 'panic'
            ? 'scale(1.16)'
            : isPttActive
              ? 'scale(1.14)'
              : 'scale(1)';
      }
      if (faceRef.current) {
        faceRef.current.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
      }
      if (mouthRef.current) {
        mouthRef.current.style.transform = 'scale(1, 1)';
      }
    };

    if (
      reducedMotion ||
      !rmsRef ||
      (state !== 'speaking' && state !== 'listening' && state !== 'panic')
    ) {
      resetStatic();
      return;
    }

    let rafId = 0;
    const tick = () => {
      const rawRms = rmsRef.current || 0;
      const smoothed = smoothRmsRef.current * 0.62 + rawRms * 0.38;
      smoothRmsRef.current = smoothed;

      const morph = computeSpeechMorph(smoothed, expr.isFiery);

      if (ringRef.current) {
        const ringScale = isPttActive
          ? Math.max(1.12, morph.ringScale + 0.06)
          : morph.ringScale;
        ringRef.current.style.transform = `scale(${ringScale.toFixed(3)})`;
      }

      if (faceRef.current) {
        if (state === 'speaking' || state === 'panic') {
          faceRef.current.style.transform = `translate3d(0, ${morph.faceLiftY.toFixed(
            2
          )}px, 0) scale(${morph.faceScaleX.toFixed(3)}, ${morph.faceScaleY.toFixed(3)})`;
        } else {
          faceRef.current.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
        }
      }

      if (mouthRef.current && (state === 'speaking' || state === 'panic')) {
        mouthRef.current.style.transform = `scale(${morph.mouthScaleX.toFixed(
          3
        )}, ${morph.mouthScaleY.toFixed(3)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      resetStatic();
    };
  }, [reducedMotion, state, rmsRef, expr.isFiery, isPttActive]);

  const activePersona: AiPersona = state === 'panic' ? 'marah' : persona;
  const personaStyle = getPersonaMascotStyle(activePersona);
  const activeAccessory = accessoryOverride ?? equippedAccessory;
  const sz = SIZE_CLASSES[size];

  const triggerTapReaction = () => {
    if (!interactive) return;
    playBounce();
    setTapCount((c) => c + 1);
    setTapReaction(true);
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = setTimeout(() => {
      setTapReaction(false);
    }, 1150);
    onMascotTap?.();
  };

  // Eye geometry derived from expression + blinking
  const eyeDims = (() => {
    if (isBlinking || expr.eyeShape === 'closed') {
      return { y: 20.5, height: 3.5, width: 14, rx: 1.75, glintOpacity: 0, glintY: 22 };
    }
    if (expr.eyeShape === 'wide') {
      return { y: 11, height: 19, width: 18, rx: 9, glintOpacity: 1, glintY: 16.5 };
    }
    if (expr.eyeShape === 'angrySlant') {
      return { y: 13.5, height: 15.5, width: 14.5, rx: 5, glintOpacity: 0.95, glintY: 19 };
    }
    if (expr.eyeShape === 'smugHalf') {
      return { y: 15, height: 13, width: 14, rx: 6, glintOpacity: 0.9, glintY: 19 };
    }
    if (state === 'listening' || isPttActive) {
      return { y: 9.5, height: 24, width: 13.5, rx: 6.75, glintOpacity: 1, glintY: 15 };
    }
    if (state === 'connecting') {
      return { y: 14.5, height: 15, width: 13, rx: 6.5, glintOpacity: 0.75, glintY: 18.5 };
    }
    return { y: 11, height: 21, width: 13, rx: 6.5, glintOpacity: 1, glintY: 16 };
  })();

  const gazeX = expr.defaultGaze.x + (state === 'idle' || state === 'listening' ? saccade.x : 0);
  const gazeY = expr.defaultGaze.y + (state === 'idle' || state === 'listening' ? saccade.y : 0);

  const faceBorderRadius =
    expr.isFiery && (state === 'panic' || state === 'speaking')
      ? '34px'
      : state === 'speaking'
        ? '46px'
        : '9999px';

  const outerScale = isPttActive
    ? 0.94
    : state === 'listening'
      ? 1.04
      : state === 'paused'
        ? 0.96
        : state === 'panic'
          ? 1.03
          : 1;

  const outerRotate =
    state === 'panic'
      ? -2.5
      : expr.isFiery && state === 'speaking'
        ? -1.2
        : state === 'listening' || isPttActive
          ? 1
          : 0;

  const borderColor = personaStyle.borderHex;
  const boxShadow = expr.showEffect && expr.isFiery
    ? '0 14px 34px rgba(239,68,68,0.42), 0 0 22px rgba(249,115,22,0.34)'
    : isPttActive
      ? `0 0 0 5px ${personaStyle.glowRgba}, 0 14px 32px ${personaStyle.shadowRgba}`
      : darkBg
        ? `0 12px 32px ${personaStyle.glowRgba}`
        : `0 12px 28px ${personaStyle.shadowRgba}`;

  const auraBg = `radial-gradient(circle, ${personaStyle.glowRgba} 0%, rgba(56,189,248,0) 72%)`;

  const isMouthSpeaking =
    expr.mouthVariant === 'speakSoft' || expr.mouthVariant === 'speakAngry';

  return (
    <div className={`relative flex items-center justify-center select-none ${sz.wrap}`}>
      {/* Cincin denyut reaktif */}
      <motion.div
        ref={ringRef}
        animate={{
          opacity: state === 'paused' ? 0.45 : isPttActive || expr.showEffect ? 1 : 0.85,
          scale:
            state === 'panic'
              ? 1.16
              : isPttActive
                ? 1.15
                : state === 'listening'
                  ? 1.07
                  : 1,
        }}
        transition={SOFT_SPRING}
        className={`pointer-events-none absolute rounded-full will-change-transform ${sz.ring} ${
          state === 'panic' ? 'animate-pulse' : ''
        }`}
        style={{ background: auraBg }}
      />

      {/* Wrapper kepala + efek terpicu + aksesori */}
      <motion.div
        role={interactive || pttMode ? 'button' : undefined}
        tabIndex={interactive || pttMode ? 0 : undefined}
        aria-pressed={pttMode ? isPttActive : undefined}
        aria-label={
          pttMode
            ? isPttActive
              ? 'Sedang mendengarkan, lepas untuk mengirim suara'
              : 'Tekan dan tahan maskot untuk bicara'
            : interactive
              ? 'Ketuk maskot Ngocehin'
              : undefined
        }
        data-no-press
        whileTap={pttMode ? { scale: 0.94 } : interactive ? JELLY_TAP : undefined}
        animate={{
          scale: outerScale,
          rotate: outerRotate,
          y: state === 'idle' && !reducedMotion ? [0, -2.5, 0] : 0,
        }}
        transition={
          state === 'idle' && !reducedMotion
            ? {
                y: { repeat: Infinity, duration: 3.2, ease: 'easeInOut' },
                scale: WOBBLE_SPRING,
                rotate: WOBBLE_SPRING,
              }
            : WOBBLE_SPRING
        }
        onPointerDown={(e) => {
          if (!pttMode) return;
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            // ignore unsupported pointer capture
          }
          onPttStart?.();
        }}
        onPointerUp={() => {
          if (pttMode) onPttEnd?.();
        }}
        onPointerCancel={() => {
          if (pttMode) onPttEnd?.();
        }}
        onClick={() => {
          if (!pttMode) triggerTapReaction();
        }}
        onKeyDown={(e) => {
          if (pttMode) {
            if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
              e.preventDefault();
              onPttStart?.();
            }
          } else if (interactive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            triggerTapReaction();
          }
        }}
        onKeyUp={(e) => {
          if (pttMode && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onPttEnd?.();
          }
        }}
        onContextMenu={(e) => {
          if (pttMode) e.preventDefault();
        }}
        className={`relative flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#38BDF8]/40 ${
          pttMode ? 'touch-none cursor-pointer' : interactive ? 'cursor-pointer' : ''
        } ${expr.isAngrySpeech && !reducedMotion ? 'animate-angry-tremor' : ''}`}
      >
        {/* EFEK KHAS TERPICU (Hanya muncul saat speaking, panic, tap, atau preview) */}
        {expr.showEffect && activePersona === 'marah' && (
          <motion.svg
            viewBox="0 0 140 60"
            initial={{ opacity: 0, scale: 0.7, y: 10 }}
            animate={{
              opacity: 1,
              scale: expr.flameIntensity === 2 ? 1.08 : 0.96,
              y: expr.flameIntensity === 2 ? -2 : 1,
            }}
            transition={WOBBLE_SPRING}
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 z-0 -translate-x-1/2 overflow-visible ${sz.flame}`}
          >
            <g className={reducedMotion ? '' : 'animate-flame-flicker'}>
              <path
                d="M14 56 C10 40, 20 26, 28 16 C29 27, 35 30, 38 20 C44 10, 51 4, 56 18 C61 6, 70 2, 74 17 C79 6, 89 8, 94 22 C100 13, 108 17, 110 27 C118 22, 127 36, 126 56 Z"
                fill="#EF4444"
              />
              <path
                d="M22 56 C19 43, 27 31, 34 23 C36 31, 41 33, 45 25 C50 15, 57 12, 62 23 C67 11, 75 10, 79 23 C85 13, 93 16, 97 27 C103 21, 111 26, 116 56 Z"
                fill="#F97316"
              />
            </g>
            <g className={reducedMotion ? '' : 'animate-flame-inner'}>
              <path
                d="M32 56 C31 45, 38 35, 44 29 C47 36, 52 36, 56 27 C61 19, 68 18, 72 28 C76 20, 84 21, 88 32 C94 27, 102 36, 105 56 Z"
                fill="#FACC15"
              />
              <path
                d="M46 56 C46 47, 52 40, 57 35 C60 40, 65 40, 70 33 C75 40, 81 39, 85 45 C89 48, 91 52, 92 56 Z"
                fill="#FEF08A"
              />
            </g>
          </motion.svg>
        )}

        {expr.showEffect && activePersona === 'baik' && (
          <div
            key={`baik-fx-${tapCount}-${previewBurstKey}`}
            className="pointer-events-none absolute -inset-3 z-20"
            aria-hidden="true"
          >
            <Sparkles className="animate-twinkle-soft absolute -top-2 -right-1 h-5 w-5 text-[#0EA5E9]" />
            <svg
              viewBox="0 0 24 24"
              className="animate-twinkle-soft absolute -top-1 left-0 h-4 w-4 text-sky-400"
              fill="currentColor"
            >
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </div>
        )}

        {expr.showEffect && activePersona === 'netral' && (
          <div
            className="pointer-events-none absolute -inset-3 z-0 flex items-center justify-center"
            aria-hidden="true"
          >
            <div className="animate-zen-float absolute -top-3 right-1 flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-emerald-500" fill="currentColor">
                <path d="M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8Z" />
              </svg>
            </div>
            <span className="h-full w-full rounded-full border-2 border-emerald-400/45 animate-ping" />
          </div>
        )}

        {expr.showEffect && activePersona === 'sarkas' && (
          <div
            className="pointer-events-none absolute -inset-3 z-20"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="animate-zap-flicker absolute -top-3 right-0 h-6 w-6 text-violet-500"
              fill="currentColor"
            >
              <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />
            </svg>
            <svg
              viewBox="0 0 24 24"
              className="animate-zap-flicker absolute -top-2 left-1 h-4 w-4 text-purple-400"
              fill="currentColor"
            >
              <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />
            </svg>
          </div>
        )}

        {/* Badan wajah kapsul */}
        <motion.div
          ref={faceRef}
          animate={{
            borderRadius: faceBorderRadius,
          }}
          transition={WOBBLE_SPRING}
          className={`relative z-10 flex items-center justify-center bg-white transition-[border-color,box-shadow] duration-300 motion-reduce:transition-none will-change-transform ${
            sz.face
          } ${state === 'panic' ? 'animate-mascot-boop' : ''} ${
            state === 'connecting' ? 'animate-pulse' : ''
          }`}
          style={{
            borderColor,
            boxShadow,
          }}
        >
          {/* Aksesori Topi / Mahkota / Headset di z-20 */}
          {activeAccessory === 'acc-crown' && (
            <svg
              viewBox="0 0 60 32"
              className="pointer-events-none absolute -top-7 left-1/2 z-20 h-8 w-14 -translate-x-1/2 drop-shadow-sm"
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
              className="pointer-events-none absolute -top-7 left-1/2 z-20 h-8 w-16 -translate-x-1/2 drop-shadow-sm"
              aria-hidden="true"
            >
              <polygon
                points="36,3 68,14 36,24 4,14"
                fill="#1E293B"
                stroke="#0F172A"
                strokeWidth="2"
              />
              <path d="M18 19 L18 28 Q36 33 54 28 L54 19" fill="#334155" />
              <path
                d="M62 15 L62 28"
                stroke="#F59E0B"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="62" cy="29" r="2.5" fill="#FDE047" />
            </svg>
          )}

          {activeAccessory === 'acc-headset' && (
            <svg
              viewBox="0 0 120 70"
              className="pointer-events-none absolute -inset-x-3 -top-3.5 z-20 h-[calc(100%+14px)] w-[calc(100%+24px)]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M14 38 C14 10, 106 10, 106 38"
                stroke="#0284C7"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <rect
                x="6"
                y="28"
                width="12"
                height="24"
                rx="6"
                fill="#0F172A"
                stroke="#38BDF8"
                strokeWidth="2"
              />
              <rect
                x="102"
                y="28"
                width="12"
                height="24"
                rx="6"
                fill="#0F172A"
                stroke="#38BDF8"
                strokeWidth="2"
              />
            </svg>
          )}

          {/* SVG Wajah Bersih (Tanpa Alis & Pipi) */}
          <svg
            viewBox="0 -3 96 58"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className={sz.svg}
          >
            {/* Kelompok Mata + Lirikan Organik */}
            <motion.g
              animate={{ x: gazeX, y: gazeY }}
              transition={RELAXED_SPRING}
            >
              {expr.eyeShape === 'happyArc' ? (
                <>
                  <motion.path
                    d="M 17 22 Q 24.5 11 32 22"
                    stroke={personaStyle.eyeFill}
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={RELAXED_SPRING}
                  />
                  <motion.path
                    d="M 64 22 Q 71.5 11 79 22"
                    stroke={personaStyle.eyeFill}
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={RELAXED_SPRING}
                  />
                </>
              ) : (
                <>
                  <motion.rect
                    animate={{
                      x: expr.eyeShape === 'wide' ? 16 : 18,
                      y: eyeDims.y,
                      width: eyeDims.width,
                      height: eyeDims.height,
                      rx: eyeDims.rx,
                    }}
                    transition={isBlinking ? { duration: 0.08 } : RELAXED_SPRING}
                    fill={personaStyle.eyeFill}
                  />
                  <motion.circle
                    cx={expr.eyeShape === 'wide' ? 22 : 22.5}
                    r={state === 'panic' ? 2.8 : 2.2}
                    animate={{ cy: eyeDims.glintY, opacity: eyeDims.glintOpacity }}
                    transition={isBlinking ? { duration: 0.08 } : RELAXED_SPRING}
                    fill="#FFFFFF"
                  />
                  <motion.rect
                    animate={{
                      x: expr.eyeShape === 'wide' ? 62 : 65,
                      y: eyeDims.y,
                      width: eyeDims.width,
                      height: eyeDims.height,
                      rx: eyeDims.rx,
                    }}
                    transition={isBlinking ? { duration: 0.08 } : RELAXED_SPRING}
                    fill={personaStyle.eyeFill}
                  />
                  <motion.circle
                    cx={expr.eyeShape === 'wide' ? 68 : 69.5}
                    r={state === 'panic' ? 2.8 : 2.2}
                    animate={{ cy: eyeDims.glintY, opacity: eyeDims.glintOpacity }}
                    transition={isBlinking ? { duration: 0.08 } : RELAXED_SPRING}
                    fill="#FFFFFF"
                  />

                  {/* Potongan miring di atas mata untuk tatapan garang Marah (tanpa garis alis) */}
                  {expr.eyeShape === 'angrySlant' && !isBlinking && (
                    <>
                      <polygon points="16,10 35,17 35,10" fill="#FFFFFF" />
                      <polygon points="81,10 62,17 62,10" fill="#FFFFFF" />
                    </>
                  )}
                </>
              )}
            </motion.g>

            {/* Kacamata Cerdas */}
            {activeAccessory === 'acc-glasses' && (
              <g stroke="#0284C7" strokeWidth="2.8" fill="rgba(186,230,253,0.22)">
                <rect x="11" y="7" width="27" height="26" rx="8" />
                <rect x="58" y="7" width="27" height="26" rx="8" />
                <path d="M38 18 L58 18" strokeLinecap="round" fill="none" />
              </g>
            )}

            {/* Mulut terpusat di (48, 37) */}
            <g transform="translate(48, 37)">
              {isMouthSpeaking ? (
                <g ref={mouthRef} style={{ transformOrigin: '0px 0px' }}>
                  <motion.rect
                    initial={{ opacity: 0 }}
                    animate={{
                      opacity: 1,
                      x: expr.mouthVariant === 'speakAngry' ? -9.5 : -8,
                      y: expr.mouthVariant === 'speakAngry' ? -7.5 : -6,
                      width: expr.mouthVariant === 'speakAngry' ? 19 : 16,
                      height: expr.mouthVariant === 'speakAngry' ? 15 : 12,
                      rx: 6,
                      fill: expr.isFiery ? '#991B1B' : personaStyle.eyeFill,
                    }}
                    transition={RELAXED_SPRING}
                  />
                  {expr.mouthVariant === 'speakAngry' && (
                    <ellipse cx="0" cy="3.5" rx="5.5" ry="2.6" fill="#F87171" opacity={0.85} />
                  )}
                </g>
              ) : (
                <motion.path
                  initial={{ opacity: 0 }}
                  animate={{
                    opacity: 1,
                    d: MOUTH_PATHS[
                      expr.mouthVariant as Exclude<MouthVariant, 'speakSoft' | 'speakAngry'>
                    ],
                    stroke: expr.isFiery ? '#991B1B' : personaStyle.eyeFill,
                  }}
                  transition={RELAXED_SPRING}
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              )}
            </g>
          </svg>
        </motion.div>
      </motion.div>
    </div>
  );
}
