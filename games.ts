/**
 * 7A Intelligence (7AI) - Games, Mini-Games, Trivia Bank, Truth or Dare, Gombal, & Text Chess
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

import { CONFIG } from './config.ts';

// =============================================================================
// BANK SOAL KUIS AKADEMIK SMP KELAS 7 LENGKAP (75 SOAL)
// =============================================================================
export const QUIZ_BANK = [
  // --- IPA (Biologi, Fisika, Kimia) ---
  { question: "Apa nama organel sel yang berfungsi sebagai tempat fotosintesis pada sel tumbuhan?", answer: "kloroplas", clue: "Mengandung klorofil hijau" },
  { question: "Organel sel yang dijuluki sebagai 'pusat tenaga' (powerhouse of cell) yang menghasilkan energi ATP adalah...", answer: "mitokondria", clue: "Tempat respirasi seluler" },
  { question: "Zat yang memiliki bentuk berubah mengikuti wadahnya tetapi volume tetap adalah zat...", answer: "cair", clue: "Contoh: air, minyak" },
  { question: "Peristiwa perubahan wujud dari padat langsung menjadi gas tanpa mencair adalah...", answer: "menyublim", clue: "Contoh kapur barus" },
  { question: "Satuan internasional (SI) untuk mengukur suhu adalah...", answer: "kelvin", clue: "Simbol K, tanpa tanda derajat" },
  { question: "Alat laboratorium yang digunakan untuk melihat benda renik mikroskopis adalah...", answer: "mikroskop", clue: "Ditemukan oleh Leeuwenhoek" },
  { question: "Simbol kimia untuk unsur Besi adalah...", answer: "fe", clue: "Dari nama latin Ferrum" },
  { question: "Simbol kimia untuk unsur Emas adalah...", answer: "au", clue: "Dari nama latin Aurum" },
  { question: "Planet terdekat kedua dari Matahari yang dijuluki Bintang Kejora adalah...", answer: "venus", clue: "Planet terpanas di tata surya" },
  { question: "Benda langit berbatu yang banyak mengorbit di antara Mars dan Jupiter dinamakan...", answer: "asteroid", clue: "Sabuk asteroid" },
  { question: "Gas yang paling melimpah menyusun atmosfer bumi (sekitar 78%) adalah...", answer: "nitrogen", clue: "Simbol N2" },
  { question: "Organ pernapasan utama manusia tempat difusi oksigen dan karbon dioksida adalah...", answer: "paru-paru", clue: "Alveolus di dalamnya" },
  { question: "Sel darah yang bertugas mengangkut hemoglobin dan oksigen ke seluruh tubuh adalah...", answer: "eritrosit", aliases: ["sel darah merah"], clue: "Sel darah merah" },
  { question: "Sel darah yang bertugas melawan bibit penyakit dan infeksi adalah...", answer: "leukosit", aliases: ["sel darah putih"], clue: "Sel darah putih" },
  { question: "Bagian darah yang berperan penting dalam proses pembekuan darah saat terluka adalah keping darah atau...", answer: "trombosit", clue: "Keping darah" },
  { question: "Alat pengukur hambatan, tegangan, dan arus listrik sekaligus adalah multimeter atau...", answer: "multimeter", aliases: ["avometer", "avo meter"], clue: "AVO meter" },
  { question: "Perpindahan kalor secara merambat tanpa disertai perpindahan zat perantaranya disebut...", answer: "konduksi", clue: "Terjadi pada logam yang dipanaskan" },
  { question: "Perpindahan kalor yang disertai dengan perpindahan zat perantaranya (seperti merebus air) disebut...", answer: "konveksi", clue: "Aliran fluida panas ke atas" },
  { question: "Perpindahan kalor tanpa zat perantara melalui pancaran gelombang elektromagnetik disebut...", answer: "radiasi", clue: "Panas sinar matahari sampai ke bumi" },
  { question: "Mamalia laut terbesar di dunia yang menyusui anaknya adalah paus...", answer: "biru", clue: "Warna primer samudra" },
  { question: "Hewan yang dapat hidup di dua alam (air dan darat) seperti katak tergolong hewan...", answer: "amfibi", aliases: ["amphibia"], clue: "Contoh: salamander, katak" },
  { question: "Organ ekskresi manusia yang menyaring darah dan menghasilkan urine adalah...", answer: "ginjal", clue: "Berjumlah sepasang menyerupai biji kacang" },

  // --- MATEMATIKA SMP 7 ---
  { question: "Berapa hasil dari (-12) + 25 - 8?", answer: "5", clue: "Angka satuan positif antara 4 dan 6" },
  { question: "Berapakah nilai dari 2 pangkat 5 (2^5)?", answer: "32", clue: "2 x 2 x 2 x 2 x 2" },
  { question: "Jika 3x + 6 = 21, maka berapakah nilai x?", answer: "5", clue: "3x = 15" },
  { question: "Berapakah jumlah sudut total dalam sebuah bangun segitiga datar (dalam derajat)?", answer: "180", clue: "Setengah lingkaran" },
  { question: "Berapakah jumlah sudut total dalam sebuah bangun segi empat (dalam derajat)?", answer: "360", clue: "Satu lingkaran penuh" },
  { question: "Berapakah hasil dari 15 dikalikan 12?", answer: "180", clue: "Angka kelipatan 10" },
  { question: "FPB dari bilangan 24 dan 36 adalah...", answer: "12", clue: "Faktor persekutuan terbesar" },
  { question: "KPK dari bilangan 6 dan 8 adalah...", answer: "24", clue: "Kelipatan persekutuan terkecil" },
  { question: "Berapa hasil akar kuadrat dari 144?", answer: "12", clue: "Lusin" },
  { question: "Rumus luas persegi panjang adalah panjang dikali...", answer: "lebar", clue: "Sisi pendeknya" },
  { question: "Sebuah segitiga memiliki alas 10 cm dan tinggi 8 cm. Berapakah luasnya dalam cm persegi?", answer: "40", clue: "(alas x tinggi) : 2" },
  { question: "Bentuk desimal dari pecahan 3/4 adalah...", answer: "0.75", aliases: ["0,75"], clue: "Tujuh puluh lima persen" },
  { question: "Berapakah nilai dari (-5) x (-6)?", answer: "30", clue: "Negatif kali negatif hasilnya positif" },

  // --- IPS & SEJARAH NUSANTARA ---
  { question: "Siapakah tokoh pahlawan yang menjahit Bendera Pusaka Merah Putih?", answer: "fatmawati", clue: "Istri Presiden Soekarno" },
  { question: "Di kota manakah teks Proklamasi Kemerdekaan RI dibacakan pada 17 Agustus 1945?", answer: "jakarta", clue: "Ibu kota lama di Jl. Pegangsaan Timur" },
  { question: "Siapakah pencipta lagu kebangsaan Indonesia Raya?", answer: "wage rudolf supratman", aliases: ["wr supratman", "supratman"], clue: "Kongres Pemuda II 1928" },
  { question: "Garis khayal yang membagi bumi menjadi belahan bumi utara dan selatan disebut garis...", answer: "khatulistiwa", aliases: ["ekuator"], clue: "Melewati kota Pontianak" },
  { question: "Candi Buddha terbesar di dunia yang terletak di Magelang adalah Candi...", answer: "borobudur", clue: "Dibangun Wangsa Syailendra" },
  { question: "Candi Hindu tertinggi di Indonesia yang terletak di perbatasan Yogyakarta dan Jawa Tengah adalah Candi...", answer: "prambanan", clue: "Legenda Roro Jonggrang" },
  { question: "Kerajaan Hindu tertua di Indonesia yang terletak di Kalimantan Timur adalah Kerajaan...", answer: "kutai", clue: "Prasasti Yupa" },
  { question: "Patih terkenal dari Kerajaan Majapahit yang mengucapkan Sumpah Palapa adalah...", answer: "gajah mada", clue: "Bertekad menyatukan Nusantara" },
  { question: "Rumah adat khas suku Minangkabau dengan atap runcing menyerupai tanduk kerbau adalah Rumah...", answer: "gadang", clue: "Sumatera Barat" },
  { question: "Seni musik tradisional gamelan dimainkan dengan alat musik perkusi gong dan...", answer: "gamelan", clue: "Alat musik tradisional Jawa/Bali" },
  { question: "Organisasi perhimpunan negara-negara di kawasan Asia Tenggara disebut...", answer: "asean", clue: "Didirikan lewat Deklarasi Bangkok 1967" },
  { question: "Ibu kota negara tetangga Malaysia adalah...", answer: "kuala lumpur", clue: "Menara Kembar Petronas" },
  { question: "Ibu kota dari provinsi Jawa Barat adalah...", answer: "bandung", clue: "Kota Kembang" },
  { question: "Danau vulkanik terbesar di Indonesia yang memiliki pulau Samosir di tengahnya adalah Danau...", answer: "toba", clue: "Sumatera Utara" },
  { question: "Gunung tertinggi di Indonesia yang puncaknya bersalju abadi di Papua adalah Puncak...", answer: "jaya", aliases: ["puncak jaya", "cartenz"], clue: "Puncak Jaya Wijaya" },

  // --- BAHASA INDONESIA & INGGRIS ---
  { question: "Apa bahasa Inggris dari kata 'perpustakaan'?", answer: "library", clue: "Tempat meminjam buku" },
  { question: "Apa bahasa Inggris dari kata 'jadwal'?", answer: "schedule", clue: "Dimulai dari huruf S" },
  { question: "Gaya bahasa kiasan yang membandingkan benda mati seolah-olah bernyawa dan bertindak seperti manusia disebut majas...", answer: "personifikasi", clue: "Contoh: ombak menari-nari" },
  { question: "Puisi lama asli Melayu yang terdiri dari 4 baris berima a-b-a-b disebut...", answer: "pantun", clue: "Dua baris sampiran, dua baris isi" },
  { question: "Lawan kata (antonim) dari kata 'luas' adalah...", answer: "sempit", clue: "Ukuran ruangan kecil" },
  { question: "Persamaan kata (sinonim) dari kata 'pintar' adalah...", answer: "pandai", aliases: ["cerdas"], clue: "Cerdas / pandai" },
  { question: "Apa bentuk past tense (V2) dari kata kerja 'eat'?", answer: "ate", clue: "Tiga huruf: a-t-e" },
  { question: "Apa lawan kata dari 'expensive' dalam bahasa Inggris?", answer: "cheap", clue: "Murah" },

  // --- PPKN & KEWARGANEGARAAN ---
  { question: "Berapakah jumlah sila dalam dasar negara Pancasila?", answer: "5", clue: "Panca artinya lima" },
  { question: "Lambang sila ketiga Pancasila 'Persatuan Indonesia' adalah pohon...", answer: "beringin", clue: "Pohon besar berakar gantung" },
  { question: "Semboyan persatuan bangsa Indonesia 'Bhinneka Tunggal Ika' diambil dari kitab...", answer: "sutasoma", clue: "Karangan Mpu Tantular" },
  { question: "Lembaga negara di Indonesia yang berwenang membuat dan mengesahkan undang-undang bersama Presiden adalah...", answer: "dpr", aliases: ["dewan perwakilan rakyat"], clue: "Dewan Perwakilan Rakyat" },

  // --- INFORMATIKA & TEKNOLOGI ---
  { question: "Perangkat keras komputer yang berfungsi sebagai otak pemroses data utama adalah CPU atau...", answer: "prosesor", aliases: ["cpu", "processor"], clue: "Central Processing Unit" },
  { question: "Alat penunjuk visual pada layar monitor komputer dinamakan mouse atau...", answer: "mouse", clue: "Nama hewan pengerat kecil" },
  { question: "Satuan terkecil data digital dalam komputer yang bernilai 0 atau 1 disebut...", answer: "bit", clue: "Binary digit" },
  { question: "1 Kilobyte (KB) setara dengan berapa byte?", answer: "1024", clue: "Dua pangkat sepuluh" },
  { question: "Sistem operasi open-source berlogo maskot penguin bernama...", answer: "linux", clue: "Dibuat oleh Linus Torvalds" },
  { question: "Jaringan komputer global yang menghubungkan miliaran perangkat di seluruh dunia dinamakan...", answer: "internet", clue: "Interconnection Networking" },
  { question: "Aplikasi penjelajah web seperti Google Chrome, Firefox, dan Edge dinamakan web...", answer: "browser", clue: "Peramban web" }
];

// =============================================================================
// BANK SOAL TEBAK KATA (55 KATA)
// =============================================================================
export const WORD_BANK = [
  { clue: "Buku tebal berisi arti kata-kata dalam suatu bahasa.", answer: "kamus", hint: "K _ M _ S" },
  { clue: "Alat optik melihat benda luar angkasa atau bintang.", answer: "teleskop", hint: "T _ L _ S K _ P" },
  { clue: "Alat optik laboratorium untuk melihat mikroba mikroskopis.", answer: "mikroskop", hint: "M _ K R _ S K _ P" },
  { clue: "Papan tombol komputer untuk mengetik teks dan angka.", answer: "keyboard", hint: "K _ Y B _ _ R D" },
  { clue: "Kumpulan peta bumi yang dibukukan secara rapi.", answer: "atlas", hint: "A T _ _ S" },
  { clue: "Tiruan bola bumi tiga dimensi berputar pada porosnya.", answer: "globe", hint: "G L _ B _" },
  { clue: "Cairan penghapus tinta pulpen di kertas.", answer: "tipex", aliases: ["tipe-x"], hint: "T _ P _ X" },
  { clue: "Tempat istirahat dan jajan makanan di sekolah.", answer: "kantin", hint: "K _ N T _ N" },
  { clue: "Alat musik petik khas Rote NTT dari daun lontar.", answer: "sasando", hint: "S _ S _ N D O" },
  { clue: "Peralatan pengukur besar sudut setengah lingkaran.", answer: "busur", hint: "B _ S _ R" },
  { clue: "Petugas kelas pencatat uang dan keuangan.", answer: "bendahara", hint: "B _ N D _ H _ R A" },
  { clue: "Petugas kelas pencatat absensi dan notulen.", answer: "sekretaris", hint: "S _ K R _ T _ R I S" },
  { clue: "Penghitung waktu olahraga presisi tinggi.", answer: "stopwatch", hint: "S T _ P W _ T C H" },
  { clue: "Kain penutup meja agar bersih dan rapi.", answer: "taplak", hint: "T _ P L _ K" },
  { clue: "Batang lilin pewarna gambar warna-warni.", answer: "krayon", aliases: ["crayon"], hint: "K R _ Y _ N" },
  { clue: "Senjata tradisional khas Jawa Barat.", answer: "kujang", hint: "K _ J _ N G" },
  { clue: "Papan tulis putih spidol di ruang kelas.", answer: "whiteboard", hint: "W H _ T _ B O A R D" },
  { clue: "Alat tulis karbon grafit yang bisa dihapus karet penghapus.", answer: "pensil", hint: "P _ N S _ L" },
  { clue: "Tumbuhan parasit yang menumpang di pohon inang.", answer: "benalu", hint: "B _ N _ L U" },
  { clue: "Tirai kain penutup jendela ruangan sekolah.", answer: "gorden", hint: "G _ R D _ N" },
  { clue: "Hewan mamalia berkantung asal benua Australia.", answer: "kanguru", hint: "K _ N G _ R U" },
  { clue: "Burung surga endemik Papua berbulu elok.", answer: "cendrawasih", hint: "C _ N D R _ W A S I H" },
  { clue: "Alat pelubang kertas untuk dimasukkan ke ordner map.", answer: "perforator", hint: "P _ R F _ R A T O R" },
  { clue: "Penjepit kertas dari kawat logam kecil.", answer: "paperclip", aliases: ["klip"], hint: "P _ P _ R C L I P" },
  { clue: "Perangkat elektronik kecil hitung cepat matematika.", answer: "kalkulator", hint: "K _ L K _ L A T O R" },
  { clue: "Tas punggung tempat membawa buku dan peralatan sekolah.", answer: "ransel", hint: "R _ N S _ L" },
  { clue: "Tempat meletakkan pensil, penghapus, dan penggaris.", answer: "tepak", aliases: ["kotak pensil"], hint: "T _ P _ K" },
  { clue: "Seragam olahraga yang nyaman dipakai bergerak.", answer: "training", aliases: ["trening"], hint: "T R _ _ N I N G" },
  { clue: "Alat pengukur panjang dari kayu, plastik, atau baja.", answer: "penggaris", aliases: ["mistar"], hint: "P _ N G G _ R _ S" },
  { clue: "Benda dari karet untuk menghilangkan coretan pensil.", answer: "penghapus", hint: "P _ N G H _ P _ S" },
  { clue: "Alat tulis bertinta cair dengan bola kecil di ujungnya.", answer: "pulpen", aliases: ["bolpoin"], hint: "P _ L P _ N" },
  { clue: "Penyusun kalimat yang terdiri dari huruf-huruf abjad.", answer: "kata", hint: "K _ T _" },
  { clue: "Wadah air minum yang bisa dibawa kemana-mana.", answer: "tumbler", aliases: ["botol minum"], hint: "T _ M B L _ R" },
  { clue: "Sepatu beroda kecil untuk olahraga meluncur.", answer: "rollerblade", aliases: ["sepatu roda"], hint: "S _ P _ T U  R _ D _" },
  { clue: "Benda penerang ruangan yang memanfaatkan energi listrik.", answer: "lampu", hint: "L _ M P _" },
  { clue: "Buku catatan harian tempat menulis agenda pribadi.", answer: "diary", aliases: ["agenda"], hint: "D _ _ R Y" },
  { clue: "Ruangan tempat perawatan siswa yang mendadak sakit di sekolah.", answer: "uks", hint: "U _ S" },
  { clue: "Pimpinan tertinggi sebuah satuan pendidikan di sekolah.", answer: "kepsek", aliases: ["kepala sekolah"], hint: "K _ P _ L A  S _ K _ L _ H" },
  { clue: "Petunjuk arah mata angin yang memanfaatkan medan magnet bumi.", answer: "kompas", hint: "K _ M P _ S" },
  { clue: "Perangkat untuk mencetak berkas digital ke atas kertas fisik.", answer: "printer", hint: "P R _ N T _ R" },
  { clue: "Layar proyektor di kelas untuk presentasi pelajaran.", answer: "infocus", aliases: ["proyektor"], hint: "P R _ Y _ K T _ R" },
  { clue: "Tempat pembuangan sisa kotoran kertas dan bungkus makanan.", answer: "tempat sampah", aliases: ["tong sampah"], hint: "T _ M P _ T  S _ M P _ H" },
  { clue: "Alat penyapu lantai dari ijuk kelapa.", answer: "sapu", hint: "S _ P _" },
  { clue: "Pakaian seragam resmi lengkap dengan dasi dan topi upacara.", answer: "atribut", hint: "A T R _ B _ T" },
  { clue: "Simbol kehormatan negara berbentuk kain dua warna berkibar di tiang.", answer: "bendera", hint: "B _ N D _ R A" },
  { clue: "Bunyi tanda pergantian jam pelajaran di sekolah.", answer: "bel", hint: "B _ L" },
  { clue: "Lembaran kertas pengumuman yang ditempel di dinding sekolah.", answer: "mading", hint: "M _ D _ N G" },
  { clue: "Peralatan matematika untuk menggambar lingkaran sempurna.", answer: "jangka", hint: "J _ N G K _" },
  { clue: "Alat pengukur berat badan di ruang UKS.", answer: "timbangan", hint: "T _ M B _ N G _ N" },
  { clue: "Kertas bukti pembayaran iuran atau sumbangan resmi.", answer: "kuitansi", aliases: ["kwitansi"], hint: "K _ _ T _ N S I" }
];

// =============================================================================
// BANK KATA GOMBAL PELAJAR (30 KATA)
// =============================================================================
export const GOMBAL_BANK = [
  "Kamu itu kayak PR Matematika ya, susah dimengerti tapi selalu bikin kepikiran terus tiap malam.",
  "Tahu nggak bedanya kamu sama ulangan harian? Kalau ulangan bikin pusing, kalau kamu bikin jatuh cinta.",
  "Kamu itu ibarat gravitasi bumi, bikin aku selalu jatuh hati tanpa bisa nolak.",
  "Aku rela jadi titik fokus di cermin cekung, asalkan bayanganmu selalu nyata di hatiku.",
  "Rumus fotosintesis butuh klorofil dan matahari, kalau hidupku cuma butuh senyuman kamu.",
  "Kamu itu kayak wifi sekolah ya, deket sih tapi kadang susah dijangkau hatinya.",
  "Cita-citaku dulu mau jadi astronot keliling tata surya, tapi sekarang maunya mengelilingi hari-harimu aja.",
  "Kalau kamu adalah soal ujian, aku nggak bakal nyontek, karena jawaban sempurnanya cuma ada di kamu.",
  "Buku paket IPA boleh tebal, tapi rasa sayangku ke kamu lebih tebal lagi.",
  "Belajar fisika bikin pusing mikirin gaya gesek, mending mikirin gaya hidup kita nanti berdua.",
  "Kamu itu kayak atom ya, membentuk segala hal yang indah di duniaku.",
  "Jadwal pelajaran boleh ganti tiap semester, tapi jadwal aku merindukanmu tetap berlaku tiap detik.",
  "Jangan sering lari-lari di pikiranku dong, nanti kamu capek!",
  "Kamu tahu gak persamaan kamu sama pensil 2B? Sama-sama lulus standar terbaik di mataku.",
  "Kalau cinta itu pelajaran sejarah, aku bakal selalu mengenang hari pertama kita saling sapa.",
  "Rumus luas segitiga itu alas kali tinggi bagi dua. Kalau rumus bahagiaku: ada kamu ditambah kita berdua.",
  "Kamu itu kayak partikel elektron ya, selalu mengitari inti hatiku tanpa lelah.",
  "Tahu gak kenapa aku suka pelajaran geografi? Karena di sana aku belajar memetakan jalan menuju hatimu.",
  "Kalau kamu jadi kompas, jarumnya pasti selalu nunjuk ke arah rasa sayangku.",
  "Nilai 100 di ulangan harian memang bikin senang, tapi melihat kamu tersenyum bikin duniaku tenang.",
  "Kamu itu kayak mikroskop elektron, sanggup melihat kebaikan terkecil yang ada di dalam diriku.",
  "Jangan matikan lampu kelasku, cukup senyummu saja yang menerangi hariku.",
  "Jika waktu istirahat cuma 15 menit, cintaku ke kamu bakal berlangsung seumur hidup.",
  "Kamu itu kayak perpustakaan kota, semakin lama disinggahi semakin banyak hal indah yang kupelajari.",
  "Buku tulisku boleh penuh coretan rumus, asalkan namamu tetap tertulis rapi di hatiku."
];

// =============================================================================
// BANK TRUTH OR DARE (30 TRUTH & 30 DARE)
// =============================================================================
export const TRUTH_BANK = [
  "Siapa orang yang diam-diam kamu kagumi di sekolah atau di grup ini?",
  "Pernahkah kamu pura-pura sakit demi nggak ikut jam olahraga atau upacara?",
  "Mata pelajaran apa yang paling sering bikin kamu ngantuk pas guru lagi nerangin?",
  "Sebutkan satu kebiasaan unik kamu pas lagi sendirian di kamar!",
  "Pernahkah kamu ketahuan nyontek pas ulangan sekolah? Ceritakan singkat!",
  "Siapa teman sekelas yang menurutmu paling asik diajak curhat?",
  "Kalau bisa bertukar nasib dengan satu orang di kelas selama sehari, mau jadi siapa?",
  "Apa hal paling memalukan yang pernah kamu alami di depan teman-teman sekelas?",
  "Pernah nggak kamu lupa ngerjain PR terus ngerjain terburu-buru pas pagi di kelas?",
  "Apa kebohongan paling konyol yang pernah kamu katakan ke teman sekolah?",
  "Siapa guru di sekolah yang menurutmu paling tegas tapi sebenarnya baik hati?",
  "Pernahkah kamu tersenyum sendiri membaca chat seseorang di kelas 7A?",
  "Kapan terakhir kali kamu dimarahin orang tua dan apa alasannya?",
  "Kalau kamu punya kekuatan super selama 1 jam, apa hal pertama yang bakal kamu lakuin?",
  "Apa makanan di kantin sekolah yang paling sering kamu beli tiap istirahat?",
  "Siapa teman di grup ini yang menurutmu paling kocak dan bikin suasana ramai?",
  "Pernahkah kamu salah kirim pesan ke grup kelas padahal mau kirim ke teman dekat?",
  "Apa cita-cita masa kecil kamu yang sekarang menurutmu paling lucu?",
  "Berapa nilai ujian terendah yang pernah kamu dapat selama sekolah?",
  "Siapa orang pertama yang kamu hubungi kalau kamu lagi bingung ngerjain tugas sekolah?"
];

export const DARE_BANK = [
  "Kirim pesan suara (voice note) nyanyi lagu kebangsaan atau lagu anak-anak dengan nada ceria!",
  "Kirim gombalan terlucu kamu ke salah satu teman di grup ini!",
  "Ganti bio profil WhatsApp kamu jadi: 'Siswa Rajin Kelas 7A Intelligence' selama 1 jam!",
  "Kirim foto meme terlucu yang ada di galeri HP kamu ke grup ini sekarang!",
  "Tulis pantun 4 baris yang bertemakan semangat belajar di grup!",
  "Ketik pesan permintaan maaf yang puitis dan lucu ke teman sebelahmu!",
  "Ceritakan lelucon bapak-bapak paling garing yang kamu tahu!",
  "Kirim stiker WhatsApp paling kocak yang kamu punya di chat ini!",
  "Kirim voice note mengucapkan 'Selamat Pagi Teman-teman 7A yang Hebat!' dengan logat daerahmu!",
  "Ketik satu kalimat pujian tulus untuk ketua kelas 7A di grup ini!",
  "Kirim tebak-tebakan lucu di chat dan tunggu sampai ada yang menjawab!",
  "Ganti foto profil WA kamu jadi foto kartun atau hewan lucu selama 30 menit!",
  "Tulis 3 hal yang paling kamu syukuri hari ini di kelas 7A!",
  "Kirim voice note membaca perkalian 7 x 1 sampai 7 x 10 dengan cepat!",
  "Ketik 'Aku berjanji akan rajin belajar dan mengerjakan PR tepat waktu!' huruf besar semua di grup!"
];

// Active Game Sessions Map
const activeSessions = new Map();
const chessSessions = new Map();

export function normalizeString(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Start Mini-Game Session (Kuis, Tebak Kata, Tebak Angka)
 */
