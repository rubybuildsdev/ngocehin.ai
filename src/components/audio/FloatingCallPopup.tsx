'use client';

import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { GripHorizontal, Infinity as InfinityIcon, Maximize2, Mic, MicOff, PhoneOff } from 'lucide-react';
import { RELAXED_SPRING } from '@/lib/motion';
import { useLiveSession } from '@/components/audio/LiveSessionProvider';

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function FloatingCallPopup() {
  const pathname = usePathname();
  const router = useRouter();
  const { live, evaluating, handleEndAndEvaluate, persona, quotaInfo } = useLiveSession();

  const isActive =
    live.status === 'connected' ||
    live.status === 'reconnecting' ||
    live.status === 'connecting' ||
    live.status === 'paused' ||
    evaluating;

  const showPopup = pathname !== '/' && isActive;

  return (
    <AnimatePresence>
      {showPopup && (
        <motion.div
          key="floating-call-popup"
          drag
          dragMomentum={false}
          dragElastic={0.12}
          initial={{ opacity: 0, scale: 0.9, y: -16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: -16 }}
          transition={RELAXED_SPRING}
          className="fixed right-4 top-4 z-50 w-64 cursor-grab touch-none rounded-3xl border border-[#BAE6FD] bg-white/95 p-3 shadow-[0_14px_34px_rgba(2,132,199,0.22)] backdrop-blur-md active:cursor-grabbing"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 bg-white ${
                  persona === 'marah' ? 'border-rose-500' : 'border-[#38BDF8]'
                }`}
              >
                <span className="flex gap-1">
                  <span className="h-2 w-1 rounded-full bg-[#0F172A]" />
                  <span className="h-2 w-1 rounded-full bg-[#0F172A]" />
                </span>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-[#0F172A]">
                  {evaluating
                    ? 'Menilai sesi...'
                    : live.status === 'paused'
                      ? 'Sesi dijeda'
                      : live.isAiSpeaking
                        ? 'Ngocehin bicara'
                        : 'Mendengarkan'}
                </p>
                <p className="flex items-center gap-1 text-[11px] font-bold text-[#0284C7]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {live.isUnlimited || quotaInfo.unlimited ? (
                    <>
                      <InfinityIcon className="h-3 w-3" />
                      {formatTime(live.elapsedSec)}
                    </>
                  ) : (
                    formatTime(live.remainingSec)
                  )}
                </p>
              </div>
            </div>
            <GripHorizontal className="h-4 w-4 shrink-0 text-slate-400" />
          </div>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={live.toggleMute}
              aria-label={live.isMuted ? 'Nyalakan mikrofon' : 'Bisukan mikrofon'}
              className={`flex h-9 w-9 items-center justify-center rounded-2xl border text-xs font-bold transition ${
                live.isMuted
                  ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {live.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => router.push('/')}
              className="flex flex-1 items-center justify-center gap-1 rounded-2xl bg-[#E0F2FE] py-2 text-xs font-extrabold text-[#0369A1] hover:bg-[#BAE6FD]/60"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Buka
            </button>

            <button
              type="button"
              onClick={() => void handleEndAndEvaluate()}
              aria-label="Selesai dan nilai"
              className="flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-600 text-white shadow-xs"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
