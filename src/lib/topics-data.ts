export interface TopicItem {
  id: string;
  en: string;
}

export interface RoleplayScenario {
  id: string;
  titleId: string;
  titleEn: string;
  aiRole: string;
  prompt: string;
}

export const INTEREST_TOPIC_POOLS: Record<string, TopicItem[]> = {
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
    { id: 'Film animasi apa yang menurutmu ceritanya lebih ngena buat orang dewasa?', en: 'Which animated movie actually hits harder for adults than kids?' },
    { id: 'Ending serial mana yang paling bikin kamu kecewa setelah ngikutin bertahun-tahun?', en: 'Which TV series finale disappointed you the most?' },
    { id: 'Lebih seru nonton film horor rame-rame di bioskop atau sendirian di kamar?', en: 'Is watching a horror movie better in a crowded cinema or alone at home?' },
    { id: 'Aktor atau aktris siapa yang selalu bikin kamu langsung nonton filmnya tanpa baca sinopsis?', en: 'Which actor or actress makes you watch a movie without even reading the plot?' },
    { id: 'Film komedi apa yang masih bikin kamu ketawa walau sudah tahu semua lucunya?', en: 'What comedy still makes you laugh even though you know every joke?' },
    { id: 'Kalau hidupmu dibikin film, genre-nya bakal jadi apa dan siapa pemerannya?', en: 'If your life were a movie, what genre would it be?' },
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
    { id: 'Lagu guilty pleasure apa yang malu kamu akui tapi hafal liriknya?', en: 'What is a guilty pleasure song you secretly know every word to?' },
    { id: 'Lebih suka dengerin satu album penuh dari awal sampai akhir atau acak lagu?', en: 'Do you listen to full albums in order or just shuffle playlists?' },
    { id: 'Siapa musisi yang pengin banget kamu lihat tampil live minimal sekali seumur hidup?', en: 'Which artist do you want to see live at least once?' },
    { id: 'Pernah nggak suka sama satu lagu awalnya, tapi lama-lama malah ketagihan?', en: 'What song did you dislike at first that slowly grew on you?' },
    { id: 'Musik apa yang paling cocok diputar pas hujan deras di sore hari?', en: 'What kind of music fits a heavy rainy afternoon best?' },
    { id: 'Menurutmu lagu zaman sekarang terlalu pendek gara-gara TikTok nggak sih?', en: 'Do you think modern songs are getting too short because of short videos?' },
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
    { id: 'Lebih suka bikin jadwal liburan detail per jam atau jalan spontan aja?', en: 'Do you plan every hour of a trip or just wing it?' },
    { id: 'Penginapan seperti apa yang paling berkesan buatmu selama liburan?', en: 'What is the most memorable place you ever stayed at on a trip?' },
    { id: 'Negara atau kota mana di Indonesia yang menurutmu wajib dikunjungi minimal sekali?', en: 'Which place in Indonesia do you think everyone should visit at least once?' },
    { id: 'Apa satu barang sepele yang nggak boleh ketinggalan di tas pas bepergian?', en: 'What small item do you never travel without?' },
    { id: 'Pernah nyasar ke tempat yang malah jauh lebih bagus dari tujuan awal?', en: 'Have you ever gotten lost and found somewhere better than your original plan?' },
    { id: 'Kalau dikasih tiket gratis pulang-pergi besok, kamu mau terbang ke mana?', en: 'If someone handed you a free round-trip ticket tomorrow, where would you go?' },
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
    { id: 'Menurutmu kerja empat hari seminggu bakal beneran efektif nggak di kantormu?', en: 'Do you think a four-day workweek would actually work in your job?' },
    { id: 'Gimana caramu bilang "nggak bisa" pas beban kerjaan sudah terlalu penuh?', en: 'How do you say no when your workload is already overflowing?' },
    { id: 'Hal apa di dunia kerja yang awalnya bikin kamu gugup tapi sekarang sudah biasa?', en: 'What work task used to scare you that feels routine now?' },
    { id: 'Lebih nyaman kerja di startup kecil yang serba cepat atau perusahaan besar yang stabil?', en: 'Would you rather work at a fast small startup or a stable big company?' },
    { id: 'Bisnis kecil apa yang menurutmu punya peluang bagus di kotamu sekarang?', en: 'What small business idea do you think would do well in your city?' },
    { id: 'Cara paling ampuh buat balikin semangat kerja pas lagi burnout itu gimana?', en: 'What actually helps you recover when you feel burned out at work?' },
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
    { id: 'Fitur HP lama apa yang sekarang hilang dan sebenernya kamu kangenin?', en: 'What old phone feature disappeared that you actually miss?' },
    { id: 'Pernah beli gadget karena tergoda review tapi ujungnya jarang dipakai?', en: 'What gadget did you buy after watching reviews that ended up collecting dust?' },
    { id: 'Lebih nyaman bayar serba QR/cashless atau masih suka pegang uang tunai?', en: 'Do you prefer going completely cashless or keeping physical cash around?' },
    { id: 'Menurutmu anak sekarang terlalu cepat dikasih akses HP dan internet nggak?', en: 'Do you think kids get smartphones way too early these days?' },
    { id: 'Apa hal paling ngeselin dari update software yang muncul pas kamu lagi buru-buru?', en: 'What is the worst timing a software update has ever hit you?' },
    { id: 'Kalau boleh hapus satu aplikasi dari internet selamanya, aplikasi apa itu?', en: 'If you could delete one app from the internet forever, which one would it be?' },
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
    { id: 'Atlet siapa yang perjuangannya paling bikin kamu terinspirasi?', en: 'Which athlete’s story or work ethic inspires you the most?' },
    { id: 'Lebih pilih olahraga santai kayak jalan kaki atau latihan beban yang intens?', en: 'Do you prefer casual walks and cycling or intense strength training?' },
    { id: 'Pernah mengalami cedera kecil gara-gara terlalu semangat olahraga?', en: 'Have you ever pulled a muscle just from trying too hard?' },
    { id: 'Apa camilan atau minuman favoritmu setelah selesai olahraga berat?', en: 'What is your go-to snack or drink right after a hard workout?' },
    { id: 'Olahraga baru apa yang pengin kamu coba kalau ada teman ngajakin?', en: 'What new sport would you try if a friend invited you this weekend?' },
    { id: 'Menurutmu olahraga bareng teman lebih banyak capeknya atau malah banyak ngobrolnya?', en: 'When you work out with friends, do you actually train or mostly chat?' },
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
    { id: 'Momen paling ngeselin pas lagi main game online (misal koneksi putus atau teman AFK)?', en: 'What is the most frustrating thing that happened to you in an online match?' },
    { id: 'Lebih suka game yang santai tanpa mikir atau yang bikin strategi keras?', en: 'Do you prefer cozy relaxing games or intense strategy games?' },
    { id: 'Senjata, hero, atau karakter andalanmu di game favorit itu siapa dan kenapa?', en: 'Who is your main character or favorite build in your go-to game?' },
    { id: 'Game apa yang menurutmu paling bikin lupa waktu sampai tahu-tahu sudah pagi?', en: 'Which game made you lose track of time until sunrise?' },
    { id: 'Menurutmu sistem mikrotransaksi di game sekarang sudah kelewat batas nggak?', en: 'Do you think in-game microtransactions have gone too far?' },
    { id: 'Kalau bisa hapus ingatan biar bisa main satu game dari awal lagi, game apa itu?', en: 'If you could erase your memory to replay one game fresh, which one?' },
  ],
};

