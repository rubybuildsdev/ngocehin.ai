'use client';

import { useState } from 'react';
import { Check, Download } from 'lucide-react';
import type { SpeakingSubscores } from '@/lib/level-test';
import type { LearnerLevel } from '@/lib/schemas';
import { playPop } from '@/lib/sfx';

const CEFR_LABELS: Record<LearnerLevel, string> = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper Intermediate',
  C1: 'Advanced',
};

const CEFR_SCALE: Array<{ code: LearnerLevel; range: string; name: string }> = [
  { code: 'A1', range: '0–24', name: 'Beginner' },
  { code: 'A2', range: '25–44', name: 'Elementary' },
  { code: 'B1', range: '45–64', name: 'Intermediate' },
  { code: 'B2', range: '65–82', name: 'Upper Int.' },
  { code: 'C1', range: '83–100', name: 'Advanced' },
];

interface CefrCertificateCardProps {
  recipientName: string;
  level: LearnerLevel;
  scorePct: number;
  subscores: SpeakingSubscores;
  awardedDate: string;
  certId: string;
}

function SubscoreRing({ label, score }: { label: string; score: number }) {
  const pct = Math.min(100, Math.max(0, (score / 9) * 100));
  const r = 20;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-12 w-12 items-center justify-center">
        <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r={r} fill="none" stroke="#E2E8F0" strokeWidth="4" />
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke="#4F46E5"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-xs font-black text-[#0F172A]">{score.toFixed(1)}</span>
      </div>
      <span className="mt-1 text-[10px] font-bold text-slate-600">{label}</span>
    </div>
  );
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function CefrCertificateCard({
  recipientName,
  level,
  scorePct,
  subscores,
  awardedDate,
  certId,
}: CefrCertificateCardProps) {
  const [downloading, setDownloading] = useState(false);

  function handleDownloadPng() {
    if (downloading) return;
    playPop();
    setDownloading(true);
    try {
      const W = 1080;
      const H = 1420;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Outer mint/teal frame like modern certificate showcase
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, '#E0F2FE');
      bgGrad.addColorStop(1, '#EEF2FF');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // White main card
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 16;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 36);
      ctx.fill();
      ctx.restore();

      // Lower soft-blue band inside card
      ctx.save();
      drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 36);
      ctx.clip();
      ctx.fillStyle = '#F1F5FF';
      ctx.fillRect(56, 820, W - 112, H - 876);
      ctx.restore();

      // Brand header
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 32px system-ui, -apple-system, sans-serif';
      ctx.fillText('NGOCEHIN', W / 2, 138);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('English Certification', W / 2, 174);

      // Recipient Name
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 54px system-ui, -apple-system, sans-serif';
      ctx.fillText(recipientName.slice(0, 28), W / 2, 260);

      ctx.fillStyle = '#475569';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'has successfully completed the Ngocehin 30-Min CEFR Test',
        W / 2,
        308
      );
      ctx.fillText('and has earned the English level:', W / 2, 338);

      // Geometric layered diamond emblem in center
      const cx = W / 2;
      const cy = 535;
      const layers = [
        { size: 230, angle: 0.78, alpha: 0.14, color: '#6366F1' },
        { size: 215, angle: 0.42, alpha: 0.18, color: '#4F46E5' },
        { size: 195, angle: 0.16, alpha: 0.24, color: '#3B82F6' },
      ];
      for (const l of layers) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(l.angle);
        ctx.globalAlpha = l.alpha;
        ctx.fillStyle = l.color;
        drawRoundedRect(ctx, -l.size / 2, -l.size / 2, l.size, l.size, 28);
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      const diaGrad = ctx.createLinearGradient(-100, -100, 100, 100);
      diaGrad.addColorStop(0, '#6366F1');
      diaGrad.addColorStop(1, '#2563EB');
      ctx.fillStyle = diaGrad;
      drawRoundedRect(ctx, -95, -95, 190, 190, 26);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('NGOCEHIN CEFR', cx, cy - 36);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 54px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${scorePct}/100`, cx, cy + 16);
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${level} ${CEFR_LABELS[level]}`, cx, cy + 54);

      // Verified Skills row
      ctx.fillStyle = '#1E293B';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        '✓ Reading     ✓ Listening     ✓ Grammar     ✓ Speaking',
        W / 2,
        730
      );
      ctx.fillStyle = '#64748B';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Awarded on: ${awardedDate}`, W / 2, 774);

      // Understanding the results section
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.fillText('Understanding the results', W / 2, 882);

      // CEFR scale boxes
      const boxW = 166;
      const gap = 14;
      const startX = (W - (boxW * 5 + gap * 4)) / 2;
      CEFR_SCALE.forEach((item, idx) => {
        const bx = startX + idx * (boxW + gap);
        const by = 924;
        const active = item.code === level;
        ctx.fillStyle = active ? '#4F46E5' : '#FFFFFF';
        drawRoundedRect(ctx, bx, by, boxW, 118, 16);
        ctx.fill();
        if (!active) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = active ? 'rgba(255,255,255,0.85)' : '#64748B';
        ctx.font = '700 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.range, bx + boxW / 2, by + 34);
        ctx.fillStyle = active ? '#FFFFFF' : '#0F172A';
        ctx.font = '800 28px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.code, bx + boxW / 2, by + 72);
        ctx.fillStyle = active ? 'rgba(255,255,255,0.9)' : '#64748B';
        ctx.font = '600 17px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.name, bx + boxW / 2, by + 100);
      });

      // 4 Subscore Rings card
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, 102, 1084, W - 204, 184, 24);
      ctx.fill();

      const rings: Array<[string, number]> = [
        ['Fluency', subscores.fluency],
        ['Lexical', subscores.lexical],
        ['Grammar', subscores.grammar],
        ['Coherence', subscores.coherence],
      ];
      const colW = (W - 204) / 4;
      rings.forEach(([label, val], idx) => {
        const rx = 102 + colW * idx + colW / 2;
        const ry = 1158;
        ctx.beginPath();
        ctx.arc(rx, ry, 36, 0, Math.PI * 2);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 8;
        ctx.stroke();

        const pct = Math.min(1, Math.max(0, val / 9));
        ctx.beginPath();
        ctx.arc(rx, ry, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.strokeStyle = '#4F46E5';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(val.toFixed(1), rx, ry + 8);
        ctx.fillStyle = '#475569';
        ctx.font = '700 20px system-ui, -apple-system, sans-serif';
        ctx.fillText(label, rx, ry + 66);
      });

      // Footer
      ctx.fillStyle = '#64748B';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`ngocehin.ai/cert/${certId}`, W / 2, 1324);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `ngocehin-cefr-${level.toLowerCase()}.png`;
      a.click();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 text-center">
      <div className="overflow-hidden rounded-3xl border border-indigo-100 bg-white shadow-md">
        {/* Top White Certificate Body */}
        <div className="px-5 pt-5 pb-6">
          <p className="text-[11px] font-black tracking-widest text-[#0F172A] uppercase">
            Ngocehin
          </p>
          <p className="text-[10px] font-semibold text-slate-500">English Certification</p>

          <h3 className="mt-3 text-xl font-black tracking-tight text-[#0F172A]">
            {recipientName}
          </h3>
          <p className="mt-1 text-[11px] leading-snug text-slate-500">
            has successfully completed the Ngocehin 30-Min CEFR Test and earned:
          </p>

          {/* Layered Geometric Diamond Emblem */}
          <div className="relative mx-auto my-6 flex h-32 w-32 items-center justify-center">
            <span className="absolute h-28 w-28 rotate-12 rounded-2xl bg-indigo-500/15" />
            <span className="absolute h-28 w-28 rotate-[28deg] rounded-2xl bg-blue-500/15" />
            <span className="absolute h-24 w-24 rotate-45 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 shadow-lg shadow-indigo-500/30" />
            <div className="relative z-10 flex flex-col items-center text-white">
              <span className="text-[9px] font-bold tracking-wider uppercase text-indigo-100">
                CEFR Score
              </span>
              <span className="text-2xl font-black leading-tight">{scorePct}/100</span>
              <span className="text-[11px] font-extrabold">
                {level} {CEFR_LABELS[level]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] font-bold text-slate-700">
            {['Reading', 'Listening', 'Grammar', 'Speaking'].map((s) => (
              <span key={s} className="inline-flex items-center gap-1">
                <Check className="h-3 w-3 text-indigo-600" />
                {s}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[10px] font-semibold text-slate-400">
            Awarded on: {awardedDate}
          </p>
        </div>

        {/* Bottom Soft-Indigo Breakdown Section */}
        <div className="bg-[#F1F5FF] px-4 py-4">
          <p className="text-xs font-extrabold text-[#0F172A]">Understanding the results</p>
          <div className="mt-2.5 grid grid-cols-5 gap-1">
            {CEFR_SCALE.map((item) => {
              const active = item.code === level;
              return (
                <div
                  key={item.code}
                  className={`rounded-xl px-1 py-1.5 ${
                    active ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-700'
                  }`}
                >
                  <p className={`text-[8px] font-bold ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                    {item.range}
                  </p>
                  <p className="text-xs font-black">{item.code}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-4 gap-1 rounded-2xl bg-white p-3">
            <SubscoreRing label="Fluency" score={subscores.fluency} />
            <SubscoreRing label="Lexical" score={subscores.lexical} />
            <SubscoreRing label="Grammar" score={subscores.grammar} />
            <SubscoreRing label="Coherence" score={subscores.coherence} />
          </div>

          <p className="mt-2.5 text-[9px] font-semibold text-slate-400">
            ngocehin.ai/cert/{certId}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={downloading}
        onClick={handleDownloadPng}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-indigo-700 active:scale-[0.98] transition"
      >
        <Download className="h-4 w-4" />
        {downloading ? 'Menyiapkan PNG...' : 'Unduh Sertifikat CEFR (PNG)'}
      </button>
    </div>
  );
}
