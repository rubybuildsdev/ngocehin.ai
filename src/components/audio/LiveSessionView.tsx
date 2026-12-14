'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { RELAXED_SPRING, TAB_TRANSITION } from '@/lib/motion';
import {
  Mic,
  MicOff,
  Captions,
  Hand,
  RefreshCw,
  Loader2,
  MessageSquareText,
  Check,
  User as UserIcon,
  Flame,
  Dices,
  Sparkles,
  MessageCircle,
} from 'lucide-react';
import { type AiPersona, type HelpLang, type LearnerLevel } from '@/lib/schemas';
import { db, evaluateAndSaveSession, getUserPrefs } from '@/lib/db';
import { computeStreak, computeTodayMinutes } from '@/lib/analytics';
import { subscribeAuthState } from '@/lib/firebase';
import { useGeminiLive } from '@/hooks/useGeminiLive';
import { useWakeLock } from '@/hooks/useWakeLock';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { AudioSpectrum } from '@/components/audio/AudioSpectrum';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { PermissionGuide } from './PermissionGuide';
import { TranscriptBubble } from './TranscriptBubble';

const IN_APP_REGEX = /(FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|BytedanceWebview|wv\))/i;

type TopicItem = { id: string; en: string };

const INTEREST_TOPIC_POOLS: Record<string, TopicItem[]> = {
  'Film & serial': [
    { id: 'Film apa yang semua orang suka tapi diam-diam kamu benci?', en: 'What movie does everyone love that you secretly hated?' },
    { id: 'Serial apa yang selalu kamu tonton ulang daripada mulai judul baru?', en: 'Which comfort show do you keep rewatching instead of starting something new?' },
    { id: 'Plot twist film mana yang paling bikin kamu kaget?', en: 'What movie plot twist actually caught you off guard?' },
    { id: 'Penjahat di film mana yang menurutmu sebenernya ada benarnya?', en: 'Which movie villain kind of had a point?' },
    { id: 'Adegan film apa yang tiap ditonton selalu bikin mata berkaca-kaca?', en: 'What movie scene still makes you tear up every time?' },
    { id: 'Kamu tim maraton satu musim sekaligus atau nunggu seminggu per episode?', en: 'Do you binge-watch a whole season at once or wait week by week?' },
    { id: 'Film bagus tapi kurang terkenal apa yang sering kamu rekomendasikan ke teman?', en: 'What underrated movie do you keep telling your friends to watch?' },
    { id: 'Buku atau komik apa yang pengin banget kamu lihat versi filmnya?', en: 'Which book or comic do you wish they would adapt properly?' },
    { id: 'Pernah matiin film di tengah jalan karena nggak cocok? Film apa itu?', en: 'Have you ever turned off a movie halfway through? Which one?' },
    { id: 'Menurutmu trailer film sekarang terlalu banyak kasih spoiler nggak sih?', en: 'Do you think movie trailers give away way too much these days?' },
  ],
  Musik: [
    { id: 'Lagu apa yang lagi kamu putar terus minggu ini?', en: 'What song have you had on repeat all week?' },
    { id: 'Konser atau acara musik mana yang paling berkesan buatmu?', en: 'What is the best live concert or gig you have ever been to?' },
    { id: 'Buatmu lebih penting lirik lagu yang kena atau melodi yang enak?', en: 'Do you care more about the lyrics or the beat?' },
    { id: 'Lagu apa yang paling sering kamu putar pas lagi butuh fokus kerja?', en: 'What do you actually play when you need to focus on work?' },
    { id: 'Musisi lama siapa yang masih sering kamu dengerin sampai sekarang?', en: 'Which artist from years ago do you still listen to?' },
    { id: 'Soundtrack film atau game apa yang menurutmu lebih enak dari lagu radio?', en: 'What movie or game soundtrack hits harder than pop radio?' },
    { id: 'Seberapa jauh selera musikmu berubah dibanding zaman sekolah dulu?', en: 'How has your music taste changed since high school?' },
    { id: 'Kalau disuruh pilih, kamu lebih suka nyanyi santai atau belajar main alat musik?', en: 'Would you rather sing for fun or actually learn an instrument?' },
    { id: 'Lagu apa yang langsung ngingetin kamu ke satu kenangan tertentu?', en: 'Which song instantly takes you back to a specific memory?' },
    { id: 'Kamu lebih pilih nonton konser stadion besar atau panggung kecil yang intim?', en: 'Would you rather go to a huge stadium tour or a tiny local venue?' },
  ],
  Traveling: [
    { id: 'Jajanan pinggir jalan dari liburan mana yang masih kepikiran sampai sekarang?', en: 'What street food from a trip do you still think about?' },
    { id: 'Kamu lebih suka jalan-jalan sendirian atau bareng rombongan teman?', en: 'Do you prefer traveling alone or coordinating a trip with friends?' },
    { id: 'Kota atau pantai mana yang pengin banget kamu datangi dua kali?', en: 'Which city or beach would you gladly visit twice?' },
    { id: 'Apa cerita terlucu atau paling apes soal pesawat delay atau koper nyasar?', en: 'What is your worst flight delay, missed train, or lost luggage story?' },
    { id: 'Pas liburan, kamu tim satu ransel kecil atau bawa koper besar?', en: 'Are you the person who packs one tiny backpack or three suitcases?' },
    { id: 'Lebih seru datang ke tempat wisata terkenal atau jalan kaki acak di sekitar kota?', en: 'Do you prefer famous landmarks or just wandering around a random neighborhood?' },
    { id: 'Kamu tipe bangun pagi buat naik gunung atau begadang keliling kota?', en: 'Would you rather wake up early for the mountains or stay up late in a big city?' },
    { id: 'Culture shock paling lucu atau aneh apa yang pernah kamu alami pas traveling?', en: 'What is the funniest or weirdest culture shock you had on a trip?' },
    { id: 'Pernah beli oleh-oleh yang akhirnya nggak kepakai sama sekali?', en: 'What souvenir did you buy that turned out completely useless?' },
    { id: 'Kalau jaraknya jauh, kamu lebih pilih naik kereta santai atau pesawat cepat?', en: 'Would you rather take a long train ride or a short flight?' },
  ],
  'Bisnis & karier': [
    { id: 'Menurutmu kerja dari rumah lebih enak, atau kamu justru kangen suasana kantor?', en: 'Does working from home beat commuting, or do you miss the office?' },
    { id: 'Apa nasihat kerja terbaik yang pernah dikasih orang ke kamu?', en: 'What is the best piece of work advice someone gave you casually?' },
    { id: 'Pertanyaan wawancara kerja paling aneh apa yang pernah kamu dapat?', en: 'What is the weirdest job interview question you ever had to answer?' },
    { id: 'Kalau akhir pekanmu bebas penuh, proyek sampingan apa yang pengin kamu mulai?', en: 'What side project would you start if you had completely free weekends?' },
    { id: 'Menurutmu apa bedanya atasan yang ngebantu sama yang terlalu ngatur hal kecil?', en: 'What separates a good manager from someone who micromanages everything?' },
    { id: 'Kamu berani langsung tutup laptop tepat waktu pas yang lain masih kirim chat?', en: 'Do you log off on time even when everyone else is still sending messages?' },
    { id: 'Kesalahan kerja apa yang dulu bikin malu tapi sekarang jadi bahan ketawa?', en: 'What work mistake felt embarrassing back then but is funny now?' },
    { id: 'Lebih cepat belajar skill baru langsung sambil kerja atau ikut kursus resmi?', en: 'Do you learn faster on the job or by taking a formal course?' },
    { id: 'Pernah ikut rapat panjang yang sebenernya cukup lewat dua baris chat?', en: 'What is the longest meeting you sat through that could have been a two-line chat?' },
    { id: 'Dulu waktu kecil pengin jadi apa, dan gimana rasanya dibanding kerjaanmu sekarang?', en: 'What did you want to be as a kid compared to what you do now?' },
  ],
  Teknologi: [
    { id: 'Alat AI atau trik teknologi apa yang beneran menghemat waktumu minggu ini?', en: 'What AI tool or tech shortcut actually saved you hours this week?' },
    { id: 'Satu gadget atau aplikasi apa yang paling susah kalau tiba-tiba hilang?', en: 'What is one gadget or app you would genuinely struggle to live without?' },
    { id: 'Kuat nggak kalau disuruh lepas dari media sosial selama akhir pekan penuh?', en: 'Could you actually go a whole weekend without checking social media?' },
    { id: 'Perangkat rumah pintar apa yang beneran berguna dan mana yang cuma ribet?', en: 'Which smart home gadgets actually help, and which ones just break?' },
    { id: 'Berani nggak naik mobil tanpa sopir di tengah macetnya kota?', en: 'Would you actually trust a self-driving car in city traffic?' },
    { id: 'Rela nggak bagi data pribadi sedikit demi aplikasi yang serba praktis?', en: 'Would you trade a little privacy for apps that are super convenient?' },
    { id: 'Aplikasi baru apa yang baru kamu coba dan langsung kamu saranin ke teman?', en: 'What new app did you try recently and immediately recommend?' },
    { id: 'Menurutmu bentuk HP dan laptop sepuluh tahun lagi bakal kayak gimana?', en: 'What do you think phones and laptops will look like in ten years?' },
    { id: 'Pernah bantu orang tua benerin HP atau Wi-Fi lewat telepon? Gimana ceritanya?', en: 'What is it like when you have to fix a tech issue for your parents over the phone?' },
    { id: 'Notifikasi aplikasi apa yang akhirnya kamu matikan dan nggak pernah kamu kangenin?', en: 'Which app notifications did you finally turn off and never miss?' },
  ],
  Olahraga: [
    { id: 'Kamu tim maksa olahraga jam 6 pagi atau baru sempat ke gym malam hari?', en: 'Are you forcing yourself to work out at 6 AM or hitting the gym at night?' },
    { id: 'Momen comeback pertandingan olahraga mana yang paling bikin kamu nggak percaya?', en: 'What sports comeback did you watch live that you could not believe?' },
    { id: 'Lebih seru main olahraga tim bareng teman atau latihan sendiri pakai earphone?', en: 'Do you prefer team sports with friends or training solo with headphones?' },
    { id: 'Gimana caramu mulai olahraga lagi setelah bolos dua minggu?', en: 'How do you drag yourself back to exercising after skipping two weeks?' },
    { id: 'Lebih suka nonton pertandingan langsung di stadion atau santai di rumah?', en: 'Would you rather watch a match in a noisy stadium or from your couch?' },
    { id: 'Olahraga apa yang kelihatannya gampang tapi pas dicoba ternyata capek banget?', en: 'What sport looked easy until you actually tried it?' },
    { id: 'Gimana caramu tetap tenang pas skor lagi imbang di menit-menit terakhir?', en: 'How do you keep your cool when the score is tied in the last minute?' },
    { id: 'Menurutmu tidur cukup lebih ngaruh nggak daripada nambah porsi latihan?', en: 'Does getting enough sleep matter more than adding extra workouts?' },
    { id: 'Lebih tahan lari di luar ruangan atau di atas treadmill sambil lihat layar?', en: 'Would you rather run outside or stare at a treadmill screen?' },
    { id: 'Sesi olahraga paling melelahkan apa yang pernah berhasil kamu selesaikan?', en: 'What is the most exhausting workout you ever survived?' },
  ],
  Game: [
    { id: 'Kalau bisa tinggal di dunia game selama sebulan, game mana yang kamu pilih?', en: 'If you could live in a game world for a month, which one would you pick?' },
    { id: 'Lebih seru main co-op bareng teman yang rusuh atau main cerita solo yang tenang?', en: 'Do you prefer chaotic co-op with friends or a quiet solo story?' },
    { id: 'Game masa kecil apa yang langsung bikin kamu kangen pas lihat lagi?', en: 'Which childhood game still gives you instant nostalgia?' },
    { id: 'Kamu lebih tertarik game indie buatan tim kecil atau game besar dengan grafis mewah?', en: 'Do you lean toward small indie games or massive big-budget releases?' },
    { id: 'Lawan bos di game mana yang pernah bikin kamu ngulang berkali-kali?', en: 'Which boss fight took you way too many tries to beat?' },
    { id: 'Cerita game apa yang masih kepikiran bahkan setelah tamat?', en: 'What video game story stayed with you long after the credits?' },
    { id: 'Lebih sering main game di HP pas di jalan atau duduk di depan PC dan konsol?', en: 'Do you game more on your phone during commutes or at a PC and console?' },
    { id: 'Pernah main board game bareng teman yang ujungnya malah jadi terlalu kompetitif?', en: 'Have you ever had a board game night get way too competitive?' },
    { id: 'Berapa lama biasanya kamu habiskan cuma buat bikin tampilan karakter sebelum main?', en: 'How long do you usually spend customizing your character before even playing?' },
    { id: 'Game apa yang kamu beli pas diskon tapi sampai sekarang belum dibuka?', en: 'Which game did you buy on sale and still have not opened?' },
  ],
};