export function startGame(chatId, type, onTimeoutCallback) {
  if (activeSessions.has(chatId)) {
    const existing = activeSessions.get(chatId);
    if (existing.timer) clearTimeout(existing.timer);
  }

  let item;
  if (type === 'kuis') {
    const idx = Math.floor(Math.random() * QUIZ_BANK.length);
    item = { ...QUIZ_BANK[idx], type: 'kuis' };
  } else if (type === 'tebakkata') {
    const idx = Math.floor(Math.random() * WORD_BANK.length);
    item = { ...WORD_BANK[idx], type: 'tebakkata' };
  } else if (type === 'tebakangka') {
    const targetNumber = Math.floor(Math.random() * 100) + 1;
    item = {
      type: 'tebakangka',
      answer: String(targetNumber),
      targetNumber,
      attempts: 0,
      clue: "Tebak angka rahasia antara 1 sampai 100!"
    };
  }

  const timeoutMs = (type === 'tebakangka' ? 120 : CONFIG.GAMES.GAME_TIMEOUT_SECONDS) * 1000;
  const timer = setTimeout(() => {
    if (activeSessions.has(chatId)) {
      const session = activeSessions.get(chatId);
      activeSessions.delete(chatId);
      if (typeof onTimeoutCallback === 'function') {
        onTimeoutCallback(session);
      }
    }
  }, timeoutMs);

  const session = {
    chatId,
    type,
    item,
    timer,
    startedAt: Date.now()
  };

  activeSessions.set(chatId, session);
  return session;
}

