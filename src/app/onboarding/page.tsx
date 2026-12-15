'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Clock,
  Cloud,
  Flame,
  GraduationCap,
  MessageCircle,
  Mic,
  Plane,
  RotateCcw,
  Scale,
  ShieldCheck,
  Smile,
  Zap,
} from 'lucide-react';
import { getUserPrefs, saveUserPrefs } from '@/lib/db';
import {
  getCurrentUser,
  isFirebaseConfigured,
  signInWithGoogle,
  syncAllWithCloud,
} from '@/lib/firebase';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { LEVEL_TEST_MODES, type LevelTestDuration } from '@/lib/level-test';
import { normalizeLearnerLevel, type AiPersona, type DailyTargetMin, type HelpLang, type LearnerLevel } from '@/lib/schemas';

const WELCOME_WORDS = ['Hey!', "Let's", 'yap', 'in', 'English!'];

const MASCOT_REACTIONS = [
  'Hehe, siap ngoceh!',
  'Santai aja, salah itu wajar!',
  'Yuk latihan bareng!',
];

const GOALS = [
  { value: 'Ngobrol Santai', label: 'Ngobrol Santai', desc: 'Percakapan harian biar makin luwes', icon: MessageCircle },
  { value: 'Kerja & Wawancara', label: 'Kerja & Wawancara', desc: 'Meeting, presentasi, dan interview', icon: Briefcase },
  { value: 'Persiapan IELTS', label: 'Persiapan IELTS', desc: 'Latihan speaking dan estimasi band', icon: GraduationCap },
  { value: 'Traveling', label: 'Traveling', desc: 'Obrolan praktis saat bepergian', icon: Plane },
];

const ONBOARDING_DRAFT_KEY = 'ngocehin_onboarding_draft_v1';

const PERSONAS: Array<{
  value: AiPersona;
  label: string;
  badge: string;
  desc: string;
  sample: string;
  icon: typeof Smile;
  accent: string;
}> = [
  {
    value: 'baik',
    label: 'Baik',
    badge: 'Ramah & Sabar',
    desc: 'Menyemangati dan mengoreksi kesalahan dengan lembut.',
    sample: '"Santai aja! You can say: I went there yesterday."',
    icon: Smile,
    accent: 'text-[#0284C7] bg-[#E0F2FE]',
  },
  {
    value: 'netral',
    label: 'Netral',
    badge: 'Objektif & Lugas',
    desc: 'Seperti penguji IELTS atau interviewer profesional, tanpa basa-basi.',
    sample: '"Noted. You can say: My main responsibility was..."',
    icon: Scale,
    accent: 'text-slate-700 bg-slate-100',
  },
  {
    value: 'sarkas',
    label: 'Sarkas',
    badge: 'Pedas & Jenaka',
    desc: 'Suka menyindir kesalahan dan jawaban singkatmu secara blak-blakan.',
    sample: '"Two words? Truly Shakespeare. You can say: ..."',
    icon: Zap,
    accent: 'text-amber-700 bg-amber-100',
  },
  {
    value: 'marah',
    label: 'Marah',
    badge: 'Galak & Tegas',
    desc: 'Gaya pelatih keras yang tidak sabaran kalau kamu malas atau salah.',
    sample: '"Seriously?! Stop speaking Indonesian! You can say: ..."',
    icon: Flame,
    accent: 'text-rose-700 bg-rose-100',
  },
];

const INTEREST_OPTIONS = [
  'Film & serial',
  'Musik',
  'Traveling',
  'Bisnis & karier',
  'Teknologi',
  'Olahraga',
  'Game',
  'Kuliner',
  'Fesyen',
  'Sains',
  'Buku',
  'Psikologi',
  'Keuangan',
];

interface DemoSample {
  beforeErr: string;
  errWord: string;
  afterErr: string;
  replyParts: Array<{ text: string; highlight?: boolean }>;
}

const DEMO_SAMPLES: DemoSample[] = [
  {
    beforeErr: 'I ',
    errWord: 'go',
    afterErr: ' to cinema yesterday',
    replyParts: [
      { text: 'Almost! I ' },
      { text: 'went', highlight: true },
      { text: ' to ' },
      { text: 'the', highlight: true },
      { text: ' cinema. So, what did you watch?' },
    ],
  },
  {
    beforeErr: 'I ',
    errWord: 'very like',
    afterErr: ' iced coffee in the morning',
    replyParts: [
      { text: 'Nice! Try: I ' },
      { text: 'really like', highlight: true },
      { text: ' iced coffee. Do you make it at home?' },
    ],
  },
  {
    beforeErr: 'Yesterday I ',
    errWord: 'am',
    afterErr: ' super tired after work',
    replyParts: [
      { text: 'Good! Yesterday I ' },
      { text: 'was', highlight: true },
      { text: ' super tired. How did you relax?' },
    ],
  },
];

// 4-point Y coordinates along X = [18, 98, 178, 254]
const CURVE_POINTS: Record<DailyTargetMin, [number, number, number, number]> = {
  5: [100, 96, 86, 76],
  10: [100, 92, 74, 58],
  15: [100, 86, 60, 38],
  30: [100, 78, 44, 18],
};