const GOAL_TOPIC_POOLS: Record<string, TopicItem[]> = {
  'Kerja & Wawancara': [
    { id: 'Masalah sulit apa di kerjaan yang pernah berhasil kamu bereskan? Gimana ceritanya?', en: 'What tough problem did you solve at work, and how did you handle it?' },
    { id: 'Kalau harus jelasin ide kerjamu di bawah satu menit, gimana cara kamu nyusunnya?', en: 'How would you pitch your idea in under a minute without rambling?' },
    { id: 'Gimana caramu kasih masukan jujur ke rekan kerja tanpa bikin suasana canggung?', en: 'How do you give honest feedback to a teammate without making it awkward?' },
  ],
  'Persiapan IELTS': [
    { id: 'Acara publik berkesan apa yang pernah kamu datangi, dan kenapa itu berkesan?', en: 'What big public event have you attended, and why did it stand out?' },
    { id: 'Perubahan apa yang paling terasa di kota asalmu dalam sepuluh tahun terakhir?', en: 'How has your hometown changed over the last ten years?' },
    { id: 'Menurutmu sekolah sekarang terlalu bergantung pada layar dan laptop nggak?', en: 'Do you think schools rely too much on screens and laptops now?' },
  ],
  Traveling: [
    { id: 'Gimana caramu nanya ke warga lokal soal tempat makan enak di luar area turis?', en: 'How would you ask a local where they actually eat, away from tourist spots?' },
    { id: 'Kalau ada salah paham di resepsionis hotel, gimana caramu nyelesainnya dengan sopan?', en: 'How would you sort out a mix-up at a hotel front desk politely?' },
  ],
};

