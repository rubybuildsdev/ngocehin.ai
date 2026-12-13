'use client';

interface ScoreCardProps {
  overallBand: number;
  cefrLevel: string;
  confidence: 'low' | 'medium' | 'high';
  subscores: {
    fluency: number;
    lexical: number;
    grammar: number;
    coherence: number;
  };
}

const CONFIDENCE_LABEL: Record<'low' | 'medium' | 'high', string> = {
  low: 'Keyakinan Rendah (sesi singkat)',
  medium: 'Keyakinan Sedang',
  high: 'Keyakinan Tinggi',
};

export function ScoreCard({ overallBand, cefrLevel, confidence, subscores }: ScoreCardProps) {
  const rows = [
    { label: 'Fluency', val: subscores.fluency },
    { label: 'Lexical', val: subscores.lexical },
    { label: 'Grammar', val: subscores.grammar },
    { label: 'Coherence', val: subscores.coherence },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-3xl bg-[#0284C7] p-5 text-white shadow-sm">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full bg-white text-[#0284C7] shadow">
            <span className="text-2xl font-extrabold leading-none">{overallBand.toFixed(1)}</span>
            <span className="mt-0.5 text-[10px] font-semibold text-slate-500">dari 9.0</span>
          </div>

          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
                Estimasi CEFR {cefrLevel}
              </span>
              <span className="rounded-full bg-black/15 px-2.5 py-0.5 text-[10px] font-medium">
                {CONFIDENCE_LABEL[confidence]}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold">Estimasi Speaking Band</h2>
            <p className="text-[11px] text-white/85">
              Estimasi berbasis transkrip & jeda bicara, bukan nilai IELTS resmi.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {rows.map((r) => {
          const pct = Math.min(100, Math.round((r.val / 9) * 100));
          return (
            <div
              key={r.label}
              className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-slate-600">{r.label}</span>
                <span className="text-sm font-extrabold text-[#0F172A]">
                  {r.val.toFixed(1)}
                  <span className="text-[10px] font-normal text-slate-400">/9</span>
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#38BDF8]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
