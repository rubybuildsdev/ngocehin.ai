# Ngocehin

**Teman ngoceh bahasa Inggris berbasis AI real-time** untuk pengguna mobile-first, ditenagai oleh **Gemini 4 Live API**. Latihan ngomong santai tanpa takut salah, langsung dengan koreksi suara natural, evaluasi skor pasca-sesi, Vocab Bank Leitner SRS, dan mini-game Arcade.

## Fitur Utama

- **Onboarding Interaktif 6 Langkah**: Layar Welcome dengan maskot reaktif dan teks karaoke, pilih tujuan belajar, 5 level CEFR (`A1` hingga `C1`) dengan indikator batang sinyal, demo percakapan koreksi, pilih topik minat, kurva target harian SVG 60fps, serta interaksi penutup *Press & Hold* (*"Janji sudah diucapkan. Deal!"*).
- **Tab Talk (Percakapan Suara 2 Arah)**:
  - Koneksi WebSocket langsung dari browser ke Gemini 4 Live menggunakan **Ephemeral Token** (`POST /api/live/token`) dengan `liveConnectConstraints` terkunci di server.
  - **Adaptive Scaffolding** menyesuaikan level CEFR dan toggle Bantuan Bahasa Indonesia.
  - **Subtitle Real-time & Hirarki Koreksi**: Memisahkan saran kalimat *"Lebih natural"* dari pertanyaan lanjutan AI agar mudah dibaca, ditambah *bottom sheet* riwayat obrolan.
  - Mendukung mode **Hands-free (Auto)**, **Push-to-Talk (PTT)** (default di iOS), barge-in interrupt, *Session Resumption*, dan *Screen Wake Lock*.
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
- Pastikan environment variables dari `.env.example` (terutama `GEMINI_API_KEY`, `COOKIE_SECRET`, dan `NEXT_PUBLIC_FIREBASE_*`) sudah dikonfigurasi di Vercel, serta domain production terdaftar di **Firebase Console → Authentication → Settings → Authorized domains**.

## Struktur Proyek

```text
public/
  audio-processor.js        # AudioWorklet PCM 16kHz + RMS meter
  icon.svg                  # Ikon PWA & favicon maskot Ngocehin
src/
  app/
    (tabs)/
      layout.tsx            # Global Onboarding Guard, Bottom Nav, Offline Banner
      page.tsx              # Tab Talk
      arcade/page.tsx       # Hub Arcade (Speaking Challenge & Speak or Die)
      vocab/page.tsx        # Vocab Bank + Leitner SRS Daily Review
      progress/page.tsx     # Streak, Weakest Skill, Backup JSON, Riwayat
    onboarding/page.tsx     # Onboarding interaktif 6 langkah
    results/[id]/page.tsx   # Detail skor, koreksi, kosakata, & transkrip
    api/
      live/token/route.ts   # Penerbit Ephemeral Token Gemini Live
      session/evaluate/     # Evaluasi transkrip terstruktur pasca-sesi
  components/
    arcade/                 # Arena game 60s & detektor jeda 3 detik
    audio/                  # LiveSessionView & panduan izin mikrofon
    feedback/               # ScoreCard estimasi band & subskor
    mascot/                 # LiveMascot reaktif (idle, listening, speaking, panic)
  hooks/                    # useGeminiLive, useLocalVad, useWakeLock, useEnvSupport
  lib/                      # db (NgocehinDB), analytics, format-reply, prompts, schemas
```

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](LICENSE).