const GENERAL_TOPICS_POOL: TopicItem[] = [
  { id: 'Seperti apa rutinitas pagimu yang asli dibanding rencana idealmu?', en: 'What does your real morning look like compared to the ideal routine you planned?' },
  { id: 'Pas baru bangun tidur, kamu tim es kopi, teh hangat, atau air putih dulu?', en: 'First thing in the morning, are you reaching for iced coffee, hot tea, or water?' },
  { id: 'Kalau besok dapat hadiah uang besar, barang pertama apa yang bakal kamu beli?', en: 'If you won a huge prize tomorrow, what is the first thing you would actually buy?' },
  { id: 'Gimana caramu bikin hari Minggu seru tanpa keluar uang sama sekali?', en: 'How would you plan a great Sunday without spending any money?' },
  { id: 'Pendapat soal makanan apa yang tetap kamu bela meski banyak orang nggak setuju?', en: 'What food opinion do you stand by even when everyone disagrees?' },
  { id: 'Kebiasaan kecil apa yang ternyata bikin minggumu jauh lebih rapi?', en: 'What tiny daily habit ended up changing your week?' },
  { id: 'Kamu tipe yang masih segar jam 12 malam atau sudah produktif jam 7 pagi?', en: 'Are you wide awake at midnight or functioning best at 7 AM?' },
  { id: 'Skill acak apa yang dari dulu pengin kamu pelajari tahun ini?', en: 'What random skill have you been meaning to learn this year?' },
];

const INTEREST_LABELS: Record<string, { id: string; en: string }> = {
  'Film & serial': { id: 'film dan serial', en: 'movies and series' },
  Musik: { id: 'musik', en: 'music' },
  Traveling: { id: 'traveling', en: 'travel' },
  'Bisnis & karier': { id: 'kerja dan bisnis', en: 'work and business' },
  Teknologi: { id: 'teknologi', en: 'tech' },
  Olahraga: { id: 'olahraga', en: 'sports' },
  Game: { id: 'game', en: 'gaming' },
};