const TARGET_META: Record<
  DailyTargetMin,
  { label: string; headline: string; sub: string; mood: 'calm' | 'happy' | 'star' }
> = {
  5: {
    label: '5 menit',
    headline: 'Santai tapi rutin!',
    sub: '5 menit sehari · 2,5 jam sebulan',
    mood: 'calm',
  },
  10: {
    label: '10 menit',
    headline: 'Mulai kerasa!',
    sub: '10 menit sehari · 5 jam sebulan',
    mood: 'happy',
  },
  15: {
    label: '15 menit',
    headline: 'Progres cepat!',
    sub: '15 menit sehari · 7,5 jam sebulan',
    mood: 'happy',
  },
  30: {
    label: '30 menit',
    headline: 'Progres serius!',
    sub: '30 menit sehari · 15 jam sebulan',
    mood: 'star',
  },
};

function buildSmoothPath(ys: [number, number, number, number]): string {
  const xs = [18, 98, 178, 254];
  return (
    `M ${xs[0]} ${ys[0]} ` +
    `C ${xs[0] + 34} ${ys[0]}, ${xs[1] - 32} ${ys[1]}, ${xs[1]} ${ys[1]} ` +
    `S ${xs[2] - 32} ${ys[2]}, ${xs[2]} ${ys[2]} ` +
    `S ${xs[3] - 30} ${ys[3]}, ${xs[3]} ${ys[3]}`
  );
}

function SignalBars({ activeCount, selected }: { activeCount: number; selected: boolean }) {
  const heights = [6, 10, 14, 18, 22];
  return (
    <div className="flex h-6 w-8 items-end justify-center gap-[3px]" aria-hidden="true">
      {heights.map((h, idx) => (
        <span
          key={h}
          style={{
            height: `${h}px`,
            animationDelay: `${idx * 45}ms`,
          }}
          className={`animate-bar-grow w-[4px] rounded-full transition-all duration-200 ${idx < activeCount
              ? selected
                ? 'bg-[#0284C7] scale-y-110'
                : 'bg-[#0284C7]'
              : 'bg-[#CBD5E1]'
            }`}
        />
      ))}
    </div>
  );
}

