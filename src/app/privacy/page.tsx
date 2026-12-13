import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyPage() {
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
        <h1 className="text-xl font-extrabold">Kebijakan Privasi</h1>
      </div>

      <div className="flex flex-col gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 text-sm leading-relaxed text-slate-700 shadow-xs">
        <section>
          <h2 className="font-extrabold text-[#0F172A]">1. Pemrosesan Suara &amp; Transkrip</h2>
          <p className="mt-1">
            Saat kamu memakai fitur Ngobrol atau Arcade, audio mikrofon dan transkrip percakapan
            dikirim ke Google Gemini API untuk menghasilkan respons suara dan evaluasi skor
            latihan. Ngocehin tidak menyimpan rekaman audio mentah di server kami.
          </p>
        </section>

        <section>
          <h2 className="font-extrabold text-[#0F172A]">2. Penyimpanan Data</h2>
          <p className="mt-1">
            Secara bawaan, preferensi belajar, riwayat sesi, dan kosakata disimpan lokal di
            browser (IndexedDB). Jika kamu memilih masuk dengan akun Google, data tersebut juga
            disinkronkan ke Google Cloud Firestore di bawah akun milikmu agar bisa diakses di
            perangkat lain.
          </p>
        </section>

        <section>
          <h2 className="font-extrabold text-[#0F172A]">3. Hak Hapus Data</h2>
          <p className="mt-1">
            Kamu bisa mengekspor atau menghapus seluruh data lokal maupun data cloud akunmu kapan
            saja melalui menu{' '}
            <Link href="/settings" className="font-semibold text-[#0284C7] underline">
              Pengaturan → Hapus Semua Data Saya
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