const CROSSOVER_PAIR_TOPICS: Record<string, TopicItem[]> = {
  'film & serial|teknologi': [
    { id: 'Lebih suka film penuh efek CGI atau adegan aksi asli yang minim edit?', en: 'Do you prefer heavy CGI movies or practical stunts that still look real?' },
    { id: 'Kenapa menurutmu rekomendasi aplikasi streaming sering muter di judul yang sama?', en: 'Why do streaming recommendations keep showing you the same five shows?' },
    { id: 'Film sci-fi jadul mana yang tebakannya soal teknologi sekarang ternyata kejadian?', en: 'Which old sci-fi movie weirdly got today’s tech right?' },
  ],
  'film & serial|musik': [
    { id: 'Soundtrack film apa yang sampai sekarang masih sering kamu putar di perjalanan?', en: 'What movie soundtrack do you still play in the car?' },
    { id: 'Kamu suka film musikal yang tiba-tiba nyanyi atau lebih nyaman drama biasa?', en: 'Do you enjoy musicals where people burst into song, or regular dramas?' },
    { id: 'Lagu latar mana yang menurutmu bikin adegan film biasa jadi susah dilupakan?', en: 'Which song completely carried an otherwise average movie scene?' },
  ],
  'film & serial|traveling': [
    { id: 'Lokasi syuting film di dunia nyata mana yang paling pengin kamu datangi?', en: 'Which real-life filming location do you want to see in person?' },
    { id: 'Kamu suka nonton film lokal dulu sebelum berangkat ke negara baru?', en: 'Do you like watching local movies before visiting a new country?' },
    { id: 'Film apa yang pernah bikin kamu langsung pengin pesan tiket liburan?', en: 'What movie made you want to book a ticket right away?' },
  ],
  'film & serial|game': [
    { id: 'Adaptasi game jadi film atau serial mana yang menurutmu beneran berhasil?', en: 'Which game-to-movie adaptation actually turned out good?' },
    { id: 'Menurutmu game cerita interaktif bisa terasa lebih seru daripada nonton film nggak?', en: 'Can interactive story games feel better than watching a film?' },
    { id: 'Game apa yang menurutmu paling layak dibikin film layar lebar?', en: 'Which video game deserves a proper big-screen adaptation?' },
  ],
  'film & serial|bisnis & karier': [
    { id: 'Apa yang paling beda antara serial favoritmu dan kehidupan kantor yang asli?', en: 'What does your favorite TV show get completely wrong about office life?' },
    { id: 'Kenapa serial bertema dunia kerja tetap seru ditonton meski baru pulang kerja?', en: 'Why are workplace dramas oddly fun to watch after work?' },
    { id: 'Karakter bos di film atau serial mana yang nggak bakal kuat kamu hadapi?', en: 'Which fictional boss would you never want to work for?' },
  ],
  'film & serial|olahraga': [
    { id: 'Film olahraga dari kisah nyata mana yang beneran bikin kamu merinding?', en: 'Which true-story sports movie actually gave you chills?' },
    { id: 'Kenapa dokumenter tim olahraga yang awalnya diremehkan selalu seru ditonton?', en: 'Why are underdog sports documentaries so easy to binge?' },
  ],
  'musik|teknologi': [
    { id: 'Gimana pendapatmu soal lagu buatan AI dibanding lagu yang ditulis manusia?', en: 'What do you think of AI-made songs compared to tracks written by real people?' },
    { id: 'Lebih menarik koleksi piringan hitam dan nonton konser atau semua lagu di satu aplikasi?', en: 'Would you rather collect vinyl and go to shows, or keep every song in one app?' },
    { id: 'Pernah merasa algoritma aplikasi musikmu makin pintar atau malah makin meleset?', en: 'Do you feel like your music app’s algorithm gets your taste right or misses?' },
  ],
  'musik|traveling': [
    { id: 'Lagu apa yang wajib masuk playlist pas kamu perjalanan darat jarak jauh?', en: 'What songs have to be on your playlist for a long road trip?' },
    { id: 'Pernah berhenti lama cuma buat dengerin musisi jalanan waktu lagi di kota orang?', en: 'Have you ever stopped to listen to a street musician in another city?' },
    { id: 'Lagu apa yang selamanya ngingetin kamu ke satu perjalanan tertentu?', en: 'Which song permanently reminds you of a specific trip?' },
  ],
  'musik|olahraga': [
    { id: 'Lagu apa yang langsung kasih tenaga di sepuluh menit terakhir olahraga?', en: 'Which song instantly gets you through the last ten minutes of a workout?' },
    { id: 'Lebih enak olahraga sambil dengerin musik tempo cepat atau podcast?', en: 'Do you prefer working out to fast music or listening to a podcast?' },
  ],
  'musik|game': [
    { id: 'Soundtrack game apa yang masih sering kamu dengerin meski lagi nggak main?', en: 'Which video game soundtrack do you listen to even when you are not playing?' },
    { id: 'Pernah kenal genre musik baru gara-gara main game tertentu?', en: 'Did a video game ever get you hooked on a whole new music genre?' },
  ],
  'musik|bisnis & karier': [
    { id: 'Dengerin musik sambil kerja tuh bantu kamu fokus atau malah bikin buyar?', en: 'Does listening to music while working help you focus or slow you down?' },
    { id: 'Menurutmu gimana cara musisi indie sekarang bertahan dan cari penghasilan online?', en: 'How do small independent musicians actually make a living online now?' },
  ],
  'bisnis & karier|traveling': [
    { id: 'Lebih enak kerja dari kafe di luar kota atau memisahkan kerja dan liburan total?', en: 'Would you rather work from a cafe in another city or keep work and travel separate?' },
    { id: 'Kalau hobi traveling atau akhir pekanmu bisa jadi penghasilan tambahan, mau mulai dari mana?', en: 'If you could turn a weekend hobby or travel into extra income, where would you start?' },
    { id: 'Susah nggak sih ambil cuti beneran tanpa ngecek pesan kerjaan sama sekali?', en: 'How hard is it for you to take time off without checking work messages?' },
  ],
  'teknologi|traveling': [
    { id: 'Aplikasi travel apa yang pernah menyelamatkan perjalananmu dari nyasar?', en: 'Which travel app actually saved the day when you were lost?' },
    { id: 'Pas ke luar negeri, lebih sering pakai aplikasi penerjemah atau coba ngomong bahasa lokal?', en: 'Do you rely on translation apps abroad or try speaking the local language?' },
    { id: 'Apa hal pertama yang kamu lakukan pas baterai HP sisa 5% di kota asing?', en: 'What do you do first when your phone battery hits 5% in a new city?' },
  ],
  'olahraga|traveling': [
    { id: 'Pernah kepikiran liburan khusus buat naik gunung, diving, atau sepedaan daripada belanja?', en: 'Would you plan a whole trip around hiking, diving, or cycling instead of shopping?' },
    { id: 'Gimana caranya tetap aktif olahraga pas liburan padahal maunya cuma wisata kuliner?', en: 'How do you stay active on vacation when all you really want to do is eat?' },
  ],
  'game|traveling': [
    { id: 'Game apa yang paling ampuh buat buang waktu di penerbangan enam jam?', en: 'What is the best game for killing time on a six-hour flight?' },
    { id: 'Kota di dalam game mana yang pengin banget kamu kunjungi versi aslinya?', en: 'Which city from a video game would you love to walk through in real life?' },
  ],
  'bisnis & karier|teknologi': [
    { id: 'Kerjaan kantor apa yang rela kamu serahkan ke AI, dan mana yang tetap kamu pegang sendiri?', en: 'Which work tasks would you happily hand to AI, and which ones would you keep?' },
    { id: 'Kalau bikin proyek teknologi kecil di akhir pekan, ide apa yang pengin kamu tes?', en: 'If you built a small tech project on weekends, what idea would you test?' },
    { id: 'Menurutmu kenapa tiap kantor sekarang rasanya punya banyak aplikasi chat berbeda?', en: 'Why does every company seem to have ten different chat apps now?' },
  ],
  'bisnis & karier|game': [
    { id: 'Kebiasaan memimpin tim di game apa yang ternyata kepakai pas kerja bareng orang?', en: 'What does leading a squad in games teach you about teamwork at work?' },
    { id: 'Sistem poin dan streak di aplikasi kerja menurutmu bikin semangat atau malah ganggu?', en: 'Are streaks and points in work apps motivating or just annoying?' },
  ],
  'bisnis & karier|olahraga': [
    { id: 'Gimana caramu menjaga jadwal olahraga di tengah minggu kerja yang lagi padat-padatnya?', en: 'How do you keep up with workouts during your busiest weeks at work?' },
    { id: 'Kebiasaan dari olahraga tim apa yang kebawa ke cara kamu kerja bareng tim?', en: 'Which team-sport habits carry over into how you work with people?' },
  ],
  'olahraga|teknologi': [
    { id: 'Kamu termasuk yang suka mantau angka langkah dan skor tidur di smartwatch nggak?', en: 'Do you actually track your step counts and sleep scores on a smartwatch?' },
    { id: 'Lebih tertarik coba olahraga pakai VR dan alat pintar atau angkat beban biasa?', en: 'Would you try VR workouts and smart gym gear, or stick to plain weights?' },
  ],
  'game|teknologi': [
    { id: 'Menurutmu game VR dan cloud gaming sudah siap buat harian atau masih sekadar tren?', en: 'Are VR and cloud gaming ready for everyday use, or still a gimmick?' },
    { id: 'Game jadul mana yang dulu grafisnya terasa keren tapi sekarang kelihatan kaku banget?', en: 'Which old game looked amazing back then but looks super clunky now?' },
  ],
  'game|olahraga': [
    { id: 'Menurutmu esports layak disebut olahraga beneran atau sebaiknya dipisah?', en: 'Should esports count as a real sport, or stay separate?' },
    { id: 'Lebih seru main game olahraga bareng teman atau beneran keluar main di lapangan?', en: 'Is it more fun playing sports games with friends or actually going outside to play?' },
  ],
};

