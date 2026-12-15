export type CefrLevel = 'A1-A2' | 'B1' | 'B1-B2' | 'B2-C1';

export type LessonExercise =
  | {
      id: string;
      type: 'tile_order';
      promptId: string;
      scrambled: string[];
      answer: string;
    }
  | {
      id: string;
      type: 'fill_blank';
      promptId: string;
      sentenceBefore: string;
      sentenceAfter: string;
      options: string[];
      answer: string;
      explanationId: string;
    }
  | {
      id: string;
      type: 'listen_pick';
      promptId: string;
      audioText: string;
      options: string[];
      answer: string;
      explanationId: string;
    };

export interface LearningLesson {
  id: string;
  titleId: string;
  descId: string;
  promptEn: string;
  level: CefrLevel;
  exercises: LessonExercise[];
}

export interface LearningUnit {
  id: string;
  number: number;
  titleId: string;
  subtitleId: string;
  level: CefrLevel;
  lessons: LearningLesson[];
}

export const LEARNING_UNITS: LearningUnit[] = [
  {
    id: 'unit-1',
    number: 1,
    titleId: 'Dasar Sehari-hari',
    subtitleId: 'Obrolan santai & percaya diri bicara dari nol',
    level: 'A1-A2',
    lessons: [
      {
        id: 'u1-l1',
        titleId: 'Perkenalan & aktivitas harian',
        descId: 'Ceritakan dirimu, kesibukan, dan rutinitas pagi.',
        promptEn: 'Introduce yourself and tell me what your typical morning looks like.',
        level: 'A1-A2',
        exercises: [
          {
            id: 'u1-l1-e1',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Saya bangun jam enam setiap pagi."',
            scrambled: ['morning.', 'at', 'six', 'wake', 'every', 'I', 'up'],
            answer: 'I wake up at six every morning.',
          },
          {
            id: 'u1-l1-e2',
            type: 'fill_blank',
            promptId: 'Lengkapi perkenalan kerja yang natural:',
            sentenceBefore: 'I work',
            sentenceAfter: 'a software engineer in Jakarta.',
            options: ['as', 'like', 'for', 'with'],
            answer: 'as',
            explanationId: 'Gunakan "work as + profesi" untuk menyebutkan pekerjaanmu.',
          },
          {
            id: 'u1-l1-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan audio lalu pilih arti bahasa Indonesia yang tepat:',
            audioText: 'After breakfast, I usually check my emails before starting work.',
            options: [
              'Setelah sarapan, saya biasanya mengecek email sebelum mulai bekerja.',
              'Sebelum sarapan, saya selalu olahraga dulu di taman.',
              'Saat makan siang, saya sering menelepon rekan kerja.',
              'Setelah pulang kerja, saya langsung tidur lebih awal.',
            ],
            answer: 'Setelah sarapan, saya biasanya mengecek email sebelum mulai bekerja.',
            explanationId: '"After breakfast" = setelah sarapan, "check my emails" = mengecek email.',
          },
        ],
      },
      {
        id: 'u1-l2',
        titleId: 'Pesan kopi & makanan di luar',
        descId: 'Minta menu, ukuran, dan tambahan khusus dengan sopan.',
        promptEn: 'Roleplay ordering an iced coffee and a pastry at a busy cafe.',
        level: 'A1-A2',
        exercises: [
          {
            id: 'u1-l2-e1',
            type: 'fill_blank',
            promptId: 'Pilih cara paling sopan untuk memesan di kafe:',
            sentenceBefore: 'Hi, can I',
            sentenceAfter: 'an iced latte with oat milk, please?',
            options: ['get', 'take', 'buy', 'ask'],
            answer: 'get',
            explanationId: '"Can I get..." sangat umum dan sopan saat memesan makanan atau minuman.',
          },
          {
            id: 'u1-l2-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Apakah minuman ini tersedia dalam ukuran besar?"',
            scrambled: ['in', 'come', 'Does', 'a', 'this', 'large?', 'size'],
            answer: 'Does this come in a large size?',
          },
          {
            id: 'u1-l2-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan pelayan kafe lalu pilih maksudnya:',
            audioText: 'Would you like that for here or to go?',
            options: [
              'Apakah mau dinikmati di sini atau dibawa pulang?',
              'Apakah mau pakai gula tambahan atau tidak?',
              'Apakah Anda ingin membayar dengan tunai atau kartu?',
              'Apakah Anda mau ukuran kecil atau sedang?',
            ],
            answer: 'Apakah mau dinikmati di sini atau dibawa pulang?',
            explanationId: '"For here" artinya makan di tempat, "to go" artinya dibungkus/dibawa pulang.',
          },
        ],
      },
      {
        id: 'u1-l3',
        titleId: 'Cerita soal akhir pekanmu',
        descId: 'Gunakan past tense sederhana untuk menceritakan liburan.',
        promptEn: 'What did you do last weekend, and what was the highlight?',
        level: 'A1-A2',
        exercises: [
          {
            id: 'u1-l3-e1',
            type: 'fill_blank',
            promptId: 'Pilih bentuk lampau (past tense) yang benar:',
            sentenceBefore: 'Last Sunday, my friends and I',
            sentenceAfter: 'to a cozy ramen shop.',
            options: ['went', 'go', 'going', 'gone'],
            answer: 'went',
            explanationId: 'Bentuk past tense dari "go" adalah "went" karena kejadiannya Minggu lalu.',
          },
          {
            id: 'u1-l3-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Bagian terbaiknya adalah menonton matahari terbenam."',
            scrambled: ['watching', 'was', 'The', 'sunset.', 'best', 'the', 'part'],
            answer: 'The best part was watching the sunset.',
          },
          {
            id: 'u1-l3-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan cerita berikut lalu pilih arti yang tepat:',
            audioText: 'I stayed home all Saturday just to catch up on sleep.',
            options: [
              'Saya di rumah seharian hari Sabtu hanya untuk menebus kurang tidur.',
              'Saya pergi ke luar kota hari Sabtu pagi bersama keluarga.',
              'Saya bekerja lembur sepanjang akhir pekan di kantor.',
              'Saya bangun pagi sekali untuk lari maraton.',
            ],
            answer: 'Saya di rumah seharian hari Sabtu hanya untuk menebus kurang tidur.',
            explanationId: '"Catch up on sleep" berarti tidur untuk menebus waktu tidur yang kurang.',
          },
        ],
      },
    ],
  },
  {
    id: 'unit-2',
    number: 2,
    titleId: 'Perjalanan & Situasi Nyata',
    subtitleId: 'Bertahan lancar saat jalan-jalan ke luar negeri',
    level: 'B1',
    lessons: [
      {
        id: 'u2-l1',
        titleId: 'Tanya tempat makan ke warga lokal',
        descId: 'Minta rekomendasi kuliner enak di luar area turis.',
        promptEn: 'Ask a local for an authentic restaurant recommendation nearby.',
        level: 'B1',
        exercises: [
          {
            id: 'u2-l1-e1',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Ada tempat makan lokal yang Anda rekomendasikan?"',
            scrambled: ['any', 'Do', 'local', 'recommend?', 'you', 'spots', 'food'],
            answer: 'Do you recommend any local food spots?',
          },
          {
            id: 'u2-l1-e2',
            type: 'fill_blank',
            promptId: 'Lengkapi pertanyaan jarak jalan kaki:',
            sentenceBefore: 'Is it within',
            sentenceAfter: 'distance from this station?',
            options: ['walking', 'walked', 'walk', 'walks'],
            answer: 'walking',
            explanationId: 'Frasa tetapnya adalah "within walking distance" (bisa dijangkau dengan berjalan kaki).',
          },
          {
            id: 'u2-l1-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan jawaban warga lokal:',
            audioText: 'Skip the main street and turn left into the alley for the best noodles.',
            options: [
              'Lewati jalan utama lalu belok kiri ke gang untuk mi terenak.',
              'Jalan terus di jalan utama sampai ujung lampu merah.',
              'Toko mi itu sudah tutup sejak jam tiga sore tadi.',
              'Anda harus naik taksi sekitar dua puluh menit ke sana.',
            ],
            answer: 'Lewati jalan utama lalu belok kiri ke gang untuk mi terenak.',
            explanationId: '"Skip the main street" = lewati jalan utama, "alley" = gang.',
          },
        ],
      },
      {
        id: 'u2-l2',
        titleId: 'Mengatasi masalah kamar hotel',
        descId: 'Komplain sopan dan minta pindah kamar jika ada kendala.',
        promptEn: 'Your hotel room AC is broken. Politely ask the front desk to help.',
        level: 'B1',
        exercises: [
          {
            id: 'u2-l2-e1',
            type: 'fill_blank',
            promptId: 'Sampaikan kendala ke resepsionis dengan sopan:',
            sentenceBefore: 'Excuse me, there seems to be an',
            sentenceAfter: 'with the air conditioning in my room.',
            options: ['issue', 'angry', 'broken', 'trouble'],
            answer: 'issue',
            explanationId: '"There seems to be an issue with..." terdengar sopan dan profesional.',
          },
          {
            id: 'u2-l2-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Apakah mungkin untuk pindah ke kamar lain?"',
            scrambled: ['to', 'possible', 'another', 'switch', 'it', 'Is', 'room?'],
            answer: 'Is it possible to switch to another room?',
          },
          {
            id: 'u2-l2-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan respon staf hotel:',
            audioText: 'We can move you to a quiet room on the fifth floor right away.',
            options: [
              'Kami bisa memindahkan Anda ke kamar yang tenang di lantai lima sekarang juga.',
              'Teknisi kami baru bisa datang besok pagi jam sembilan.',
              'Maaf, semua kamar di hotel ini sedang penuh malam ini.',
              'Anda harus membayar biaya tambahan untuk pindah kamar.',
            ],
            answer: 'Kami bisa memindahkan Anda ke kamar yang tenang di lantai lima sekarang juga.',
            explanationId: '"Right away" artinya segera / sekarang juga.',
          },
        ],
      },
      {
        id: 'u2-l3',
        titleId: 'Bikin janji & ubah jadwal',
        descId: 'Atur waktu ketemu dan negosiasi ulang jadwal dengan sopan.',
        promptEn: 'You need to reschedule a coffee meetup with a friend to tomorrow.',
        level: 'B1',
        exercises: [
          {
            id: 'u2-l3-e1',
            type: 'fill_blank',
            promptId: 'Lengkapi kalimat saat mendadak berhalangan:',
            sentenceBefore: 'Something urgent',
            sentenceAfter: 'up at work, can we meet tomorrow instead?',
            options: ['came', 'went', 'made', 'took'],
            answer: 'came',
            explanationId: '"Something came up" adalah idiom natural untuk "ada urusan mendadak".',
          },
          {
            id: 'u2-l3-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Apakah jam tiga sore cocok untukmu?"',
            scrambled: ['Does', 'you?', 'for', 'PM', 'work', 'three'],
            answer: 'Does three PM work for you?',
          },
          {
            id: 'u2-l3-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan balasan temanmu:',
            audioText: 'No worries at all, let us aim for tomorrow afternoon around four.',
            options: [
              'Santai saja tidak masalah, yuk kita usahakan besok sore sekitar jam empat.',
              'Saya tidak bisa besok, mungkin minggu depan saja ya.',
              'Tolong kabari saya kalau kamu sudah sampai di kafe.',
              'Sebenarnya saya sudah menunggu di depan pintu masuk.',
            ],
            answer: 'Santai saja tidak masalah, yuk kita usahakan besok sore sekitar jam empat.',
            explanationId: '"No worries at all" = tidak masalah sama sekali, "aim for" = mengagendakan/menargetkan.',
          },
        ],
      },
    ],
  },
  {
    id: 'unit-3',
    number: 3,
    titleId: 'Karier & Diskusi Kerja',
    subtitleId: 'Bicara jelas di meeting, interview, dan presentasi',
    level: 'B1-B2',
    lessons: [
      {
        id: 'u3-l1',
        titleId: 'Jawab "Tell me about yourself"',
        descId: 'Ringkas pengalaman dan kekuatanmu dalam 45 detik.',
        promptEn: 'Give a crisp 45-second interview intro about your background and strengths.',
        level: 'B1-B2',
        exercises: [
          {
            id: 'u3-l1-e1',
            type: 'tile_order',
            promptId: 'Susun kalimat pembuka interview yang kuat:',
            scrambled: ['years', 'five', 'have', 'experience', 'in', 'I', 'design.', 'of'],
            answer: 'I have five years of experience in design.',
          },
          {
            id: 'u3-l1-e2',
            type: 'fill_blank',
            promptId: 'Pilih kata yang tepat untuk menekankan keahlian:',
            sentenceBefore: 'My main strength is',
            sentenceAfter: 'complex problems into simple solutions.',
            options: ['turning', 'doing', 'giving', 'holding'],
            answer: 'turning',
            explanationId: '"Turning X into Y" berarti mengubah sesuatu menjadi lebih baik/sederhana.',
          },
          {
            id: 'u3-l1-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan pertanyaan pewawancara:',
            audioText: 'What motivated you to apply for this leadership role?',
            options: [
              'Apa yang memotivasi Anda untuk melamar posisi kepemimpinan ini?',
              'Berapa ekspektasi gaji Anda untuk posisi ini?',
              'Kapan Anda bisa mulai bergabung dengan tim kami?',
              'Bagaimana cara Anda mengatasi konflik dengan manajer?',
            ],
            answer: 'Apa yang memotivasi Anda untuk melamar posisi kepemimpinan ini?',
            explanationId: '"Motivated you to apply" = memotivasi Anda untuk melamar.',
          },
        ],
      },
      {
        id: 'u3-l2',
        titleId: 'Update progres di daily standup',
        descId: 'Jelaskan apa yang sudah selesai, rencana hari ini, dan blocker.',
        promptEn: 'Give a quick standup update on your current project and any blockers.',
        level: 'B1-B2',
        exercises: [
          {
            id: 'u3-l2-e1',
            type: 'fill_blank',
            promptId: 'Lengkapi kalimat laporan kendala (blocker):',
            sentenceBefore: 'I am currently',
            sentenceAfter: 'on the API response from the backend team.',
            options: ['blocked', 'stucking', 'stopped', 'closing'],
            answer: 'blocked',
            explanationId: 'Dalam istilah kerja/tech, "I am blocked on..." berarti terhambat menunggu sesuatu.',
          },
          {
            id: 'u3-l2-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Saya sudah menyelesaikan desain beranda kemarin."',
            scrambled: ['homepage', 'finished', 'design', 'the', 'yesterday.', 'I'],
            answer: 'I finished the homepage design yesterday.',
          },
          {
            id: 'u3-l2-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan update rekan timmu:',
            audioText: 'I will wrap up the testing phase by five today.',
            options: [
              'Saya akan menuntaskan tahap pengujian sebelum jam lima hari ini.',
              'Saya baru akan memulai pengujian minggu depan.',
              'Tim kami menemukan banyak bug baru di halaman utama.',
              'Rapat hari ini dibatalkan karena jadwal padat.',
            ],
            answer: 'Saya akan menuntaskan tahap pengujian sebelum jam lima hari ini.',
            explanationId: '"Wrap up" artinya menyelesaikan/menuntaskan pekerjaan.',
          },
        ],
      },
      {
        id: 'u3-l3',
        titleId: 'Tidak setuju secara diplomatis',
        descId: 'Sampaikan pendapat berbeda tanpa terdengar kasar.',
        promptEn: 'Politely push back on an unrealistic deadline proposed in a meeting.',
        level: 'B1-B2',
        exercises: [
          {
            id: 'u3-l3-e1',
            type: 'fill_blank',
            promptId: 'Pilih frasa diplomatis untuk menyampaikan sudut pandang lain:',
            sentenceBefore: 'I see your point,',
            sentenceAfter: 'that timeline might hurt our code quality.',
            options: ['however', 'because', 'so', 'unless'],
            answer: 'however',
            explanationId: '"I see your point, however..." mengakui ide lawan bicara sebelum memberi sanggahan.',
          },
          {
            id: 'u3-l3-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Bagaimana jika kita membagi rilisnya menjadi dua fase?"',
            scrambled: ['if', 'into', 'What', 'split', 'we', 'two', 'phases?', 'the', 'release'],
            answer: 'What if we split the release into two phases?',
          },
          {
            id: 'u3-l3-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan respon manajer:',
            audioText: 'That is a fair concern, let us prioritize the core features first.',
            options: [
              'Itu kekhawatiran yang masuk akal, mari kita prioritaskan fitur utama dulu.',
              'Tidak bisa, semua fitur harus selesai malam ini juga.',
              'Saya kurang setuju dengan alasan teknis yang kamu berikan.',
              'Mari kita tunda proyek ini sampai bulan depan.',
            ],
            answer: 'Itu kekhawatiran yang masuk akal, mari kita prioritaskan fitur utama dulu.',
            explanationId: '"A fair concern" berarti kekhawatiran yang wajar dan beralasan.',
          },
        ],
      },
    ],
  },
  {
    id: 'unit-4',
    number: 4,
    titleId: 'Opini & Berpikir Kritis',
    subtitleId: 'Bahas topik kompleks dengan struktur yang rapi',
    level: 'B2-C1',
    lessons: [
      {
        id: 'u4-l1',
        titleId: 'Bandingkan dua pilihan sulit',
        descId: 'Timbang plus-minus kerja remote vs kerja di kantor.',
        promptEn: 'Compare working remotely versus working from an office. Which fits you better?',
        level: 'B2-C1',
        exercises: [
          {
            id: 'u4-l1-e1',
            type: 'fill_blank',
            promptId: 'Pilih kata penghubung kontras tingkat lanjut:',
            sentenceBefore: 'Remote work saves commuting time;',
            sentenceAfter: ', it can feel isolating over time.',
            options: ['nevertheless', 'moreover', 'therefore', 'likewise'],
            answer: 'nevertheless',
            explanationId: '"Nevertheless" setara dengan "namun demikian" untuk menunjukkan kontras.',
          },
          {
            id: 'u4-l1-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Kerja tatap muka membangun ikatan tim lebih cepat."',
            scrambled: ['collaboration', 'builds', 'faster.', 'In-person', 'team', 'trust'],
            answer: 'In-person collaboration builds team trust faster.',
          },
          {
            id: 'u4-l1-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan argumen berikut:',
            audioText: 'On the flip side, flexible hours often boost overall job satisfaction.',
            options: [
              'Di sisi lain, jam kerja fleksibel sering meningkatkan kepuasan kerja secara keseluruhan.',
              'Oleh karena itu, semua karyawan wajib hadir di kantor setiap hari.',
              'Masalah utamanya adalah biaya sewa kantor yang terlalu mahal.',
              'Banyak perusahaan mulai mengurangi jumlah rapat mingguan.',
            ],
            answer: 'Di sisi lain, jam kerja fleksibel sering meningkatkan kepuasan kerja secara keseluruhan.',
            explanationId: '"On the flip side" adalah idiom natural untuk "di sisi lain".',
          },
        ],
      },
      {
        id: 'u4-l2',
        titleId: 'Jelaskan tren teknologi atau AI',
        descId: 'Berikan contoh nyata dan prediksi dampak ke depan.',
        promptEn: 'How has AI changed the way people learn or work in your field?',
        level: 'B2-C1',
        exercises: [
          {
            id: 'u4-l2-e1',
            type: 'tile_order',
            promptId: 'Susun kalimat: "AI mempercepat tugas berulang secara drastis."',
            scrambled: ['repetitive', 'dramatically', 'AI', 'tasks.', 'speeds', 'up'],
            answer: 'AI dramatically speeds up repetitive tasks.',
          },
          {
            id: 'u4-l2-e2',
            type: 'fill_blank',
            promptId: 'Lengkapi kalimat tentang verifikasi informasi:',
            sentenceBefore: 'Still, human judgment remains',
            sentenceAfter: 'for verifying accuracy.',
            options: ['crucial', 'optional', 'fragile', 'absent'],
            answer: 'crucial',
            explanationId: '"Remains crucial" berarti tetap sangat penting/krusial.',
          },
          {
            id: 'u4-l2-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan pendapat pembicara:',
            audioText: 'The biggest shift is that anyone can prototype an idea in hours.',
            options: [
              'Perubahan terbesarnya adalah siapa pun kini bisa membuat purwarupa ide dalam hitungan jam.',
              'Tantangan terbesarnya adalah biaya server yang terus meningkat.',
              'Banyak pelajar tidak lagi membutuhkan mentor manusia.',
              'Teknologi lama masih jauh lebih cepat dibanding alat modern.',
            ],
            answer: 'Perubahan terbesarnya adalah siapa pun kini bisa membuat purwarupa ide dalam hitungan jam.',
            explanationId: '"Prototype an idea" = membuat purwarupa/model awal dari sebuah ide.',
          },
        ],
      },
      {
        id: 'u4-l3',
        titleId: 'Debat santai dengan argumen kuat',
        descId: 'Pertahankan pendapatmu dengan alasan & contoh spesifik.',
        promptEn: 'Should social media platforms ban short-form video algorithms for teens?',
        level: 'B2-C1',
        exercises: [
          {
            id: 'u4-l3-e1',
            type: 'fill_blank',
            promptId: 'Pilih frasa untuk memberi bukti atau alasan:',
            sentenceBefore: 'Research',
            sentenceAfter: 'that endless scrolling reduces attention span.',
            options: ['suggests', 'speaks', 'tells', 'forces'],
            answer: 'suggests',
            explanationId: 'Dalam diskusi formal/akademik, "Research suggests that..." sangat natural.',
          },
          {
            id: 'u4-l3-e2',
            type: 'tile_order',
            promptId: 'Susun kalimat: "Edukasi digital jauh lebih efektif daripada larangan total."',
            scrambled: ['more', 'Digital', 'effective', 'literacy', 'than', 'is', 'bans.', 'total'],
            answer: 'Digital literacy is more effective than total bans.',
          },
          {
            id: 'u4-l3-e3',
            type: 'listen_pick',
            promptId: 'Dengarkan kesimpulan debat:',
            audioText: 'Ultimately, platforms need stronger guardrails without limiting creativity.',
            options: [
              'Pada akhirnya, platform butuh batasan yang lebih kuat tanpa membatasi kreativitas.',
              'Semua aplikasi media sosial sebaiknya ditutup untuk sementara waktu.',
              'Anak muda lebih suka membaca artikel panjang daripada video pendek.',
              'Orang tua tidak perlu ikut campur dalam aktivitas daring remaja.',
            ],
            answer: 'Pada akhirnya, platform butuh batasan yang lebih kuat tanpa membatasi kreativitas.',
            explanationId: '"Guardrails" berarti pagar pengaman atau batasan yang sehat.',
          },
        ],
      },
    ],
  },
];