export const GOAL_TOPIC_POOLS: Record<string, TopicItem[]> = {
  'Kerja & Wawancara': [
    { id: 'Masalah sulit apa di kerjaan yang pernah berhasil kamu bereskan? Gimana ceritanya?', en: 'What tough problem did you solve at work, and how did you handle it?' },
    { id: 'Kalau harus jelasin ide kerjamu di bawah satu menit, gimana cara kamu nyusunnya?', en: 'How would you pitch your idea in under a minute without rambling?' },
    { id: 'Gimana caramu kasih masukan jujur ke rekan kerja tanpa bikin suasana canggung?', en: 'How do you give honest feedback to a teammate without making it awkward?' },
    { id: 'Kenapa kamu tertarik di bidang kerjamu sekarang, dan apa targetmu tahun depan?', en: 'What drew you to your field, and what are you aiming for next year?' },
  ],
  'Persiapan IELTS': [
    { id: 'Acara publik berkesan apa yang pernah kamu datangi, dan kenapa itu berkesan?', en: 'What big public event have you attended, and why did it stand out?' },
    { id: 'Perubahan apa yang paling terasa di kota asalmu dalam sepuluh tahun terakhir?', en: 'How has your hometown changed over the last ten years?' },
    { id: 'Menurutmu sekolah sekarang terlalu bergantung pada layar dan laptop nggak?', en: 'Do you think schools rely too much on screens and laptops now?' },
    { id: 'Apakah menurutmu transportasi umum di kotamu sudah cukup bikin orang meninggalkan mobil pribadi?', en: 'Do you think public transport in your city is good enough to replace private cars?' },
  ],
  Traveling: [
    { id: 'Gimana caramu nanya ke warga lokal soal tempat makan enak di luar area turis?', en: 'How would you ask a local where they actually eat, away from tourist spots?' },
    { id: 'Kalau ada salah paham di resepsionis hotel, gimana caramu nyelesainnya dengan sopan?', en: 'How would you sort out a mix-up at a hotel front desk politely?' },
  ],
};

