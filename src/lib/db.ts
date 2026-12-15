'use client';

import Dexie, { type Table } from 'dexie';
import {
  normalizeLearnerLevel,
  type AiPersona,
  type DailyTargetMin,
  type HelpLang,
  type LearnerLevel,
  type SessionMode,
} from './schemas';

export type EvalStatus = 'pending_eval' | 'completed' | 'failed';

export interface LocalSpeakingSession {
  id: string;
  mode: SessionMode;
  topic: string;
  duration_sec: number;
  local_date: string;
  tz: string;
  vad_metrics_json: {
    speakingTimeSec: number;
    pauseCount: number;
    longestPauseSec: number;
  };
  transcript_json: Array<{ role: 'user' | 'assistant'; text: string; ts: number }>;
  eval_status: EvalStatus;
  overall_band: number | null;
  cefr_level: string | null;
  confidence: 'low' | 'medium' | 'high' | null;
  off_topic?: boolean;
  subscores_json: {
    fluency: number;
    lexical: number;
    grammar: number;
    coherence: number;
  } | null;
  feedback_json: {
    strengths: string[];
    areas_for_improvement: string[];
    corrections: Array<{ original: string; improved: string; reason: string }>;
    extracted_vocab: Array<{
      word: string;
      phonetic: string;
      meaning_id: string;
      example_sentence: string;
    }>;
    natural_upgrades?: Array<{
      original: string;
      natural: string;
      note_id: string;
    }>;
  } | null;
  model_version: string | null;
  prompt_version: string | null;
  created_at: string;
}

export interface LocalVocabItem {
  id: string;
  word: string;
  phonetic: string;
  meaning_id: string;
  example_sentence: string;
  source_session_id: string | null;
  interval_step: number;
  mastery_pct: number;
  next_review_at: string;
  created_at: string;
}

export interface UserPreferences {
  key: 'main';
  goal: string;
  level: LearnerLevel;
  interests?: string[];
  dailyTargetMin: DailyTargetMin;
  helpLang: HelpLang;
  persona: AiPersona;
  onboarded: boolean;
  privacyAccepted: boolean;
  updatedAt: string;
}

class NgocehinDB extends Dexie {
  speaking_sessions!: Table<LocalSpeakingSession, string>;
  vocab_items!: Table<LocalVocabItem, string>;
  user_prefs!: Table<UserPreferences, string>;

  constructor() {
    super('NgocehinDB');
    this.version(1).stores({
      speaking_sessions: 'id, local_date, eval_status, synced, created_at',
      vocab_items: 'id, &word, next_review_at, synced, created_at',
      user_prefs: 'key',
    });
    this.version(2).stores({
      speaking_sessions: 'id, mode, local_date, eval_status, created_at',
      vocab_items: 'id, &word, next_review_at, created_at',
      user_prefs: 'key',
    });
  }
}

export const db = new NgocehinDB();

let prefsCache: UserPreferences | null = null;

const DELETED_VOCAB_KEY = 'sp_deleted_vocab_ids';

export function getDeletedVocabIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DELETED_VOCAB_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function trackDeletedVocabId(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = new Set(getDeletedVocabIds());
    current.add(id);
    window.localStorage.setItem(DELETED_VOCAB_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage errors
  }
}

export function clearDeletedVocabIds(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DELETED_VOCAB_KEY);
  } catch {
    // ignore
  }
}

export async function clearLocalUserData(): Promise<void> {
  await db.transaction('rw', db.speaking_sessions, db.vocab_items, db.user_prefs, async () => {
    await Promise.all([
      db.speaking_sessions.clear(),
      db.vocab_items.clear(),
      db.user_prefs.clear(),
    ]);
  });
  prefsCache = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('sp_onboarded');
      window.localStorage.removeItem(DELETED_VOCAB_KEY);
      window.localStorage.removeItem('sp_last_sync_at');
    } catch {
      // ignore
    }
  }
}

