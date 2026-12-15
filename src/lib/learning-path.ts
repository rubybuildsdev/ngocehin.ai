import type { CefrLevel } from './schemas';

export interface LearningLesson {
  id: string;
  titleId: string;
  descId: string;
  promptEn: string;
  level: CefrLevel;
}

export interface LearningUnit {
  id: string;
  unitNumber: number;
  title: string;
  subtitle: string;
  levelBadge: string;
  lessons: LearningLesson[];
}

export const LEARNING_UNITS: LearningUnit[] = [
  {
    id: 'unit-1',
    unitNumber: 1,
    title: 'Dasar Sehari-hari',
    subtitle: 'Obrolan santai & percaya diri bicara dari nol',
    levelBadge: 'A1–A2',
    lessons: [
      {
        id: 'u1-l1',
        titleId: 'Perkenalan & aktivitas harian',
        descId: 'Ceritakan dirimu, kesibukan, dan rutinitas pagi.',
        promptEn: 'Introduce yourself and talk about your daily morning routine',
        level: 'A1',
      },
      {
        id: 'u1-l2',
        titleId: 'Pesan kopi & makanan di luar',
        descId: 'Minta menu, ukuran, dan tambahan khusus.',
        promptEn: 'Order coffee and food at a cafe with a special request',
        level: 'A2',
      },
      {
        id: 'u1-l3',
        titleId: 'Cerita soal akhir pekanmu',
        descId: 'Gunakan past tense sederhana untuk kegiatan kemarin.',
        promptEn: 'Talk about what you did last weekend and your favorite part',
        level: 'A2',
      },
    ],
  },
  {
    id: 'unit-2',
    unitNumber: 2,
    title: 'Perjalanan & Situasi Nyata',
    subtitle: 'Bertahan lancar saat jalan-jalan ke luar negeri',
    levelBadge: 'B1',
    lessons: [
      {
        id: 'u2-l1',
        titleId: 'Tanya tempat makan ke warga lokal',
        descId: 'Minta rekomendasi kuliner enak di luar area turis.',
        promptEn: 'Ask a local for honest street food recommendations away from tourist traps',
        level: 'B1',
      },
      {
        id: 'u2-l2',
        titleId: 'Mengatasi masalah kamar hotel',
        descId: 'Komplain sopan dan minta pindah kamar saat check-in.',
        promptEn: 'Politely explain a room issue at a hotel reception and request a switch',
        level: 'B1',
      },
      {
        id: 'u2-l3',
        titleId: 'Di bandara & perubahan gate',
        descId: 'Tanya petugas saat jadwal terbang atau gate berubah.',
        promptEn: 'Ask airport staff for help after a sudden boarding gate change',
        level: 'B1',
      },
    ],
  },
  {
    id: 'unit-3',
    unitNumber: 3,
    title: 'Kerja & Wawancara',
    subtitle: 'Bicara jelas di rapat, presentasi, dan interview',
    levelBadge: 'B1–B2',
    lessons: [
      {
        id: 'u3-l1',
        titleId: 'Jawab "Tell me about yourself"',
        descId: 'Rangkum pengalaman dan kekuatanmu dalam 60 detik.',
        promptEn: 'Answer "Tell me about yourself" clearly for a job interview',
        level: 'B1',
      },
      {
        id: 'u3-l2',
        titleId: 'Ceritakan masalah yang berhasil kamu bereskan',
        descId: 'Gunakan alur situasi, tindakan, dan hasil nyata.',
        promptEn: 'Describe a tough problem you solved at work and what happened',
        level: 'B2',
      },
      {
        id: 'u3-l3',
        titleId: 'Minta perpanjangan deadline dengan sopan',
        descId: 'Jelaskan kendala dan tawarkan jadwal realistis.',
        promptEn: 'Explain a task delay to your manager and propose a realistic new deadline',
        level: 'B2',
      },
    ],
  },
  {
    id: 'unit-4',
    unitNumber: 4,
    title: 'Opini & Diskusi',
    subtitle: 'Sampaikan argumen tajam & alasan yang terstruktur',
    levelBadge: 'B2–C1',
    lessons: [
      {
        id: 'u4-l1',
        titleId: 'Kerja remote vs masuk kantor',
        descId: 'Bandingkan kelebihan, kekurangan, dan posisimu.',
        promptEn: 'Discuss whether working from home is better than working in an office',
        level: 'B2',
      },
      {
        id: 'u4-l2',
        titleId: 'Dampak AI di kerjaan sehari-hari',
        descId: 'Berikan contoh nyata tugas yang terbantu atau berisiko.',
        promptEn: 'Share your honest view on how AI tools affect everyday jobs',
        level: 'C1',
      },
      {
        id: 'u4-l3',
        titleId: 'Tidak setuju secara sopan tapi tegas',
        descId: 'Latih kalimat sanggahan tanpa terdengar kasar.',
        promptEn: 'Practice politely disagreeing with a popular opinion and giving reasons',
        level: 'C1',
      },
    ],
  },
];
