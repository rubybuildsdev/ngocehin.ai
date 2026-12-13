import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function TermsPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 bg-[#F8FAFC] px-4 pb-12 pt-4 text-[#0F172A]">
      <div className="flex items-center gap-3">
        <Link
          href="/settings"
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-xl font-extrabold">Ketentuan Layanan</h1>
      </div>

      <div className="flex flex-col gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 text-sm leading-relaxed text-slate-700 shadow-xs">
        <section>
          <h2 className="font-extrabold text-[#0F172A]">1. Tujuan Layanan</h2>
          <p className="mt-1">
            Ngocehin adalah aplikasi latihan berbicara bahasa Inggris berbasis AI. Skor Band dan
            level CEFR yang ditampilkan bersifat estimasi untuk membantu belajar, bukan sertifikasi
            resmi IELTS maupun CEFR.
          </p>
        </section>

        <section>
          <h2 className="font-extrabold text-[#0F172A]">2. Penggunaan Wajar</h2>
          <p className="mt-1">
            Layanan menerapkan batas kuota harian per perangkat dan per jaringan agar penggunaan
            tetap adil dan stabil. Penggunaan otomatis, penyalahgunaan API, atau upaya melewati
            batas kuota dapat dibatasi.
          </p>
        </section>

        <section>
          <h2 className="font-extrabold text-[#0F172A]">3. Ketersediaan</h2>
          <p className="mt-1">
            Layanan disediakan sebagaimana adanya (*as-is*). Data lokal tetap tersimpan di
            perangkatmu selama penyimpanan browser tidak dibersihkan, dan kamu disarankan masuk
            dengan Google atau membuat cadangan JSON secara berkala.
          </p>
        </section>
      </div>
    </div>
  );
}
