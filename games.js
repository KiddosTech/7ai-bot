/**
 * 7A Intelligence (7AI) - Games, Mini-Games, Truth or Dare, Gombal, and Text Chess
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

import { CONFIG } from './config.js';

// Bank Soal Kuis Akademik SMP Kelas 7 (25 Soal)
export const QUIZ_BANK = [
  { question: "Apa nama organel sel yang berfungsi sebagai tempat fotosintesis pada sel tumbuhan?", answer: "kloroplas", clue: "Mengandung klorofil hijau" },
  { question: "Berapa hasil dari (-12) + 25 - 8?", answer: "5", clue: "Angka satuan positif antara 4 dan 6" },
  { question: "Siapakah pahlawan yang menjahit Bendera Pusaka Merah Putih?", answer: "fatmawati", clue: "Istri Presiden Soekarno" },
  { question: "Sebutkan planet terdekat kedua dari Matahari dalam tata surya kita!", answer: "venus", clue: "Dikenal sebagai Bintang Kejora" },
  { question: "Satuan internasional (SI) untuk mengukur suhu adalah...", answer: "kelvin", clue: "Huruf K, tidak memakai derajat" },
  { question: "Zat yang memiliki bentuk berubah mengikuti wadahnya tetapi volume tetap adalah zat...", answer: "cair", clue: "Contoh: air, minyak" },
  { question: "Apa ibu kota dari provinsi Jawa Barat?", answer: "bandung", clue: "Kota Kembang" },
  { question: "Apa bahasa Inggris dari kata 'perpustakaan'?", answer: "library", clue: "Tempat membaca buku" },
  { question: "Alat pengukur hambatan, tegangan, dan arus listrik sekaligus adalah...", answer: "multimeter", clue: "AVO-meter" },
  { question: "Peristiwa perubahan wujud dari padat langsung menjadi gas adalah...", answer: "menyublim", clue: "Contoh kapur barus" },
  { question: "Berapakah jumlah sila dalam Pancasila?", answer: "5", clue: "Panca artinya lima" },
  { question: "Garis khayal yang membagi bumi utara dan selatan disebut garis...", answer: "khatulistiwa", clue: "Ekuator" },
  { question: "Organ pernapasan utama manusia tempat pertukaran O2 dan CO2 adalah...", answer: "paru-paru", clue: "Di dalam rongga dada" },
  { question: "Seni musik tradisional gamelan dimainkan dengan alat musik perkusi khas...", answer: "gamelan", clue: "Gong dan kenong" },
  { question: "Simbol kimia untuk unsur Besi adalah...", answer: "fe", clue: "Ferrum" },
  { question: "Berapakah jumlah sudut total dalam sebuah segitiga datar (derajat)?", answer: "180", clue: "Setengah lingkaran" },
  { question: "Pencipta lagu kebangsaan Indonesia Raya adalah...", answer: "wage rudolf supratman", aliases: ["wr supratman", "supratman"], clue: "Kongres Pemuda II 1928" },
  { question: "Sel darah yang berfungsi melawan infeksi dan bibit penyakit adalah...", answer: "leukosit", aliases: ["sel darah putih"], clue: "Sel darah putih" },
  { question: "Badan resmi di Indonesia yang mencatat cuaca dan iklim adalah...", answer: "bmkg", clue: "Badan Meteorologi Klimatologi Geofisika" },
  { question: "Jika 3x + 6 = 21, maka berapakah nilai x?", answer: "5", clue: "3x = 15" },
  { question: "Rumah adat khas Minangkabau di Sumatera Barat dinamakan Rumah...", answer: "gadang", clue: "Atap tanduk kerbau" },
  { question: "Mamalia laut terbesar di dunia yang menyusui anaknya adalah paus...", answer: "biru", clue: "Warna primer laut" },
  { question: "Benda langit berbatu di antara orbit Mars dan Jupiter dinamakan...", answer: "asteroid", clue: "Sabuk asteroid" },
  { question: "Gas yang paling banyak menyusun atmosfer bumi adalah...", answer: "nitrogen", clue: "Mencapai 78%" },
  { question: "Candi Buddha terbesar di dunia di Magelang adalah Candi...", answer: "borobudur", clue: "Wangsa Syailendra" }
];

// Bank Soal Tebak Kata (25 Kata)
export const WORD_BANK = [
  { clue: "Buku tebal berisi arti kata-kata dalam suatu bahasa.", answer: "kamus", hint: "K _ M _ S" },
  { clue: "Alat optik melihat benda luar angkasa atau bintang.", answer: "teleskop", hint: "T _ L _ S K _ P" },
  { clue: "Alat optik laboratorium untuk melihat mikroba mikroskopis.", answer: "mikroskop", hint: "M _ K R _ S K _ P" },
  { clue: "Papan tombol komputer untuk mengetik teks dan angka.", answer: "keyboard", hint: "K _ Y B _ _ R D" },
  { clue: "Kumpulan peta bumi yang dibukukan secara rapi.", answer: "atlas", hint: "A T _ _ S" },
  { clue: "Tiruan bola bumi tiga dimensi.", answer: "globe", hint: "G L _ B _" },
  { clue: "Cairan penghapus tinta pulpen di kertas.", answer: "tipex", aliases: ["tipe-x"], hint: "T _ P _ X" },
  { clue: "Tempat istirahat dan jajan makanan di sekolah.", answer: "kantin", hint: "K _ N T _ N" },
  { clue: "Alat musik petik khas Rote NTT dari daun lontar.", answer: "sasando", hint: "S _ S _ N D O" },
  { clue: "Peralatan pengukur besar sudut setengah lingkaran.", answer: "busur", hint: "B _ S _ R" },
  { clue: "Petugas kelas pencatat uang dan kas.", answer: "bendahara", hint: "B _ N D _ H _ R A" },
  { clue: "Petugas kelas pencatat absensi dan notulen.", answer: "sekretaris", hint: "S _ K R _ T _ R I S" },
  { clue: "Penghitung waktu olahraga presisi tinggi.", answer: "stopwatch", hint: "S T _ P W _ T C H" },
  { clue: "Kain penutup meja agar rapi.", answer: "taplak", hint: "T _ P L _ K" },
  { clue: "Batang lilin pewarna gambar warna-warni.", answer: "krayon", aliases: ["crayon"], hint: "K R _ Y _ N" },
  { clue: "Senjata tradisional khas Jawa Barat.", answer: "kujang", hint: "K _ J _ N G" },
  { clue: "Papan tulis putih spidol di ruang kelas.", answer: "whiteboard", hint: "W H _ T _ B O A R D" },
  { clue: "Alat tulis karbon grafit yang bisa dihapus.", answer: "pensil", hint: "P _ N S _ L" },
  { clue: "Tumbuhan parasit yang menumpang di pohon inang.", answer: "benalu", hint: "B _ N _ L U" },
  { clue: "Tirai kain penutup jendela ruangan.", answer: "gorden", hint: "G _ R D _ N" },
  { clue: "Hewan mamalia berkantung asal Australia.", answer: "kanguru", hint: "K _ N G _ R U" },
  { clue: "Burung surga endemik Papua berbulu elok.", answer: "cendrawasih", hint: "C _ N D R _ W A S I H" },
  { clue: "Alat pelubang kertas untuk dimasukkan ke ordner.", answer: "perforator", hint: "P _ R F _ R A T O R" },
  { clue: "Penjepit kertas dari kawat logam kecil.", answer: "paperclip", aliases: ["klip"], hint: "P _ P _ R C L I P" },
  { clue: "Perangkat elektronik kecil hitung cepat.", answer: "kalkulator", hint: "K _ L K _ L A T O R" }
];

// Bank Kata Gombal Pelajar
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
  "Jangan sering lari-lari di pikirkanku dong, nanti kamu capek!",
  "Kamu tahu gak persamaan kamu sama pensil 2B? Sama-sama lulus standar terbaik di mataku.",
  "Kalau cinta itu pelajaran sejarah, aku bakal selalu mengenang hari pertama kita saling sapa."
];

// Bank Truth or Dare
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
  "Apa kebohongan paling konyol yang pernah kamu katakan ke teman sekolah?"
];

export const DARE_BANK = [
  "Kirim pesan suara (voice note) nyanyi lagu kebangsaan atau lagu anak-anak dengan nada ceria!",
  "Kirim gombalan terlucu kamu ke salah satu teman di grup ini!",
  "Ganti bio profil WhatsApp kamu jadi: 'Siswa Rajin Kelas 7A Intelligence' selama 1 jam!",
  "Kirim foto meme terlucu yang ada di galeri HP kamu ke grup ini sekarang!",
  "Tulis pantun 4 baris yang bertemakan semangat belajar di grup!",
  "Ketik pesan permintaan maaf yang puitis dan lucu ke teman sebelahmu!",
  "Ceritakan lelucon bapak-bapak paling garing yang kamu tahu!",
  "Kirim stiker WhatsApp paling kocak yang kamu punya di chat ini!"
];

// Bank Motivasi
export const MOTIVATIONAL_QUOTES = [
  "🌟 *B.J. Habibie:* \"Keberhasilan bukanlah milik orang pintar, keberhasilan adalah kepunyaan mereka yang senantiasa berusaha.\"",
  "📚 *Ki Hajar Dewantara:* \"Ing ngarsa sung tuladha, ing madya mangun karsa, tut wuri handayani. Jadilah teladan dan penyemangat bagi sesama!\"",
  "💡 *Nelson Mandela:* \"Pendidikan adalah senjata paling mematikan di dunia, karena dengan pendidikan Anda dapat mengubah dunia.\"",
  "🚀 *Albert Einstein:* \"Bukan karena saya sangat pintar, hanya saja saya bertahan dengan masalah lebih lama dari yang lain.\"",
  "🎯 *Soekarno:* \"Bermimpilah setinggi langit. Jika engkau jatuh, engkau akan jatuh di antara bintang-bintang.\"",
  "✨ \"Belajar memang melelahkan, tetapi kebodohan di masa depan akan jauh lebih menyakitkan. Semangat 7A!\"",
  "🔥 \"Hari ini berjuang mengerjakan tugas dan PR, esok hari menuai prestasi dan kebanggaan orang tua!\"",
  "🌱 \"Pohon yang besar selalu berawal dari benih yang kecil. Setiap ilmu yang kamu pelajari hari ini adalah benih masa depanmu.\"",
  "💪 \"Jangan takut salah saat menjawab soal. Kesalahan adalah bukti nyata bahwa kamu sedang berproses dan mencoba!\"",
  "🌈 \"Kelas 7A adalah keluarga. Kompak belajarnya, rajin ibadahnya, gemilang prestasinya!\""
];

// Active Sessions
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

// Random Gombal
export function getRandomGombal() {
  const idx = Math.floor(Math.random() * GOMBAL_BANK.length);
  return GOMBAL_BANK[idx];
}

// Random Truth / Dare
export function getRandomTruth() {
  const idx = Math.floor(Math.random() * TRUTH_BANK.length);
  return TRUTH_BANK[idx];
}

export function getRandomDare() {
  const idx = Math.floor(Math.random() * DARE_BANK.length);
  return DARE_BANK[idx];
}

// Random Motivation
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
    turn: 'white', // 'white' | 'black'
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

  // Target square capture / move
  const captured = session.board[to.r][to.c];
  session.board[to.r][to.c] = piece;
  session.board[from.r][from.c] = '⬝';

  const moveRecord = `${fromStr.toLowerCase()} ➔ ${toStr.toLowerCase()} (${piece}${captured !== '⬝' ? ' makan ' + captured : ''})`;
  session.history.push(moveRecord);

  // Switch turn
  session.turn = session.turn === 'white' ? 'black' : 'white';

  return {
    success: true,
    moveRecord,
    captured: captured !== '⬝' ? captured : null,
    nextTurn: session.turn,
    boardText: renderChessBoard(session.board)
  };
}