export const GENERAL_TOPICS_POOL: TopicItem[] = [
  { id: 'Seperti apa rutinitas pagimu yang asli dibanding rencana idealmu?', en: 'What does your real morning look like compared to the ideal routine you planned?' },
  { id: 'Pas baru bangun tidur, kamu tim es kopi, teh hangat, atau air putih dulu?', en: 'First thing in the morning, are you reaching for iced coffee, hot tea, or water?' },
  { id: 'Kalau besok dapat hadiah uang besar, barang pertama apa yang bakal kamu beli?', en: 'If you won a huge prize tomorrow, what is the first thing you would actually buy?' },
  { id: 'Gimana caramu bikin hari Minggu seru tanpa keluar uang sama sekali?', en: 'How would you plan a great Sunday without spending any money?' },
  { id: 'Pendapat soal makanan apa yang tetap kamu bela meski banyak orang nggak setuju?', en: 'What food opinion do you stand by even when everyone disagrees?' },
  { id: 'Kebiasaan kecil apa yang ternyata bikin minggumu jauh lebih rapi?', en: 'What tiny daily habit ended up changing your week?' },
  { id: 'Kamu tipe yang masih segar jam 12 malam atau sudah produktif jam 7 pagi?', en: 'Are you wide awake at midnight or functioning best at 7 AM?' },
  { id: 'Skill acak apa yang dari dulu pengin kamu pelajari tahun ini?', en: 'What random skill have you been meaning to learn this year?' },
  { id: 'Apa hal kecil di hari biasa yang langsung bikin mood-mu membaik?', en: 'What small everyday thing instantly puts you in a better mood?' },
  { id: 'Kalau dikasih tambahan dua jam ekstra setiap hari, mau kamu pakai buat apa?', en: 'If you got two extra hours every day, how would you spend them?' },
  { id: 'Makanan rumahan apa yang rasanya selalu ngalahin restoran mahal?', en: 'What home-cooked meal beats any expensive restaurant for you?' },
  { id: 'Pernah beli barang impulsif tengah malam yang besoknya langsung kamu sesali?', en: 'What is an impulse purchase you regretted the next morning?' },
];

export const INTEREST_LABELS: Record<string, { id: string; en: string }> = {
  'Film & serial': { id: 'film dan serial', en: 'movies and series' },
  Musik: { id: 'musik', en: 'music' },
  Traveling: { id: 'traveling', en: 'travel' },
  'Bisnis & karier': { id: 'kerja dan bisnis', en: 'work and business' },
  Teknologi: { id: 'teknologi', en: 'tech' },
  Olahraga: { id: 'olahraga', en: 'sports' },
  Game: { id: 'game', en: 'gaming' },
};

export const CROSSOVER_PAIR_TOPICS: Record<string, TopicItem[]> = {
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

export const WORD_SPRINT_PACKS: string[][] = [
  ['weekend', 'coffee', 'actually'],
  ['movie', 'surprise', 'boring'],
  ['travel', 'ticket', 'missed'],
  ['deadline', 'meeting', 'tired'],
  ['phone', 'battery', 'outside'],
  ['music', 'playlist', 'memory'],
  ['friend', 'honest', 'laugh'],
  ['morning', 'habit', 'energy'],
  ['game', 'team', 'finally'],
  ['food', 'spicy', 'favorite'],
];

export const ROLEPLAY_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'cafe-order',
    titleId: 'Pesan kopi di kafe yang lagi ramai (minta susu oat & kurangin es)',
    titleEn: 'Order coffee at a busy cafe (ask for oat milk and less ice)',
    aiRole: 'Friendly busy barista',
    prompt: 'Roleplay: You are a barista at a busy coffee shop. The user is ordering a drink with special requests.',
  },
  {
    id: 'hotel-checkin',
    titleId: 'Check-in hotel tapi kamarnya masih kotor, minta pindah kamar',
    titleEn: 'Check in at a hotel, notice the room is dirty, and ask to switch',
    aiRole: 'Polite hotel receptionist',
    prompt: 'Roleplay: You are a hotel front-desk receptionist handling a guest whose room was not cleaned properly.',
  },
  {
    id: 'work-delay',
    titleId: 'Jelaskan ke atasan kenapa tugasmu telat selesai dan ajukan jadwal baru',
    titleEn: 'Explain to your manager why a task is delayed and propose a new deadline',
    aiRole: 'Busy team manager',
    prompt: 'Roleplay: You are a busy manager asking the user for a status update on an overdue task.',
  },
  {
    id: 'return-item',
    titleId: 'Kembalikan barang rusak ke kasir toko tanpa struk kertas',
    titleEn: 'Return a broken item to a store cashier without a paper receipt',
    aiRole: 'Store cashier',
    prompt: 'Roleplay: You are a store cashier helping a customer who wants to exchange a defective item without a paper receipt.',
  },
  {
    id: 'airport-gate',
    titleId: 'Tanya petugas bandara karena pintu keberangkatan pindah mendadak',
    titleEn: 'Ask an airport staff member after your boarding gate changed last minute',
    aiRole: 'Airport gate agent',
    prompt: 'Roleplay: You are an airport agent helping a passenger find their updated boarding gate quickly.',
  },
  {
    id: 'doctor-visit',
    titleId: 'Ceritakan gejala flu & kurang tidur ke dokter di klinik',
    titleEn: 'Describe flu symptoms and poor sleep to a doctor at a clinic',
    aiRole: 'Clinic doctor',
    prompt: 'Roleplay: You are a clinic doctor asking the patient about their symptoms and how long they have felt unwell.',
  },
];