export function getActiveGame(chatId) {
  return activeSessions.get(chatId) || null;
}

export function endGame(chatId) {
  if (activeSessions.has(chatId)) {
    const session = activeSessions.get(chatId);
    if (session.timer) clearTimeout(session.timer);
    activeSessions.delete(chatId);
    return session;
  }
  return null;
}

export function checkAnswer(chatId, rawAnswer) {
  const session = activeSessions.get(chatId);
  if (!session) return null;

  if (session.type === 'tebakangka') {
    const guessedNum = parseInt(rawAnswer.trim(), 10);
    if (isNaN(guessedNum)) {
      return { correct: false, isNumberGame: true, invalidNumber: true };
    }

    session.item.attempts = (session.item.attempts || 0) + 1;
    const target = session.item.targetNumber;

    if (guessedNum === target) {
      if (session.timer) clearTimeout(session.timer);
      activeSessions.delete(chatId);
      return {
        correct: true,
        points: 15,
        answer: String(target),
        type: 'tebakangka',
        attempts: session.item.attempts
      };
    } else if (guessedNum < target) {
      return {
        correct: false,
        isNumberGame: true,
        hint: `📈 Angka *${guessedNum}* Terlalu KECIL! Coba tebak angka yang lebih besar!`,
        attempts: session.item.attempts
      };
    } else {
      return {
        correct: false,
        isNumberGame: true,
        hint: `📉 Angka *${guessedNum}* Terlalu BESAR! Coba tebak angka yang lebih kecil!`,
        attempts: session.item.attempts
      };
    }
  }

  const normalizedInput = normalizeString(rawAnswer);
  if (!normalizedInput) return { correct: false };

  const targetAnswer = normalizeString(session.item.answer);
  const aliases = (session.item.aliases || []).map(a => normalizeString(a));

  const isMatch = normalizedInput === targetAnswer || aliases.includes(normalizedInput);

  if (isMatch) {
    if (session.timer) clearTimeout(session.timer);
    activeSessions.delete(chatId);
    return {
      correct: true,
      points: CONFIG.GAMES.POINTS_PER_CORRECT_ANSWER,
      answer: session.item.answer,
      type: session.type
    };
  }

  return { correct: false };
}

