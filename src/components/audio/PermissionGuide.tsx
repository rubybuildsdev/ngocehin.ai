'use client';

export function PermissionGuide({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-sky-200 bg-[#E0F2FE]/60 p-4 text-sm text-[#0F172A]">
      <p className="font-semibold">Akses mikrofon diblokir browser</p>
      <p className="mt-1 text-slate-700">
        Ketuk ikon gembok / pengaturan di bilah alamat browser, aktifkan izin{' '}
        <strong>Microphone</strong>, lalu muat ulang halaman atau coba lagi.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-xl bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white"
      >
        Coba Lagi
      </button>
    </div>
  );
}
