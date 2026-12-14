# Ngocehin

Aplikasi latihan ngomong bahasa Inggris berbasis suara real-time untuk perangkat mobile, menggunakan Gemini 4 Live API. Pengguna bisa berlatih berbicara santai, mendapat koreksi kalimat langsung, melihat estimasi skor setelah sesi selesai, mengulang kosakata dengan Leitner SRS, dan bermain mode Arcade.

## Fitur Utama

### Onboarding 7 langkah
Layar sambutan dengan maskot dan teks karaoke, pemilihan tujuan belajar, 5 level CEFR (`A1` hingga `C1`), demo percakapan koreksi, topik minat, pemilihan karakter partner AI (*Baik*, *Netral*, *Sarkas*, *Marah*), kurva target harian, serta tombol tahan untuk memulai.

### Tab Ngobrol (suara 2 arah dan panggilan melayang)
- Koneksi WebSocket langsung dari browser ke Gemini 4 Live lewat ephemeral token (`POST /api/live/token`).
- Empat karakter AI dengan suara berbeda: *Baik* (`Aoede`), *Netral* (`Kore`), *Sarkas* (`Puck`), dan *Marah* (`Fenrir`). AI menyapa lebih dulu saat sesi dimulai dan menegur jika pengguna diam selama 60 detik.
- Pilihan topik **Ngobrol Bebas** atau **Acak Topik** yang menghasilkan pertanyaan sesuai minat pengguna (tampil dalam bahasa Indonesia atau Inggris mengikuti preferensi `helpLang`).
- Panggilan tetap berjalan saat berpindah ke tab lain dan menampilkan mini-card melayang yang bisa digeser.
- Equalizer 7-batang yang mengikuti suara, bubble `Kamu` rata kanan, saran kalimat *"Lebih natural"*, mode **Hands-free (Auto)**, **Push-to-Talk (PTT)**, serta tombol mikrofon di tengah navigasi bawah.

### Kuota 15 menit per hari dan panel `/admin`
- Sisa waktu dihitung per akun Google (`user:<uid>`) atau per perangkat (`dev:<deviceId>`) melalui `/api/live/quota`, dan sisa detik dikembalikan jika sesi dihentikan lebih awal.
- Halaman `/admin` dilindungi whitelist akun Google (`ADMIN_EMAILS`) untuk mengatur batas menit harian, mengaktifkan mode unlimited, memblokir akun, atau mereset kuota hari ini.

### Evaluasi otomatis (`/results/[id]`)
Menampilkan estimasi Band dan CEFR, empat subskor (*Fluency*, *Lexical*, *Grammar*, *Coherence*), ringkasan kekuatan dan area perbaikan, daftar koreksi kalimat, ekstraksi kosakata otomatis, serta transkrip lengkap.

### Vocab Bank (Leitner SRS)
Flashcard review harian dengan jadwal pengulangan bertahap (`1, 3, 7, 14, 30` hari), pelafalan bahasa Inggris (`speechSynthesis`), cincin progres penguasaan, pencarian, filter, dan tambah kata manual.

### Arcade (Dark Navy)
- **Speaking Challenge (60s)**: pemutar topik acak untuk latihan kelancaran selama 60 detik penuh.
- **Speak or Die**: mode survival 60 detik dengan detektor jeda diam 3 detik dan ekspresi maskot panik.

### Progress dan PWA
Menyimpan streak harian, aktivitas 7 hari terakhir, progress bar target menit harian, insight skill terlemah, backup JSON lokal (IndexedDB via Dexie), ikon PWA, serta banner otomatis saat offline.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4 (palet *Sky & Ocean Blue + White*, Dark Navy khusus Arcade)
- **AI & Audio**: `@google/genai` (`gemini-4-live` untuk suara 2 arah, `gemini-2.5-flash` untuk evaluasi JSON terstruktur), Web Audio API (`AudioWorklet` PCM 16kHz input / 24kHz output)
- **Penyimpanan Lokal**: Dexie.js (IndexedDB `NgocehinDB`, guest-first tanpa wajib login)
- **Proteksi Produksi**: Zod, Upstash Redis (opsional di lokal), Cloudflare Turnstile (opsional di lokal)

## Cara Menjalankan di Lokal

### 1. Instal dependensi & salin environment

Windows PowerShell:
```powershell
npm install
Copy-Item .env.example .env.local
```

macOS / Linux:
```bash
npm install
cp .env.example .env.local
```

### 2. Isi `GEMINI_API_KEY`

Buka `.env.local` dan masukkan API key Gemini kamu pada `GEMINI_API_KEY`. Saat development lokal (`NODE_ENV !== 'production'`), rate-limit dan Turnstile otomatis dilewati agar nyaman diuji.

### 3. Jalankan server lokal

```powershell
npm run dev
```

Buka `http://localhost:3000` di browser.

## Uji di HP Asli (Android Chrome / iOS Safari)

Browser mobile mewajibkan koneksi **HTTPS** untuk mengaktifkan mikrofon (`navigator.mediaDevices.getUserMedia`). Jalankan tunnel cepat:

```powershell
npx cloudflared tunnel --url http://localhost:3000
```

Buka tautan `https://*.trycloudflare.com` yang muncul di Chrome Android atau Safari iPhone.

## Deployment (Vercel)

- **Production URL**: https://ngocehin-ai.vercel.app
- **Deploy ulang dari CLI**:
  ```powershell
  npx vercel deploy --prod
  ```
- Pastikan environment variables dari `.env.example` (terutama `GEMINI_API_KEY`, `COOKIE_SECRET`, `ADMIN_EMAILS`, `UPSTASH_REDIS_REST_*`, dan `NEXT_PUBLIC_FIREBASE_*`) sudah dikonfigurasi di Vercel, serta domain production terdaftar di **Firebase Console → Authentication → Settings → Authorized domains**.

## Struktur Proyek

```text
public/
  audio-processor.js        # AudioWorklet PCM 16kHz + RMS meter
  icon.svg                  # Ikon PWA & favicon maskot Ngocehin
src/
  app/
    (tabs)/
      layout.tsx            # Global Onboarding Guard, LiveSessionProvider, Bottom Nav + Mic FAB
      page.tsx              # Tab Ngobrol
      arcade/page.tsx       # Hub Arcade (Speaking Challenge & Speak or Die)
      vocab/page.tsx        # Vocab Bank + Leitner SRS Daily Review
      progress/page.tsx     # Streak, Weakest Skill, Riwayat
    admin/page.tsx          # Panel kontrol kuota developer (dilindungi ADMIN_EMAILS)
    onboarding/page.tsx     # Onboarding interaktif 7 langkah
    results/[id]/page.tsx   # Detail skor, koreksi, kosakata, & transkrip
    api/
      admin/quota/route.ts  # API admin untuk override & reset kuota per akun
      live/token/route.ts   # Penerbit Ephemeral Token Gemini Live + voice persona
      live/quota/route.ts   # Cek & settlement sisa kuota 15 menit/hari per akun
      session/evaluate/     # Evaluasi transkrip terstruktur pasca-sesi
  components/
    arcade/                 # Arena game 60s & detektor jeda 3 detik
    audio/                  # LiveSessionProvider, LiveSessionView, FloatingCallPopup, AudioSpectrum
    feedback/               # ScoreCard estimasi band & subskor
    mascot/                 # LiveMascot reaktif (idle, listening, speaking, panic)
  hooks/                    # useGeminiLive, useLocalVad, useWakeLock, useEnvSupport
  lib/                      # db (NgocehinDB), analytics, format-reply, prompts, schemas
```

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](LICENSE).