// Random Utilities
export function getRandomGombal() {
  const idx = Math.floor(Math.random() * GOMBAL_BANK.length);
  return GOMBAL_BANK[idx];
}

export function getRandomTruth() {
  const idx = Math.floor(Math.random() * TRUTH_BANK.length);
  return TRUTH_BANK[idx];
}

export function getRandomDare() {
  const idx = Math.floor(Math.random() * DARE_BANK.length);
  return DARE_BANK[idx];
}

const MOTIVATIONAL_QUOTES = [
  "Pendidikan adalah senjata paling mematikan di dunia, karena dengan pendidikan kamu dapat mengubah dunia. — Nelson Mandela",
  "Belajar hari ini adalah investasi terbaik untuk masa depanmu esok. Terus semangat Kelas 7A! 🚀",
  "Jangan takut gagal, karena kegagalan adalah guru terbaik menuju kesuksesan. 💪",
  "Sedikit demi sedikit, lama-lama menjadi bukit. Konsisten belajar 15 menit sehari jauh lebih baik daripada tidak sama sekali!",
  "Bermimpilah setinggi langit. Jika engkau jatuh, engkau akan jatuh di antara bintang-bintang. — Ir. Soekarno",
  "Orang yang berhenti belajar akan menjadi pemilik masa lalu. Orang yang terus belajar akan menjadi pemilik masa depan. ✨",
  "Kesuksesan bukan milik orang yang paling pintar, tapi milik mereka yang paling gigih berusaha! 🔥"
];

