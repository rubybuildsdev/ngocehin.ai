'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Mic, Gamepad2, BookOpen, BarChart3, Loader2, WifiOff } from 'lucide-react';
import { getUserPrefs } from '@/lib/db';
import { subscribeAuthState, syncAllWithCloud } from '@/lib/firebase';
import { RELAXED_SPRING, TAB_TRANSITION } from '@/lib/motion';

const TABS = [
  { href: '/', label: 'Ngobrol', icon: Mic },
  { href: '/arcade', label: 'Arcade', icon: Gamepad2 },
  { href: '/vocab', label: 'Kosakata', icon: BookOpen },
  { href: '/progress', label: 'Progres', icon: BarChart3 },
];

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('sp_onboarded') === '1'
  );
  const [isOffline, setIsOffline] = useState(false);
  const syncedUidRef = useRef<string | null>(null);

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
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, [runCloudSync]);

  if (!ready) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0284C7]" />
      </div>
    );
  }

  return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-[#F8FAFC]">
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
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={TAB_TRANSITION}
          className="flex-1 px-4 pt-3"
        >
          {children}
        </motion.main>

        <nav
          aria-label="Navigasi utama"
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur"
        >
          <div className="mx-auto flex max-w-md items-center justify-around px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {TABS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center gap-1 rounded-xl px-4 py-1.5 text-[11px] font-semibold transition ${
                    active ? 'text-[#0284C7]' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="active-nav-pill"
                      transition={RELAXED_SPRING}
                      className="pointer-events-none absolute inset-0 rounded-xl bg-[#E0F2FE]/90"
                    />
                  )}
                  <Icon className="relative z-10 h-5 w-5" />
                  <span className="relative z-10">{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
  );
}
