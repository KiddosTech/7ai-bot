/**
 * 7A Intelligence (7AI) - Main WhatsApp Bot Application
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcodeTerminal from 'qrcode-terminal';
import cron from 'node-cron';
import sharp from 'sharp';

import { CONFIG } from './config.js';
import * as db from './database.js';
import { aiService } from './aiService.js';
import * as games from './games.js';

// Clean pino logger for Baileys internals
const logger = pino({ level: 'silent' });

// In-Memory Anti-Spam Rate Limiter Map (JID -> RateTrack)
const spamTrackMap = new Map();

/**
 * Anti-Spam Check
 */
function checkAntiSpam(jid) {
  const now = Date.now();
  let track = spamTrackMap.get(jid);
  if (!track) {
    track = { count: 1, windowStart: now, cooldownUntil: 0 };
    spamTrackMap.set(jid, track);
    return { isSpam: false };
  }

  // Under active cooldown
  if (now < track.cooldownUntil) {
    const remainingSec = Math.ceil((track.cooldownUntil - now) / 1000);
    return { isSpam: true, remainingSec, alreadyCooldown: true };
  }

  // Outside time window -> reset
  if (now - track.windowStart > CONFIG.ANTI_SPAM.WINDOW_MS) {
    track.count = 1;
    track.windowStart = now;
    return { isSpam: false };
  }

  track.count++;
  if (track.count > CONFIG.ANTI_SPAM.MAX_MESSAGES_PER_WINDOW) {
    track.cooldownUntil = now + CONFIG.ANTI_SPAM.COOLDOWN_MS;
    const remainingSec = Math.ceil(CONFIG.ANTI_SPAM.COOLDOWN_MS / 1000);
    return { isSpam: true, remainingSec, triggerCooldown: true };
  }

  return { isSpam: false };
}

/**
 * Format timestamp into Jakarta time (WIB)
 */
function getLogTimestamp() {
  const d = new Date();
  return d.toLocaleTimeString('id-ID', {
    timeZone: CONFIG.BOT.TIMEZONE,
    hour12: false
  }) + ' WIB';
}

function formatJakartaTime(date = new Date()) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeStyle: 'medium',
    timeZone: CONFIG.BOT.TIMEZONE
  }).format(date);
}

/**
 * Safe Math Expression Evaluator
 */