export function getRandomMotivation() {
  const idx = Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length);
  return MOTIVATIONAL_QUOTES[idx];
}

// =========================================================================
// TEXT-BASED CHESS ENGINE
// =========================================================================

function createInitialChessBoard() {
  return [
    ['♜', '♞', '♝', '♛', '♚', '♝', '♞', '♜'], // 8 (Black)
    ['♟', '♟', '♟', '♟', '♟', '♟', '♟', '♟'], // 7
    ['⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝'], // 6
    ['⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝'], // 5
    ['⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝'], // 4
    ['⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝', '⬝'], // 3
    ['♙', '♙', '♙', '♙', '♙', '♙', '♙', '♙'], // 2 (White)
    ['♖', '♘', '♗', '♕', '♔', '♗', '♘', '♖']  // 1
  ];
}

export function startChessGame(chatId, whitePlayerJid, whiteName) {
  const session = {
    chatId,
    board: createInitialChessBoard(),
    turn: 'white',
    white: { jid: whitePlayerJid, name: whiteName },
    black: null,
    history: [],
    startedAt: Date.now()
  };
  chessSessions.set(chatId, session);
  return session;
}

export function joinChessGame(chatId, blackPlayerJid, blackName) {
  const session = chessSessions.get(chatId);
  if (!session) return null;
  session.black = { jid: blackPlayerJid, name: blackName };
  return session;
}