function mirrorOnboarded(onboarded: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('sp_onboarded', onboarded ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function getUserPrefs(): Promise<UserPreferences> {
  if (prefsCache) {
    return { ...prefsCache };
  }

  const saved = await db.user_prefs.get('main');
  const resolved: UserPreferences = saved
    ? {
        key: 'main',
        goal: saved.goal || 'Ngobrol Santai',
        level: normalizeLearnerLevel(saved.level),
        interests: Array.isArray(saved.interests) ? saved.interests : [],
        dailyTargetMin: (saved.dailyTargetMin || 10) as DailyTargetMin,
        helpLang: saved.helpLang || 'id',
        persona: saved.persona || 'baik',
        onboarded: Boolean(saved.onboarded),
        privacyAccepted: Boolean(saved.privacyAccepted),
        updatedAt: saved.updatedAt || new Date().toISOString(),
      }
    : {
        key: 'main',
        goal: 'Ngobrol Santai',
        level: 'B1',
        interests: [],
        dailyTargetMin: 10,
        helpLang: 'id',
        persona: 'baik',
        onboarded: false,
        privacyAccepted: false,
        updatedAt: new Date().toISOString(),
      };

  prefsCache = resolved;
  mirrorOnboarded(resolved.onboarded);
  return { ...resolved };
}

export async function saveUserPrefs(prefs: Partial<Omit<UserPreferences, 'key'>>) {
  const current = await getUserPrefs();
  const next: UserPreferences = {
    ...current,
    ...prefs,
    key: 'main',
    updatedAt: new Date().toISOString(),
  };
  await db.user_prefs.put(next);
  prefsCache = next;
  mirrorOnboarded(next.onboarded);
  void import('./firebase').then((m) => m.pushPrefsToCloud(next)).catch(() => {});
}

export async function savePendingSession(params: {
  id: string;
  mode: SessionMode;
  topic: string;
  durationSec: number;
  vadMetrics: LocalSpeakingSession['vad_metrics_json'];
  transcript: LocalSpeakingSession['transcript_json'];
}): Promise<LocalSpeakingSession> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
  const record: LocalSpeakingSession = {
    id: params.id,
    mode: params.mode,
    topic: params.topic,
    duration_sec: Math.max(1, Math.round(params.durationSec)),
    local_date: getLocalDateString(),
    tz,
    vad_metrics_json: params.vadMetrics,
    transcript_json: params.transcript,
    eval_status: 'pending_eval',
    overall_band: null,
    cefr_level: null,
    confidence: null,
    subscores_json: null,
    feedback_json: null,
    model_version: null,
    prompt_version: null,
    created_at: new Date().toISOString(),
  };

  await db.speaking_sessions.put(record);
  void requestPersistentStorage();
  return record;
}

export async function applyEvaluationResult(
  sessionId: string,
  payload: {
    evaluation: {
      overall_band: number;
      cefr_level: string;
      confidence: 'low' | 'medium' | 'high';
      off_topic: boolean;
      subscores: { fluency: number; lexical: number; grammar: number; coherence: number };
      strengths: string[];
      areas_for_improvement: string[];
      corrections: Array<{ original: string; improved: string; reason: string }>;
      extracted_vocab: Array<{
        word: string;
        phonetic: string;
        meaning_id: string;
        example_sentence: string;
      }>;
      natural_upgrades?: Array<{
        original: string;
        natural: string;
        note_id: string;
      }>;
    };
    modelVersion: string;
    promptVersion: string;
  }
) {
  const ev = payload.evaluation;

  let insertedVocab: LocalVocabItem[] = [];

  await db.transaction('rw', db.speaking_sessions, db.vocab_items, async () => {
    await db.speaking_sessions.update(sessionId, {
      eval_status: 'completed',
      overall_band: ev.overall_band,
      cefr_level: ev.cefr_level,
      confidence: ev.confidence,
      off_topic: ev.off_topic,
      subscores_json: ev.subscores,
      feedback_json: {
        strengths: ev.strengths,
        areas_for_improvement: ev.areas_for_improvement,
        corrections: ev.corrections,
        extracted_vocab: ev.extracted_vocab,
        natural_upgrades: ev.natural_upgrades ?? [],
      },
      model_version: payload.modelVersion,
      prompt_version: payload.promptVersion,
    });

    const uniqueByWord = new Map<string, (typeof ev.extracted_vocab)[number]>();
    for (const item of ev.extracted_vocab) {
      const normalized = item.word.trim().toLowerCase();
      if (normalized && !uniqueByWord.has(normalized)) {
        uniqueByWord.set(normalized, item);
      }
    }

    const words = Array.from(uniqueByWord.keys());
    if (words.length === 0) return;

    const existing = await db.vocab_items.where('word').anyOf(words).toArray();
    const existingSet = new Set(existing.map((v) => v.word));

    const nowIso = new Date().toISOString();
    const toInsert: LocalVocabItem[] = [];
    for (const [word, item] of uniqueByWord) {
      if (existingSet.has(word)) continue;
      toInsert.push({
        id: crypto.randomUUID(),
        word,
        phonetic: item.phonetic || '',
        meaning_id: item.meaning_id,
        example_sentence: item.example_sentence,
        source_session_id: sessionId,
        interval_step: 0,
        mastery_pct: 10,
        next_review_at: nowIso,
        created_at: nowIso,
      });
    }

    if (toInsert.length > 0) {
      await db.vocab_items.bulkPut(toInsert);
      insertedVocab = toInsert;
    }
  });

  void Promise.all([
    db.speaking_sessions.get(sessionId),
    import('./firebase'),
  ])
    .then(([updatedSession, fb]) => {
      if (updatedSession) void fb.pushSessionToCloud(updatedSession);
      for (const item of insertedVocab) void fb.pushVocabToCloud(item);
    })
    .catch(() => {});
}

export async function markSessionEvalFailed(sessionId: string) {
  await db.speaking_sessions.update(sessionId, { eval_status: 'failed' });
}

export interface EvaluateAndSaveParams {
  sessionId?: string;
  mode: SessionMode;
  topic: string;
  durationSec: number;
  vadMetrics?: LocalSpeakingSession['vad_metrics_json'];
  transcript: Array<{ role: 'user' | 'assistant'; text: string; ts?: number; timestamp?: number }>;
  isRetry?: boolean;
}

export async function evaluateAndSaveSession(
  params: EvaluateAndSaveParams
): Promise<{ sessionId: string; ok: boolean; error?: string }> {
  const sessionId = params.sessionId || crypto.randomUUID();
  const durationSec = Math.max(1, Math.round(params.durationSec));
  const vadMetrics = params.vadMetrics ?? {
    speakingTimeSec: 0,
    pauseCount: 0,
    longestPauseSec: 0,
  };
  const transcript = params.transcript.map((t) => ({
    role: t.role,
    text: t.text,
    ts: t.ts ?? t.timestamp ?? Date.now(),
  }));

  if (!params.isRetry) {
    await savePendingSession({
      id: sessionId,
      mode: params.mode,
      topic: params.topic,
      durationSec,
      vadMetrics,
      transcript,
    });
  }

  try {
    const res = await fetch('/api/session/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: params.mode,
        topic: params.topic,
        durationSec,
        vadMetrics,
        transcript,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      await applyEvaluationResult(sessionId, json);
      return { sessionId, ok: true };
    }
    await markSessionEvalFailed(sessionId);
    return {
      sessionId,
      ok: false,
      error: json.error || 'Evaluasi gagal dijalankan.',
    };
  } catch {
    await markSessionEvalFailed(sessionId);
    return {
      sessionId,
      ok: false,
      error: 'Tidak dapat terhubung ke server. Cek koneksi internetmu lalu coba lagi.',
    };
  }
}

export async function getArcadeStats(): Promise<{
  totalRuns: number;
  bestBand: number | null;
}> {
  let totalRuns = 0;
  let bestBand: number | null = null;
  await db.speaking_sessions
    .where('mode')
    .notEqual('classic_chat')
    .each((s) => {
      totalRuns += 1;
      if (typeof s.overall_band === 'number') {
        bestBand = bestBand === null ? s.overall_band : Math.max(bestBand, s.overall_band);
      }
    });
  return { totalRuns, bestBand };
}

const LEITNER_INTERVAL_DAYS = [1, 3, 7, 14, 30];

export function computeNextVocabReview(
  item: Pick<LocalVocabItem, 'interval_step' | 'mastery_pct'>,
  remembered: boolean,
  now = Date.now()
): Pick<LocalVocabItem, 'interval_step' | 'mastery_pct' | 'next_review_at'> {
  if (remembered) {
    const interval_step = Math.min(LEITNER_INTERVAL_DAYS.length - 1, item.interval_step + 1);
    const days = LEITNER_INTERVAL_DAYS[interval_step];
    return {
      interval_step,
      mastery_pct: Math.min(100, item.mastery_pct + 35),
      next_review_at: new Date(now + days * 24 * 60 * 60 * 1000).toISOString(),
    };
  }
  return {
    interval_step: 0,
    mastery_pct: Math.max(10, item.mastery_pct - 15),
    next_review_at: new Date(now + 10 * 60 * 1000).toISOString(),
  };
}

export async function reviewVocabItem(id: string, remembered: boolean) {
  const item = await db.vocab_items.get(id);
  if (!item) return;
  const patch = computeNextVocabReview(item, remembered);
  await db.vocab_items.update(id, patch);
  void import('./firebase')
    .then((fb) => fb.pushVocabToCloud({ ...item, ...patch }))
    .catch(() => {});
}

export async function addManualVocabItem(input: {
  word: string;
  meaning_id: string;
  example_sentence?: string;
}): Promise<boolean> {
  const normalized = input.word.trim().toLowerCase();
  if (!normalized) return false;
  const existing = await db.vocab_items.where('word').equals(normalized).first();
  if (existing) return false;

  const nowIso = new Date().toISOString();
  const newItem: LocalVocabItem = {
    id: crypto.randomUUID(),
    word: normalized,
    phonetic: '',
    meaning_id: input.meaning_id.trim(),
    example_sentence: (input.example_sentence || '').trim(),
    source_session_id: null,
    interval_step: 0,
    mastery_pct: 10,
    next_review_at: nowIso,
    created_at: nowIso,
  };
  await db.vocab_items.add(newItem);
  void import('./firebase').then((fb) => fb.pushVocabToCloud(newItem)).catch(() => {});
  return true;
}

export async function deleteVocabItem(id: string) {
  await db.vocab_items.delete(id);
  void import('./firebase')
    .then(async (fb) => {
      if (!fb.getCurrentUser()) {
        trackDeletedVocabId(id);
        return;
      }
      await fb.deleteVocabFromCloud(id);
    })
    .catch(() => {
      trackDeletedVocabId(id);
    });
}