function safeEvaluateMath(expr) {
  if (!expr || typeof expr !== 'string') return null;
  const sanitized = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').trim();
  if (!/^[0-9+\-*/().\s^%]+$/.test(sanitized)) {
    return null;
  }
  try {
    const jsExpr = sanitized.replace(/\^/g, '**');
    const result = Function(`"use strict"; return (${jsExpr})`)();
    if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
      return result;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Helper to normalize and extract JID from mention, quote, or phone number argument
 */
function extractTargetJid(msg, args = []) {
  // 1. From mentioned JID
  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
  if (mentions && mentions.length > 0) {
    return mentions[0];
  }

  // 2. From quoted message participant
  const quotedParticipant = msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (quotedParticipant) {
    return quotedParticipant;
  }

  // 3. From text argument
  for (const arg of args) {
    const raw = arg.replace(/[^0-9]/g, '');
    if (raw.length >= 9) {
      const formatted = raw.startsWith('0') ? '62' + raw.slice(1) : raw;
      return `${formatted}@s.whatsapp.net`;
    }
  }

  return null;
}

/**
 * Main function to start Baileys bot
 */
async function startBot() {
  console.log(`\n======================================================`);
  console.log(`🤖 ${CONFIG.BOT.NAME} - Production Ready`);
  console.log(`📜 ${CONFIG.COPYRIGHT.TEXT}`);
  console.log(`⏰ [${getLogTimestamp()}] Memulai server bot WhatsApp...`);
  console.log(`👑 Root Admin: ${CONFIG.ADMINS.ROOT_ADMIN_NAME} (+${CONFIG.ADMINS.ROOT_ADMIN_NUMBER})`);
  console.log(`🛡️ Operational Admin: ${CONFIG.ADMINS.OPERATIONAL_ADMIN_NAME} (+${CONFIG.ADMINS.OPERATIONAL_ADMIN_NUMBER})`);
  console.log(`💳 Pembayaran GoPay/DANA: 0823-4206-7571 (a.n. Root Admin 7AI)`);
  console.log(`🤖 AI Engine: ${CONFIG.AI.MODEL} [Load-Balanced 2 API Keys]`);
  console.log(`======================================================\n`);

  // Initialize Database
  await db.initDatabase();

  // Load Baileys Auth State
  const { state, saveCreds } = await useMultiFileAuthState(CONFIG.PATHS.AUTH_DIR);
  const { version, isLatest } = await fetchLatestBaileysVersion();
  console.log(`[BAILEYS] 📦 Menggunakan Baileys v${version.join('.')} (Versi Terbaru: ${isLatest})`);

  const sock = makeWASocket({
    version,
    logger,
    printQRInTerminal: false,
    auth: state,
    browser: ['7A Intelligence', 'Chrome', '1.0.0'],
    generateHighQualityLinkPreview: true,
    syncFullHistory: false
  });

  // Handle Credentials Update
  sock.ev.on('creds.update', () => {
    saveCreds();
  });

  // Handle Connection Updates
  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('\n======================================================');
      console.log('🤖 SCAN QR CODE BERIKUT DENGAN WHATSAPP UNTUK LOGIN 7AI:');
      console.log('======================================================\n');
      qrcodeTerminal.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('\n======================================================');
      console.log(`✅ [${getLogTimestamp()}] KONEKSI WHATSAPP BERHASIL TERHUBUNG & AKTIF!`);
      console.log(`📅 Waktu Server: ${formatJakartaTime()}`);
      console.log(`📜 ${CONFIG.COPYRIGHT.TEXT}`);
      console.log('======================================================\n');
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.warn(`[BAILEYS] ⚠️ [${getLogTimestamp()}] Koneksi terputus (Status: ${statusCode}). Reconnect: ${shouldReconnect}`);

      if (shouldReconnect) {
        console.log(`[BAILEYS] 🔄 Menghubungkan ulang dalam 5 detik...`);
        setTimeout(() => startBot(), 5000);
      } else {
        console.error(`[BAILEYS] ❌ Sesi telah keluar (Logged Out). Hapus folder auth jika ingin scan ulang.`);
      }
    }
  });

  // Setup Daily Reset Cron Job at 00:00 WIB (Asia/Jakarta)
  cron.schedule('0 0 * * *', async () => {
    console.log(`\n======================================================`);
    console.log(`⏰ [CRON 00:00 WIB] Menjalankan reset limit AI harian & evaluasi VIP...`);
    try {
      const resetResult = await db.resetDailyLimits();
      console.log(`⏰ [CRON] Reset selesai untuk total ${resetResult.totalReset} akun pengguna.`);
      console.log(`⏰ [CRON] Fast-Track Expired: ${resetResult.expiredFastTrack.length}`);
      console.log(`⏰ [CRON] Real VIP Demoted (<50 Poin): ${resetResult.demotedRealVip.length}`);
      console.log(`⏰ [CRON] Real VIP Renewed: ${resetResult.renewedRealVip.length}`);
      console.log(`======================================================\n`);

      // Notify users whose Fast-Track VIP expired
      for (const item of resetResult.expiredFastTrack) {
        try {
          await sock.sendMessage(item.jid, {
            text: `ℹ️ *Pemberitahuan Sistem 7AI*\n\nHalo *${item.name}*, masa aktif jatah *VIP Fast-Track* kamu telah berakhir hari ini. Akunmu telah kembali menjadi status *Member reguler* (Limit AI 5x/Hari).\n\nKetik *!buyvip* di Japri untuk mengaktifkan kembali Fast-Track via GoPay 0823-4206-7571!`
          });
          console.log(`[NOTIF CRON] Fast-Track Expired terkirim ke ${item.jid} (${item.name})`);
        } catch (e) {
          console.warn(`[NOTIF CRON] Gagal kirim notifikasi expired VIP ke ${item.jid}:`, e.message);
        }
      }

      // Notify users whose Real VIP was revoked due to insufficient points (<50)
      for (const item of resetResult.demotedRealVip) {
        try {
          await sock.sendMessage(item.jid, {
            text: `⚠️ *Pemberitahuan Sistem 7AI - Real VIP Dinonaktifkan*\n\nHalo *${item.name}*, tabungan poin kamu saat ini (${item.remainingPoints} Poin) tidak mencukupi untuk biaya perawatan harian Real VIP (Minimal 50 Poin).\n\nStatus Real VIP kamu telah otomatis dinonaktifkan kembali ke *Member reguler* (Limit AI 5x/Hari).\n\nAyo kumpulkan poin kembali dengan bermain *!kuis*, *!tebakkata*, dan *!tebakangka*!`
          });
          console.log(`[NOTIF CRON] Demote Real VIP terkirim ke ${item.jid} (${item.name})`);
        } catch (e) {
          console.warn(`[NOTIF CRON] Gagal kirim notifikasi demote Real VIP ke ${item.jid}:`, e.message);
        }
      }

      // Notify users whose Real VIP was renewed
      for (const item of resetResult.renewedRealVip) {
        try {
          await sock.sendMessage(item.jid, {
            text: `💎 *Pemberitahuan Sistem 7AI - Real VIP Aktif*\n\nHalo *${item.name}*, status *Real VIP* kamu berhasil diperpanjang otomatis (-50 Poin per hari).\n\n💰 Sisa Poin: *${item.remainingPoints} Poin*\n⚡ Limit AI Hari Ini: *${item.newLimit}x Chat*\n\nSelamat belajar bersama 7AI!`
          });
          console.log(`[NOTIF CRON] Renew Real VIP terkirim ke ${item.jid} (${item.name})`);
        } catch (e) {
          console.warn(`[NOTIF CRON] Gagal kirim notifikasi renew Real VIP ke ${item.jid}:`, e.message);
        }
      }
    } catch (err) {
      console.error(`[CRON] ❌ Terjadi kesalahan saat eksekusi cron 00:00:`, err.message);
    }
  }, {
    timezone: CONFIG.BOT.TIMEZONE
  });

  // Handle Incoming Messages
  sock.ev.on('messages.upsert', async (chatUpdate) => {
    try {
      const msg = chatUpdate.messages?.[0];
      if (!msg || !msg.message) return;
      if (msg.key.fromMe) return;

      // Ignore broadcast status messages
      if (msg.key.remoteJid === 'status@broadcast') return;

      // Extract raw text
      const messageType = Object.keys(msg.message)[0];
      let body = '';

      if (messageType === 'conversation') {
        body = msg.message.conversation;
      } else if (messageType === 'extendedTextMessage') {
        body = msg.message.extendedTextMessage.text || '';
      } else if (messageType === 'imageMessage') {
        body = msg.message.imageMessage.caption || '';
      } else if (messageType === 'videoMessage') {
        body = msg.message.videoMessage.caption || '';
      }

      body = (body || '').trim();
      const chatId = msg.key.remoteJid;
      const isGroup = chatId.endsWith('@g.us');

      // Determine sender JID
      let senderJid = isGroup ? (msg.key.participant || msg.participant) : chatId;
      if (senderJid && senderJid.includes(':')) {
        senderJid = senderJid.split(':')[0] + '@s.whatsapp.net';
      }

      const pushName = msg.pushName || 'Siswa 7A';
      const senderPhone = senderJid.split('@')[0];

      // Anti-Spam Check
      const spamStatus = checkAntiSpam(senderJid);
      if (spamStatus.isSpam) {
        if (spamStatus.triggerCooldown) {
          console.warn(`⚠️ [ANTI-SPAM TRIGGER] ${pushName} (${senderPhone}) mengirim pesan terlalu cepat! Cooldown aktif.`);
          await sock.sendMessage(chatId, {
            text: `⚠️ *[ANTI-SPAM 7AI]* Mohon jangan mengirim pesan atau perintah terlalu cepat! Tunggu *${spamStatus.remainingSec} detik* sebelum mencoba lagi.`
          }, { quoted: msg });
        }
        return;
      }

      // Check / Create User Record
      const user = await db.getUser(senderJid, pushName);
      const roleLabel = CONFIG.ROLE_LABELS[user.role] || user.role;

      // FULL LOG FOR INCOMING MESSAGE
      const contextType = isGroup ? `[GRUP: ${chatId.split('@')[0]}]` : '[CHAT JAPRI]';
      const previewText = body.length > 50 ? body.slice(0, 50) + '...' : body;
      console.log(`📥 [${getLogTimestamp()}] ${contextType} [${senderPhone} - ${pushName} | ${user.role}]: "${previewText}"`);

      // Check if user is banned
      if (user.isBanned) {
        console.warn(`[BLOCKED] 🚫 Pengguna terblokir ${senderPhone} mencoba mengirim pesan.`);
        if (body.startsWith(CONFIG.BOT.PREFIX)) {
          await sock.sendMessage(chatId, {
            text: `🚫 *AKUN ANDA DIBLOKIR*\n\nHalo ${pushName}, nomor Anda telah diblokir dari penggunaan fitur Bot 7AI karena melanggar ketentuan. Silakan hubungi Guru / Admin Kelas 7A.`
          }, { quoted: msg });
        }
        return;
      }

      // Check Active Game Answer in this Chat (Kuis / Tebak Kata / Tebak Angka)
      const activeGame = games.getActiveGame(chatId);
      if (activeGame && body) {
        let answerAttempt = null;

        if (body.toLowerCase().startsWith('!jawab ')) {
          answerAttempt = body.slice(7).trim();
        } else if (!body.startsWith(CONFIG.BOT.PREFIX)) {
          answerAttempt = body.trim();
        }

        if (answerAttempt) {
          const evalResult = games.checkAnswer(chatId, answerAttempt);
          if (evalResult && evalResult.correct) {
            const pointsAwarded = evalResult.points || 10;
            const updatedPoints = await db.addPoints(senderJid, pointsAwarded);

            console.log(`🎯 [GAME MENANG] 🎉 ${pushName} (${senderPhone}) menjawab BENAR: "${evalResult.answer}" (+${pointsAwarded} Poin)`);

            let bonusText = '';
            if (evalResult.type === 'tebakangka') {
              bonusText = `🔢 Jumlah Percobaan: *${evalResult.attempts || 1}x tebakan*\n`;
            }

            await sock.sendMessage(chatId, {
              text: `🎉 *JAWABAN BENAR, SELAMAT!*\n\n` +
                `👤 Pemenang: @${senderPhone} (${pushName})\n` +
                `✅ Jawaban: *${evalResult.answer.toUpperCase()}*\n` +
                bonusText +
                `🎁 Hadiah: *+${pointsAwarded} Poin*\n` +
                `💰 Total Poin Sekarang: *${updatedPoints} Poin*\n\n` +
                `_Ketik *!kuis*, *!tebakkata*, atau *!tebakangka* untuk ronde selanjutnya!_`,
              mentions: [senderJid]
            }, { quoted: msg });
            return;
          } else if (evalResult && evalResult.isNumberGame && evalResult.hint) {
            await sock.sendMessage(chatId, {
              text: `${evalResult.hint}\n_(Percobaan ke-${evalResult.attempts})_`
            }, { quoted: msg });
            return;
          } else if (body.toLowerCase().startsWith('!jawab ')) {
            console.log(`🎯 [GAME TEBAK] ❌ ${pushName} (${senderPhone}) menebak salah: "${answerAttempt}"`);
            await sock.sendMessage(chatId, {
              text: `❌ Jawaban *"${answerAttempt}"* masih belum tepat. Ayo coba lagi atau ketik *!nyerah* jika menyerah!`
            }, { quoted: msg });
            return;
          }
        }
      }

      // Check if message is a command
      if (!body.startsWith(CONFIG.BOT.PREFIX)) return;

      const args = body.slice(CONFIG.BOT.PREFIX.length).trim().split(/\s+/);
      const command = (args.shift() || '').toLowerCase();
      const fullText = args.join(' ');

      // LOG COMMAND EXECUTION
      console.log(`⚡ [EXEC COMMAND] !${command} | Param: "${fullText}" | Oleh: ${pushName} (${senderPhone} | ${roleLabel})`);

      // Commands strictly restricted to Private Chat (Japri)
      const JAPRI_ONLY_COMMANDS = ['login', 'claimvip', 'buyvip', 'profile', 'poin', 'me', 'broadcast', 'bc'];

      if (isGroup && JAPRI_ONLY_COMMANDS.includes(command)) {
        console.log(`⚠️ [COMMAND REJECTED] !${command} dicoba di grup oleh ${pushName}, dialihkan ke Japri.`);
        await sock.sendMessage(chatId, {
          text: `⚠️ *Demi keamanan, privasi, dan kenyamanan grup, perintah \`!${command}\` WAJIB digunakan via Chat Pribadi (Japri) langsung ke Bot 7AI!*`
        }, { quoted: msg });
        return;
      }

      // =========================================================================
      // COMMAND ROUTING
      // =========================================================================

      switch (command) {
        // ---------------------------------------------------------------------
        // 1. MENU & HELP
        // ---------------------------------------------------------------------
        case 'menu':
        case 'help': {
          const vipLabel = CONFIG.VIP_LABELS[user.vipType] || 'Reguler';
          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          const limitDisplay = maxLimit === Infinity ? 'Unlimited (∞)' : `${user.aiUsedToday}/${maxLimit}`;

          const menuText =
`✨ *7A INTELLIGENCE (7AI) - ASISTEN PINTAR KELAS* ✨
Halo, *${pushName}*! Selamat datang di asisten serbaguna 7AI.

👤 *PROFIL PENGGUNA:*
• Nama: *${pushName}*
• Role: *${roleLabel}*
• Status VIP: *${vipLabel}*
• Poin Kamu: *${user.points || 0} Poin*
• Limit AI Hari Ini: *${limitDisplay}*

────────────────────────────
🤖 *FITUR KECERDASAN BUATAN (AI)*
• \`!ai <pertanyaan>\` : Tanya pelajaran, tugas, rangkuman, dll. (Model: ${CONFIG.AI.MODEL})

🎨 *MEDIA & STIKER*
• \`!sticker\` / \`!s\` : Buat stiker dari gambar (kirim atau balas gambar).

🎮 *MINI-GAME & KESERUAN*
• \`!kuis\` : Kuis akademik pelajaran SMP (+10 Poin).
• \`!tebakkata\` : Tebak kata interaktif berhadiah (+10 Poin).
• \`!tebakangka\` : Tebak angka rahasia 1-100 (+15 Poin).
• \`!jawab <tebakan>\` : Menjawab kuis / tebak kata.
• \`!nyerah\` : Menyerah dan lihat kunci jawaban.
• \`!top\` / \`!leaderboard\` : Papan peringkat 10 siswa berpoin tertinggi.
• \`!gombal [@user]\` : Kata gombalan lucu ala pelajar.
• \`!tod\` / \`!truth\` / \`!dare\` : Permainan Truth or Dare interaktif.
• \`!catur <mulai/papan/langkah>\` : Catur berbasis teks 2 pemain.

📚 *INFORMASI & AKADEMIK KELAS (Bebas Limit)*
• \`!jadwal\` : Jadwal mata pelajaran kelas.
• \`!tugas\` : Daftar tugas aktif / PR.
• \`!kas\` : Transparansi laporan uang kas kelas.
• \`!hitung <rumus>\` : Kalkulator hitung matematika cepat.
• \`!absen <hadir/sakit/izin>\` : Absensi kehadiran harian siswa.
• \`!cekabsen\` : Rekap daftar absensi siswa hari ini.
• \`!motivasi\` : Kata mutiara & penyemangat belajar.

💎 *SISTEM VIP & AKUN (Khusus Japri)*
• \`!profile\` : Cek detail status akun & limit AI.
• \`!claimvip\` : Tukar 100 Poin game jadi Real VIP.
• \`!buyvip\` : Info aktivasi Fast-Track (GoPay: 0823-4206-7571).
• \`!broadcast <pesan>\` : Kirim pengumuman kelas ke seluruh grup.

🛡️ *PENGURUS (OFFICER) & ADMIN*
• \`!tagall <pesan>\` : Panggil seluruh anggota di dalam grup.
• \`!setjadwal <teks>\` : Atur jadwal pelajaran kelas.
• \`!settugas <teks>\` : Atur daftar tugas kelas.
• \`!setkas <teks>\` : Atur informasi kas kelas.
• \`!resetabsen\` : Reset daftar absensi harian.
• \`!login <user> <pass>\` : Otentikasi sesi Admin (Khusus Japri).
• \`!setgroup\` : Daftarkan grup ini sebagai grup aktif bot (Multi-Grup).
• \`!listgroup\` : Lihat semua grup yang telah didaftarkan.
• \`!delgroup\` : Hapus pendaftaran grup ini.
• \`!setrole <nomor_wa> <role>\` : Atur role user (Admin).
• \`!setvip <nomor_wa> <hari>\` : Berikan VIP Fast-Track (Admin).
• \`!banned <nomor_wa>\` : Blokir user (Admin).
• \`!unban <nomor_wa>\` : Buka blokir user (Admin).
• \`!addpoint <nomor_wa> <jml>\` : Tambah poin manual (Admin).
• \`!resetlimit\` : Reset limit harian seluruh siswa (Admin).
• \`!acc <id>\` / \`!reject <id>\` : Approval broadcast siswa (Admin).
────────────────────────────
${CONFIG.COPYRIGHT.TEXT}`;

          await sock.sendMessage(chatId, { text: menuText }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 2. FITUR STICKER MAKER (!sticker, !s)
        // ---------------------------------------------------------------------
        case 'sticker':
        case 's':
        case 'stiker': {
          const isDirectImage = msg.message?.imageMessage;
          const isQuotedImage = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage;

          if (!isDirectImage && !isQuotedImage) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nKirim gambar dengan caption \`!sticker\` atau balas (reply) gambar dengan \`!sticker\` untuk menjadikannya stiker!`
            }, { quoted: msg });
            return;
          }

          try {
            await sock.sendMessage(chatId, { text: `⏳ Sedang mengonversi gambar menjadi stiker...` }, { quoted: msg });

            let targetMessage = msg;
            if (isQuotedImage) {
              targetMessage = {
                key: {
                  remoteJid: chatId,
                  id: msg.message.extendedTextMessage.contextInfo.stanzaId,
                  participant: msg.message.extendedTextMessage.contextInfo.participant
                },
                message: msg.message.extendedTextMessage.contextInfo.quotedMessage
              };
            }

            const mediaBuffer = await downloadMediaMessage(
              targetMessage,
              'buffer',
              {},
              { logger, reuploadRequest: sock.updateMediaMessage }
            );

            // Convert buffer to 512x512 WebP using sharp
            const webpSticker = await sharp(mediaBuffer)
              .resize(512, 512, {
                fit: 'contain',
                background: { r: 0, g: 0, b: 0, alpha: 0 }
              })
              .webp({ quality: 80 })
              .toBuffer();

            await sock.sendMessage(chatId, { sticker: webpSticker }, { quoted: msg });
            console.log(`🎨 [STICKER SUKSES] Stiker terkirim untuk ${pushName} (${senderPhone})`);
          } catch (err) {
            console.error(`[STICKER ERROR]`, err);
            await sock.sendMessage(chatId, {
              text: `❌ Gagal membuat stiker: ${err.message}`
            }, { quoted: msg });
          }
          break;
        }

        // ---------------------------------------------------------------------
        // 3. FITUR AI CHAT (!ai) - MODEL: gpt-oss-20b
        // ---------------------------------------------------------------------
        case 'ai':
        case 'tanya': {
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nSilakan masukkan pertanyaan yang ingin kamu tanyakan ke 7AI.\n\n*Contoh:* \`!ai Jelaskan hukum Newton 1 dan contohnya dalam kehidupan sehari-hari!\``
            }, { quoted: msg });
            return;
          }

          // Check user daily AI limit
          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          if (user.aiUsedToday >= maxLimit) {
            console.log(`🚫 [AI LIMIT REACHED] ${pushName} (${senderPhone}) kehabisan kuota (${user.aiUsedToday}/${maxLimit})`);
            await sock.sendMessage(chatId, {
              text: `🚫 *LIMIT AI HARIAN TERCAPAI*\n\n` +
                `Halo *${pushName}*, kuota pertanyaan AI kamu untuk hari ini sudah habis (*${user.aiUsedToday}/${maxLimit}*).\n\n` +
                `💡 *Cara Mendapatkan Kuota Tambahan:*\n` +
                `1. Kumpulkan 100 Poin dengan main *!kuis*, *!tebakkata*, & *!tebakangka*, lalu ketik *!claimvip* di Japri untuk limit harian minimal 50x!\n` +
                `2. Berlangganan *VIP Fast-Track* (Rp2.000 / 2 Hari) untuk 25x AI/hari (ketik *!buyvip* di Japri, transfer ke GoPay 0823-4206-7571).\n` +
                `3. Kuota akan otomatis di-reset menjadi baru setiap pukul 00:00 WIB.`
            }, { quoted: msg });
            return;
          }

          await sock.sendMessage(chatId, {
            text: `⏳ *7AI (${CONFIG.AI.MODEL}) sedang memproses jawabanmu...*`
          }, { quoted: msg });

          const aiResponse = await aiService.askAI(fullText, user);
          const currentUsage = await db.incrementAiUsage(senderJid);
          const remainingLimit = maxLimit === Infinity ? 'Unlimited (∞)' : Math.max(0, maxLimit - currentUsage);

          const replyWithFooter =
`${aiResponse}

────────────────────────────
🤖 *7A Intelligence (${CONFIG.AI.MODEL})*
📊 Sisa Kuota Hari Ini: *${remainingLimit}*
${CONFIG.COPYRIGHT.TEXT}`;

          await sock.sendMessage(chatId, { text: replyWithFooter }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 4. FITUR GOMBAL & TRUTH OR DARE
        // ---------------------------------------------------------------------
        case 'gombal': {
          const gombalan = games.getRandomGombal();
          const targetJid = extractTargetJid(msg, args);

          if (targetJid) {
            const outText = `💘 *GOMBALAN SPESIAL UNTUK @${targetJid.split('@')[0]}*\n\n"${gombalan}"\n\n_Eaaak! Dikirim oleh: ${pushName}_`;
            await sock.sendMessage(chatId, { text: outText, mentions: [targetJid] }, { quoted: msg });
          } else {
            const outText = `💘 *GOMBALAN 7AI*\n\n"${gombalan}"\n\n_Eaaak! Ketik \`!gombal @teman\` untuk menggombali teman sekelasmu!_`;
            await sock.sendMessage(chatId, { text: outText }, { quoted: msg });
          }
          break;
        }

        case 'tod': {
          const isTruth = Math.random() < 0.5;
          if (isTruth) {
            const q = games.getRandomTruth();
            await sock.sendMessage(chatId, {
              text: `🎭 *TRUTH OR DARE: TRUTH!* 🎭\n\n🤔 *Pertanyaan Jujur:*\n"${q}"\n\n_Jawab dengan sejujur-jujurnya ya!_`
            }, { quoted: msg });
          } else {
            const d = games.getRandomDare();
            await sock.sendMessage(chatId, {
              text: `🎭 *TRUTH OR DARE: DARE!* 🎭\n\n🔥 *Tantangan Berani:*\n"${d}"\n\n_Lakukan tantangan ini di chat grup sekarang juga!_`
            }, { quoted: msg });
          }
          break;
        }

        case 'truth': {
          const q = games.getRandomTruth();
          await sock.sendMessage(chatId, {
            text: `🤔 *TRUTH (JUJUR)*\n\n"${q}"\n\n_Harus dijawab jujur tanpa alasan!_`
          }, { quoted: msg });
          break;
        }

        case 'dare': {
          const d = games.getRandomDare();
          await sock.sendMessage(chatId, {
            text: `🔥 *DARE (TANTANGAN)*\n\n"${d}"\n\n_Ayo buktikan keberanianmu!_`
          }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 5. FITUR CATUR BERBASIS TEKS (!catur, !chess)
        // ---------------------------------------------------------------------
        case 'catur':
        case 'chess': {
          const sub = (args[0] || '').toLowerCase();
          const game = games.getChessGame(chatId);

          if (sub === 'mulai' || sub === 'start') {
            const newGame = games.startChessGame(chatId, senderJid, pushName);
            const boardText = games.renderChessBoard(newGame.board);
            await sock.sendMessage(chatId, {
              text: `♟️ *PERMAINAN CATUR DIMULAI!* ♟️\n\n` +
                `⚪ Pemain Putih (White): *${pushName}*\n` +
                `⚫ Pemain Hitam (Black): _Menunggu lawan bergabung (Ketik !catur gabung)_\n\n` +
                `\`\`\`\n${boardText}\n\`\`\`\n` +
                `*Instruksi:* Pemain kedua ketik \`!catur gabung\` lalu pindahkan bidak dengan \`!catur e2 e4\`.`
            }, { quoted: msg });
            return;
          }

          if (sub === 'gabung' || sub === 'join') {
            if (!game) {
              await sock.sendMessage(chatId, { text: `⚠️ Belum ada permainan catur aktif. Ketik \`!catur mulai\`!` }, { quoted: msg });
              return;
            }
            if (game.white.jid === senderJid) {
              await sock.sendMessage(chatId, { text: `⚠️ Kamu sudah menjadi Pemain Putih!` }, { quoted: msg });
              return;
            }
            games.joinChessGame(chatId, senderJid, pushName);
            await sock.sendMessage(chatId, {
              text: `⚔️ *${pushName}* telah bergabung sebagai Pemain Hitam (Black)!\n\n` +
                `⚪ Putih: *${game.white.name}*\n` +
                `⚫ Hitam: *${pushName}*\n\n` +
                `Giliran pertama: *PUTIH*. Contoh gerak: \`!catur e2 e4\``
            }, { quoted: msg });
            return;
          }

          if (sub === 'papan' || sub === 'board') {
            if (!game) {
              await sock.sendMessage(chatId, { text: `⚠️ Tidak ada sesi catur aktif. Ketik \`!catur mulai\`` }, { quoted: msg });
              return;
            }
            const boardText = games.renderChessBoard(game.board);
            await sock.sendMessage(chatId, {
              text: `♟️ *POSISI PAPAN CATUR:*\n\n\`\`\`\n${boardText}\n\`\`\`\n` +
                `• Giliran: *${game.turn === 'white' ? 'PUTIH ⚪ (' + game.white.name + ')' : 'HITAM ⚫ (' + (game.black?.name || 'Menunggu') + ')'}*\n` +
                `• Langkah Terakhir: ${game.history.slice(-1)[0] || 'Belum ada langkah'}`
            }, { quoted: msg });
            return;
          }

          if (sub === 'reset' || sub === 'nyerah') {
            if (games.resetChessGame(chatId)) {
              await sock.sendMessage(chatId, { text: `🏳️ Permainan catur telah diakhiri/direset.` }, { quoted: msg });
            } else {
              await sock.sendMessage(chatId, { text: `⚠️ Tidak ada permainan catur yang sedang berlangsung.` }, { quoted: msg });
            }
            return;
          }

          // Move piece: !catur e2 e4
          if (game) {
            let from = args[0];
            let to = args[1];
            if (from && from.length === 4) {
              to = from.slice(2, 4);
              from = from.slice(0, 2);
            }

            if (!from || !to) {
              await sock.sendMessage(chatId, {
                text: `⚠️ Format salah! Contoh langkah: \`!catur e2 e4\` atau ketik \`!catur board\` untuk melihat papan.`
              }, { quoted: msg });
              return;
            }

            if (game.turn === 'white' && game.white.jid !== senderJid) {
              await sock.sendMessage(chatId, { text: `⚠️ Sekarang giliran Pemain Putih (${game.white.name})!` }, { quoted: msg });
              return;
            }
            if (game.turn === 'black' && (!game.black || game.black.jid !== senderJid)) {
              await sock.sendMessage(chatId, { text: `⚠️ Sekarang giliran Pemain Hitam (${game.black ? game.black.name : 'Menunggu lawan'})!` }, { quoted: msg });
              return;
            }

            const moveResult = games.makeChessMove(chatId, from, to);
            if (moveResult.error) {
              await sock.sendMessage(chatId, { text: `❌ ${moveResult.error}` }, { quoted: msg });
              return;
            }

            let moveNotice = `♟️ *LANGKAH CATUR:* \`${moveResult.moveRecord}\`\n\n`;
            if (moveResult.captured) {
              moveNotice += `💥 Bidak ${moveResult.captured} berhasil dimakan!\n\n`;
            }
            moveNotice += `\`\`\`\n${moveResult.boardText}\n\`\`\`\n`;
            moveNotice += `👉 Giliran Selanjutnya: *${moveResult.nextTurn === 'white' ? 'PUTIH ⚪' : 'HITAM ⚫'}*`;

            await sock.sendMessage(chatId, { text: moveNotice }, { quoted: msg });
            return;
          }

          await sock.sendMessage(chatId, {
            text: `♟️ *MENU CATUR TEKS 7AI*\n\n` +
              `• \`!catur mulai\` : Mulai permainan catur baru\n` +
              `• \`!catur gabung\` : Bergabung sebagai lawan (Hitam)\n` +
              `• \`!catur board\` : Tampilkan posisi papan\n` +
              `• \`!catur <asal> <tujuan>\` : Pindahkan bidak (contoh: \`!catur e2 e4\`)\n` +
              `• \`!catur reset\` : Hentikan permainan catur`
          }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 6. MINI-GAME POIN (!kuis, !tebakkata, !tebakangka, !top)
        // ---------------------------------------------------------------------
        case 'kuis': {
          const existingGame = games.getActiveGame(chatId);
          if (existingGame) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masih ada permainan yang sedang berlangsung di chat ini!\n\n` +
                `❓ *Soal:* ${existingGame.item.question || existingGame.item.clue}\n` +
                `💡 *Petunjuk:* ${existingGame.item.clue || existingGame.item.hint}\n\n` +
                `Ketik jawabanmu langsung atau ketik *!nyerah* jika ingin mengakhiri.`
            }, { quoted: msg });
            return;
          }

          const session = games.startGame(chatId, 'kuis', async (timedOutSession) => {
            console.log(`⏰ [GAME TIMEOUT] Sesi kuis di ${chatId} berakhir karena waktu habis.`);
            try {
              await sock.sendMessage(chatId, {
                text: `⏰ *WAKTU HABIS!*\nTidak ada yang berhasil menjawab kuis tepat waktu.\n✅ *Jawaban yang benar adalah:* *${timedOutSession.item.answer.toUpperCase()}*`
              });
            } catch (e) {
              console.warn('[Game] Error sending timeout message:', e.message);
            }
          });

          await sock.sendMessage(chatId, {
            text: `🎯 *KUIS PELAJARAN SMP KELAS 7*\n\n` +
              `❓ *Pertanyaan:*\n${session.item.question}\n\n` +
              `💡 *Petunjuk:* ${session.item.clue}\n` +
              `🎁 *Hadiah:* +${CONFIG.GAMES.POINTS_PER_CORRECT_ANSWER} Poin\n` +
              `⏱️ *Batas Waktu:* ${CONFIG.GAMES.GAME_TIMEOUT_SECONDS} detik\n\n` +
              `_Ketik jawabanmu langsung di chat ini!_`
          }, { quoted: msg });
          break;
        }

        case 'tebakkata': {
          const existingGame = games.getActiveGame(chatId);
          if (existingGame) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masih ada permainan yang sedang berlangsung di chat ini!\n\n` +
                `❓ *Petunjuk:* ${existingGame.item.clue}\n` +
                `🧩 *Bantuan:* \`${existingGame.item.hint}\`\n\n` +
                `Ketik tebakanmu langsung atau ketik *!nyerah* jika ingin mengakhiri.`
            }, { quoted: msg });
            return;
          }

          const session = games.startGame(chatId, 'tebakkata', async (timedOutSession) => {
            console.log(`⏰ [GAME TIMEOUT] Sesi tebak kata di ${chatId} berakhir karena waktu habis.`);
            try {
              await sock.sendMessage(chatId, {
                text: `⏰ *WAKTU HABIS!*\nTidak ada yang berhasil menebak kata tepat waktu.\n✅ *Kata yang benar adalah:* *${timedOutSession.item.answer.toUpperCase()}*`
              });
            } catch (e) {
              console.warn('[Game] Error sending timeout message:', e.message);
            }
          });

          await sock.sendMessage(chatId, {
            text: `🔤 *TEBAK KATA KELAS 7A*\n\n` +
              `❓ *Deskripsi:* ${session.item.clue}\n` +
              `🧩 *Bantuan Huruf:* \`${session.item.hint}\`\n` +
              `🎁 *Hadiah:* +${CONFIG.GAMES.POINTS_PER_CORRECT_ANSWER} Poin\n` +
              `⏱️ *Batas Waktu:* ${CONFIG.GAMES.GAME_TIMEOUT_SECONDS} detik\n\n` +
              `_Ketik tebakanmu langsung di chat ini!_`
          }, { quoted: msg });
          break;
        }

        case 'tebakangka': {
          const existingGame = games.getActiveGame(chatId);
          if (existingGame) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masih ada permainan yang sedang berlangsung di chat ini!\nKetik angka tebakanmu atau ketik *!nyerah* untuk berhenti.`
            }, { quoted: msg });
            return;
          }

          const session = games.startGame(chatId, 'tebakangka', async (timedOutSession) => {
            console.log(`⏰ [GAME TIMEOUT] Tebak angka di ${chatId} berakhir. Angka rahasia: ${timedOutSession.item.targetNumber}`);
            try {
              await sock.sendMessage(chatId, {
                text: `⏰ *WAKTU HABIS!*\nTidak ada yang berhasil menebak angka rahasia.\n✅ *Angka rahasianya adalah:* *${timedOutSession.item.targetNumber}*`
              });
            } catch (e) {
              console.warn('[Game] Error sending timeout message:', e.message);
            }
          });

          await sock.sendMessage(chatId, {
            text: `🔢 *MINI-GAME: TEBAK ANGKA RAHASIA (1 - 100)*\n\n` +
              `🤖 7AI telah memilih angka rahasia antara *1 sampai 100*.\n` +
              `💡 Setiap tebakanmu akan diberitahu apakah *Terlalu BESAR* atau *Terlalu KECIL*!\n` +
              `🎁 *Hadiah:* +15 Poin untuk penebak yang tepat pertama kali!\n` +
              `⏱️ *Batas Waktu:* 120 detik\n\n` +
              `_Ketik angka tebakanmu langsung di chat ini!_`
          }, { quoted: msg });
          break;
        }

        case 'jawab': {
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masukkan jawabanmu! Contoh: \`!jawab kloroplas\``
            }, { quoted: msg });
            return;
          }

          const active = games.getActiveGame(chatId);
          if (!active) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Sedang tidak ada permainan yang aktif di chat ini. Ketik *!kuis*, *!tebakkata*, atau *!tebakangka* untuk bermain!`
            }, { quoted: msg });
            return;
          }

          const evalResult = games.checkAnswer(chatId, fullText);
          if (evalResult && evalResult.correct) {
            const pointsAwarded = evalResult.points || 10;
            const updatedPoints = await db.addPoints(senderJid, pointsAwarded);

            console.log(`🎯 [GAME MENANG] 🎉 ${pushName} (${senderPhone}) via !jawab: "${evalResult.answer}" (+${pointsAwarded} Poin)`);

            await sock.sendMessage(chatId, {
              text: `🎉 *JAWABAN BENAR, SELAMAT!*\n\n` +
                `👤 Pemenang: @${senderPhone} (${pushName})\n` +
                `✅ Jawaban: *${evalResult.answer.toUpperCase()}*\n` +
                `🎁 Hadiah: *+${pointsAwarded} Poin*\n` +
                `💰 Total Poin Sekarang: *${updatedPoints} Poin*\n\n` +
                `_Ketik *!kuis* atau *!tebakkata* untuk bermain kembali!_`,
              mentions: [senderJid]
            }, { quoted: msg });
          } else if (evalResult && evalResult.isNumberGame && evalResult.hint) {
            await sock.sendMessage(chatId, {
              text: `${evalResult.hint}\n_(Percobaan ke-${evalResult.attempts})_`
            }, { quoted: msg });
          } else {
            await sock.sendMessage(chatId, {
              text: `❌ Jawaban *"${fullText}"* masih salah. Coba pikirkan lagi!`
            }, { quoted: msg });
          }
          break;
        }

        case 'nyerah': {
          const ended = games.endGame(chatId);
          if (!ended) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Tidak ada permainan yang sedang berlangsung untuk diakhiri.`
            }, { quoted: msg });
            return;
          }

          await sock.sendMessage(chatId, {
            text: `🏳️ *MENYERAH!*\nJawaban yang benar untuk permainan tadi adalah: *${ended.item.answer.toUpperCase()}*`
          }, { quoted: msg });
          break;
        }

        case 'top':
        case 'leaderboard':
        case 'peringkat': {
          const topList = await db.getTopUsers(10);
          if (topList.length === 0) {
            await sock.sendMessage(chatId, {
              text: `🏆 *PAPAN PERINGKAT POIN KELAS* 🏆\n\nBelum ada skor yang tercatat. Mainkan *!kuis*, *!tebakkata*, atau *!tebakangka* untuk mengumpulkan poin dan menjadi nomor 1!`
            }, { quoted: msg });
            return;
          }

          const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
          let textBoard = `🏆 *PAPAN PERINGKAT SKOR KELAS (TOP 10)* 🏆\n────────────────────────────\n`;

          topList.forEach((item, idx) => {
            const medal = medals[idx] || `${idx + 1}.`;
            const vipBadge = item.vipType === 'real_vip' ? ' 💎' : (item.vipType === 'fast_track' ? ' ⚡' : '');
            textBoard += `${medal} *${item.name}*${vipBadge}\n   └ Skor: *${item.points} Poin* • Role: ${item.role}\n`;
          });

          textBoard += `────────────────────────────\n💡 _Skor murni dihitung dari hasil memenangkan mini-game! Kumpulkan 100 poin untuk klaim Real VIP (!claimvip)_`;

          await sock.sendMessage(chatId, { text: textBoard }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 7. FITUR AKADEMIK & KALKULATOR (!hitung, !absen, !cekabsen, dll)
        // ---------------------------------------------------------------------
        case 'hitung':
        case 'kalkulator':
        case 'calc': {
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nMasukkan ekspresi matematika yang ingin dihitung!\n\n*Contoh:*\n\`!hitung (25 * 4) + (150 / 3)\`\n\`!hitung 12^2 + 5^2\``
            }, { quoted: msg });
            return;
          }

          const result = safeEvaluateMath(fullText);
          if (result === null) {
            await sock.sendMessage(chatId, {
              text: `❌ *Gagal Menghitung!*\nRumus tidak valid atau mengandung karakter yang tidak didukung.\nGunakan angka dan simbol: \`+\`, \`-\`, \`*\`, \`/\`, \`^\`, \`(\`, \`)\`.`
            }, { quoted: msg });
            return;
          }

          await sock.sendMessage(chatId, {
            text: `🧮 *HASIL HITUNGAN CEPAT 7AI*\n\n` +
              `📐 *Soal:* \`${fullText}\`\n` +
              `✅ *Hasil:* *${result}*\n\n` +
              `_Dihitung cepat tanpa memotong kuota AI!_`
          }, { quoted: msg });
          break;
        }

        case 'absen': {
          let statusAbsen = (args[0] || 'Hadir').toLowerCase();
          if (statusAbsen.includes('sakit')) statusAbsen = 'Sakit';
          else if (statusAbsen.includes('izin')) statusAbsen = 'Izin';
          else statusAbsen = 'Hadir';

          const res = await db.recordAttendance(senderJid, pushName, statusAbsen);
          await sock.sendMessage(chatId, {
            text: `✅ *ABSENSI BERHASIL DICATAT!*\n\n` +
              `👤 *Nama:* ${pushName}\n` +
              `📅 *Tanggal:* ${res.date}\n` +
              `📌 *Keterangan:* *${statusAbsen.toUpperCase()}*\n` +
              `🕒 *Waktu:* ${res.record.time}\n\n` +
              `Ketik *!cekabsen* untuk melihat daftar kehadiran kelas hari ini.`
          }, { quoted: msg });
          break;
        }

        case 'cekabsen': {
          const dataAbsen = await db.getAttendance();
          const records = Object.values(dataAbsen.records || {});

          if (records.length === 0) {
            await sock.sendMessage(chatId, {
              text: `📋 *ABSENSI KELAS (${dataAbsen.date})*\n\nBelum ada siswa yang absen hari ini. Ketik \`!absen Hadir\` untuk mengisi absensi!`
            }, { quoted: msg });
            return;
          }

          let hadirCount = 0;
          let sakitCount = 0;
          let izinCount = 0;

          let listText = `📋 *REKAP ABSENSI KELAS*\n📅 *${dataAbsen.date}*\n────────────────────────────\n`;
          records.forEach((r, idx) => {
            if (r.status === 'Hadir') hadirCount++;
            else if (r.status === 'Sakit') sakitCount++;
            else if (r.status === 'Izin') izinCount++;

            const emoji = r.status === 'Hadir' ? '✅' : (r.status === 'Sakit' ? '🤒' : '✉️');
            listText += `${idx + 1}. ${emoji} *${r.name}* (${r.status}) - _${r.time}_\n`;
          });

          listText += `────────────────────────────\n` +
            `📊 *Ringkasan Kehadiran:*\n` +
            `• Hadir: *${hadirCount} Siswa*\n` +
            `• Sakit: *${sakitCount} Siswa*\n` +
            `• Izin: *${izinCount} Siswa*\n` +
            `• Total Terdata: *${records.length} Siswa*`;

          await sock.sendMessage(chatId, { text: listText }, { quoted: msg });
          break;
        }

        case 'resetabsen': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) {
            await sock.sendMessage(chatId, {
              text: `⛔ *Akses Ditolak!*\nHanya Pengurus Kelas (Officer) atau Admin yang dapat mereset data absensi.`
            }, { quoted: msg });
            return;
          }

          await db.resetAttendance();
          await sock.sendMessage(chatId, {
            text: `🔄 *Data absensi hari ini berhasil direset menjadi kosong!*`
          }, { quoted: msg });
          break;
        }

        case 'motivasi':
        case 'quotes':
        case 'quote': {
          const quote = games.getRandomMotivation();
          await sock.sendMessage(chatId, {
            text: `✨ *KATA MOTIVASI PELAJAR* ✨\n\n${quote}\n\n────────────────────────────\n_Tetap semangat, tekun belajar, dan raih impianmu bersama 7AI!_`
          }, { quoted: msg });
          break;
        }

        case 'jadwal': {
          const config = await db.getConfig();
          await sock.sendMessage(chatId, {
            text: config.jadwal || 'Belum ada jadwal yang diatur. Silakan isi dengan !setjadwal <teks>'
          }, { quoted: msg });
          break;
        }

        case 'tugas':
        case 'pr': {
          const config = await db.getConfig();
          await sock.sendMessage(chatId, {
            text: config.tugas || 'Belum ada daftar tugas/PR yang diatur. Silakan isi dengan !settugas <teks>'
          }, { quoted: msg });
          break;
        }

        case 'kas': {
          const config = await db.getConfig();
          await sock.sendMessage(chatId, {
            text: config.kas || 'Belum ada laporan kas yang diatur. Silakan isi dengan !setkas <teks>'
          }, { quoted: msg });
          break;
        }

        case 'setjadwal': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) {
            await sock.sendMessage(chatId, {
              text: `⛔ *Akses Ditolak!*\nPerintah ini hanya dapat digunakan oleh Pengurus Kelas (Officer) atau Admin 7AI.`
            }, { quoted: msg });
            return;
          }
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masukkan teks jadwal baru! Contoh:\n\`!setjadwal Senin: IPA, MTK | Selasa: B.Inggris, IPS\``
            }, { quoted: msg });
            return;
          }
          await db.updateConfig({ jadwal: fullText });
          await sock.sendMessage(chatId, {
            text: `✅ *Jadwal pelajaran berhasil diperbarui!*\n\n${fullText}`
          }, { quoted: msg });
          break;
        }

        case 'settugas': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) {
            await sock.sendMessage(chatId, {
              text: `⛔ *Akses Ditolak!*\nPerintah ini hanya dapat digunakan oleh Pengurus Kelas (Officer) atau Admin 7AI.`
            }, { quoted: msg });
            return;
          }
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masukkan teks daftar tugas baru! Contoh:\n\`!settugas 1. PR Matematika Hal 50 (Batas Jumat)\``
            }, { quoted: msg });
            return;
          }
          await db.updateConfig({ tugas: fullText });
          await sock.sendMessage(chatId, {
            text: `✅ *Daftar tugas berhasil diperbarui!*\n\n${fullText}`
          }, { quoted: msg });
          break;
        }

        case 'setkas': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) {
            await sock.sendMessage(chatId, {
              text: `⛔ *Akses Ditolak!*\nPerintah ini hanya dapat digunakan oleh Pengurus Kelas (Officer) atau Admin 7AI.`
            }, { quoted: msg });
            return;
          }
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masukkan teks laporan uang kas! Contoh:\n\`!setkas Saldo Kas: Rp 400.000 (Semua lunas sampai Minggu ini)\``
            }, { quoted: msg });
            return;
          }
          await db.updateConfig({ kas: fullText });
          await sock.sendMessage(chatId, {
            text: `✅ *Informasi kas berhasil diperbarui!*\n\n${fullText}`
          }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 8. TAGALL & MULTI-GROUP MANAGEMENT
        // ---------------------------------------------------------------------
        case 'tagall':
        case 'hidetag': {
          if (!isGroup) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Perintah ini hanya bisa digunakan di DALAM Grup!`
            }, { quoted: msg });
            return;
          }

          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) {
            await sock.sendMessage(chatId, {
              text: `⛔ *Akses Ditolak!*\nPerintah Tag All khusus untuk Pengurus Kelas (Officer) dan Admin 7AI.`
            }, { quoted: msg });
            return;
          }

          const groupMetadata = await sock.groupMetadata(chatId);
          const participants = groupMetadata.participants || [];
          const mentions = participants.map(p => p.id);

          const announcement = fullText || 'Perhatian seluruh anggota grup!';
          let tagText = `📢 *PANGGILAN GRUP (TAG ALL)* 📢\n` +
            `👤 *Oleh:* ${pushName} (${roleLabel})\n` +
            `📅 *Waktu:* ${formatJakartaTime()}\n` +
            `────────────────────────────\n\n` +
            `${announcement}\n\n` +
            `────────────────────────────\n` +
            `👥 *Daftar Anggota Terpanggil (${mentions.length} Anggota):*\n`;

          mentions.forEach((jid) => {
            tagText += `@${jid.split('@')[0]} `;
          });

          await sock.sendMessage(chatId, {
            text: tagText,
            mentions
          });
          break;
        }

        case 'setgroup': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, {
              text: `⛔ Perintah ini hanya bisa digunakan oleh Admin yang telah terautentikasi (*!login*).`
            }, { quoted: msg });
            return;
          }

          if (!isGroup) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Perintah \`!setgroup\` harus dijalankan di DALAM Grup yang ingin didaftarkan!`
            }, { quoted: msg });
            return;
          }

          const registered = await db.registerGroup(chatId);
          console.log(`🏛️ [MULTI-GRUP] Grup ${chatId} berhasil didaftarkan. Total grup aktif: ${registered.length}`);

          await sock.sendMessage(chatId, {
            text: `✅ *GRUP BERHASIL DIDAFTARKAN!*\n\n` +
              `• ID Grup: \`${chatId}\`\n` +
              `• Didaftarkan oleh: *${pushName}* (${roleLabel})\n` +
              `• Total Grup Aktif: *${registered.length} Grup*\n\n` +
              `Bot 7AI kini aktif di grup ini dan dapat menerima siaran broadcast massal.`
          }, { quoted: msg });
          break;
        }

        case 'listgroup': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const groups = await db.getRegisteredGroups();
          if (groups.length === 0) {
            await sock.sendMessage(chatId, { text: `📋 Belum ada grup yang didaftarkan. Ketik \`!setgroup\` di dalam grup.` }, { quoted: msg });
            return;
          }

          let out = `📋 *DAFTAR GRUP TERDAFTAR (${groups.length} GRUP)*\n────────────────────────────\n`;
          groups.forEach((g, i) => {
            out += `${i + 1}. \`${g}\`\n`;
          });
          out += `────────────────────────────\n_Broadcast admin otomatis dikirim ke seluruh grup di atas._`;

          await sock.sendMessage(chatId, { text: out }, { quoted: msg });
          break;
        }

        case 'delgroup': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const targetG = isGroup ? chatId : args[0];
          if (!targetG) {
            await sock.sendMessage(chatId, { text: `⚠️ Ketik \`!delgroup\` di grup atau masukkan ID grup!` }, { quoted: msg });
            return;
          }

          const updated = await db.unregisterGroup(targetG);
          await sock.sendMessage(chatId, {
            text: `✅ Grup \`${targetG}\` berhasil dihapus dari daftar. Sisa grup: *${updated.length} Grup*.`
          }, { quoted: msg });
          break;
        }

        // ---------------------------------------------------------------------
        // 9. JAPRI ONLY: !profile, !claimvip, !buyvip, !broadcast
        // ---------------------------------------------------------------------
        case 'profile':
        case 'poin':
        case 'me': {
          const vipLabel = CONFIG.VIP_LABELS[user.vipType] || 'Reguler';
          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          const limitDisplay = maxLimit === Infinity ? 'Unlimited (∞)' : `${user.aiUsedToday} / ${maxLimit} Terpakai`;

          let vipInfo = `• Status VIP: *${vipLabel}*`;
          if (user.vipType === CONFIG.VIP_TYPES.FAST_TRACK && user.vipExpiredAt) {
            vipInfo += `\n• Masa Aktif Sampai: *${formatJakartaTime(new Date(user.vipExpiredAt))}*`;
          } else if (user.vipType === CONFIG.VIP_TYPES.REAL_VIP) {
            vipInfo += `\n• Limit Harian Dinamis: *${maxLimit}x Chat*\n• Biaya Perawatan: *50 Poin / Malam (00:00 WIB)*`;
          }

          const profileText =
`📋 *PROFIL AKUN 7A INTELLIGENCE*
────────────────────────────
• Nama: *${user.name}*
• Nomor: *+${senderPhone}*
• Role: *${roleLabel}*
${vipInfo}
• Tabungan Poin: *${user.points || 0} Poin*
• Penggunaan AI Hari Ini: *${limitDisplay}*
• Status Akun: *${user.isBanned ? '🚫 Terblokir' : '✅ Aktif & Normal'}*
────────────────────────────
💡 _Kumpulkan poin dari !kuis, !tebakkata, & !tebakangka untuk klaim status Real VIP (Minimal 100 Poin)!_
💳 _Beli VIP Fast-Track via GoPay 0823-4206-7571 (Ketik !buyvip)_
${CONFIG.COPYRIGHT.TEXT}`;

          await sock.sendMessage(chatId, { text: profileText }, { quoted: msg });
          break;
        }

        case 'buyvip': {
          await sock.sendMessage(chatId, {
            text: CONFIG.VIP_CONFIG.FAST_TRACK.PAYMENT_INFO
          }, { quoted: msg });
          break;
        }

        case 'claimvip': {
          const currentPoints = user.points || 0;
          const requiredPoints = CONFIG.VIP_CONFIG.REAL_VIP.MIN_POINTS_TO_CLAIM; // 100

          if (currentPoints < requiredPoints) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *POIN BELUM MENCUKUPI*\n\n` +
                `Halo *${pushName}*, tabungan poin kamu saat ini adalah *${currentPoints} Poin*.\n` +
                `Syarat untuk mengaktifkan *Real VIP* adalah minimal *${requiredPoints} Poin*.\n\n` +
                `Ayo dapatkan poin dengan menjawab pertanyaan di *!kuis*, *!tebakkata*, dan *!tebakangka*!`
            }, { quoted: msg });
            return;
          }

          const initialCost = CONFIG.VIP_CONFIG.REAL_VIP.INITIAL_COST_POINTS; // 50
          const remainingPoints = currentPoints - initialCost;
          const dynamicLimit = Math.max(
            CONFIG.VIP_CONFIG.REAL_VIP.MIN_DAILY_LIMIT,
            Math.floor(remainingPoints * CONFIG.VIP_CONFIG.REAL_VIP.PERCENTAGE_OF_REMAINING_POINTS)
          );

          await db.updateUser(senderJid, {
            vipType: CONFIG.VIP_TYPES.REAL_VIP,
            points: remainingPoints,
            customAiLimit: dynamicLimit
          });

          await sock.sendMessage(chatId, {
            text: `🎉 *SELAMAT, REAL VIP RESMI DIAKTIFKAN!* 💎\n\n` +
              `Status VIP kamu telah aktif melalui mekanisme grinding poin!\n\n` +
              `• Biaya Aktivasi Hari Pertama: *-50 Poin*\n` +
              `• Sisa Tabungan Poin: *${remainingPoints} Poin*\n` +
              `• Jatah Limit AI Hari Ini: *${dynamicLimit}x Chat*\n\n` +
              `⚙️ *Ketentuan Real VIP:*\n` +
              `- Setiap jam 00:00 WIB, bot akan memotong *50 Poin* dari tabunganmu.\n` +
              `- Limit AI harian dihitung 50% dari sisa poin setelah dipotong.\n` +
              `- Jika pada jam 00:00 WIB poinmu kurang dari 50, status Real VIP akan otomatis kembali ke Member reguler.\n\n` +
              `_Selamat menikmati fitur VIP tanpa batas!_`
          }, { quoted: msg });
          break;
        }

        case 'broadcast':
        case 'bc': {
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nMasukkan teks pesan yang ingin disiarkan ke seluruh Grup Terdaftar.\n\n*Contoh:*\n\`!broadcast Jangan lupa besok memakai seragam batik dan membawa buku tugas!\``
            }, { quoted: msg });
            return;
          }

          const registeredGroups = await db.getRegisteredGroups();
          if (registeredGroups.length === 0) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Belum Ada Grup Terdaftar!*\nAdmin belum mendaftarkan grup menggunakan \`!setgroup\` di dalam grup.`
            }, { quoted: msg });
            return;
          }

          const isAdmin = await db.isUserAdmin(senderJid);

          if (isAdmin) {
            // Direct broadcast to ALL registered groups
            console.log(`📢 [BROADCAST MASSAL] Admin ${pushName} (${senderPhone}) menyiarkan pesan ke ${registeredGroups.length} grup`);
            const broadcastMessage =
`📢 *[PENGUMUMAN RESMI]*
👤 *Pengirim:* ${user.name} (${roleLabel})
📅 *Waktu:* ${formatJakartaTime()}
───────────────────────────────

${fullText}

───────────────────────────────
_Pesan broadcast resmi via 7A Intelligence_`;

            let successCount = 0;
            for (const gId of registeredGroups) {
              try {
                await sock.sendMessage(gId, { text: broadcastMessage });
                successCount++;
              } catch (e) {
                console.warn(`[BROADCAST GAGAL KE ${gId}]:`, e.message);
              }
            }

            await sock.sendMessage(chatId, {
              text: `✅ *Broadcast Berhasil Terkirim!*\nPesan berhasil disiarkan ke *${successCount}/${registeredGroups.length} Grup* yang terdaftar.`
            }, { quoted: msg });
          } else {
            // Student submission needs Admin Approval
            const reqId = 'BC-' + Math.floor(1000 + Math.random() * 9000);
            const config = await db.getConfig();
            const pendingBroadcasts = config.pendingBroadcasts || {};
            pendingBroadcasts[reqId] = {
              id: reqId,
              senderJid,
              senderName: user.name,
              senderRole: user.role,
              message: fullText,
              createdAt: Date.now()
            };

            await db.updateConfig({ pendingBroadcasts });

            await sock.sendMessage(chatId, {
              text: `⏳ *Pengumuman kamu telah diteruskan ke Admin untuk ditinjau.*\n\n` +
                `🆔 *ID Request:* \`${reqId}\`\n` +
                `Target: *${registeredGroups.length} Grup Terdaftar*\n` +
                `Bot akan memberi tahu kamu jika pengumuman disetujui atau ditolak.`
            }, { quoted: msg });

            // Notify all authenticated admins
            const adminList = config.authenticatedAdmins || [];
            const approvalNotice =
`📩 *[PENGAJUAN BROADCAST BARU]*
────────────────────────────
🆔 *ID Request:* \`${reqId}\`
👤 *Pengirim:* @${senderPhone} (${user.name} - ${roleLabel})
🎯 *Target:* ${registeredGroups.length} Grup Terdaftar
📝 *Isi Pesan:*
"${fullText}"
────────────────────────────
👉 Ketik *!acc ${reqId}* untuk menyetujui, atau *!reject ${reqId}* untuk menolak.`;

            for (const adminJid of adminList) {
              try {
                await sock.sendMessage(adminJid, {
                  text: approvalNotice,
                  mentions: [senderJid]
                });
              } catch (e) {
                console.warn(`[Broadcast] Gagal notifikasi ke admin ${adminJid}:`, e.message);
              }
            }
          }
          break;
        }

        // ---------------------------------------------------------------------
        // 10. PANEL ADMIN: !login, !acc, !reject, !setrole, !setvip, dll
        // ---------------------------------------------------------------------
        case 'login': {
          const [usernameInput, passwordInput] = args;
          if (!usernameInput || !passwordInput) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nGunakan perintah via Japri: \`!login <username> <password>\`\n\n*Pilihan Akun Admin:*\n• Root Admin: \`!login admin Ilham2013\`\n• Operational Admin: \`!login opmin Vicha2013\``
            }, { quoted: msg });
            return;
          }

          const matchedCred = CONFIG.ADMIN_AUTH_LIST.find(c => {
            const isUserMatch = c.username.toLowerCase() === usernameInput.toLowerCase() ||
              (c.aliases && c.aliases.includes(usernameInput.toLowerCase()));
            const isPassMatch = c.password === passwordInput;
            return isUserMatch && isPassMatch;
          });

          if (matchedCred) {
            const config = await db.getConfig();
            const adminList = new Set(config.authenticatedAdmins || []);
            adminList.add(senderJid);
            await db.updateConfig({ authenticatedAdmins: Array.from(adminList) });

            await db.updateUser(senderJid, { role: matchedCred.role });
            console.log(`🔐 [LOGIN SUKSES] 🔓 ${pushName} (${senderPhone}) login sebagai ${matchedCred.roleLabel} (${matchedCred.username})`);

            await sock.sendMessage(chatId, {
              text: `🔓 *LOGIN ADMIN BERHASIL!*\n\n` +
                `Selamat datang, *${pushName}*!\n` +
                `Role Anda: *${matchedCred.roleLabel}*\n` +
                `Nomor WhatsApp: *+${senderPhone}* telah dicatat persisten sebagai Admin Terautentikasi.\n\n` +
                `🛠️ *Perintah Admin Anda:*\n` +
                `• \`!tagall <pesan>\` : Panggil seluruh siswa di grup\n` +
                `• \`!setgroup\` : Daftarkan grup ini (Multi-Grup)\n` +
                `• \`!listgroup\` : Lihat semua grup terdaftar\n` +
                `• \`!acc <id>\` : Menyetujui broadcast siswa\n` +
                `• \`!reject <id>\` : Menolak broadcast siswa\n` +
                `• \`!setvip <nomor_wa> <hari>\` : Berikan VIP Fast-Track\n` +
                `• \`!setrole <nomor_wa> <role>\` : Ubah role via nomor WA\n` +
                `• \`!banned <nomor_wa>\` : Blokir user\n` +
                `• \`!unban <nomor_wa>\` : Buka blokir user\n` +
                `• \`!addpoint <nomor_wa> <jml>\` : Tambah poin manual\n` +
                `• \`!resetabsen\` : Reset absensi harian\n` +
                `• \`!resetlimit\` : Reset limit harian seluruh siswa`
            }, { quoted: msg });
          } else {
            console.warn(`🔐 [LOGIN GAGAL] Percobaan login gagal dari ${senderPhone} dengan username: "${usernameInput}"`);
            await sock.sendMessage(chatId, {
              text: `❌ *LOGIN GAGAL!*\nUsername atau password admin yang Anda masukkan tidak cocok.`
            }, { quoted: msg });
          }
          break;
        }

        case 'acc': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const reqId = args[0]?.toUpperCase();
          if (!reqId) {
            await sock.sendMessage(chatId, { text: `⚠️ Masukkan ID Request! Contoh: \`!acc BC-1234\`` }, { quoted: msg });
            return;
          }

          const config = await db.getConfig();
          const pendingBroadcasts = config.pendingBroadcasts || {};
          const pending = pendingBroadcasts[reqId];

          if (!pending) {
            await sock.sendMessage(chatId, {
              text: `❌ Request broadcast dengan ID *${reqId}* tidak ditemukan atau sudah diproses sebelumnya.`
            }, { quoted: msg });
            return;
          }

          const groups = await db.getRegisteredGroups();
          if (groups.length === 0) {
            await sock.sendMessage(chatId, { text: `⚠️ Belum ada grup yang didaftarkan. Gunakan \`!setgroup\` di grup terlebih dahulu.` }, { quoted: msg });
            return;
          }

          const broadcastText =
