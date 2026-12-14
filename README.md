# Ngocehin

**Teman ngoceh bahasa Inggris berbasis AI real-time** untuk pengguna mobile-first, ditenagai oleh **Gemini 4 Live API**. Latihan ngomong santai tanpa takut salah, langsung dengan koreksi suara natural, evaluasi skor pasca-sesi, Vocab Bank Leitner SRS, dan mini-game Arcade.

## Fitur Utama

- **Onboarding Interaktif 7 Langkah**: Layar Welcome dengan maskot reaktif dan teks karaoke, pilih tujuan belajar, 5 level CEFR (`A1` hingga `C1`), demo percakapan koreksi, pilih topik minat, pilih **Karakter Partner AI** (*Baik*, *Netral*, *Sarkas*, *Marah*), kurva target harian SVG 60fps, serta interaksi penutup *Press & Hold* (*"Janji sudah diucapkan. Deal!"*).
- **Tab Ngobrol (Percakapan Suara 2 Arah + Floating Call)**:
  - Koneksi WebSocket langsung dari browser ke Gemini 4 Live menggunakan **Ephemeral Token** (`POST /api/live/token`) dengan `liveConnectConstraints` terkunci di server.
  - **4 Persona AI & Suara Berbeda**: *Baik* (`Aoede`), *Netral* (`Kore`), *Sarkas* (`Puck`), dan *Marah* (`Fenrir`). AI menyapa duluan saat sesi dimulai dan menegur tiap 60 detik diam.
  - **Topik Fleksibel**: Pilih **Ngobrol Bebas** atau **Acak Topik** (dadu) yang menghasilkan pertanyaan relevan sesuai minat & kombinasi minat user (bahasa Indonesia atau Inggris sesuai `helpLang`).
  - **Sesi Tetap Berjalan & Floating Popup**: Pindah ke tab lain tidak memutus panggilan; muncul mini-card melayang yang bisa di-drag.
  - **Spectrum Suara & Subtitle Real-time**: Equalizer 7-batang reaktif, bubble `Kamu` rata kanan, saran *"Lebih natural"*, serta mode **Hands-free (Auto)**, **Push-to-Talk (PTT)**, dan **Tombol Mic Tengah** di bottom nav.
- **Kuota 15 Menit/Hari per Akun & Panel `/admin`**:
  - Pelacakan sisa waktu nyata per akun Google (`user:<uid>`) atau perangkat (`dev:<deviceId>`) lewat `/api/live/quota` (sisa detik dikembalikan jika sesi berhenti lebih awal).
  - Halaman `/admin` dilindungi **Google Auth Whitelist (`ADMIN_EMAILS`)** untuk mengatur limit menit harian, mode *Unlimited*, blokir akun, atau reset kuota harian.
- **Evaluasi Otomatis (`/results/[id]`)**: Estimasi Band & CEFR, 4 subskor (*Fluency*, *Lexical*, *Grammar*, *Coherence*), ringkasan kekuatan dan area perbaikan, daftar koreksi kalimat, ekstraksi kosakata otomatis, dan transkrip penuh.
- **Tab Vocab Bank (Leitner SRS)**: Flashcard Daily Review dengan jadwal pengulangan spasi (`1, 3, 7, 14, 30` hari), audio pelafalan bahasa Inggris (`speechSynthesis`), cincin progres penguasaan, pencarian, filter, dan tambah kata manual.
- **Tab Arcade (Dark Navy)**:
  - **Speaking Challenge (60s)**: Pemutar topik acak dan latihan kelancaran 60 detik penuh.
  - **Speak or Die**: Mode survival 60 detik dengan detektor jeda diam 3 detik real-time dan ekspresi maskot panik.
- **Tab Progress & PWA**: Streak harian, strip aktivitas 7 hari terakhir, progress bar target menit harian, **Weakest Skill Insight**, Export/Import backup JSON lokal (IndexedDB via Dexie), ikon aplikasi PWA, dan banner otomatis saat offline.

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
