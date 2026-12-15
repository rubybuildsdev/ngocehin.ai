'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Mic,
  Gamepad2,
  BookOpen,
  BarChart3,
  Loader2,
  WifiOff,
  PhoneOff,
  Play,
  Compass,
} from 'lucide-react';
import { getUserPrefs } from '@/lib/db';
import { subscribeAuthState, syncAllWithCloud } from '@/lib/firebase';
import { RELAXED_SPRING, TAB_TRANSITION } from '@/lib/motion';
import { LiveSessionProvider } from '@/components/audio/LiveSessionProvider';
import { FloatingCallPopup } from '@/components/audio/FloatingCallPopup';

const TABS = [
  { href: '/learn', label: 'Belajar', icon: Compass },
  { href: '/arcade', label: 'Arcade', icon: Gamepad2 },
  { href: '/vocab', label: 'Kosakata', icon: BookOpen },
  { href: '/progress', label: 'Progres', icon: BarChart3 },
];

const TAB_ORDER = ['/learn', '/arcade', '/', '/vocab', '/progress'];

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('sp_onboarded') === '1'
  );
  const [isOffline, setIsOffline] = useState(false);
  const [liveState, setLiveState] = useState<{ status: string; evaluating: boolean }>({
    status: 'idle',
    evaluating: false,
  });
  const syncedUidRef = useRef<string | null>(null);
  const prevIdxRef = useRef<number>(TAB_ORDER.indexOf(pathname));
  const currentIdx = TAB_ORDER.indexOf(pathname);
  const slideDir =
    currentIdx === -1 || prevIdxRef.current === -1 || currentIdx === prevIdxRef.current
      ? 0
      : currentIdx > prevIdxRef.current
        ? 1
        : -1;

  useEffect(() => {
    if (currentIdx !== -1) {
      prevIdxRef.current = currentIdx;
    }
  }, [currentIdx]);

  const runCloudSync = useCallback(async (uid: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      await syncAllWithCloud(uid);
      window.dispatchEvent(new CustomEvent('ngocehin:synced'));
    } catch {
      // ignore offline/transient sync errors
    }
  }, []);

  // Verifikasi status onboarding dari IndexedDB tanpa memblokir render awal user lama
  useEffect(() => {
    let active = true;
    void getUserPrefs().then((prefs) => {
      if (!active) return;
      if (!prefs.onboarded) {
        setReady(false);
        router.replace('/onboarding');
        return;
      }
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [router]);

  // Subscribe auth & auto-sync saat login atau online kembali
  useEffect(() => {
    return subscribeAuthState((nextUser) => {
      if (nextUser && syncedUidRef.current !== nextUser.uid) {
        syncedUidRef.current = nextUser.uid;
        void runCloudSync(nextUser.uid);
      } else if (!nextUser) {
        syncedUidRef.current = null;
      }
    });
  }, [runCloudSync]);

  // Deteksi status offline untuk UX PWA & sync saat kembali online
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!navigator.onLine);
    const goOffline = () => setIsOffline(true);
    const goOnline = () => {
      setIsOffline(false);
      if (syncedUidRef.current) void runCloudSync(syncedUidRef.current);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    const onSessionState = (e: Event) => {
      const detail = (e as CustomEvent<{ status: string; evaluating: boolean }>).detail;
      if (detail) setLiveState(detail);
    };
    window.addEventListener('ngocehin:session-state', onSessionState);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('ngocehin:session-state', onSessionState);
    };
  }, [runCloudSync]);

  function handleCenterMicClick() {
    if (liveState.evaluating || liveState.status === 'connecting') return;
    const isSessionOngoing =
      liveState.status === 'connected' ||
      liveState.status === 'reconnecting' ||
      liveState.status === 'paused';
    if (pathname !== '/' && !isSessionOngoing) {
      router.push('/');
      return;
    }
    window.dispatchEvent(new CustomEvent('ngocehin:mic-action'));
  }

  if (!ready) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0284C7]" />
      </div>
    );
  }

  return (
    <LiveSessionProvider>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-[#F8FAFC]">
        <FloatingCallPopup />
        <AnimatePresence initial={false}>
          {isOffline && (
            <motion.div
              key="offline-banner"
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              transition={TAB_TRANSITION}
              className="overflow-hidden bg-[#0F172A]"
            >
              <div className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-sky-200">
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                <span>Mode offline: Kosakata &amp; Riwayat tetap bisa dibuka.</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, x: slideDir * 44, y: 6, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22, mass: 0.85 }}
          className="flex-1 overflow-x-clip px-4 pt-3"
        >
          {children}
        </motion.main>

        <nav aria-label="Navigasi utama" className="fixed bottom-0 left-0 right-0 z-30">
          <div className="relative mx-auto max-w-md">
            {/* Lengkungan SVG ke bawah (concave cradle) mengikuti lekuk tombol tengah */}
            <svg
              viewBox="0 0 400 78"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-2.5 h-[calc(100%+0.625rem)] w-full drop-shadow-[0_-4px_14px_rgba(15,23,42,0.06)]"
            >
              <path
                d="M 0 10 L 146 10 C 166 10, 174 44, 200 44 C 226 44, 234 10, 254 10 L 400 10 L 400 78 L 0 78 Z"
                fill="#FFFFFF"
              />
              <path
                d="M 0 10 L 146 10 C 166 10, 174 44, 200 44 C 226 44, 234 10, 254 10 L 400 10"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="1.2"
              />
            </svg>

            <div className="relative z-10 grid grid-cols-5 items-center px-2 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              {TABS.slice(0, 2).map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[11px] font-semibold transition active:scale-90 ${
                      active ? 'text-[#0284C7]' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <AnimatePresence>
                      {active && (
                        <motion.span
                          key={`pill-${href}`}
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                          className="pointer-events-none absolute inset-0 flex flex-col items-center rounded-2xl border border-[#BAE6FD]/80 bg-gradient-to-b from-[#E0F2FE] to-[#BAE6FD]/40 shadow-xs"
                        >
                          <span className="h-0.5 w-5 rounded-full bg-[#0284C7]" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <motion.span
                      animate={{
                        y: active ? -2 : 0,
                        scale: active ? [1, 1.18, 1.08] : 1,
                        rotate: active ? [0, -7, 5, 0] : 0,
                      }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                      className="relative z-10"
                    >
                      <Icon className="h-5 w-5" />
                    </motion.span>
                    <span className="relative z-10">{label}</span>
                  </Link>
                );
              })}

              {/* Tombol Mic Utama di Tengah Lengkungan Bottom Nav */}
              {(() => {
                const centerLabel = liveState.evaluating
                  ? 'Menilai'
                  : liveState.status === 'connecting'
                    ? 'Sambung'
                    : liveState.status === 'connected' || liveState.status === 'reconnecting'
                      ? 'Selesai'
                      : liveState.status === 'paused'
                        ? 'Lanjut'
                        : pathname === '/'
                          ? 'Mulai'
                          : 'Ngobrol';
                return (
                  <div className="relative z-20 flex flex-col items-center justify-center">
                    <motion.button
                      type="button"
                      onClick={handleCenterMicClick}
                      disabled={liveState.evaluating || liveState.status === 'connecting'}
                      whileTap={{ scale: 0.9 }}
                      whileHover={{ scale: 1.04 }}
                      transition={RELAXED_SPRING}
                      aria-label={
                        liveState.status === 'connected' || liveState.status === 'reconnecting'
                          ? 'Selesai dan nilai sesi'
                          : liveState.status === 'paused'
                            ? 'Lanjutkan sesi'
                            : centerLabel
                      }
                      className={`-mt-6 flex h-13 w-13 items-center justify-center rounded-full text-white ring-4 ring-white transition-colors ${
                        liveState.status === 'connected' || liveState.status === 'reconnecting'
                          ? 'bg-rose-600 shadow-[0_8px_20px_rgba(225,29,72,0.36)]'
                          : liveState.evaluating
                            ? 'bg-[#0F172A] shadow-md'
                            : pathname === '/'
                              ? 'bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] shadow-[0_8px_20px_rgba(2,132,199,0.38)]'
                              : 'bg-gradient-to-br from-[#38BDF8] to-[#0284C7] shadow-[0_8px_20px_rgba(2,132,199,0.28)]'
                      }`}
                    >
                      {liveState.evaluating || liveState.status === 'connecting' ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : liveState.status === 'connected' || liveState.status === 'reconnecting' ? (
                        <PhoneOff className="h-6 w-6" />
                      ) : liveState.status === 'paused' ? (
                        <Play className="h-6 w-6 fill-current" />
                      ) : (
                        <Mic className="h-6 w-6" />
                      )}
                    </motion.button>
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={centerLabel}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className={`mt-1 text-[10px] font-extrabold ${
                          liveState.status === 'connected' || liveState.status === 'reconnecting'
                            ? 'text-rose-600'
                            : 'text-[#0284C7]'
                        }`}
                      >
                        {centerLabel}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                );
              })()}

              {TABS.slice(2).map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[11px] font-semibold transition active:scale-90 ${
                      active ? 'text-[#0284C7]' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <AnimatePresence>
                      {active && (
                        <motion.span
                          key={`pill-${href}`}
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                          className="pointer-events-none absolute inset-0 flex flex-col items-center rounded-2xl border border-[#BAE6FD]/80 bg-gradient-to-b from-[#E0F2FE] to-[#BAE6FD]/40 shadow-xs"
                        >
                          <span className="h-0.5 w-5 rounded-full bg-[#0284C7]" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <motion.span
                      animate={{
                        y: active ? -2 : 0,
                        scale: active ? [1, 1.18, 1.08] : 1,
                        rotate: active ? [0, -7, 5, 0] : 0,
                      }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                      className="relative z-10"
                    >
                      <Icon className="h-5 w-5" />
                    </motion.span>
                    <span className="relative z-10">{label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
      </div>
    </LiveSessionProvider>
  );
}