function getRelevantRandomPool(goal: string, interests: string[]): TopicItem[] {
  const pool: TopicItem[] = [];
  const seen = new Set<string>();
  const add = (t: TopicItem) => {
    const key = t.en.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      pool.push(t);
    }
  };

  interests.forEach((interest) => {
    const matched = INTEREST_TOPIC_POOLS[interest];
    if (matched) matched.forEach(add);
  });

  // Topik gabungan (crossover) saat user punya >= 2 minat
  for (let i = 0; i < interests.length; i++) {
    for (let j = i + 1; j < interests.length; j++) {
      const a = interests[i];
      const b = interests[j];
      const pairKey = [a.toLowerCase(), b.toLowerCase()].sort().join('|');
      const curated = CROSSOVER_PAIR_TOPICS[pairKey];
      if (curated) {
        curated.forEach(add);
      } else {
        const labelA = INTEREST_LABELS[a] ?? { id: a, en: a };
        const labelB = INTEREST_LABELS[b] ?? { id: b, en: b };
        add({
          id: `Gimana caranya ${labelA.id} dan ${labelB.id} sering ketemu di keseharianmu?`,
          en: `How do ${labelA.en} and ${labelB.en} show up together in your week?`,
        });
        add({
          id: `Kalau bikin rencana akhir pekan yang menggabungkan ${labelA.id} dan ${labelB.id}, ngapain aja?`,
          en: `If you planned a weekend mixing ${labelA.en} with ${labelB.en}, what would you do?`,
        });
      }
    }
  }

  const goalMatched = GOAL_TOPIC_POOLS[goal];
  if (goalMatched) goalMatched.forEach(add);

  if (pool.length < 6) {
    GENERAL_TOPICS_POOL.forEach(add);
  }
  return pool;
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function LiveSessionView() {
  const router = useRouter();
  const [env, setEnv] = useState({ checked: false, isInAppBrowser: false, isIOS: false });
  const [copiedLink, setCopiedLink] = useState(false);

  const [topicItem, setTopicItem] = useState<TopicItem | null>(null);
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [persona, setPersona] = useState<AiPersona>('baik');
  const [goal, setGoal] = useState<string>('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);

  const [showCaptions, setShowCaptions] = useState(true);
  const [showHistorySheet, setShowHistorySheet] = useState(false);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [minTurnsWarning, setMinTurnsWarning] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [streakDays, setStreakDays] = useState(0);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [dailyTargetMin, setDailyTargetMin] = useState(10);
  const [diceSpin, setDiceSpin] = useState(0);
  const recentRandomRef = useRef<Set<string>>(new Set());
  const sessionStartTsRef = useRef<number>(0);

  const relevantRandomPool = useMemo(
    () => getRelevantRandomPool(goal, interests),
    [goal, interests]
  );
  const isFreeTalk = topicItem === null;
  const topic = topicItem ? (helpLang === 'none' ? topicItem.en : topicItem.id) : 'Free Talk';

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInAppBrowser = IN_APP_REGEX.test(ua);
    setEnv({ checked: true, isInAppBrowser, isIOS });
    if (isIOS) setPushToTalk(true);
  }, []);

  useEffect(() => {
    void getUserPrefs().then((p) => {
      setLevel(p.level);
      setHelpLang(p.helpLang);
      setPersona(p.persona || 'baik');
      setGoal(p.goal || 'Ngobrol Santai');
      setInterests(p.interests || []);
      setDailyTargetMin(p.dailyTargetMin || 10);
    });
    void db.speaking_sessions.toArray().then((list) => {
      setStreakDays(computeStreak(list).currentStreak);
      setTodayMinutes(computeTodayMinutes(list));
    });
    return subscribeAuthState(setUser);
  }, []);

  const live = useGeminiLive({
    mode: 'classic_chat',
    topic,
    level,
    helpLang,
    persona,
    goal,
    interests,
    pushToTalk,
  });

  useWakeLock(live.status === 'connected', () => {
    live.pauseSession();
  });

  const userTurnCount = live.transcript.filter((t) => t.role === 'user').length;

  useEffect(() => {
    if (userTurnCount >= 2 && minTurnsWarning) {
      setMinTurnsWarning(false);
    }
  }, [userTurnCount, minTurnsWarning]);

  async function handleStart() {
    setMinTurnsWarning(false);
    sessionStartTsRef.current = Date.now();
    await live.startSession();
  }

  async function handleEndAndEvaluate() {
    if (userTurnCount < 2) {
      setMinTurnsWarning(true);
      return;
    }

    setMinTurnsWarning(false);
    setShowHistorySheet(false);
    const ended = live.endSession();
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - (sessionStartTsRef.current || Date.now())) / 1000)
    );

    setEvaluating(true);
    try {
      const result = await evaluateAndSaveSession({
        sessionId: ended.sessionId ?? undefined,
        mode: 'classic_chat',
        topic,
        durationSec,
        vadMetrics: ended.vadMetrics,
        transcript: ended.transcript,
      });
      router.push(`/results/${result.sessionId}`);
    } finally {
      setEvaluating(false);
    }
  }

  function handleCopyLink() {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  function handleShuffleTopic() {
    setDiceSpin((s) => s + 180);
    let candidates = relevantRandomPool.filter(
      (t) => t.en !== topicItem?.en && !recentRandomRef.current.has(t.en)
    );
    if (candidates.length === 0) {
      recentRandomRef.current.clear();
      candidates = relevantRandomPool.filter((t) => t.en !== topicItem?.en);
    }
    const pool = candidates.length > 0 ? candidates : relevantRandomPool;
    const next = pool[Math.floor(Math.random() * pool.length)];
    recentRandomRef.current.add(next.en);
    setTopicItem(next);
  }

  // Sinkronkan status sesi ke tombol Mic tengah di bottom nav
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('ngocehin:session-state', {
        detail: { status: live.status, evaluating },
      })
    );
  }, [live.status, evaluating]);

  // Dengarkan aksi dari tombol Mic tengah di bottom nav
  useEffect(() => {
    const onMicAction = () => {
      if (evaluating || live.status === 'connecting') return;
      if (live.status === 'idle' || live.status === 'error') {
        void handleStart();
      } else if (live.status === 'paused') {
        void live.resumeSession();
      } else if (live.status === 'connected' || live.status === 'reconnecting') {
        void handleEndAndEvaluate();
      }
    };
    window.addEventListener('ngocehin:mic-action', onMicAction);
    return () => window.removeEventListener('ngocehin:mic-action', onMicAction);
  });

  // Auto-start jika user menekan tombol Mic tengah dari tab lain
  useEffect(() => {
    try {
      if (sessionStorage.getItem('ngocehin_autostart') === '1') {
        sessionStorage.removeItem('ngocehin_autostart');
        if (live.status === 'idle' && !evaluating) {
          void handleStart();
        }
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (env.checked && env.isInAppBrowser) {
    return (
      <div className="mx-auto mt-10 max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h2 className="text-lg font-bold text-[#0F172A]">Buka di Chrome atau Safari</h2>
        <p className="mt-2 text-sm text-slate-600">
          Browser bawaan aplikasi (WhatsApp/Instagram/TikTok) sering memblokir mikrofon. Salin
          tautan ini lalu buka langsung di Chrome atau Safari.
        </p>
        <button
          type="button"
          onClick={handleCopyLink}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] px-4 py-3 text-sm font-semibold text-white active:scale-[0.98] transition"
        >
          {copiedLink && <Check className="h-4 w-4" />}
          {copiedLink ? 'Tersalin!' : 'Salin Link'}
        </button>
      </div>
    );
  }

  const isSessionActive = live.status === 'connected' || live.status === 'reconnecting';

  let lastUserIdx = -1;
  let lastAssistantIdx = -1;
  for (let i = live.transcript.length - 1; i >= 0; i--) {
    if (lastUserIdx === -1 && live.transcript[i].role === 'user') lastUserIdx = i;
    if (lastAssistantIdx === -1 && live.transcript[i].role === 'assistant') lastAssistantIdx = i;
    if (lastUserIdx !== -1 && lastAssistantIdx !== -1) break;
  }
  const captionTurns = [lastUserIdx, lastAssistantIdx]
    .filter((idx) => idx !== -1)
    .sort((a, b) => a - b)
    .map((idx) => ({ idx, turn: live.transcript[idx] }));

  const mascotState =
    live.status === 'connecting' || live.status === 'reconnecting'
      ? 'connecting'
      : live.status === 'paused'
        ? 'paused'
        : live.status === 'connected'
          ? live.isAiSpeaking
            ? 'speaking'
            : 'listening'
          : 'idle';

  const dailyPct = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyTargetMin)) * 100));

  return (
    <div className="-mx-4 -mt-3 flex min-h-[calc(100dvh-5rem)] flex-col justify-between bg-gradient-to-b from-[#E0F2FE]/65 via-[#F8FAFC] to-[#F0F9FF] px-4 pb-24 pt-3">
      {/* Bagian Atas: Header + Strip Harian + Hero Maskot + Kartu Topik */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between pt-1">
          <span className="text-sm font-extrabold tracking-tight text-[#0F172A]">Ngocehin</span>

          {isSessionActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {formatTime(live.remainingSec)}
            </span>
          ) : live.status === 'connecting' || live.status === 'paused' ? (
            <span className="text-xs font-semibold text-slate-500">Bersiap...</span>
          ) : (
            <Link
              href="/profile"
              aria-label="Profil akun"
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-slate-200/90 bg-white text-slate-700 shadow-sm active:scale-95 transition"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profil'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-4 w-4" />
              )}
            </Link>
          )}
        </div>

        {/* Strip Ringkasan Harian (saat idle) */}
        {live.status === 'idle' && !evaluating && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BAE6FD]/80 bg-white/90 px-4 py-2.5 shadow-[0_4px_16px_rgba(2,132,199,0.06)] backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                <Flame className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Streak
                </p>
                <p className="text-xs font-extrabold text-[#0F172A]">{streakDays} hari</p>
              </div>
            </div>

            <div className="flex flex-1 flex-col items-end gap-1 pl-2">
              <div className="flex w-full max-w-[160px] items-center justify-between text-[11px] font-bold">
                <span className="text-slate-500">Target hari ini</span>
                <span className="text-[#0284C7]">
                  {todayMinutes}/{dailyTargetMin} mnt
                </span>
              </div>
              <div className="h-2 w-full max-w-[160px] overflow-hidden rounded-full bg-slate-100">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${dailyPct}%` }}
                  transition={TAB_TRANSITION}
                  className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#0284C7]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Hero Maskot Putih Bersih */}
        <div className="relative overflow-hidden rounded-3xl border border-white/90 bg-white/95 px-5 pb-6 pt-5 text-center shadow-[0_10px_30px_rgba(2,132,199,0.08)]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0369A1]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0284C7]" />
            {isFreeTalk ? 'Ngobrol Bebas' : topic}
          </span>

          <LiveMascot state={mascotState} rmsRef={live.rmsRef} />

          {isSessionActive && (
            <AudioSpectrum
              rmsRef={live.rmsRef}
              active={isSessionActive}
              isAiSpeaking={live.isAiSpeaking}
              isMuted={live.isMuted}
              persona={persona}
            />
          )}

          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            {evaluating && 'Menganalisis sesi...'}
            {!evaluating && live.status === 'idle' && 'Siap ngoceh kapan aja'}
            {!evaluating && live.status === 'connecting' && 'Menghubungkan...'}
            {!evaluating && live.status === 'reconnecting' && 'Menyambung ulang...'}
            {!evaluating && live.status === 'paused' && 'Sesi dijeda'}
            {!evaluating && live.status === 'error' && 'Koneksi terhenti'}
            {!evaluating &&
              live.status === 'connected' &&
              (live.isAiSpeaking ? 'Ngocehin sedang bicara' : 'Silakan bicara')}
          </h1>

          {/* Floating Subtitle Strip (Latest User + Assistant Turns) */}
          {isSessionActive && showCaptions && (
            <div className="mt-4 min-h-[4.5rem] rounded-2xl border border-slate-200/70 bg-[#F8FAFC] px-4 py-3 text-center">
              {captionTurns.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {captionTurns.map(({ idx, turn }) =>
                    turn.role === 'user' ? (
                      <motion.div
                        key={`u-${idx}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={TAB_TRANSITION}
                        className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm border border-[#BAE6FD]/70 bg-[#E0F2FE]/65 px-3.5 py-2 text-right"
                      >
                        <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0284C7]">
                          Kamu
                        </span>
                        <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-[#0F172A]">
                          {turn.text}
                        </p>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`a-${idx}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={TAB_TRANSITION}
                        className="mr-auto max-w-[92%] text-left"
                      >
                        <TranscriptBubble
                          role="assistant"
                          text={turn.text}
                          variant="subtitle"
                        />
                      </motion.div>
                    )
                  )}
                </div>
              ) : (
                <p className="py-3 text-xs text-slate-500">
                  Teks percakapan langsung akan muncul di sini...
                </p>
              )}
            </div>
          )}

          {isSessionActive && live.transcript.length > 1 && (
            <button
              type="button"
              onClick={() => setShowHistorySheet(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/80"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Lihat riwayat ({live.transcript.length})
            </button>
          )}

        </div>

        {/* Kartu Pilihan Topik: Hanya 2 Mode (Bebas & Acak sesuai minat) */}
        {live.status === 'idle' && !evaluating && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={RELAXED_SPRING}
            className="rounded-3xl border border-[#BAE6FD]/80 bg-white/95 p-4 shadow-[0_8px_24px_rgba(2,132,199,0.06)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7]">
                Topik Obrolan
              </span>
              {!isFreeTalk && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE]/80 px-2.5 py-0.5 text-[10px] font-bold text-[#0369A1]">
                  <Sparkles className="h-3 w-3" />
                  Sesuai minatmu
                </span>
              )}
            </div>

            <div className="mt-2.5 rounded-2xl bg-[#F8FAFC] px-3.5 py-3">
              <p className="text-sm font-extrabold text-[#0F172A]">
                {isFreeTalk ? 'Ngobrol Bebas' : topic}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {isFreeTalk
                  ? 'Cerita apa saja yang lagi ada di pikiranmu hari ini.'
                  : 'Topik acak sesuai minatmu. Ketuk Acak lagi kalau mau ganti.'}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTopicItem(null)}
                className={`relative flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-extrabold transition ${
                  isFreeTalk
                    ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#BAE6FD] hover:text-[#0284C7]'
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                Bebas
              </button>

              <button
                type="button"
                onClick={handleShuffleTopic}
                className={`relative flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-extrabold transition ${
                  !isFreeTalk
                    ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-sm'
                    : 'border-[#BAE6FD] bg-[#E0F2FE]/70 text-[#0369A1] hover:bg-[#E0F2FE]'
                }`}
              >
                <motion.span
                  animate={{ rotate: diceSpin }}
                  transition={RELAXED_SPRING}
                  className="inline-flex"
                >
                  <Dices className="h-4 w-4" />
                </motion.span>
                Acak Topik
              </button>
            </div>
          </motion.div>
        )}

        {/* 3 Chip Kontrol Ringkas + Tombol Tahan untuk Bicara (saat sesi aktif) */}
        {isSessionActive && !evaluating && (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={live.toggleMute}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  live.isMuted
                    ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]'
                    : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-xs'
                }`}
              >
                {live.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {live.isMuted ? 'Bisu' : 'Mikrofon'}
              </button>

              <button
                type="button"
                onClick={() => setPushToTalk((p) => !p)}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  pushToTalk
                    ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]'
                    : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-xs'
                }`}
              >
                <Hand className="h-4 w-4" />
                {pushToTalk ? 'Tahan' : 'Otomatis'}
              </button>

              <button
                type="button"
                onClick={() => setShowCaptions((c) => !c)}
                className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-bold transition ${
                  showCaptions
                    ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-xs'
                    : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-xs'
                }`}
              >
                <Captions className="h-4 w-4" />
                Teks
              </button>
            </div>

            {pushToTalk && (
              <button
                type="button"
                data-no-press
                onPointerDown={() => live.setPttActive(true)}
                onPointerUp={() => live.setPttActive(false)}
                onPointerLeave={() => live.setPttActive(false)}
                onPointerCancel={() => live.setPttActive(false)}
                className={`flex w-full touch-none items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-md transition select-none ${
                  live.isPttPressed ? 'bg-[#0F172A] scale-[0.98]' : 'bg-[#0284C7]'
                }`}
              >
                <Hand className="h-5 w-5" />
                {live.isPttPressed ? 'Mendengarkan... (Lepas untuk kirim)' : 'Tahan untuk Bicara'}
              </button>
            )}
          </div>
        )}

        {/* Peringatan minimal 2 giliran */}
        {minTurnsWarning && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            <span>Ngobrol minimal 2 giliran agar bisa dievaluasi.</span>
            <button
              type="button"
              onClick={() => {
                setMinTurnsWarning(false);
                live.endSession();
              }}
              className="shrink-0 font-bold text-amber-800 underline"
            >
              Batalkan
            </button>
          </div>
        )}

        {/* Error / Panduan Izin Mikrofon */}
        {live.micPermissionDenied && <PermissionGuide onRetry={() => void handleStart()} />}
        {live.errorMsg && !live.micPermissionDenied && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
            {live.errorMsg}
          </div>
        )}
      </div>

      {/* Bagian Bawah: Voice Call Dock */}
      <div className="mt-4 flex flex-col gap-3">
        {evaluating ? (
          <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] py-4 text-sm font-bold text-white shadow-md">
            <Loader2 className="h-4 w-4 animate-spin" />
            Menyusun Skor &amp; Kosakata...
          </div>
        ) : live.status === 'connecting' ? (
          <button
            type="button"
            disabled
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7]/70 py-4 text-sm font-bold text-white"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            Menghubungkan...
          </button>
        ) : live.status === 'idle' || live.status === 'error' ? null : live.status === 'paused' ? (
          <div className="flex w-full gap-2.5">
            <button
              type="button"
              onClick={() => void live.resumeSession()}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-sm font-bold text-white shadow-md"
            >
              <RefreshCw className="h-4 w-4" />
              Lanjutkan
            </button>
            <button
              type="button"
              onClick={() => void handleEndAndEvaluate()}
              className="rounded-2xl bg-[#0F172A] px-5 py-4 text-sm font-bold text-white"
            >
              Selesai &amp; Nilai
            </button>
          </div>
        ) : null}
      </div>

      {/* Bottom Sheet Riwayat Transkrip */}
      <BottomSheet
        open={showHistorySheet}
        onClose={() => setShowHistorySheet(false)}
        title="Riwayat Obrolan Sesi Ini"
      >
        <div className="flex max-h-[55dvh] flex-col gap-2.5 overflow-y-auto pr-1">
          {live.transcript.map((item, idx) => (
            <TranscriptBubble key={`${item.ts}-${idx}`} role={item.role} text={item.text} />
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
