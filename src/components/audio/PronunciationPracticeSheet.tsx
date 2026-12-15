'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Play, Square, Volume2, Eye, EyeOff, RotateCcw, CheckCircle2 } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { playDing, playPop } from '@/lib/sfx';

export interface PronunciationTarget {
  text: string;
  meaningId?: string;
  phonetic?: string;
}

interface PronunciationPracticeSheetProps {
  open: boolean;
  target: PronunciationTarget | null;
  onClose: () => void;
  defaultBlindMode?: boolean;
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function speakSample(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore unsupported browsers
  }
}

export function PronunciationPracticeSheet({
  open,
  target,
  onClose,
  defaultBlindMode = false,
}: PronunciationPracticeSheetProps) {
  const [blindMode, setBlindMode] = useState(defaultBlindMode);
  const [revealed, setRevealed] = useState(!defaultBlindMode);
  const [recording, setRecording] = useState(false);
  const [userAudioUrl, setUserAudioUrl] = useState<string | null>(null);
  const [heardText, setHeardText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const cleanupRecording = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setRecording(false);
  };

  useEffect(() => {
    setBlindMode(defaultBlindMode);
    setRevealed(!defaultBlindMode);
    setHeardText('');
    setErrorMsg(null);
    setUserAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [target, open, defaultBlindMode]);

  useEffect(() => {
    if (!open) {
      cleanupRecording();
    }
    return () => {
      cleanupRecording();
    };
  }, [open]);

  const wordComparison = useMemo(() => {
    if (!target || !heardText.trim()) return null;
    const expected = target.text.trim().split(/\s+/).filter(Boolean);
    const spokenSet = new Set(normalizeWords(heardText));
    const items = expected.map((raw) => {
      const clean = normalizeWords(raw)[0] || '';
      return { raw, matched: Boolean(clean && spokenSet.has(clean)) };
    });
    const matchedCount = items.filter((i) => i.matched).length;
    const pct = expected.length > 0 ? Math.round((matchedCount / expected.length) * 100) : 0;
    return { items, pct };
  }, [target, heardText]);

  async function handleStartRecord() {
    if (!target || recording) return;
    setErrorMsg(null);
    setHeardText('');
    setUserAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Browser tidak mendukung perekaman mikrofon.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setUserAudioUrl(url);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      recorder.start();
      setRecording(true);
      playPop();

      // Optional live browser SpeechRecognition for instant word-match feedback
      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          continuous: boolean;
          onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          continuous: boolean;
          onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRec) {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (event) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const first = event.results[i]?.[0]?.transcript;
            if (first) parts.push(first);
          }
          setHeardText(parts.join(' ').trim());
        };
        rec.onerror = () => {};
        rec.start();
        recognitionRef.current = rec;
      }
    } catch {
      setErrorMsg('Izin mikrofon ditolak atau sedang dipakai aplikasi lain.');
      cleanupRecording();
    }
  }

  function handleStopRecord() {
    cleanupRecording();
    playDing();
  }

  function handlePlayOwnVoice() {
    if (!userAudioUrl) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(userAudioUrl);
    audioRef.current = audio;
    void audio.play().catch(() => {});
  }

  return (
    <BottomSheet
      open={open && Boolean(target)}
      onClose={() => {
        cleanupRecording();
        onClose();
      }}
      title={blindMode ? 'Dengar & Ulangi' : 'Coba Ucapkan & Bandingkan'}
    >
      {target && (
        <div className="flex flex-col gap-3.5">
          {/* Mode switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setBlindMode(false);
                setRevealed(true);
              }}
              className={`rounded-xl py-2 transition ${
                !blindMode ? 'bg-white text-[#0284C7] shadow-xs' : 'text-slate-600'
              }`}
            >
              Coba Ucapkan
            </button>
            <button
              type="button"
              onClick={() => {
                setBlindMode(true);
                setRevealed(false);
              }}
              className={`rounded-xl py-2 transition ${
                blindMode ? 'bg-white text-[#0284C7] shadow-xs' : 'text-slate-600'
              }`}
            >
              Dengar &amp; Ulangi
            </button>
          </div>

          {/* Target card */}
          <div className="rounded-2xl border border-[#BAE6FD] bg-[#F8FAFC] p-4 text-center">
            {revealed ? (
              <>
                <p className="text-lg font-extrabold leading-snug text-[#0F172A]">
                  {wordComparison
                    ? wordComparison.items.map((w, idx) => (
                        <span
                          key={`${w.raw}-${idx}`}
                          className={`mr-1.5 inline-block ${
                            w.matched ? 'text-emerald-600' : 'text-amber-600 underline decoration-dotted'
                          }`}
                        >
                          {w.raw}
                        </span>
                      ))
                    : target.text}
                </p>
                {target.phonetic && (
                  <p className="mt-1 text-xs text-slate-500">{target.phonetic}</p>
                )}
                {target.meaningId && (
                  <p className="mt-1 text-xs font-medium text-slate-600">{target.meaningId}</p>
                )}
              </>
            ) : (
              <div className="py-2">
                <p className="text-sm font-bold text-slate-700">
                  Dengarkan dulu, lalu tirukan tanpa melihat teks!
                </p>
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0284C7] shadow-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Intip Teks
                </button>
              </div>
            )}

            {blindMode && revealed && (
              <button
                type="button"
                onClick={() => setRevealed(false)}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-slate-500"
              >
                <EyeOff className="h-3 w-3" />
                Sembunyikan Teks
              </button>
            )}
          </div>

          {/* Compare audio buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => speakSample(target.text)}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/70 py-3 text-xs font-extrabold text-[#0369A1] active:scale-[0.98] transition"
            >
              <Volume2 className="h-4 w-4" />
              Suara Contoh
            </button>

            <button
              type="button"
              disabled={!userAudioUrl || recording}
              onClick={handlePlayOwnVoice}
              className={`flex items-center justify-center gap-1.5 rounded-2xl border py-3 text-xs font-extrabold transition ${
                userAudioUrl && !recording
                  ? 'border-violet-200 bg-violet-50 text-violet-700 active:scale-[0.98]'
                  : 'border-slate-200 bg-slate-50 text-slate-400'
              }`}
            >
              <Play className="h-4 w-4" />
              Suara Kamu
            </button>
          </div>

          {/* Recognition result */}
          {wordComparison && (
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Kejelasan kata: {wordComparison.pct}%
              </span>
              <span className="text-[11px] text-slate-600">
                Terdengar: &ldquo;{heardText}&rdquo;
              </span>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {errorMsg}
            </p>
          )}

          {/* Record button */}
          <button
            type="button"
            onClick={() => (recording ? handleStopRecord() : void handleStartRecord())}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-md transition active:scale-[0.98] ${
              recording ? 'bg-rose-600 animate-pulse' : 'bg-[#0284C7]'
            }`}
          >
            {recording ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                Berhenti Rekam
              </>
            ) : userAudioUrl ? (
              <>
                <RotateCcw className="h-4 w-4" />
                Rekam Ulang
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" />
                Rekam &amp; Ucapkan
              </>
            )}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
