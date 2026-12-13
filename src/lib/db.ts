'use client';

import Dexie, { type Table } from 'dexie';
import {
  normalizeLearnerLevel,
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
  } | null;
  model_version: string | null;
  prompt_version: string | null;
  synced: boolean;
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
  synced: boolean;
  created_at: string;
}

export interface UserPreferences {
  key: 'main';
  goal: string;
  level: LearnerLevel;
  interests?: string[];
  dailyTargetMin: DailyTargetMin;
  helpLang: HelpLang;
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
  }
}

export const db = new NgocehinDB();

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
  const saved = await db.user_prefs.get('main');
  if (saved) {
    return {
      ...saved,
      level: normalizeLearnerLevel(saved.level),
      dailyTargetMin: (saved.dailyTargetMin || 10) as DailyTargetMin,
    };
  }
  return {
    key: 'main',
    goal: 'Ngobrol Santai',
    level: 'B1',
    interests: [],
    dailyTargetMin: 10,
    helpLang: 'id',
    onboarded: false,
    privacyAccepted: false,
    updatedAt: new Date().toISOString(),
  };
}

export async function saveUserPrefs(prefs: Partial<Omit<UserPreferences, 'key'>>) {
  const current = await getUserPrefs();
  await db.user_prefs.put({
    ...current,
    ...prefs,
    key: 'main',
    updatedAt: new Date().toISOString(),
  });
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
    synced: false,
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
    };
    modelVersion: string;
    promptVersion: string;
  }
) {
  const ev = payload.evaluation;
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
    },
    model_version: payload.modelVersion,
    prompt_version: payload.promptVersion,
    synced: false,
  });

  const nowIso = new Date().toISOString();
  for (const item of ev.extracted_vocab) {
    const normalized = item.word.trim().toLowerCase();
    if (!normalized) continue;
    const existing = await db.vocab_items.where('word').equals(normalized).first();
    if (!existing) {
      await db.vocab_items.add({
        id: crypto.randomUUID(),
        word: normalized,
        phonetic: item.phonetic || '',
        meaning_id: item.meaning_id,
        example_sentence: item.example_sentence,
        source_session_id: sessionId,
        interval_step: 0,
        mastery_pct: 10,
        next_review_at: nowIso,
        synced: false,
        created_at: nowIso,
      });
    }
  }
}

export async function markSessionEvalFailed(sessionId: string) {
  await db.speaking_sessions.update(sessionId, { eval_status: 'failed' });
}

const LEITNER_INTERVAL_DAYS = [1, 3, 7, 14, 30];

export async function reviewVocabItem(id: string, remembered: boolean) {
  const item = await db.vocab_items.get(id);
  if (!item) return;

  const now = Date.now();
  if (remembered) {
    const nextStep = Math.min(LEITNER_INTERVAL_DAYS.length - 1, item.interval_step + 1);
    const days = LEITNER_INTERVAL_DAYS[nextStep];
    await db.vocab_items.update(id, {
      interval_step: nextStep,
      mastery_pct: Math.min(100, item.mastery_pct + 20),
      next_review_at: new Date(now + days * 24 * 60 * 60 * 1000).toISOString(),
      synced: false,
    });
  } else {
    await db.vocab_items.update(id, {
      interval_step: 0,
      mastery_pct: Math.max(10, item.mastery_pct - 15),
      next_review_at: new Date(now + 10 * 60 * 1000).toISOString(),
      synced: false,
    });
  }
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
  await db.vocab_items.add({
    id: crypto.randomUUID(),
    word: normalized,
    phonetic: '',
    meaning_id: input.meaning_id.trim(),
    example_sentence: (input.example_sentence || '').trim(),
    source_session_id: null,
    interval_step: 0,
    mastery_pct: 10,
    next_review_at: nowIso,
    synced: false,
    created_at: nowIso,
  });
  return true;
}

export async function deleteVocabItem(id: string) {
  await db.vocab_items.delete(id);
}