export function getChessGame(chatId) {
  return chessSessions.get(chatId) || null;
}

export function resetChessGame(chatId) {
  if (chessSessions.has(chatId)) {
    chessSessions.delete(chatId);
    return true;
  }
  return false;
}

export function renderChessBoard(board) {
  let output = '    a  b  c  d  e  f  g  h\n';
  output += '  ┌────────────────────────┐\n';
  for (let r = 0; r < 8; r++) {
    const rowNum = 8 - r;
    output += `${rowNum} │ `;
    for (let c = 0; c < 8; c++) {
      output += `${board[r][c]}  `;
    }
    output += `│ ${rowNum}\n`;
  }
  output += '  └────────────────────────┘\n';
  output += '    a  b  c  d  e  f  g  h';
  return output;
}

function parseChessSquare(sq) {
  if (!sq || sq.length < 2) return null;
  const colChar = sq[0].toLowerCase();
  const rowChar = sq[1];
  const col = colChar.charCodeAt(0) - 'a'.charCodeAt(0);
  const row = 8 - parseInt(rowChar, 10);
  if (col < 0 || col > 7 || row < 0 || row > 7 || isNaN(row)) return null;
  return { r: row, c: col };
}

export function makeChessMove(chatId, fromStr, toStr) {
  const session = chessSessions.get(chatId);
  if (!session) return { error: 'Belum ada sesi catur di chat ini. Ketik !catur mulai' };

  const from = parseChessSquare(fromStr);
  const to = parseChessSquare(toStr);

  if (!from || !to) {
    return { error: 'Format posisi salah. Gunakan notasi petak seperti: e2 e4' };
  }

  const piece = session.board[from.r][from.c];
  if (piece === '⬝') {
    return { error: `Petak ${fromStr} kosong! Tidak ada bidak untuk dipindahkan.` };
  }

  const whitePieces = ['♙', '♖', '♘', '♗', '♕', '♔'];
  const blackPieces = ['♟', '♜', '♞', '♝', '♛', '♚'];

  const isWhitePiece = whitePieces.includes(piece);
  if (session.turn === 'white' && !isWhitePiece) {
    return { error: 'Sekarang giliran bidak Putih (White)!' };
  }
  if (session.turn === 'black' && isWhitePiece) {
    return { error: 'Sekarang giliran bidak Hitam (Black)!' };
  }

  const captured = session.board[to.r][to.c];
  session.board[to.r][to.c] = piece;
  session.board[from.r][from.c] = '⬝';

  const moveRecord = `${fromStr.toLowerCase()} ➔ ${toStr.toLowerCase()} (${piece}${captured !== '⬝' ? ' makan ' + captured : ''})`;
  session.history.push(moveRecord);

  session.turn = session.turn === 'white' ? 'black' : 'white';

  return {
    success: true,
    moveRecord,
    captured: captured !== '⬝' ? captured : null,
    nextTurn: session.turn,
    boardText: renderChessBoard(session.board)
  };
}
