'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { evaluateAndSaveSession, getUserPrefs } from '@/lib/db';
import { getCurrentUser, subscribeAuthState } from '@/lib/firebase';
import type { AiPersona, HelpLang, LearnerLevel } from '@/lib/schemas';
import { useGeminiLive } from '@/hooks/useGeminiLive';
import { useWakeLock } from '@/hooks/useWakeLock';
import { playFanfare } from '@/lib/sfx';

export type TopicItem = { id: string; en: string };

export interface QuotaSummary {
  remainingSec: number;
  limitSec: number;
  unlimited: boolean;
  blocked: boolean;
}

interface LiveSessionContextValue {
  topicItem: TopicItem | null;
  setTopicItem: (item: TopicItem | null) => void;
  topic: string;
  isFreeTalk: boolean;
  level: LearnerLevel;
  helpLang: HelpLang;
  persona: AiPersona;
  goal: string;
  interests: string[];
  pushToTalk: boolean;
  setPushToTalk: React.Dispatch<React.SetStateAction<boolean>>;
  showCaptions: boolean;
  setShowCaptions: React.Dispatch<React.SetStateAction<boolean>>;
  evaluating: boolean;
  minTurnsWarning: boolean;
  setMinTurnsWarning: React.Dispatch<React.SetStateAction<boolean>>;
  user: User | null;
  authReady: boolean;
  quotaReady: boolean;
  quotaInfo: QuotaSummary;
  refreshQuota: () => Promise<void>;
  refreshPrefs: () => Promise<void>;
  live: ReturnType<typeof useGeminiLive>;
  handleStart: () => Promise<void>;
  handleEndAndEvaluate: () => Promise<void>;
}

const LiveSessionContext = createContext<LiveSessionContextValue | null>(null);

export function LiveSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [topicItem, setTopicItem] = useState<TopicItem | null>(null);
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [persona, setPersona] = useState<AiPersona>('baik');
  const [goal, setGoal] = useState<string>('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [minTurnsWarning, setMinTurnsWarning] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [quotaReady, setQuotaReady] = useState(false);
  const [quotaInfo, setQuotaInfo] = useState<QuotaSummary>({
    remainingSec: 15 * 60,
    limitSec: 15 * 60,
    unlimited: false,
    blocked: false,
  });
  const sessionStartTsRef = useRef<number>(0);

  const isFreeTalk = topicItem === null;
  const topic = topicItem ? (helpLang === 'none' ? topicItem.en : topicItem.id) : 'Free Talk';

  const refreshPrefs = useCallback(async () => {
    const p = await getUserPrefs();
    setLevel(p.level);
    setHelpLang(p.helpLang);
    setPersona(p.persona || 'baik');
    setGoal(p.goal || 'Ngobrol Santai');
    setInterests(p.interests || []);
  }, []);

  const refreshQuota = useCallback(async () => {
    try {
      const idToken = await getCurrentUser()?.getIdToken().catch(() => null);
      const headers: Record<string, string> = {};
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch('/api/live/quota', { headers, cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<QuotaSummary>;
      if (typeof data.remainingSec === 'number') {
        setQuotaInfo({
          remainingSec: data.remainingSec,
          limitSec: typeof data.limitSec === 'number' ? data.limitSec : 15 * 60,
          unlimited: Boolean(data.unlimited),
          blocked: Boolean(data.blocked),
        });
        setQuotaReady(true);
      }
    } catch {
      // ignore network error
    }
  }, []);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) setPushToTalk(true);
    void refreshPrefs();
    const unsub = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void refreshQuota();
    });
    const onQuotaUpdated = () => void refreshQuota();
    window.addEventListener('ngocehin:quota-updated', onQuotaUpdated);
    return () => {
      unsub();
      window.removeEventListener('ngocehin:quota-updated', onQuotaUpdated);
    };
  }, [refreshPrefs, refreshQuota]);

  const live = useGeminiLive({
    mode: 'classic_chat',
    topic,
    level,
    helpLang,
    persona,
    goal,
    interests,
    pushToTalk,
  });

  useWakeLock(live.status === 'connected', () => {
    live.pauseSession();
  });

  const userTurnCount = live.transcript.filter((t) => t.role === 'user').length;

  useEffect(() => {
    if (userTurnCount >= 2 && minTurnsWarning) {
      setMinTurnsWarning(false);
    }
  }, [userTurnCount, minTurnsWarning]);

  const handleStart = useCallback(async () => {
    setMinTurnsWarning(false);
    sessionStartTsRef.current = Date.now();
    await live.startSession();
  }, [live]);

  const handleEndAndEvaluate = useCallback(async () => {
    if (userTurnCount < 2) {
      setMinTurnsWarning(true);
      router.push('/');
      return;
    }

    setMinTurnsWarning(false);
    const ended = live.endSession();
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - (sessionStartTsRef.current || Date.now())) / 1000)
    );

    setEvaluating(true);
    try {
      const result = await evaluateAndSaveSession({
        sessionId: ended.sessionId ?? undefined,
        mode: 'classic_chat',
        topic,
        durationSec,
        vadMetrics: ended.vadMetrics,
        transcript: ended.transcript,
      });
      await refreshQuota();
      playFanfare();
      router.push(`/results/${result.sessionId}`);
    } finally {
      setEvaluating(false);
    }
  }, [live, refreshQuota, router, topic, userTurnCount]);

  // Sinkronkan status sesi ke tombol Mic tengah di bottom nav
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('ngocehin:session-state', {
        detail: { status: live.status, evaluating },
      })
    );
  }, [live.status, evaluating]);

  // Dengarkan aksi dari tombol Mic tengah di bottom nav dari tab mana pun
  useEffect(() => {
    const onMicAction = () => {
      if (evaluating || live.status === 'connecting') return;
      if (live.status === 'idle' || live.status === 'error') {
        void handleStart();
      } else if (live.status === 'paused') {
        void live.resumeSession();
      } else if (live.status === 'connected' || live.status === 'reconnecting') {
        void handleEndAndEvaluate();
      }
    };
    window.addEventListener('ngocehin:mic-action', onMicAction);
    return () => window.removeEventListener('ngocehin:mic-action', onMicAction);
  }, [evaluating, handleEndAndEvaluate, handleStart, live]);

  return (
    <LiveSessionContext.Provider
      value={{
        topicItem,
        setTopicItem,
        topic,
        isFreeTalk,
        level,
        helpLang,
        persona,
        goal,
        interests,
        pushToTalk,
        setPushToTalk,
        showCaptions,
        setShowCaptions,
        evaluating,
        minTurnsWarning,
        setMinTurnsWarning,
        user,
        authReady,
        quotaReady,
        quotaInfo,
        refreshQuota,
        refreshPrefs,
        live,
        handleStart,
        handleEndAndEvaluate,
      }}
    >
      {children}
    </LiveSessionContext.Provider>
  );
}

export function useLiveSession() {
  const ctx = useContext(LiveSessionContext);
  if (!ctx) {
    throw new Error('useLiveSession must be used inside LiveSessionProvider');
  }
  return ctx;
}