`📢 *[PENGUMUMAN RESMI]*
👤 *Pengirim:* ${pending.senderName} (${CONFIG.ROLE_LABELS[pending.senderRole] || pending.senderRole})
📅 *Waktu:* ${formatJakartaTime()}
───────────────────────────────

${pending.message}

───────────────────────────────
_Pesan disetujui & disiarkan oleh Admin 7AI (${pushName})_`;

          let successCount = 0;
          for (const gId of groups) {
            try {
              await sock.sendMessage(gId, { text: broadcastText });
              successCount++;
            } catch (e) {
              console.warn(`[BROADCAST ACC FAIL] ${gId}:`, e.message);
            }
          }

          // Notify Sender in Japri
          try {
            await sock.sendMessage(pending.senderJid, {
              text: `✅ *Kabar Baik! Pengumuman kamu (${reqId}) telah DISETUJUI oleh Admin dan berhasil disiarkan ke ${successCount} grup terdaftar.*`
            });
          } catch (e) {
            console.warn(`[Broadcast] Gagal notifikasi approval ke pengirim:`, e.message);
          }

          delete pendingBroadcasts[reqId];
          await db.updateConfig({ pendingBroadcasts });

          await sock.sendMessage(chatId, {
            text: `✅ Broadcast *${reqId}* berhasil disetujui dan disiarkan ke *${successCount}/${groups.length} Grup*!`
          }, { quoted: msg });
          break;
        }

        case 'reject': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const reqId = args[0]?.toUpperCase();
          if (!reqId) {
            await sock.sendMessage(chatId, { text: `⚠️ Masukkan ID Request! Contoh: \`!reject BC-1234\`` }, { quoted: msg });
            return;
          }

          const config = await db.getConfig();
          const pendingBroadcasts = config.pendingBroadcasts || {};
          const pending = pendingBroadcasts[reqId];

          if (!pending) {
            await sock.sendMessage(chatId, {
              text: `❌ Request broadcast dengan ID *${reqId}* tidak ditemukan atau sudah diproses.`
            }, { quoted: msg });
            return;
          }

          try {
            await sock.sendMessage(pending.senderJid, {
              text: `❌ *Mohon Maaf, pengajuan broadcast kamu (${reqId}) telah DITOLAK oleh Admin.*\n\n_Pastikan isi pengumuman sopan, penting, dan relevan._`
            });
          } catch (e) {
            console.warn(`[Broadcast] Gagal notifikasi penolakan ke pengirim:`, e.message);
          }

          delete pendingBroadcasts[reqId];
          await db.updateConfig({ pendingBroadcasts });

          await sock.sendMessage(chatId, {
            text: `❌ Broadcast *${reqId}* telah ditolak dan dihapus dari antrean.`
          }, { quoted: msg });
          break;
        }

        // =====================================================================
        // SETROLE DENGAN NOMOR WHATSAPP LANGSUNG
        // =====================================================================
        case 'setrole': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const targetJid = extractTargetJid(msg, args);
          const validRoles = Object.values(CONFIG.ROLES);
          const newRole = args.find(a => validRoles.includes(a.toLowerCase()))?.toLowerCase();

          if (!targetJid || !newRole) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nGunakan format dengan Nomor WhatsApp atau Tag:\n\`!setrole <nomor_wa> <role>\`\n\n*Contoh:*\n• \`!setrole 082143856964 officer\`\n• \`!setrole 6282143856964 member\`\n• \`!setrole @user supervisor_admin\`\n\n*Pilihan Role:*\n\`${validRoles.join(', ')}\``
            }, { quoted: msg });
            return;
          }

          await db.updateUser(targetJid, { role: newRole });
          console.log(`👑 [ROLE UPDATED] Role @${targetJid.split('@')[0]} diubah menjadi ${newRole} oleh ${pushName}`);

          await sock.sendMessage(chatId, {
            text: `✅ Berhasil mengubah role *+${targetJid.split('@')[0]}* menjadi *${CONFIG.ROLE_LABELS[newRole] || newRole}*.`,
            mentions: [targetJid]
          }, { quoted: msg });
          break;
        }

        // =====================================================================
        // SETVIP / ADDVIP DENGAN NOMOR WHATSAPP LANGSUNG
        // =====================================================================
        case 'setvip':
        case 'addvip': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const targetJid = extractTargetJid(msg, args);
          const daysArg = args.find(a => /^\d+$/.test(a));
          const days = daysArg ? parseInt(daysArg, 10) : 2;

          if (!targetJid) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nGunakan format dengan Nomor WhatsApp atau Tag:\n\`!setvip <nomor_wa> <hari>\`\n\n*Contoh:*\n• \`!setvip 082342067571 2\`\n• \`!setvip 6282342067571 7\`\n• \`!setvip @user 2\``
            }, { quoted: msg });
            return;
          }

          const expiryEpoch = Date.now() + (days * 24 * 60 * 60 * 1000);
          await db.updateUser(targetJid, {
            vipType: CONFIG.VIP_TYPES.FAST_TRACK,
            vipExpiredAt: expiryEpoch
          });

          console.log(`⚡ [VIP AKTIVASI] VIP Fast-Track diberikan ke +${targetJid.split('@')[0]} selama ${days} hari oleh ${pushName}`);

          await sock.sendMessage(chatId, {
            text: `⚡ *VIP Fast-Track Berhasil Diaktifkan!*\n\n` +
              `• Nomor: *+${targetJid.split('@')[0]}*\n` +
              `• Durasi: *${days} Hari*\n` +
              `• Berlaku Sampai: *${formatJakartaTime(new Date(expiryEpoch))}*\n` +
              `• Kuota AI: *25x Chat / Hari*`,
            mentions: [targetJid]
          }, { quoted: msg });

          // Send notification to target user Japri
          try {
            await sock.sendMessage(targetJid, {
              text: `⚡ *SELAMAT, VIP FAST-TRACK DIAKTIFKAN!* ⚡\n\n` +
                `Admin telah mengaktifkan status VIP Fast-Track untuk akun kamu.\n` +
                `• Masa Aktif: *${days} Hari* (Sampai ${formatJakartaTime(new Date(expiryEpoch))})\n` +
                `• Kuota AI: *25x Chat / Hari*\n\n` +
                `Ketik *!ai <pertanyaan>* untuk mulai bertanya!`
            });
          } catch (e) {
            console.warn(`[VIP] Gagal kirim notifikasi ke user ${targetJid}:`, e.message);
          }
          break;
        }

        case 'banned':
        case 'ban': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const targetJid = extractTargetJid(msg, args);
          if (!targetJid) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Sebutkan nomor WA atau tag user yang ingin diblokir!\nContoh: \`!banned 082143856964\` atau \`!banned @user\``
            }, { quoted: msg });
            return;
          }

          await db.updateUser(targetJid, { isBanned: true });
          await sock.sendMessage(chatId, {
            text: `🚫 Berhasil memblokir user *+${targetJid.split('@')[0]}* dari seluruh akses bot 7AI.`,
            mentions: [targetJid]
          }, { quoted: msg });
          break;
        }

        case 'unban': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const targetJid = extractTargetJid(msg, args);
          if (!targetJid) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Sebutkan nomor WA atau tag user yang ingin dibuka blokirnya!\nContoh: \`!unban 082143856964\` atau \`!unban @user\``
            }, { quoted: msg });
            return;
          }

          await db.updateUser(targetJid, { isBanned: false });
          await sock.sendMessage(chatId, {
            text: `✅ Berhasil membuka blokir untuk user *+${targetJid.split('@')[0]}*.`,
            mentions: [targetJid]
          }, { quoted: msg });
          break;
        }

        case 'addpoint':
        case 'addpoin': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const targetJid = extractTargetJid(msg, args);
          const amountArg = args.find(a => /^-?\d+$/.test(a));
          const amount = amountArg ? parseInt(amountArg, 10) : 0;

          if (!targetJid || amount === 0) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nContoh: \`!addpoint 082143856964 50\` atau \`!addpoint @user 50\``
            }, { quoted: msg });
            return;
          }

          const updatedPoints = await db.addPoints(targetJid, amount);
          await sock.sendMessage(chatId, {
            text: `💰 Berhasil menambahkan *${amount} Poin* untuk *+${targetJid.split('@')[0]}*. Total poin sekarang: *${updatedPoints} Poin*.`,
            mentions: [targetJid]
          }, { quoted: msg });
          break;
        }

        case 'resetlimit': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) {
            await sock.sendMessage(chatId, { text: `⛔ Akses khusus Admin terautentikasi!` }, { quoted: msg });
            return;
          }

          const result = await db.resetDailyLimits();
          await sock.sendMessage(chatId, {
            text: `🔄 *RESET LIMIT MANUAL BERHASIL!*\n\n` +
              `• Total User Ter-reset: *${result.totalReset}*\n` +
              `• VIP Fast-Track Expired: *${result.expiredFastTrack.length}*\n` +
              `• Real VIP Dinonaktifkan (<50 Poin): *${result.demotedRealVip.length}*\n` +
              `• Real VIP Diperpanjang: *${result.renewedRealVip.length}*`
          }, { quoted: msg });
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error(`[HANDLER ERROR] ❌ Kesalahan saat memproses pesan:`, err);
    }
  });

  return sock;
}

// Start the application
startBot().catch((err) => {
  console.error('[FATAL ERROR] ❌ Gagal menjalankan bot:', err);
});