function WelcomeMascot({
  size = 'lg',
  interactive = false,
}: {
  size?: 'sm' | 'lg';
  interactive?: boolean;
}) {
  const [boopKey, setBoopKey] = useState(0);
  const [reactionIdx, setReactionIdx] = useState(-1);

  if (size === 'sm') {
    return (
      <span className="inline-flex h-7 w-11 items-center justify-center rounded-full border-[2.5px] border-[#38BDF8] bg-white">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-1.5 rounded-full bg-[#0F172A]" />
          <span className="h-2.5 w-1.5 rounded-full bg-[#0F172A]" />
        </span>
      </span>
    );
  }

  function handleBoop() {
    if (!interactive) return;
    setBoopKey((k) => k + 1);
    setReactionIdx((i) => (i + 1) % MASCOT_REACTIONS.length);
  }

  return (
    <div className="relative flex flex-col items-center justify-center py-3 select-none">
      {reactionIdx >= 0 && (
        <span
          key={`react-${boopKey}`}
          className="animate-bubble-pop mb-1 rounded-full border border-[#BAE6FD] bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0369A1]"
        >
          {MASCOT_REACTIONS[reactionIdx]}
        </span>
      )}

      <LiveMascot
        state="idle"
        persona="baik"
        size="md"
        interactive={interactive}
        onMascotTap={handleBoop}
      />

      {interactive && reactionIdx < 0 && (
        <span className="mt-1 text-[11px] font-medium text-slate-400">
          Ketuk maskotnya buat sapa
        </span>
      )}
    </div>
  );
}

function InteractiveChatDemoCard() {
  const [sampleIdx, setSampleIdx] = useState(0);
  const [stage, setStage] = useState<0 | 1 | 2 | 3>(0);
  const [sec, setSec] = useState(12);

  useEffect(() => {
    setStage(0);
    const t1 = setTimeout(() => setStage(1), 220);
    const t2 = setTimeout(() => setStage(2), 950);
    const t3 = setTimeout(() => setStage(3), 1650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [sampleIdx]);

  useEffect(() => {
    const iv = setInterval(() => setSec((s) => (s >= 59 ? 12 : s + 1)), 1000);
    return () => clearInterval(iv);
  }, []);

  const sample = DEMO_SAMPLES[sampleIdx];
  const isAiReplying = stage === 3;

  return (
    <div className="mt-5 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
        <span className="inline-flex items-center gap-1.5 text-[#0F172A]">
          <span className="h-2 w-2 rounded-full bg-[#0284C7] animate-pulse" />
          Ngocehin
        </span>
        <span className="tabular-nums text-slate-400">00:{sec.toString().padStart(2, '0')}</span>
      </div>

      <div className="relative my-4 flex justify-center">
        <div
          className={`absolute h-16 w-28 rounded-full bg-[#E0F2FE] blur-md transition-transform duration-500 ${isAiReplying ? 'scale-125 opacity-100' : 'scale-100 opacity-60'
            }`}
        />
        <div
          className={`relative z-10 flex h-12 w-20 items-center justify-center rounded-full border-[4px] border-[#38BDF8] bg-white shadow-sm transition-transform duration-300 ${isAiReplying ? 'scale-105' : 'scale-100'
            }`}
        >
          <svg width="46" height="24" viewBox="0 0 96 52" fill="none" aria-hidden="true">
            <rect x="18" y="10" width="14" height="22" rx="7" fill="#0F172A" className="animate-eye-blink" />
            <rect x="64" y="10" width="14" height="22" rx="7" fill="#0F172A" className="animate-eye-blink" />
            <path
              d={isAiReplying ? 'M38 34C43 42 53 42 58 34' : 'M41 35C44 39 52 39 55 35'}
              stroke="#0F172A"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <div className="flex min-h-[124px] flex-col justify-start gap-2.5">
        {stage >= 1 && (
          <div
            key={`u-${sampleIdx}`}
            className="animate-bubble-pop ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#E0F2FE] px-3.5 py-2.5 text-sm font-medium text-[#0F172A]"
          >
            {sample.beforeErr}
            {sample.errWord}
            {sample.afterErr}
          </div>
        )}

        {stage === 2 && (
          <div className="animate-bubble-pop mr-auto inline-flex items-center gap-1 rounded-2xl bg-[#F8FAFC] px-3.5 py-2.5">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#0284C7]" />
            <span
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#0284C7]"
              style={{ animationDelay: '120ms' }}
            />
            <span
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#0284C7]"
              style={{ animationDelay: '240ms' }}
            />
          </div>
        )}

        {stage >= 3 && (
          <div
            key={`a-${sampleIdx}`}
            className="animate-bubble-pop mr-auto max-w-[90%] rounded-2xl rounded-bl-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm leading-snug text-[#0F172A]"
          >
            {sample.replyParts.map((part, idx) =>
              part.highlight ? (
                <strong key={idx} className="font-extrabold text-[#0284C7]">
                  {part.text}
                </strong>
              ) : (
                <span key={idx}>{part.text}</span>
              )
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setSampleIdx((i) => (i + 1) % DEMO_SAMPLES.length)}
        className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-[#F8FAFC] p-2 pr-3.5 text-left transition hover:bg-[#E0F2FE]/60 active:scale-[0.98]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0284C7] text-white shadow-sm">
          <Mic className="h-4 w-4" />
        </span>
        <span className="flex-1 text-xs font-semibold text-slate-600">
          Ketuk untuk lihat contoh koreksi lain ({sampleIdx + 1}/{DEMO_SAMPLES.length})
        </span>
        <RotateCcw className="h-3.5 w-3.5 text-[#0369A1]" />
      </button>
    </div>
  );
}

function ProgressCurveCard({ targetMin }: { targetMin: DailyTargetMin }) {
  const [ys, setYs] = useState<[number, number, number, number]>(CURVE_POINTS[targetMin]);
  const ysRef = useRef<[number, number, number, number]>(CURVE_POINTS[targetMin]);

  useEffect(() => {
    const start = [...ysRef.current] as [number, number, number, number];
    const end = CURVE_POINTS[targetMin];
    const duration = 420;
    const t0 = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const p = Math.min(1, (now - t0) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      const next: [number, number, number, number] = [
        start[0] + (end[0] - start[0]) * ease,
        start[1] + (end[1] - start[1]) * ease,
        start[2] + (end[2] - start[2]) * ease,
        start[3] + (end[3] - start[3]) * ease,
      ];
      ysRef.current = next;
      setYs(next);
      if (p < 1) rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetMin]);

  const meta = TARGET_META[targetMin];
  const activePath = buildSmoothPath(ys);
  const areaPath = `${activePath} L 254 110 L 18 110 Z`;
  const xs = [18, 98, 178, 254];

  return (
    <div className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div
        key={targetMin}
        className="animate-bubble-pop inline-block rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/70 px-3.5 py-2"
      >
        <p className="text-sm font-extrabold text-[#0369A1]">{meta.headline}</p>
        <p className="text-[11px] font-semibold text-slate-600">{meta.sub}</p>
      </div>

      <div className="relative mt-2 h-36 w-full">
        <svg viewBox="0 0 280 116" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="curveFillV3" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {xs.map((x) => (
            <line
              key={x}
              x1={x}
              y1="10"
              x2={x}
              y2="108"
              stroke="#E2E8F0"
              strokeWidth="1.2"
              strokeDasharray="3 4"
            />
          ))}

          {([5, 10, 15, 30] as DailyTargetMin[]).map((m) => (
            <path
              key={m}
              d={buildSmoothPath(CURVE_POINTS[m])}
              fill="none"
              stroke="#BAE6FD"
              strokeWidth="1.8"
              opacity={m === targetMin ? 0 : 0.55}
            />
          ))}

          <path d={areaPath} fill="url(#curveFillV3)" />

          <path
            d={activePath}
            fill="none"
            stroke="#0284C7"
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {xs.slice(0, 3).map((x, idx) => (
            <circle
              key={x}
              cx={x}
              cy={ys[idx]}
              r="4.5"
              fill="#FFFFFF"
              stroke="#0284C7"
              strokeWidth="2.5"
            />
          ))}

          <g transform={`translate(234, ${ys[3] - 13})`}>
            <rect
              x="0"
              y="0"
              width="40"
              height="26"
              rx="13"
              fill="#FFFFFF"
              stroke="#38BDF8"
              strokeWidth="3"
            />
            {meta.mood === 'star' ? (
              <>
                <text x="8" y="17" fontSize="11" fill="#0284C7" fontWeight="bold">
                  ★
                </text>
                <text x="23" y="17" fontSize="11" fill="#0284C7" fontWeight="bold">
                  ★
                </text>
                <path
                  d="M17 19 Q20 22 23 19"
                  stroke="#0F172A"
                  strokeWidth="1.8"
                  fill="none"
                  strokeLinecap="round"
                />
              </>
            ) : meta.mood === 'happy' ? (
              <>
                <rect x="11" y="7" width="4.5" height="7.5" rx="2.2" fill="#0F172A" />
                <rect x="24.5" y="7" width="4.5" height="7.5" rx="2.2" fill="#0F172A" />
                <path
                  d="M16 17.5 Q20 21 24 17.5"
                  stroke="#0F172A"
                  strokeWidth="1.8"
                  fill="none"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <rect x="11" y="8" width="4" height="6.5" rx="2" fill="#0F172A" />
                <rect x="25" y="8" width="4" height="6.5" rx="2" fill="#0F172A" />
                <line
                  x1="17"
                  y1="18"
                  x2="23"
                  y2="18"
                  stroke="#0F172A"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </>
            )}
          </g>
        </svg>
      </div>

      <div className="flex justify-between text-[11px] font-medium text-slate-400">
        <span>Hari ini</span>
        <span>14 hari</span>
        <span>30 hari</span>
      </div>
    </div>
  );
}

function DotGridAccent({ className }: { className: string }) {
  return (
    <div className={`pointer-events-none grid grid-cols-3 gap-2 opacity-40 ${className}`} aria-hidden="true">
      {Array.from({ length: 12 }).map((_, i) => (
        <span key={i} className="h-1.5 w-1.5 rounded-full bg-white" />
      ))}
    </div>
  );
}

function PledgeHoldStep({
  dailyTargetMin,
  onBack,
  onComplete,
}: {
  dailyTargetMin: DailyTargetMin;
  onBack: () => void;
  onComplete: () => void;
}) {
  const [holdProgress, setHoldProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [pledged, setPledged] = useState(false);
  const progressRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function stopAnim() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }

  function startHold() {
    if (pledged) return;
    stopAnim();
    setIsHolding(true);
    const startVal = progressRef.current;
    const duration = 1100 * (1 - startVal);
    const t0 = performance.now();

    function stepFrame(now: number) {
      const elapsed = now - t0;
      const next = Math.min(1, startVal + (duration > 0 ? (elapsed / duration) * (1 - startVal) : 1));
      progressRef.current = next;
      setHoldProgress(next);

      if (next >= 1) {
        setIsHolding(false);
        setPledged(true);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(40);
          } catch {
            // ignore unsupported
          }
        }
        return;
      }
      rafRef.current = requestAnimationFrame(stepFrame);
    }

    rafRef.current = requestAnimationFrame(stepFrame);
  }

  function cancelHold() {
    if (pledged) return;
    stopAnim();
    setIsHolding(false);
    const startVal = progressRef.current;
    if (startVal <= 0) return;
    const duration = 260;
    const t0 = performance.now();

    function shrinkFrame(now: number) {
      const p = Math.min(1, (now - t0) / duration);
      const next = Math.max(0, startVal * (1 - p));
      progressRef.current = next;
      setHoldProgress(next);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(shrinkFrame);
      }
    }

    rafRef.current = requestAnimationFrame(shrinkFrame);
  }

  const circleRadiusPct = pledged ? 160 : holdProgress * 145;

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-between overflow-hidden bg-[#F8FAFC] px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-4">
      {/* Radial Ocean Blue Fill Layer */}
      <div
        className="pointer-events-none fixed inset-0 z-10 bg-[#0284C7]"
        style={{
          clipPath: `circle(${circleRadiusPct}% at 50% 76%)`,
        }}
      />

      {/* Header */}
      <div className="relative z-20">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition active:scale-95 ${pledged
                ? 'border-white/30 bg-white/15 text-white'
                : 'border-[#E2E8F0] bg-white text-[#0F172A]'
              }`}
            aria-label="Kembali"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <WelcomeMascot size="sm" />
            <span className={`text-xs font-extrabold ${pledged ? 'text-white' : 'text-[#0F172A]'}`}>
              Ngocehin
            </span>
          </div>
          <span
            className={`w-9 text-right text-xs font-bold ${pledged ? 'text-white/90' : 'text-[#0369A1]'
              }`}
          >
            6/6
          </span>
        </div>

        <div
          className={`mt-3 h-1.5 w-full overflow-hidden rounded-full ${pledged ? 'bg-white/25' : 'bg-[#E2E8F0]'
            }`}
        >
          <div className={`h-full w-full rounded-full ${pledged ? 'bg-white' : 'bg-[#0284C7]'}`} />
        </div>
      </div>

      {/* Konten Utama: Sebelum vs Sesudah Deal */}
      {!pledged ? (
        <div className="relative z-20 flex flex-1 flex-col items-center justify-between py-10 text-center">
          <div className="animate-step-next max-w-xs">
            <h1 className="text-2xl font-extrabold leading-snug tracking-tight text-[#0F172A]">
              Aku berjanji ngoceh bahasa Inggris setiap hari
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Target {dailyTargetMin} menit sehari biar makin lancar bareng Ngocehin.
            </p>
          </div>

          <div className="flex flex-col items-center gap-5">
            <button
              type="button"
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  startHold();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  cancelHold();
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
              aria-label="Tekan dan tahan untuk berjanji"
              className="relative flex h-44 w-44 touch-none select-none items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0284C7]/40"
            >
              {/* Aura cincin luar */}
              <span
                className={`absolute inset-0 rounded-full bg-[#E0F2FE] transition-transform duration-150 ${isHolding ? 'scale-110' : 'animate-aura-pulse'
                  }`}
              />

              {/* Lingkaran solid #0284C7 */}
              <span
                className="relative z-10 flex h-32 w-32 items-center justify-center rounded-full bg-[#0284C7] shadow-[0_14px_30px_rgba(2,132,199,0.32)] transition-transform duration-100"
                style={{
                  transform: `scale(${1 + holdProgress * 0.12})`,
                }}
              >
                <span className="flex h-12 w-20 items-center justify-center rounded-full bg-white shadow-inner">
                  <svg width="46" height="24" viewBox="0 0 96 52" fill="none" aria-hidden="true">
                    <circle cx="26" cy="24" r="7" fill="#0F172A" />
                    <circle cx="70" cy="24" r="7" fill="#0F172A" />
                    <line
                      x1="40"
                      y1="30"
                      x2="56"
                      y2="30"
                      stroke="#0F172A"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>
            </button>

            <p className="max-w-[200px] text-sm font-bold text-[#0F172A]">
              {isHolding ? 'Terus tahan...' : 'Tekan dan tahan Ngocehin untuk berjanji'}
            </p>
          </div>
        </div>
      ) : (
        <div className="relative z-20 flex flex-1 flex-col items-center justify-between py-8 text-center text-white">
          {/* Dekorasi halus di latar biru */}
          <DotGridAccent className="absolute right-2 top-8" />
          <DotGridAccent className="absolute left-0 top-1/3" />
          <DotGridAccent className="absolute bottom-24 right-4" />

          <div className="pointer-events-none absolute inset-x-[-24%] top-1/2 -translate-y-1/2 -rotate-12 rounded-full border-[26px] border-white/10 h-56" />

          <div className="flex flex-1 flex-col items-center justify-center">
            <div className="animate-mascot-boop relative z-10 flex h-16 w-28 items-center justify-center rounded-full border-[5px] border-white/60 bg-white shadow-[0_14px_34px_rgba(15,23,42,0.2)]">
              <svg width="68" height="36" viewBox="0 0 96 52" fill="none" aria-hidden="true">
                {/* Mata hati */}
                <path
                  d="M27 30C27 30 16 23 16 16.5C16 13.5 18.5 11.5 21.2 11.5C23.5 11.5 25.5 12.8 27 14.8C28.5 12.8 30.5 11.5 32.8 11.5C35.5 11.5 38 13.5 38 16.5C38 23 27 30 27 30Z"
                  fill="#0F172A"
                />
                <path
                  d="M69 30C69 30 58 23 58 16.5C58 13.5 60.5 11.5 63.2 11.5C65.5 11.5 67.5 12.8 69 14.8C70.5 12.8 72.5 11.5 74.8 11.5C77.5 11.5 80 13.5 80 16.5C80 23 69 30 69 30Z"
                  fill="#0F172A"
                />
                <circle cx="48" cy="34" r="5" fill="#0F172A" />
              </svg>
            </div>

            <h1 className="animate-bubble-pop mt-6 max-w-xs text-3xl font-extrabold leading-tight tracking-tight text-white">
              Janji sudah diucapkan. Deal!
            </h1>
            <p className="animate-bubble-pop mt-2.5 text-sm font-medium text-sky-100">
              Target {dailyTargetMin} menit/hari siap jalan. Yuk mulai ngoceh!
            </p>
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="animate-bubble-pop relative z-10 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-base font-extrabold text-[#0284C7] shadow-lg active:scale-[0.98] transition"
          >
            Masuk ke Beranda
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>(0);
  const [dir, setDir] = useState<'next' | 'prev'>('next');
  const [goal, setGoal] = useState<string | null>(null);
  const [level, setLevel] = useState<LearnerLevel | null>(null);
  const [interests, setInterests] = useState<string[]>(['Film & serial', 'Teknologi']);
  const [persona, setPersona] = useState<AiPersona>('baik');
  const [personaBurstKey, setPersonaBurstKey] = useState(0);
  const [dailyTargetMin, setDailyTargetMin] = useState<DailyTargetMin>(10);
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [privacyAccepted, setPrivacyAccepted] = useState(true);
  const [karaokeIdx, setKaraokeIdx] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const stepParam = Number(params.get('step'));
      const testedLevel = params.get('testedLevel');
      try {
        const rawDraft = window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft) as {
            goal?: string | null;
            interests?: string[];
            persona?: AiPersona;
            dailyTargetMin?: DailyTargetMin;
            helpLang?: HelpLang;
            privacyAccepted?: boolean;
          };
          if (draft.goal !== undefined) setGoal(draft.goal);
          if (Array.isArray(draft.interests) && draft.interests.length > 0) setInterests(draft.interests);
          if (draft.persona) setPersona(draft.persona);
          if (draft.dailyTargetMin) setDailyTargetMin(draft.dailyTargetMin);
          if (draft.helpLang) setHelpLang(draft.helpLang);
          if (typeof draft.privacyAccepted === 'boolean') setPrivacyAccepted(draft.privacyAccepted);
        }
      } catch {
        // ignore storage errors
      }
      if (testedLevel) {
        const norm = normalizeLearnerLevel(testedLevel);
        setLevel(norm);
        setHelpLang(norm === 'C1' ? 'none' : 'id');
      }
      if (stepParam === 2 || stepParam === 3) {
        setStep(stepParam);
        return;
      }
    }

    void getUserPrefs().then((p) => {
      if (p.onboarded) {
        setGoal(p.goal);
        setLevel(p.level);
        if (p.interests && p.interests.length > 0) setInterests(p.interests);
        setPersona(p.persona || 'baik');
        setDailyTargetMin(p.dailyTargetMin);
        setHelpLang(p.helpLang);
        setPrivacyAccepted(p.privacyAccepted);
        setStep(1);
      }
    });
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (step !== 0) return;
    setKaraokeIdx(0);
    const id = setInterval(() => {
      setKaraokeIdx((prev) => {
        if (prev + 1 >= WELCOME_WORDS.length) {
          clearInterval(id);
          return WELCOME_WORDS.length;
        }
        return prev + 1;
      });
    }, 250);
    return () => clearInterval(id);
  }, [step]);

  function goTo(nextStep: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8) {
    setAuthErr(null);
    setDir(nextStep >= step ? 'next' : 'prev');
    setStep(nextStep);
  }

  function selectGoalAndAdvance(selected: string) {
    setGoal(selected);
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => goTo(2), 220);
  }

  function startPlacementTest(duration: LevelTestDuration) {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(
          ONBOARDING_DRAFT_KEY,
          JSON.stringify({
            goal,
            interests,
            persona,
            dailyTargetMin,
            helpLang,
            privacyAccepted,
          })
        );
      } catch {
        // ignore
      }
    }
    router.push(`/level-test?duration=${duration}&from=onboarding`);
  }

  function skipPlacementToA1() {
    setLevel('A1');
    setHelpLang('id');
    goTo(3);
  }

  function toggleInterest(item: string) {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  }

  async function handleSkip() {
    await saveUserPrefs({
      goal: 'Ngobrol Santai',
      level: 'B1',
      interests: ['Film & serial', 'Teknologi'],
      persona: 'baik',
      dailyTargetMin: 10,
      helpLang: 'id',
      privacyAccepted: true,
      onboarded: true,
    });
    router.replace('/');
  }

  async function handleFinish(withCloudSync = false) {
    await saveUserPrefs({
      goal: goal || 'Ngobrol Santai',
      level: level || 'B1',
      interests,
      persona,
      dailyTargetMin,
      helpLang,
      privacyAccepted,
      onboarded: true,
    });
    const uid = getCurrentUser()?.uid;
    if (withCloudSync && uid) {
      await syncAllWithCloud(uid, { preferLocalPrefs: true });
    }
    router.replace('/');
  }

  async function handleStep7Login() {
    if (!isFirebaseConfigured()) {
      setAuthErr('Login Google belum dikonfigurasi di server.');
      return;
    }
    setAuthBusy(true);
    setAuthErr(null);
    try {
      await signInWithGoogle();
      goTo(8);
    } catch {
      setAuthErr('Login Google dibatalkan atau gagal.');
    } finally {
      setAuthBusy(false);
    }
  }

  // LAYAR WELCOME (Step 0)
  if (step === 0) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-5">
        <header className="flex items-center justify-between">
          <div className="w-9" />
          <div className="flex items-center gap-2">
            <WelcomeMascot size="sm" />
            <span className="text-sm font-extrabold tracking-tight text-[#0F172A]">Ngocehin</span>
          </div>
          <span className="flex h-7 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[11px] font-bold text-[#0369A1]">
            ID
          </span>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <WelcomeMascot size="lg" interactive />

          <h1 className="mt-3 max-w-xs text-2xl font-extrabold leading-snug tracking-tight">
            {WELCOME_WORDS.map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className={`mr-1.5 inline-block transition-colors duration-300 ${idx < karaokeIdx ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                  }`}
              >
                {word}
              </span>
            ))}
          </h1>

          <p className="mt-2.5 max-w-xs text-sm text-slate-500">
            Halo! Yuk ngoceh bahasa Inggris tanpa takut salah.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => goTo(1)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-base font-extrabold text-white shadow-[0_8px_20px_rgba(2,132,199,0.24)] active:scale-[0.98] transition"
          >
            Mulai Sekarang
            <ArrowRight className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => void handleSkip()}
            className="w-full py-2.5 text-sm font-semibold text-slate-500 hover:text-[#0369A1]"
          >
            Lewati
          </button>
        </div>
      </div>
    );
  }

  // STEP 7: Ajakan Login Google (Bisa di-skip, lanjut ke Janji)
  if (step === 7) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-6">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => goTo(6)}
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E0F2FE] text-[#0284C7] shadow-xs">
            <Cloud className="h-8 w-8" />
          </span>
          <h2 className="mt-5 text-2xl font-extrabold text-[#0F172A]">
            Simpan progresmu dengan Google
          </h2>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-600">
            Masuk agar riwayat ngobrol, streak harian, dan kosakata kamu aman tersimpan di cloud
            dan bisa dibuka di perangkat lain.
          </p>
          {authErr && <p className="mt-3 text-xs font-semibold text-rose-600">{authErr}</p>}
        </div>

        <div className="flex flex-col gap-2.5">
          <GoogleSignInButton loading={authBusy} onClick={() => void handleStep7Login()} />
          <button
            type="button"
            disabled={authBusy}
            onClick={() => goTo(8)}
            className="w-full py-3 text-sm font-semibold text-slate-500 hover:text-[#0369A1]"
          >
            Lewati
          </button>
        </div>
      </div>
    );
  }

  // STEP 8: Press & Hold "Janji sudah diucapkan. Deal!" -> /
  if (step === 8) {
    return (
      <PledgeHoldStep
        dailyTargetMin={dailyTargetMin}
        onBack={() => goTo(7)}
        onComplete={() => void handleFinish(Boolean(getCurrentUser()))}
      />
    );
  }

  const totalSteps = 7;
  const progressPct = (step / totalSteps) * 100;
  const slideClass = dir === 'next' ? 'animate-step-next' : 'animate-step-prev';
  const canProceed =
    (step === 1 && Boolean(goal)) ||
    (step === 2 && Boolean(level)) ||
    step === 3 ||
    (step === 4 && interests.length > 0) ||
    (step === 5 && Boolean(persona)) ||
    (step === 6 && privacyAccepted);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
      <div>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => goTo((step - 1) as 0 | 1 | 2 | 3 | 4 | 5)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] active:scale-95 transition"
            aria-label="Kembali"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <WelcomeMascot size="sm" />
            <span className="text-xs font-extrabold text-[#0F172A]">Ngocehin</span>
          </div>
          <span className="w-9 text-right text-xs font-bold text-[#0369A1]">
            {step}/{totalSteps}
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
          <div
            className="h-full rounded-full bg-[#0284C7] transition-all duration-500 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* STEP 1/6: Tujuan Belajar */}
        {step === 1 && (
          <div key="s1" className={`${slideClass} mt-6`}>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Kenapa kamu mau latihan bahasa Inggris?
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">Pilih tujuan utamamu.</p>
            <div className="mt-5 flex flex-col gap-3">
              {GOALS.map(({ value, label, desc, icon: Icon }, idx) => {
                const active = goal === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => selectGoalAndAdvance(value)}
                    style={{ animationDelay: `${idx * 65}ms` }}
                    className={`animate-card-up flex items-center gap-3.5 rounded-3xl border p-4 text-left transition active:scale-[0.97] ${active ? 'border-[#0284C7] bg-[#E0F2FE]' : 'border-[#E2E8F0] bg-white'
                      }`}
                  >
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition ${active ? 'bg-[#0284C7] text-white' : 'bg-[#F8FAFC] text-[#0369A1]'
                        }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-[#0F172A]">{label}</p>
                      <p className="text-xs text-slate-500">{desc}</p>
                    </div>
                    {active && <Check className="h-5 w-5 text-[#0284C7]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2/7: Pilih Durasi Tes Level CEFR */}
        {step === 2 && (
          <div key="s2" className={`${slideClass} mt-6`}>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Cek level bahasa Inggrismu dulu
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              Pilih durasi tes untuk menentukan level CEFR (A1–C1) secara akurat.
            </p>
            <div className="mt-5 flex flex-col gap-3">
              {LEVEL_TEST_MODES.map((m, idx) => (
                <button
                  key={m.durationMin}
                  type="button"
                  onClick={() => startPlacementTest(m.durationMin)}
                  style={{ animationDelay: `${idx * 65}ms` }}
                  className="animate-card-up flex items-start justify-between gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-4 text-left transition hover:border-[#0284C7] active:scale-[0.98]"
                >
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
                      <Clock className="h-3 w-3" />
                      {m.badge}
                    </span>
                    <p className="mt-2 text-sm font-extrabold text-[#0F172A]">{m.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{m.desc}</p>
                  </div>
                  <ArrowRight className="mt-2 h-5 w-5 shrink-0 text-[#0284C7]" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={skipPlacementToA1}
              className="mt-4 w-full py-2.5 text-center text-xs font-bold text-slate-500 hover:text-[#0369A1]"
            >
              Lewati tes, mulai dari A1
            </button>
          </div>
        )}

        {/* STEP 3/6: Demo Chat Koreksi Interaktif */}
        {step === 3 && (
          <div key="s3" className={`${slideClass} mt-6`}>
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[#0F172A]">
              Kamu sudah tahu kata-katanya. Bareng Ngocehin, kamu bakal berani mengucapkannya.
            </h1>
            <InteractiveChatDemoCard />
          </div>
        )}

        {/* STEP 4/6: Topik Minat (Multi-Select) */}
        {step === 4 && (
          <div key="s4" className={`${slideClass} mt-6`}>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Kamu suka ngobrolin apa?
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              Ngocehin bakal pakai topik ini buat bahan obrolanmu.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {INTEREST_OPTIONS.map((item, idx) => {
                const active = interests.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    style={{ animationDelay: `${idx * 25}ms` }}
                    className={`animate-card-up inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-bold transition active:scale-95 ${active
                        ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1] shadow-xs'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                      }`}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-[#0284C7]" />}
                    {item}
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs font-semibold text-[#0369A1]">
              {interests.length} topik dipilih
            </p>
          </div>
        )}

        {/* STEP 5/7: Pilih Gaya Partner AI (Persona) */}
        {step === 5 && (
          <div key="s5" className={`${slideClass} mt-6`}>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Pilih karakter partner AI-mu
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              Bisa diganti kapan saja di halaman Profil.
            </p>
            <div className="mt-3 flex flex-col items-center rounded-3xl border border-[#E2E8F0] bg-white px-4 py-2">
              <LiveMascot
                state="idle"
                persona={persona}
                size="sm"
                previewBurstKey={personaBurstKey}
              />
            </div>
            <div className="mt-4 flex flex-col gap-3">
              {PERSONAS.map(({ value, label, badge, desc, sample, icon: Icon, accent }, idx) => {
                const active = persona === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setPersona(value);
                      setPersonaBurstKey((k) => k + 1);
                    }}
                    style={{ animationDelay: `${idx * 65}ms` }}
                    className={`animate-card-up flex items-start gap-3.5 rounded-3xl border p-4 text-left transition active:scale-[0.98] ${
                      active ? 'border-[#0284C7] bg-[#E0F2FE]' : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        active ? 'bg-[#0284C7] text-white' : accent
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-extrabold text-[#0F172A]">{label}</p>
                        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{desc}</p>
                      <p className="mt-1.5 text-[11px] italic text-slate-500">{sample}</p>
                    </div>
                    {active && <Check className="mt-1 h-5 w-5 shrink-0 text-[#0284C7]" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 6/7: Target Harian + Kurva Multi-Line Morphing + Bantuan ID + Privasi */}
        {step === 6 && (
          <div key="s6" className={`${slideClass} mt-5 flex flex-col gap-3.5`}>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
                Berapa lama kamu mau ngoceh tiap hari?
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Makin sering latihan, makin cepat lancar.
              </p>
            </div>

            <ProgressCurveCard targetMin={dailyTargetMin} />

            <div className="grid grid-cols-2 gap-2.5">
              {([5, 10, 15, 30] as DailyTargetMin[]).map((mins) => {
                const active = dailyTargetMin === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDailyTargetMin(mins)}
                    className={`rounded-2xl border py-3 text-sm font-bold transition active:scale-95 ${active
                        ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                      }`}
                  >
                    {TARGET_META[mins].label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-3.5">
              <div>
                <p className="text-sm font-bold text-[#0F172A]">Bantuan Bahasa Indonesia</p>
                <p className="text-xs text-slate-500">
                  Kasih petunjuk singkat bahasa Indonesia saat kamu macet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHelpLang((h) => (h === 'id' ? 'none' : 'id'))}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition active:scale-95 ${helpLang === 'id' ? 'bg-[#0284C7] text-white' : 'bg-[#E2E8F0] text-slate-700'
                  }`}
              >
                {helpLang === 'id' ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>

            <label className="flex items-start gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-3.5 text-xs leading-relaxed text-slate-600">
              <input
                type="checkbox"
                checked={privacyAccepted}
                onChange={(e) => setPrivacyAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#0284C7]"
              />
              <span>
                <ShieldCheck className="mr-1 inline h-4 w-4 text-[#0284C7]" />
                Saya setuju suara dan transkrip latihan diproses AI (Google Gemini) sesuai{' '}
                <Link href="/privacy" className="font-semibold text-[#0284C7] underline">
                  Kebijakan Privasi
                </Link>{' '}
                &amp;{' '}
                <Link href="/terms" className="font-semibold text-[#0284C7] underline">
                  Ketentuan Layanan
                </Link>
                .
              </span>
            </label>
          </div>
        )}
      </div>

      {/* Sticky Bottom CTA */}
      <div className="mt-6">
        <button
          type="button"
          disabled={!canProceed}
          onClick={() => goTo((step + 1) as 2 | 3 | 4 | 5 | 6 | 7)}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-bold transition active:scale-[0.98] ${canProceed
              ? 'bg-[#0284C7] text-white shadow-md'
              : 'bg-[#E2E8F0] text-slate-400 cursor-not-allowed'
            }`}
        >
          Lanjutkan
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
