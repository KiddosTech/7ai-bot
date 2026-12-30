/**
 * 7A Intelligence (7AI) - Main WhatsApp Bot Application
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 *
 * Features: AI Chat (Groq/OpenAI-compatible), UNO Game, Chess, Kuis, Tebak Kata,
 * Tebak Angka, Gombal, Truth or Dare, Sevnix Shell Simulator, Anti-Spam Guardian,
 * Anti-Link, AFK System, Reminders, Settings Panel, Sticker Maker, Broadcast+Approval,
 * Multi-Group, Dual VIP System, Hierarki Admin, Leaderboard, Absensi, About/GPL-3.0
 */

import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  proto
} from '@whiskeysockets/baileys';
import {
  installSoundStickerCodec,
  attachSoundStickerReceiver,
  sendSoundSticker
} from 'wa-sound-sticker';
import pino from 'pino';
import qrcodeTerminal from 'qrcode-terminal';
import cron from 'node-cron';
import sharp from 'sharp';
import ffmpegStatic from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import { promisify } from 'util';
import { exec } from 'child_process';
import {
  tmpdir,
  hostname as osHostname,
  platform as osPlatform,
  arch as osArch,
  release as osRelease,
  cpus as osCpus,
  totalmem as osTotalmem,
  freemem as osFreemem,
  loadavg as osLoadavg
} from 'os';
import path from 'path';
import { randomBytes } from 'crypto';
import { writeFile, readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { createServer } from 'http';

const ffmpegBin = typeof ffmpegStatic === 'string' ? ffmpegStatic : '';
if (ffmpegBin) {
  ffmpeg.setFfmpegPath(ffmpegBin);
  const ffmpegDir = path.dirname(ffmpegBin);
  if (ffmpegDir && !(process.env.PATH || '').includes(ffmpegDir)) {
    process.env.PATH = `${ffmpegDir}${path.delimiter}${process.env.PATH || ''}`;
  }
}
const execAsync = promisify(exec);

import { CONFIG } from './config.ts';
import * as db from './database.ts';
import { aiService } from './aiService.ts';
import * as games from './games.ts';
import { sevnix } from './sevnix.ts';
import { uno } from './uno.ts';
import { msgRetryCounterCache } from './cacheStore.ts';

// Install native WhatsApp sound sticker protobuf codec (field 134) once at boot
installSoundStickerCodec(proto);

// Active socket instance tracking
let activeSock: any = null;
let detachSoundReceiver: (() => void) | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let cronJobsStarted = false;
let isShuttingDown = false;
const botStartedAt = Date.now();

const statusServer = createServer(async (request, response) => {
  if (request.url !== '/api/status') {
    response.writeHead(404).end();
    return;
  }
  const dbStats = await db.getDatabaseStats().catch(() => null);
  response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  response.end(JSON.stringify({
    connected: activeSock?.ws?.readyState === 1,
    uptimeSec: Math.floor((Date.now() - botStartedAt) / 1000),
    runtime: (globalThis as any).Bun ? `Bun ${(globalThis as any).Bun.version}` : `Node ${process.version}`,
    cache: msgRetryCounterCache.getStatsSummary(),
    database: dbStats,
    checkedAt: new Date().toISOString()
  }));
});

statusServer.on('error', (err: any) => {
  if (err?.code === 'EADDRINUSE') {
    console.warn(`[WEB] Port ${process.env.STATUS_PORT || 3000} already in use; status API skipped.`);
    return;
  }
  console.error('[WEB] Status server error:', err?.message || err);
});

statusServer.listen(Number(process.env.STATUS_PORT || 3000), '0.0.0.0', () => {
  console.log(`[WEB] Status API listening on port ${process.env.STATUS_PORT || 3000}`);
});

function scheduleReconnect(delayMs?: number) {
  if (isShuttingDown || reconnectTimer) return;
  const delay = delayMs ?? Math.min(5000 * (2 ** reconnectAttempt++), 60000);
  console.warn(`[BAILEYS] Reconnect scheduled in ${Math.round(delay / 1000)}s`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    startBot().catch((error) => {
      console.error('[BAILEYS] Reconnect startup failed:', error?.message || error);
      scheduleReconnect();
    });
  }, delay);
}

function gracefulShutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[SYSTEM] Received ${signal}. Flushing cache and shutting down cleanly...`);
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (detachSoundReceiver) {
    try { detachSoundReceiver(); } catch {}
    detachSoundReceiver = null;
  }
  msgRetryCounterCache.flushSync();
  try { activeSock?.end?.(); } catch {}
  try { statusServer.close(); } catch {}
  setTimeout(() => process.exit(0), 250);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Suppress unhandled libsignal Bad MAC errors from crashing process
process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason || '');
  if (message.includes('Bad MAC') || message.includes('Failed to decrypt')) {
    return;
  }
  console.error('[UNHANDLED REJECTION]', reason);
});

// Clean pino logger for Baileys internals
const logger = pino({ level: 'silent' });

// In-Memory Anti-Spam Rate Limiter Map (JID -> RateTrack)
const spamTrackMap = new Map();

// In-Memory flood tracker for group guardian (JID -> { count, windowStart })
const floodTrackMap = new Map();

// In-Memory sticker spam tracker (key: `${chatId}_${jid}` -> { count, windowStart })
const stickerSpamTrackMap = new Map();

// Basic toxic word filter (school-appropriate Indonesian list)
const TOXIC_REGEX = /\b(anjing|anjir|bangsat|kontol|memek|ngentot|babi|tolol|goblok|idiot|bajingan|kampret|pantek|jancok|jancuk|tai|fuck|shit|bitch|asshole)\b/i;

// Ensure every outgoing text response includes website link + existing copyright
function withResponseFooter(text: string): string {
  if (!text || typeof text !== 'string') return text;
  const hasWebsite = text.includes(CONFIG.WEBSITE_URL);
  const hasCopyright = text.includes(CONFIG.COPYRIGHT.TEXT);
  if (hasWebsite && hasCopyright) return text;

  const missingLines: string[] = [];
  if (!hasWebsite) missingLines.push(`🌐 ${CONFIG.WEBSITE_URL}`);
  if (!hasCopyright) missingLines.push(CONFIG.COPYRIGHT.TEXT);

  const divider = text.includes('────────────────────────────') && text.endsWith(CONFIG.COPYRIGHT.TEXT)
    ? '\n'
    : '\n\n────────────────────────────\n';
  return `${text.trimEnd()}${divider}${missingLines.join('\n')}`;
}

// ============================================================
// LINK DETECTION REGEX
// ============================================================
const LINK_REGEX = /https?:\/\/[^\s]+|www\.[^\s]+|chat\.whatsapp\.com\/[^\s]+/i;

// ============================================================
// ANTI-SPAM CHECK (Rate limiter for commands)
// ============================================================
function checkAntiSpam(jid: string, cooldownMs = CONFIG.ANTI_SPAM.COOLDOWN_MS) {
  const now = Date.now();
  let track = spamTrackMap.get(jid);
  if (!track) {
    track = { count: 1, windowStart: now, cooldownUntil: 0 };
    spamTrackMap.set(jid, track);
    return { isSpam: false };
  }
  if (now < track.cooldownUntil) {
    const remainingSec = Math.ceil((track.cooldownUntil - now) / 1000);
    return { isSpam: true, remainingSec, alreadyCooldown: true };
  }
  if (now - track.windowStart > CONFIG.ANTI_SPAM.WINDOW_MS) {
    track.count = 1;
    track.windowStart = now;
    return { isSpam: false };
  }
  track.count++;
  if (track.count > CONFIG.ANTI_SPAM.MAX_MESSAGES_PER_WINDOW) {
    track.cooldownUntil = now + cooldownMs;
    const remainingSec = Math.ceil(cooldownMs / 1000);
    return { isSpam: true, remainingSec, triggerCooldown: true };
  }
  return { isSpam: false };
}

function checkStickerSpam(chatId: string, jid: string, maxPerWindow = 4, windowMs = 8000): boolean {
  const key = `${chatId}_${jid}`;
  const now = Date.now();
  let track = stickerSpamTrackMap.get(key);
  if (!track || now - track.windowStart > windowMs) {
    stickerSpamTrackMap.set(key, { count: 1, windowStart: now });
    return false;
  }
  track.count++;
  return track.count > maxPerWindow;
}

// ============================================================
// FLOOD CHECK (Group Guardian)
// ============================================================
function checkFlood(jid, maxPerWindow = 7, windowMs = 5000) {
  const now = Date.now();
  let track = floodTrackMap.get(jid);
  if (!track || now - track.windowStart > windowMs) {
    floodTrackMap.set(jid, { count: 1, windowStart: now });
    return false;
  }
  track.count++;
  if (track.count > maxPerWindow) return true;
  return false;
}

// ============================================================
// HELPERS
// ============================================================
function getLogTimestamp() {
  const d = new Date();
  return d.toLocaleTimeString('id-ID', { timeZone: CONFIG.BOT.TIMEZONE, hour12: false }) + ' WIB';
}

function formatJakartaTime(date = new Date()) {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeStyle: 'medium',
    timeZone: CONFIG.BOT.TIMEZONE
  }).format(date);
}

function safeEvaluateMath(expr) {
  if (!expr || typeof expr !== 'string') return null;
  const sanitized = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').trim();
  if (!/^[0-9+\-*/().\s^%]+$/.test(sanitized)) return null;
  try {
    const jsExpr = sanitized.replace(/\^/g, '**');
    const result = Function('"use strict"; return (' + jsExpr + ')')();
    if (typeof result === 'number' && !isNaN(result) && isFinite(result)) return result;
    return null;
  } catch { return null; }
}

function extractTargetJid(msg, args = []) {
  const mentions = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid;
  if (mentions && mentions.length > 0) return mentions[0];
  const quotedParticipant = msg.message?.extendedTextMessage?.contextInfo?.participant;
  if (quotedParticipant) return quotedParticipant;
  for (const arg of args) {
    const raw = arg.replace(/[^0-9]/g, '');
    if (raw.length >= 9) {
      const formatted = raw.startsWith('0') ? '62' + raw.slice(1) : raw;
      return `${formatted}@s.whatsapp.net`;
    }
  }
  return null;
}

function durationLabel(ms) {
  const sec = Math.floor(ms / 1000);
  const min = Math.floor(sec / 60);
  const hr = Math.floor(min / 60);
  if (hr > 0) return `${hr} jam ${min % 60} menit`;
  if (min > 0) return `${min} menit ${sec % 60} detik`;
  return `${sec} detik`;
}

// ============================================================
// GPL-3.0 TEXT (abbreviated preamble for !about)
// ============================================================
const GPL3_TEXT = `
📜 *GNU GENERAL PUBLIC LICENSE v3.0 — RINGKASAN*
════════════════════════════════════════
*7A Intelligence (7AI)* adalah perangkat lunak bebas dan terbuka (Free & Open-Source Software) yang dilisensikan di bawah *GNU General Public License versi 3.0 (GPL-3.0)*.

*Hak & Kewajiban GPL-3.0:*
✅ Kamu BEBAS menggunakan program ini untuk tujuan apa pun.
✅ Kamu BEBAS mempelajari dan mengubah kode sumber program.
✅ Kamu BEBAS mendistribusikan ulang salinan program ini.
✅ Kamu BEBAS mendistribusikan modifikasi/versi turunanmu.

⚠️ SYARAT WAJIB:
• Setiap distribusi ulang (asli maupun modifikasi) WAJIB tetap menggunakan lisensi GPL-3.0.
• Kode sumber dari modifikasi WAJIB tersedia secara bebas untuk publik.
• Tidak boleh menambahkan pembatasan tambahan di luar yang ada di GPL-3.0.
• Hak paten tidak boleh digunakan untuk membatasi hak pengguna di bawah lisensi ini.

*Disclaimer Garansi:*
Program ini didistribusikan TANPA GARANSI APA PUN, baik tersurat maupun tersirat. Lihat teks lengkap GPL-3.0 di: https://www.gnu.org/licenses/gpl-3.0.html

© 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
════════════════════════════════════════`;

// ============================================================
// ABOUT TEXT
// ============================================================
const ABOUT_TEXT = `
🤖 *7A INTELLIGENCE (7AI)*
════════════════════════════════════════
*Versi:* 3.0.0 (Production Release 2026)
*Nama:* 7A Intelligence (7AI)
*Tagline:* Asisten Pintar Interaktif Kelas 7A

📦 *ARSITEKTUR:*
• Runtime: Node.js v24+ (ESM Modules)
• Protokol WA: @whiskeysockets/baileys
• AI Engine: Groq API (gpt-oss-20b) + Fallback Load Balancer
• Database: Atomic JSON Local (Race-Condition Safe)
• Penjadwalan: node-cron (Jakarta/WIB Timezone)
• Media: sharp (WebP Sticker)
• Shell Simulator: Sevnix UNIX Engine

🎮 *FITUR UTAMA:*
• AI Chat (gpt-oss-20b) dengan limit dinamis per role
• Dual VIP System (Fast-Track & Real VIP)
• Hierarki Admin 3-tier + Officer
• UNO Card Game multiplayer
• Kuis, Tebak Kata, Tebak Angka
• Catur Berbasis Teks 2 Pemain
• Truth or Dare, Gombal Generator
• Sevnix UNIX Shell Simulator
• Anti-Spam + Anti-Link Group Guardian
• AFK System + Reminder/Agenda
• Sticker Maker (gambar → WebP)
• Sistem Broadcast + Approval Bertingkat
• Multi-Group Support
• Leaderboard Poin Murni dari Game
• Absensi Harian Digital
• Panel Settings per-Grup (12+ opsi)

👨‍💻 *PENGEMBANG:*
• Developer Utama: Ahmad Ilham Kurniawan
• Organisasi: KaProject Labs
• Brand: Mugaru.DEV-404-NEW

📜 *LISENSI:*
GNU General Public License v3.0 (GPL-3.0)
https://www.gnu.org/licenses/gpl-3.0.html

© 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
════════════════════════════════════════`;

// ============================================================
// SETTINGS LABELS
// ============================================================
const SETTING_LABELS: Record<string, { label: string; icon: string; type?: 'bool' | 'number'; min?: number; max?: number; unit?: string }> = {
  antiSpam: { label: 'Anti-Spam Pesan Cepat', icon: '⚡', type: 'bool' },
  cooldownSec: { label: 'Cooldown Anti-Spam (detik)', icon: '⏱️', type: 'number', min: 1, max: 60, unit: 'detik' },
  antiLink: { label: 'Anti-Link (Blokir URL)', icon: '🔗', type: 'bool' },
  antiForward: { label: 'Anti-Forward Pesan', icon: '🚫', type: 'bool' },
  antiStickerSpam: { label: 'Anti-Spam Sticker', icon: '🎭', type: 'bool' },
  antiToxic: { label: 'Filter Kata Kasar Otomatis', icon: '🧼', type: 'bool' },
  welcomeMsg: { label: 'Pesan Sambutan Member Baru', icon: '👋', type: 'bool' },
  goodbyeMsg: { label: 'Pesan Perpisahan Member Keluar', icon: '🫡', type: 'bool' },
  gameMode: { label: 'Mode Game (Kuis, UNO, dll)', icon: '🎮', type: 'bool' },
  aiMode: { label: 'Mode AI Chat (!ai & !ringkas)', icon: '🤖', type: 'bool' },
  autoRead: { label: 'Auto Read (Centang Biru Otomatis)', icon: '📖', type: 'bool' },
  groupGuard: { label: 'Group Guardian (Anti-Flood)', icon: '🛡️', type: 'bool' },
  maxWarns: { label: 'Batas Peringatan (1-10)', icon: '⚠️', type: 'number', min: 1, max: 10, unit: 'x' },
  logActivity: { label: 'Log Aktivitas Grup', icon: '📋', type: 'bool' },
  levelNotif: { label: 'Notifikasi Naik Level Poin', icon: '🏆', type: 'bool' },
  maintenanceMode: { label: 'Mode Maintenance (Hanya Admin)', icon: '🛠️', type: 'bool' }
};

// ============================================================
// MAIN BOT START
// ============================================================
async function startBot() {
  console.log('\n======================================================');
  console.log(`🤖 ${CONFIG.BOT.NAME} v3.0.0 - Production Ready`);
  console.log(`📜 ${CONFIG.COPYRIGHT.TEXT}`);
  console.log(`⏰ [${getLogTimestamp()}] Memulai server bot WhatsApp...`);
  console.log(`👑 Root Admin: ${CONFIG.ADMINS.ROOT_ADMIN_NAME} (+${CONFIG.ADMINS.ROOT_ADMIN_NUMBER})`);
  console.log(`🛡️ Operational Admin: ${CONFIG.ADMINS.OPERATIONAL_ADMIN_NAME} (+${CONFIG.ADMINS.OPERATIONAL_ADMIN_NUMBER})`);
  console.log(`💳 Pembayaran GoPay/DANA: 0823-4206-7571 (a.n. Root Admin 7AI)`);
  console.log(`🤖 AI Engine: ${CONFIG.AI.MODEL} [Load-Balanced 2 API Keys]`);
  console.log(`🎮 Fitur: AI Chat, UNO, Kuis, Catur, Sevnix Shell, Anti-Spam, AFK, Reminder`);
  console.log('======================================================\n');

  await db.initDatabase();

  const { state, saveCreds } = await useMultiFileAuthState(CONFIG.PATHS.AUTH_DIR);
  let version;
  try {
    const latest = await fetchLatestBaileysVersion();
    version = latest.version;
    console.log(`[BAILEYS] 📦 WhatsApp Web protocol ${version.join('.')} (latest: ${latest.isLatest})`);
  } catch (error) {
    console.error('[BAILEYS] Could not fetch the current WhatsApp Web protocol version:', error.message);
    scheduleReconnect();
    return;
  }

  if (activeSock) {
    if (detachSoundReceiver) {
      try { detachSoundReceiver(); } catch {}
      detachSoundReceiver = null;
    }
    activeSock.ev.removeAllListeners();
    try { activeSock.end(); } catch {}
    activeSock = null;
  }

  installSoundStickerCodec(proto);

  const sock = makeWASocket({
    version,
    logger,
    printQRInTerminal: false,
    auth: state,
    browser: ['7A Intelligence', 'Chrome', '1.0.0'],
    generateHighQualityLinkPreview: true,
    syncFullHistory: false,
    msgRetryCounterCache: msgRetryCounterCache.raw,
    getMessage: async () => undefined,
    defaultQueryTimeoutMs: undefined,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 25000,
    markOnlineOnConnect: false
  });

  // Automatically append website link & existing copyright to every outgoing text response
  const rawSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = ((jid: any, content: any, options?: any) => {
    if (content && typeof content === 'object' && typeof content.text === 'string' && content.text.trim().length > 0) {
      content = { ...content, text: withResponseFooter(content.text) };
    }
    return rawSendMessage(jid, content, options);
  }) as typeof sock.sendMessage;

  activeSock = sock;

  // Listen for inbound native WhatsApp sound stickers (field 134)
  detachSoundReceiver = await attachSoundStickerReceiver(sock, {
    onSoundSticker: async ({ stickerBuffer, audioBuffer, emojis, audioSeconds, chatJid }: any) => {
      console.log(`🔊 [SOUND STICKER IN] ${chatJid} | emojis=${emojis?.join('') || '🔊'} | webp=${stickerBuffer?.length || 0}B | ogg=${audioBuffer?.length || 0}B (${audioSeconds || 0}s)`);
    },
    onError: (error: any) => {
      console.warn('[SOUND STICKER IN] Failed to decode:', error?.message || error);
    }
  });

  sock.ev.on('creds.update', () => { saveCreds(); });

  // ============================================================
  // CONNECTION UPDATE
  // ============================================================
  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('\n======================================================');
      console.log('🤖 SCAN QR CODE BERIKUT DENGAN WHATSAPP UNTUK LOGIN 7AI:');
      console.log('======================================================\n');
      qrcodeTerminal.generate(qr, { small: true });
    }

    if (connection === 'open') {
      reconnectAttempt = 0;
      console.log('\n======================================================');
      console.log(`✅ [${getLogTimestamp()}] KONEKSI WHATSAPP BERHASIL TERHUBUNG & AKTIF!`);
      console.log(`📅 Waktu Server: ${formatJakartaTime()}`);
      console.log(`📜 ${CONFIG.COPYRIGHT.TEXT}`);
      console.log('======================================================\n');
    }

    if (connection === 'close') {
      const disconnectError = lastDisconnect?.error as any;
      const statusCode = disconnectError?.output?.statusCode;
      console.warn(`[BAILEYS] ⚠️ [${getLogTimestamp()}] Koneksi terputus dengan status: ${statusCode}`);

      if (statusCode === DisconnectReason.loggedOut || statusCode === DisconnectReason.badSession) {
        console.error('[BAILEYS] Sesi WhatsApp tidak valid / logged out (401/500). Jalankan `bun run clean-auth` lalu restart bot untuk scan QR baru.');
        msgRetryCounterCache.flushSync();
        return;
      }

      if (statusCode === DisconnectReason.connectionReplaced || statusCode === 440) {
        console.error('\n======================================================');
        console.error('🚨 [STATUS 440 - connectionReplaced] KONFLIK SESI TERDETEKSI!');
        console.error('Ada bot/sesi lain menyala bersamaan. Menunggu 25 detik...');
        console.error('======================================================\n');
        scheduleReconnect(25000);
        return;
      }
      if (statusCode === 405) console.warn('[BAILEYS] WhatsApp rejected the Web handshake (405). Refreshing protocol version before retry.');
      scheduleReconnect();
    }
  });

  // ============================================================
  // CRON: 00:00 WIB - RESET DAILY LIMITS + VIP MAINTENANCE
  // ============================================================
  if (!cronJobsStarted) {
  cronJobsStarted = true;
  cron.schedule('0 0 * * *', async () => {
    console.log('\n======================================================');
    console.log(`⏰ [CRON 00:00 WIB] Reset limit AI harian & evaluasi VIP...`);
    try {
      const resetResult = await db.resetDailyLimits();
      console.log(`⏰ [CRON] Reset selesai: ${resetResult.totalReset} akun`);
      console.log(`⏰ [CRON] Fast-Track Expired: ${resetResult.expiredFastTrack.length}`);
      console.log(`⏰ [CRON] Real VIP Demoted: ${resetResult.demotedRealVip.length}`);
      console.log(`⏰ [CRON] Real VIP Renewed: ${resetResult.renewedRealVip.length}`);
      console.log('======================================================\n');

      for (const item of resetResult.expiredFastTrack) {
        try {
          await activeSock.sendMessage(item.jid, {
            text: `ℹ️ *Pemberitahuan Sistem 7AI*\n\nHalo *${item.name}*, masa aktif VIP Fast-Track kamu telah berakhir.\nAkunmu kembali menjadi *Member reguler* (Limit AI 5x/Hari).\n\nKetik *!buyvip* untuk mengaktifkan kembali!`
          });
        } catch (e) { console.warn(`[CRON NOTIF] Gagal kirim ke ${item.jid}:`, e.message); }
      }

      for (const item of resetResult.demotedRealVip) {
        try {
          await activeSock.sendMessage(item.jid, {
            text: `⚠️ *Real VIP Dinonaktifkan*\n\nHalo *${item.name}*, poinmu (${item.remainingPoints}) kurang dari 50 poin untuk biaya harian Real VIP.\nStatus dinonaktifkan ke *Member reguler*.\n\nAyo kumpulkan poin dengan *!kuis*, *!tebakkata*, *!tebakangka*!`
          });
        } catch (e) { console.warn(`[CRON NOTIF] Gagal kirim ke ${item.jid}:`, e.message); }
      }

      for (const item of resetResult.renewedRealVip) {
        try {
          await activeSock.sendMessage(item.jid, {
            text: `💎 *Real VIP Diperpanjang!*\n\nHalo *${item.name}*, Real VIP aktif! (-50 Poin)\n• Sisa Poin: *${item.remainingPoints} Poin*\n• Limit AI Hari Ini: *${item.newLimit}x*\n\nSelamat belajar bersama 7AI!`
          });
        } catch (e) { console.warn(`[CRON NOTIF] Gagal kirim ke ${item.jid}:`, e.message); }
      }
    } catch (err) {
      console.error(`[CRON] ❌ Error cron 00:00:`, err.message);
    }
  }, { timezone: CONFIG.BOT.TIMEZONE });

  // ============================================================
  // CRON: EVERY MINUTE - CHECK REMINDERS
  // ============================================================
  cron.schedule('* * * * *', async () => {
    try {
      const dueList = await db.checkDueReminders();
      for (const rem of dueList) {
        try {
          await activeSock.sendMessage(rem.chatId, {
            text: `⏰ *PENGINGAT 7AI!*\n\n@${rem.jid.split('@')[0]}, ini pengingat yang kamu buat:\n\n📝 *"${rem.message}"*\n\n_Dikirim oleh sistem pengingat 7AI._`,
            mentions: [rem.jid]
          });
          console.log(`[REMINDER] ✅ Pengingat terkirim ke ${rem.jid}: "${rem.message}"`);
        } catch (e) { console.warn(`[REMINDER] Gagal kirim ke ${rem.jid}:`, e.message); }
      }
    } catch (err) {
      console.error('[REMINDER CRON] Error:', err.message);
    }
  }, { timezone: CONFIG.BOT.TIMEZONE });
  }

  // ============================================================
  // GROUP PARTICIPANTS EVENTS (Welcome Message)
  // ============================================================
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    try {
      // Gate: Grup harus sudah terdaftar via !setgroup
      const isRegistered = await db.isGroupRegistered(id);
      if (!isRegistered) return;

      const settings = await db.getChatSettings(id);

      if (action === 'add' && settings.welcomeMsg) {
        for (const participant of participants) {
          const jid = typeof participant === 'string' ? participant : participant.id;
          try {
            await sock.sendMessage(id, {
              text: `👋 *Selamat Datang di Grup Kelas 7A!* 🎉\n\nHalo @${jid.split('@')[0]}! Kami senang kamu bergabung.\n\n🤖 Ketik *!menu* untuk melihat semua fitur bot 7AI.\n📚 Semangat belajar bersama kelas 7A!`,
              mentions: [jid]
            });
          } catch (e: any) { console.warn(`[WELCOME] Gagal kirim welcome ke ${jid}:`, e?.message || e); }
        }
      }

      if (action === 'remove' && settings.goodbyeMsg) {
        for (const participant of participants) {
          const jid = typeof participant === 'string' ? participant : participant.id;
          try {
            await sock.sendMessage(id, {
              text: `👋 *@${jid.split('@')[0]} telah meninggalkan grup.*\n\nSemoga sukses dan sampai jumpa lagi! 🙏`,
              mentions: [jid]
            });
          } catch (e) {}
        }
      }
    } catch (err) {
      console.error('[GROUP EVENT]', err.message);
    }
  });

  // ============================================================
  // INCOMING MESSAGES HANDLER
  // ============================================================
  sock.ev.on('messages.upsert', async (chatUpdate) => {
    try {
      const msg = chatUpdate.messages?.[0];
      if (!msg || !msg.message) return;
      if (msg.key.fromMe) return;
      if (msg.key.remoteJid === 'status@broadcast') return;

      // Extract message text
      const messageType = Object.keys(msg.message)[0];
      let body = '';
      if (messageType === 'conversation') body = msg.message.conversation;
      else if (messageType === 'extendedTextMessage') body = msg.message.extendedTextMessage.text || '';
      else if (messageType === 'imageMessage') body = msg.message.imageMessage.caption || '';
      else if (messageType === 'videoMessage') body = msg.message.videoMessage.caption || '';

      body = (body || '').trim();
      const chatId = msg.key.remoteJid;
      const isGroup = chatId.endsWith('@g.us');

      let senderJid = isGroup ? (msg.key.participant || msg.participant) : chatId;
      if (senderJid && senderJid.includes(':')) {
        senderJid = senderJid.split(':')[0] + '@s.whatsapp.net';
      }

      const pushName = msg.pushName || 'Siswa 7A';
      const senderPhone = senderJid.split('@')[0];

      // ============================================================
      // GROUP REGISTRATION GATE (Wajib !setgroup)
      // Jika di dalam grup belum di-!setgroup, Bot 7AI tidak merespon apapun
      // kecuali perintah !setgroup oleh Admin
      // ============================================================
      if (isGroup) {
        const isRegistered = await db.isGroupRegistered(chatId);
        if (!isRegistered) {
          // Hanya izinkan perintah !setgroup dari Admin
          const isSetGroupCmd = body.startsWith(CONFIG.BOT.PREFIX) && body.slice(CONFIG.BOT.PREFIX.length).trim().toLowerCase().startsWith('setgroup');
          if (isSetGroupCmd) {
            const isAdmin = await db.isUserAdmin(senderJid);
            if (!isAdmin) {
              await sock.sendMessage(chatId, { text: `⛔ Grup ini belum diaktifkan! Hanya Admin bot yang dapat mendaftarkan grup ini dengan \`!setgroup\`.` }, { quoted: msg });
              return;
            }
            // Admin menjalankan !setgroup, izinkan lanjut ke router command di bawah
          } else {
            // Abaikan seluruh pesan, link, flood, kuis, command lainnya
            return;
          }
        }
      }

      // Load effective settings once per message
      const chatSettings = isGroup
        ? await db.getChatSettings(chatId)
        : { ...db.DEFAULT_GROUP_SETTINGS, ...((await db.getConfig()).settings || {}) };

      // Auto-read (centang biru)
      if (isGroup && chatSettings.autoRead) {
        await sock.readMessages([msg.key]);
      }

      // ============================================================
      // ANTI-SPAM (Rate Limiter - respects antiSpam & cooldownSec)
      // ============================================================
      if (chatSettings.antiSpam) {
        const cooldownMs = Math.max(1, Number(chatSettings.cooldownSec) || 5) * 1000;
        const spamStatus = checkAntiSpam(senderJid, cooldownMs);
        if (spamStatus.isSpam) {
          if (spamStatus.triggerCooldown) {
            console.warn(`⚠️ [ANTI-SPAM] ${pushName} (${senderPhone}) kena cooldown ${spamStatus.remainingSec}s.`);
            await sock.sendMessage(chatId, {
              text: `⚠️ *[ANTI-SPAM 7AI]* Pesan terlalu cepat! Tunggu *${spamStatus.remainingSec} detik* dulu ya.`
            }, { quoted: msg });
          }
          return;
        }
      }

      // Check / Create User Record
      const user = await db.getUser(senderJid, pushName);
      const roleLabel = CONFIG.ROLE_LABELS[user.role] || user.role;

      // Logging
      const contextType = isGroup ? `[GRUP: ${chatId.split('@')[0]}]` : '[JAPRI]';
      const previewText = body.length > 60 ? body.slice(0, 60) + '...' : body;
      console.log(`📥 [${getLogTimestamp()}] ${contextType} [${senderPhone} - ${pushName} | ${roleLabel}]: "${previewText}"`);

      // Banned check
      if (user.isBanned) {
        console.warn(`[BLOCKED] 🚫 User terblokir ${senderPhone} mencoba akses.`);
        if (body.startsWith(CONFIG.BOT.PREFIX)) {
          await sock.sendMessage(chatId, {
            text: `🚫 *AKUN ANDA DIBLOKIR*\n\nHalo ${pushName}, nomor Anda diblokir dari bot 7AI. Hubungi Guru/Admin Kelas 7A.`
          }, { quoted: msg });
        }
        return;
      }

      // ============================================================
      // GROUP GUARDIAN: ANTI-LINK, ANTI-TOXIC, ANTI-STICKER-SPAM & ANTI-FLOOD
      // ============================================================
      if (isGroup && !body.startsWith(CONFIG.BOT.PREFIX)) {
        const isAdmin = await db.isUserAdmin(senderJid);

        // Anti-Sticker Spam
        if (chatSettings.antiStickerSpam && !isAdmin && messageType === 'stickerMessage') {
          if (checkStickerSpam(chatId, senderJid)) {
            console.warn(`🎭 [ANTI-STICKER-SPAM] ${pushName} (${senderPhone}) spam stiker.`);
            try { await sock.sendMessage(chatId, { delete: msg.key }); } catch {}
            await sock.sendMessage(chatId, {
              text: `🎭 *[ANTI-SPAM STIKER]* @${senderPhone}, mohon jangan spam stiker ya! 🙏`,
              mentions: [senderJid]
            });
            return;
          }
        }

        // Anti-Toxic (non-admin only)
        if (body && chatSettings.antiToxic && !isAdmin && TOXIC_REGEX.test(body)) {
          const warnCount = await db.addWarning(chatId, senderJid);
          const maxWarns = chatSettings.maxWarns || 3;
          console.warn(`🧼 [ANTI-TOXIC] ${pushName} (${senderPhone}) berkata kasar. Peringatan ${warnCount}/${maxWarns}`);
          try { await sock.sendMessage(chatId, { delete: msg.key }); } catch {}
          if (warnCount >= maxWarns) {
            await db.updateUser(senderJid, { isBanned: true });
            await db.resetWarnings(chatId, senderJid);
            await sock.sendMessage(chatId, {
              text: `🚫 *@${senderPhone} diblokir dari bot 7AI!*\nMelampaui batas peringatan (${maxWarns}x) karena berkata kasar berulang.`,
              mentions: [senderJid]
            });
          } else {
            await sock.sendMessage(chatId, {
              text: `🧼 *[FILTER KATA 7AI]* @${senderPhone}, mohon gunakan bahasa yang sopan di grup!\n*Peringatan: ${warnCount}/${maxWarns}*`,
              mentions: [senderJid]
            });
          }
          return;
        }

        // Anti-Link (non-admin only)
        if (body && chatSettings.antiLink && !isAdmin && LINK_REGEX.test(body)) {
          const warnCount = await db.addWarning(chatId, senderJid);
          const maxWarns = chatSettings.maxWarns || 3;
          console.warn(`🔗 [ANTI-LINK] ${pushName} (${senderPhone}) mengirim link. Peringatan ${warnCount}/${maxWarns}`);

          try { await sock.sendMessage(chatId, { delete: msg.key }); } catch {}

          if (warnCount >= maxWarns) {
            await db.updateUser(senderJid, { isBanned: true });
            await db.resetWarnings(chatId, senderJid);
            await sock.sendMessage(chatId, {
              text: `🚫 *@${senderPhone} diblokir dari bot 7AI!*\nMelampaui batas peringatan (${maxWarns}x) karena mengirim link berulang.\nHub. Admin untuk buka blokir.`,
              mentions: [senderJid]
            });
          } else {
            await sock.sendMessage(chatId, {
              text: `⚠️ *[ANTI-LINK GRUP 7AI]* @${senderPhone}, dilarang mengirim link di grup ini!\n*Peringatan: ${warnCount}/${maxWarns}*${warnCount >= maxWarns - 1 ? '\n🚨 Peringatan berikutnya akan diblokir dari bot!' : ''}`,
              mentions: [senderJid]
            });
          }
          return;
        }

        // Anti-Flood (Group Guardian)
        if (body && chatSettings.groupGuard && !isAdmin) {
          const isFlooding = checkFlood(senderJid, 8, 6000);
          if (isFlooding) {
            console.warn(`🌊 [ANTI-FLOOD] ${pushName} (${senderPhone}) terdeteksi flood!`);
            await sock.sendMessage(chatId, {
              text: `🌊 *[PENJAGA GRUP 7AI]* @${senderPhone}, jangan mengirim pesan terlalu cepat!\nMohon tertib dan hormati sesama anggota grup. 🙏`,
              mentions: [senderJid]
            });
            return;
          }
        }

        // Anti-Forward check
        if (chatSettings.antiForward && !isAdmin) {
          const isForwarded = msg.message?.extendedTextMessage?.contextInfo?.isForwarded ||
            msg.message?.imageMessage?.contextInfo?.isForwarded ||
            msg.message?.videoMessage?.contextInfo?.isForwarded;
          if (isForwarded) {
            console.warn(`📤 [ANTI-FORWARD] ${pushName} mengirim pesan forward.`);
            try { await sock.sendMessage(chatId, { delete: msg.key }); } catch {}
            await sock.sendMessage(chatId, {
              text: `🚫 *[ANTI-FORWARD]* @${senderPhone}, pesan yang di-forward tidak diizinkan di grup ini!`,
              mentions: [senderJid]
            });
            return;
          }
        }
      }

      // ============================================================
      // AFK RETURN CHECK - Jika user AFK lalu kirim pesan
      // ============================================================
      const afkData = await db.getUserAfk(senderJid);
      if (afkData && body && !body.toLowerCase().startsWith('!afk')) {
        const awayDuration = durationLabel(Date.now() - afkData.time);
        await db.clearUserAfk(senderJid);
        await sock.sendMessage(chatId, {
          text: `👋 *Selamat Kembali, @${senderPhone}!*\nKamu sebelumnya AFK selama *${awayDuration}*.\nAlasan AFK: _"${afkData.reason}"_`,
          mentions: [senderJid]
        }, { quoted: msg });
        console.log(`[AFK] ${pushName} kembali dari AFK (${awayDuration})`);
      }

      // ============================================================
      // AFK MENTION CHECK - Jika ada mention ke user yang AFK
      // ============================================================
      const mentionedJids = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
      for (const mentionedJid of mentionedJids) {
        const mentionedAfk = await db.getUserAfk(mentionedJid);
        if (mentionedAfk) {
          const awayDuration = durationLabel(Date.now() - mentionedAfk.time);
          await sock.sendMessage(chatId, {
            text: `💤 *@${mentionedJid.split('@')[0]} sedang AFK!*\nAlasan: _"${mentionedAfk.reason}"_\nSudah pergi: *${awayDuration}*`,
            mentions: [mentionedJid]
          });
        }
      }

      // ============================================================
      // ACTIVE GAME ANSWER CHECK (Kuis, Tebak Kata, Tebak Angka)
      // ============================================================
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
            console.log(`🎯 [GAME MENANG] ${pushName} jawab benar: "${evalResult.answer}" (+${pointsAwarded} Poin)`);

            let bonusText = '';
            if (evalResult.type === 'tebakangka') bonusText = `🔢 Percobaan: *${evalResult.attempts || 1}x*\n`;

            await sock.sendMessage(chatId, {
              text: `🎉 *JAWABAN BENAR, SELAMAT!*\n\n👤 Pemenang: @${senderPhone} (${pushName})\n✅ Jawaban: *${evalResult.answer.toUpperCase()}*\n${bonusText}🎁 Hadiah: *+${pointsAwarded} Poin*\n💰 Total Poin: *${updatedPoints} Poin*\n\n_Ketik !kuis, !tebakkata, atau !tebakangka untuk ronde berikutnya!_`,
              mentions: [senderJid]
            }, { quoted: msg });

            // Level up notification
            const settings = await db.getChatSettings(chatId).catch(() => ({}));
            if (settings.levelNotif) {
              const milestones = [50, 100, 200, 500, 1000];
              const prevPoints = updatedPoints - pointsAwarded;
              for (const m of milestones) {
                if (prevPoints < m && updatedPoints >= m) {
                  await sock.sendMessage(chatId, {
                    text: `🏆 *PENCAPAIAN BARU!*\n@${senderPhone} berhasil meraih *${m} Poin* total! Luar biasa! 🎊`,
                    mentions: [senderJid]
                  });
                  break;
                }
              }
            }
            return;
          } else if (evalResult && evalResult.isNumberGame && evalResult.hint) {
            await sock.sendMessage(chatId, {
              text: `${evalResult.hint}\n_(Percobaan ke-${evalResult.attempts})_`
            }, { quoted: msg });
            return;
          } else if (body.toLowerCase().startsWith('!jawab ')) {
            await sock.sendMessage(chatId, {
              text: `❌ Jawaban *"${answerAttempt}"* masih belum tepat. Coba lagi atau ketik *!nyerah*!`
            }, { quoted: msg });
            return;
          }
        }
      }

      // ============================================================
      // COMMAND CHECK
      // ============================================================
      if (!body.startsWith(CONFIG.BOT.PREFIX)) return;

      const args = body.slice(CONFIG.BOT.PREFIX.length).trim().split(/\s+/);
      const command = (args.shift() || '').toLowerCase();
      const fullText = args.join(' ');

      console.log(`⚡ [CMD] !${command} | Param: "${fullText}" | Oleh: ${pushName} (${senderPhone} | ${roleLabel})`);

      if (chatSettings.logActivity) {
        console.log(`📋 [ACTIVITY] ${getLogTimestamp()} | ${chatId} | ${pushName} (${senderPhone}) -> !${command} ${fullText}`.trim());
      }

      // Maintenance mode gate (only Admin/Officer can run commands)
      if (chatSettings.maintenanceMode && command !== 'login' && command !== 'status' && command !== 'ping') {
        const canBypass = await db.isUserOfficerOrAdmin(senderJid);
        if (!canBypass) {
          await sock.sendMessage(chatId, {
            text: `🛠️ *MODE MAINTENANCE AKTIF*\n\nBot sementara hanya dapat digunakan oleh Admin/Officer. Silakan coba lagi nanti!`
          }, { quoted: msg });
          return;
        }
      }

      // Enforce aiMode & gameMode settings
      const AI_COMMANDS = ['ai', 'tanya', 'ringkas', 'summarize'];
      if (AI_COMMANDS.includes(command) && !chatSettings.aiMode) {
        await sock.sendMessage(chatId, {
          text: `🤖 *Mode AI sedang dinonaktifkan* di chat ini.\nAdmin/Officer dapat mengaktifkan dengan \`!setting aiMode on\`.`
        }, { quoted: msg });
        return;
      }
      const GAME_COMMANDS = ['kuis', 'tebakkata', 'tebakangka', 'catur', 'chess', 'uno', 'tod', 'truth', 'dare'];
      if (GAME_COMMANDS.includes(command) && !chatSettings.gameMode) {
        await sock.sendMessage(chatId, {
          text: `🎮 *Mode Game sedang dinonaktifkan* di chat ini.\nAdmin/Officer dapat mengaktifkan dengan \`!setting gameMode on\`.`
        }, { quoted: msg });
        return;
      }

      // Japri-only commands
      const JAPRI_ONLY_COMMANDS = ['login', 'claimvip', 'buyvip', 'profile', 'poin', 'me', 'broadcast', 'bc'];
      if (isGroup && JAPRI_ONLY_COMMANDS.includes(command)) {
        console.log(`⚠️ [CMD REJECT] !${command} dicoba di grup oleh ${pushName}`);
        await sock.sendMessage(chatId, {
          text: `⚠️ *Demi keamanan, privasi, dan kenyamanan grup, perintah \`!${command}\` WAJIB digunakan via Chat Pribadi (Japri) langsung ke Bot 7AI!*`
        }, { quoted: msg });
        return;
      }

      // ============================================================
      // COMMAND ROUTER
      // ============================================================
      switch (command) {

        // ----------------------------------------------------------
        // MENU & HELP
        // ----------------------------------------------------------
        case 'menu':
        case 'help': {
          const vipLabel = CONFIG.VIP_LABELS[user.vipType] || 'Reguler';
          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          const limitDisplay = maxLimit === Infinity ? 'Unlimited (∞)' : `${user.aiUsedToday}/${maxLimit}`;

          const menuText =
`✨ *7A INTELLIGENCE (7AI) v3.0* ✨
Halo, *${pushName}*! 👋

👤 *PROFIL KAMU:*
• Nama: *${pushName}*
• Role: *${roleLabel}*
• Status VIP: *${vipLabel}*
• Poin: *${user.points || 0} Poin*
• Limit AI: *${limitDisplay}*

────────────────────────────
🤖 *AI & UTILITAS*
• \`!ai <pertanyaan>\` : Tanya AI (${CONFIG.AI.MODEL})
• \`!ringkas <teks>\` : Ringkas materi pelajaran jadi poin penting
• \`!aimodel\` : Cek status provider AI (Groq + NVIDIA NIM)
• \`!pomodoro [belajar] [istirahat]\` : Timer fokus belajar otomatis
• \`!hitung <rumus>\` : Kalkulator cepat
• \`!motivasi\` / \`!animequote\` : Kata mutiara & motivasi
• \`!zodiak <nama>\` : Cek karakter zodiak & tips belajar
• \`!dadu\` / \`!koin\` : Lempar dadu & koin keberuntungan

🎨 *MEDIA & STIKER BERSUARA*
• \`!sticker\` / \`!s\` : Buat stiker gambar/GIF/video
• \`!stikeraudio\` / \`!saudio\` / \`!stickersound\` : Buat **Stiker Audio** *Native WhatsApp*!
  - Reply audio/voice note (opsional + teks label): \`!stikeraudio [label]\`
  - Reply video pendek: \`!stikeraudio\` atau \`!sticker\`
  - Reply audio sambil lampirkan gambar/video/GIF: \`!stikeraudio\`
  - Reply gambar/video + URL audio/MyInstants: \`!stikeraudio https://...\`
• Metadata Paket: *KaProject Labs | 7AI*

🔥 *STREAK HARIAN*
• \`!daily\` / \`!claim\` : Klaim streak & bonus poin harian
• \`!streak\` : Cek streak & jumlah freeze kamu
• \`!streaktop\` : Papan peringkat streak tertinggi
• \`!belifreeze\` : Beli 1 Streak Freeze (30 Poin)

🆕 *FITUR BARU KELAS*
• \`!poll <tanya> | <opsi1> | <opsi2>\` : Buat polling WhatsApp
• \`!note add <judul> | <isi>\` : Simpan catatan grup
• \`!note list\` / \`!note get <judul>\` / \`!note del <judul>\`
• \`!status\` / \`!ping\` : Cek status bot, cache & database

🎭 *MOOD TRACKER*
• \`!mood <perasaan> [catatan]\` : Catat mood harianmu
• \`!moodlog\` : Riwayat 10 catatan mood terakhir
• \`!moodsummary\` : Statistik & grafik mood 7 hari

🎮 *MINI-GAME & KESERUAN*
• \`!kuis\` : Kuis pelajaran SMP (+10 Poin)
• \`!tebakkata\` : Tebak kata (+10 Poin)
• \`!tebakangka\` : Tebak angka 1-100 (+15 Poin)
• \`!catur <mulai/gabung/board>\` : Catur teks 2 pemain
• \`!uno <mulai/join/deal/cards/play/draw>\` : UNO Multiplayer 🃏
• \`!jawab <tebakan>\` : Jawab kuis/tebak kata
• \`!nyerah\` : Menyerah + lihat jawaban
• \`!gombal [@user]\` : Gombal kocak ala pelajar
• \`!tod\` / \`!truth\` / \`!dare\` : Truth or Dare

🐧 *SEVNIX UNIX SHELL*
• \`!sevnix\` / \`!sh <cmd>\` : Simulasi Linux shell
• Coba: \`!sh neofetch\`, \`!sh ls\`, \`!sh cat readme.txt\`

📚 *INFO AKADEMIK KELAS 7A*
• \`!jadwal\` : Jadwal mata pelajaran
• \`!tugas\` / \`!pr\` : Daftar tugas/PR
• \`!kas\` : Laporan keuangan kas kelas
• \`!absen <Hadir/Sakit/Izin>\` : Absensi digital
• \`!cekabsen\` : Rekap absensi hari ini

📢 *SOSIAL & KOMUNITAS*
• \`!afk <alasan>\` : Set status AFK
• \`!ingat <menit> <pesan>\` : Pasang pengingat
• \`!top\` / \`!leaderboard\` : Papan skor poin
• \`!tagall <pesan>\` : Tag semua anggota grup

💎 *VIP & AKUN (Khusus Japri)*
• \`!profile\` : Detail akun & limit AI
• \`!claimvip\` : Tukar 100 Poin → Real VIP 💎
• \`!buyvip\` : Info Fast-Track VIP (GoPay)
• \`!broadcast <pesan>\` : Kirim pengumuman kelas

⚙️ *PENGATURAN & INFO*
• \`!setting [sub]\` : Panel pengaturan grup
• \`!about\` : Tentang 7AI & lisensi GPL-3.0
• \`!gpl\` : Teks lengkap lisensi GPL-3.0

🛡️ *OFFICER & ADMIN*
• \`!setjadwal\`, \`!settugas\`, \`!setkas\` : Update info kelas
• \`!resetabsen\` : Reset absensi harian
• \`!login <user> <pass>\` : Auth Admin (Japri)
• \`!setgroup\` : Daftarkan grup ini
• \`!listgroup\` / \`!delgroup\` : Kelola multi-grup
• \`!setrole <nomor_wa> <role>\` : Ubah role user
• \`!setvip <nomor_wa> <hari>\` : Beri VIP Fast-Track
• \`!addpoint <nomor_wa> <jml>\` : Tambah poin
• \`!banned\` / \`!unban <nomor_wa>\` : Blokir/buka blokir
• \`!resetlimit\` : Reset limit AI manual
• \`!acc <id>\` / \`!reject <id>\` : Approval broadcast
────────────────────────────
${CONFIG.COPYRIGHT.TEXT}`;

          await sock.sendMessage(chatId, { text: menuText }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // ABOUT & GPL
        // ----------------------------------------------------------
        case 'about':
        case 'info': {
          await sock.sendMessage(chatId, { text: ABOUT_TEXT }, { quoted: msg });
          break;
        }

        case 'gpl':
        case 'license':
        case 'lisensi': {
          await sock.sendMessage(chatId, { text: GPL3_TEXT }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // STICKER MAKER (Static + Animated + Watermark)
        // !sticker / !s / !stiker  - reply image, GIF, or video
        // ----------------------------------------------------------
        case 'sticker':
        case 's':
        case 'stiker':
        case 'stickersound':
        case 'stickersuara':
        case 'stikeraudio':
        case 'stickeraudio':
        case 'saudio':
        case 'audiosticker':
        case 'ssound': {
          const isDirectImage   = msg.message?.imageMessage;
          const isDirectVideo   = msg.message?.videoMessage;
          const isDirectAudio   = msg.message?.audioMessage;
          const isDirectGif     = Boolean(isDirectVideo?.gifPlayback);
          const quotedCtx       = msg.message?.extendedTextMessage?.contextInfo;
          const isQuotedImage   = quotedCtx?.quotedMessage?.imageMessage;
          const isQuotedVideo   = quotedCtx?.quotedMessage?.videoMessage;
          const isQuotedAudio   = quotedCtx?.quotedMessage?.audioMessage;
          const isQuotedSticker = quotedCtx?.quotedMessage?.stickerMessage;

          const hasVisualMedia = Boolean(isDirectImage || isDirectVideo || isQuotedImage || isQuotedVideo || isQuotedSticker);
          const hasAudioMedia = Boolean(isDirectAudio || isQuotedAudio);
          const hasMedia = hasVisualMedia || hasAudioMedia;

          if (!hasMedia) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\n\nKirim atau reply:\n• 🖼️ *Gambar* → Stiker statis\n• 🎞️ *GIF / Video* → Stiker bergerak\n• 🔊 *Stiker Audio (\`!stikeraudio\` / \`!saudio\`)*:\n  - Reply **audio / voice note** (bisa tambah label: \`!stikeraudio Keren!\`)\n  - Reply **video pendek** dengan \`!stikeraudio\` / \`!sticker\`\n  - Lampirkan **gambar/video** sambil reply **audio**\n  - Reply gambar/video + URL HTTPS/MyInstants: \`!stikeraudio https://...\`\n\n_Semua stiker otomatis diberi paket EXIF KaProject Labs & 7AI!_`
            }, { quoted: msg });
            return;
          }

          try {
            await sock.sendMessage(chatId, { text: `⏳ Memproses stiker (*KaProject Labs | 7AI*)...` }, { quoted: msg });

            const wantsSoundSticker = [
              'stickersound', 'stickersuara', 'stikeraudio',
              'stickeraudio', 'saudio', 'audiosticker', 'ssound'
            ].includes(command);
            const audioUrlArg = args.find((a) => /^https:\/\//i.test(a));
            const audioLabel = args.filter((a) => !/^https:\/\//i.test(a)).join(' ').trim().slice(0, 28) || 'STIKER AUDIO';
            const escapeXml = (s: string) => s
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;')
              .replace(/'/g, '&apos;');

            // 1. Download visual media jika ada; jika audio-only buat cover 512x512 otomatis
            let targetMediaMsg = msg;
            let mediaBuffer: Buffer;
            if (hasVisualMedia) {
              if (!isDirectImage && !isDirectVideo && (isQuotedImage || isQuotedVideo || isQuotedSticker)) {
                targetMediaMsg = {
                  key: {
                    remoteJid: chatId,
                    id: quotedCtx.stanzaId,
                    participant: quotedCtx.participant
                  },
                  message: quotedCtx.quotedMessage
                };
              }
              mediaBuffer = await downloadMediaMessage(targetMediaMsg, 'buffer', {},
                { logger, reuploadRequest: sock.updateMediaMessage }) as Buffer;
            } else {
              const svgCover = `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="50%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0d9488"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="72" fill="url(#bg)"/>
  <circle cx="256" cy="215" r="98" fill="rgba(255,255,255,0.12)" stroke="#5eead4" stroke-width="6"/>
  <rect x="195" y="182" width="46" height="66" rx="8" fill="#f8fafc"/>
  <polygon points="232,182 288,148 288,282 232,248" fill="#f8fafc"/>
  <path d="M306,184 Q326,215 306,246" fill="none" stroke="#5eead4" stroke-width="10" stroke-linecap="round"/>
  <path d="M324,162 Q358,215 324,268" fill="none" stroke="#99f6e4" stroke-width="8" stroke-linecap="round"/>
  <rect x="86" y="346" width="340" height="62" rx="31" fill="rgba(15,23,42,0.55)"/>
  <text x="256" y="387" font-family="Arial, sans-serif" font-size="28" font-weight="bold" fill="#f8fafc" text-anchor="middle">${escapeXml(audioLabel)}</text>
  <text x="256" y="454" font-family="Arial, sans-serif" font-size="20" fill="#cbd5e1" text-anchor="middle">7AI • KaProject Labs</text>
</svg>`;
              mediaBuffer = await sharp(Buffer.from(svgCover)).png().toBuffer();
            }

            // ── EXIF Metadata Injector (Sticker Pack Name & Publisher ala Sticker.ly) ──
            const addExifMetadata = (webpBuffer, packName = 'KaProject Labs', publisher = '7AI') => {
              try {
                const json = {
                  'sticker-pack-id': 'com.kaprojectlabs.7ai.' + Date.now(),
                  'sticker-pack-name': packName,
                  'sticker-pack-publisher': publisher,
                  'emojis': ['🤖', '✨']
                };
                const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
                const exifAttr = Buffer.from([
                  0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00,
                  0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
                  0x00, 0x00, 0x16, 0x00, 0x00, 0x00
                ]);
                exifAttr.writeUInt32LE(jsonBuf.length, 14);
                const exifPayload = Buffer.concat([exifAttr, jsonBuf]);

                const exifHeader = Buffer.from('EXIF');
                const exifChunkSize = Buffer.alloc(4);
                exifChunkSize.writeUInt32LE(exifPayload.length, 0);
                const padding = (exifPayload.length % 2 !== 0) ? Buffer.from([0x00]) : Buffer.alloc(0);
                const fullExifChunk = Buffer.concat([exifHeader, exifChunkSize, exifPayload, padding]);

                if (webpBuffer.toString('ascii', 0, 4) !== 'RIFF' || webpBuffer.toString('ascii', 8, 12) !== 'WEBP') {
                  return webpBuffer;
                }

                let modifiedBuffer = Buffer.from(webpBuffer);
                if (modifiedBuffer.toString('ascii', 12, 16) === 'VP8X') {
                  modifiedBuffer[20] |= 0x08; // set EXIF flag
                } else {
                  const vp8xHeader = Buffer.from('VP8X');
                  const vp8xChunkSize = Buffer.alloc(4);
                  vp8xChunkSize.writeUInt32LE(10, 0);
                  const vp8xPayload = Buffer.alloc(10);
                  vp8xPayload[0] = 0x08;
                  vp8xPayload.writeUIntLE(511, 4, 3);
                  vp8xPayload.writeUIntLE(511, 7, 3);
                  const vp8xChunk = Buffer.concat([vp8xHeader, vp8xChunkSize, vp8xPayload]);
                  modifiedBuffer = Buffer.concat([
                    modifiedBuffer.subarray(0, 12),
                    vp8xChunk,
                    modifiedBuffer.subarray(12)
                  ]);
                }

                const newRiffSize = modifiedBuffer.length - 8 + fullExifChunk.length;
                const result = Buffer.concat([modifiedBuffer, fullExifChunk]);
                result.writeUInt32LE(newRiffSize, 4);
                return result;
              } catch (e) {
                console.warn('[EXIF INJECT] Gagal sematkan EXIF:', e.message);
                return webpBuffer;
              }
            };

            const isAnimated = Boolean(
              isDirectGif ||
              isDirectVideo ||
              isQuotedVideo ||
              quotedCtx?.quotedMessage?.videoMessage?.gifPlayback
            );
            let audioBuffer: Buffer | null = null;
            if (isDirectAudio) {
              try {
                audioBuffer = await downloadMediaMessage(msg, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage }) as Buffer;
              } catch (e: any) { console.warn('Gagal unduh audio langsung:', e?.message || e); }
            } else if (isQuotedAudio) {
              const audioTarget = {
                key: {
                  remoteJid: chatId,
                  id: quotedCtx.stanzaId,
                  participant: quotedCtx.participant
                },
                message: quotedCtx.quotedMessage
              };
              try {
                audioBuffer = await downloadMediaMessage(audioTarget, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage }) as Buffer;
              } catch (e: any) { console.warn('Gagal unduh audio balasan:', e?.message || e); }
            }

            // ── NATIVE WHATSAPP SOUND STICKER (protobuf field 134 + EXIF 0x5741) ──
            const hasAnyAudioSource = Boolean(audioBuffer && audioBuffer.length > 0) || Boolean(audioUrlArg);
            const canUseNativeSound = (
              (isDirectVideo || isQuotedVideo) ||
              hasAnyAudioSource ||
              wantsSoundSticker
            );

            if (canUseNativeSound && (isDirectVideo || isQuotedVideo || hasAnyAudioSource)) {
              const tmpId = randomBytes(6).toString('hex');
              const tmpFiles: string[] = [];
              try {
                const srcExt = (isDirectVideo || isQuotedVideo)
                  ? ((msg.message?.videoMessage?.mimetype || targetMediaMsg.message?.videoMessage?.mimetype || 'video/mp4').includes('webm') ? '.webm' : '.mp4')
                  : (isQuotedSticker ? '.webp' : '.png');
                const tmpVisualPath = path.resolve(tmpdir(), `7ai_ss_vis_${tmpId}${srcExt}`);
                await writeFile(tmpVisualPath, mediaBuffer);
                tmpFiles.push(tmpVisualPath);

                let tmpAudioPath: string | undefined;
                if (audioBuffer && audioBuffer.length > 0) {
                  const audioMime = (
                    isDirectAudio?.mimetype ||
                    isQuotedAudio?.mimetype ||
                    'audio/ogg'
                  ).toLowerCase();
                  const audExt = audioMime.includes('ogg') || audioMime.includes('opus')
                    ? '.ogg'
                    : audioMime.includes('mp4') || audioMime.includes('m4a') || audioMime.includes('aac')
                      ? '.m4a'
                      : audioMime.includes('wav')
                        ? '.wav'
                        : audioMime.includes('webm')
                          ? '.webm'
                          : '.mp3';
                  tmpAudioPath = path.resolve(tmpdir(), `7ai_ss_aud_${tmpId}${audExt}`);
                  await writeFile(tmpAudioPath, audioBuffer);
                  tmpFiles.push(tmpAudioPath);
                }

                const sent = await sendSoundSticker(sock, chatId, {
                  filePath: tmpVisualPath,
                  audioPath: tmpAudioPath,
                  audioUrl: !tmpAudioPath ? audioUrlArg : undefined,
                  useVideoAudio: Boolean(!tmpAudioPath && !audioUrlArg && (isDirectVideo || isQuotedVideo)),
                  packName: 'KaProject Labs',
                  publisher: '7AI',
                  emojis: ['🔊'],
                  quoted: msg,
                  logger
                });

                if (sent.hasAudio) {
                  console.log(`🔊 [SOUND STICKER] Native sound sticker terkirim (webp=${(sent.webpBytes / 1024).toFixed(1)}KB, ogg=${(sent.audioBytes / 1024).toFixed(1)}KB, ${sent.audioSeconds}s) untuk ${pushName}`);
                } else {
                  console.log(`🎨 [STICKER] Video tanpa trek audio, terkirim sebagai stiker animasi biasa untuk ${pushName}`);
                }
                break;
              } catch (soundErr: any) {
                const errMsg = soundErr?.message || String(soundErr);
                console.error('[SOUND STICKER ERROR]', errMsg);
                const hint = /ENOENT|ffmpeg|ffprobe/i.test(errMsg)
                  ? '\n\n💡 Pastikan `ffmpeg` & `ffprobe` terinstall di server (`sudo apt install -y ffmpeg`).'
                  : '';
                await sock.sendMessage(chatId, {
                  text: `❌ Gagal membuat **Stiker Audio Native**:\n\`${errMsg}\`${hint}\n\n_Tidak mengirim VN terpisah agar file tidak korup._`
                }, { quoted: msg });
                break;
              } finally {
                for (const fp of tmpFiles) {
                  try { await unlink(fp); } catch {}
                }
              }
            }

            let stickerBuffer;

            if (isAnimated) {
              // ── ANIMATED path (tanpa audio): FFmpeg ke WebP valid ──
              const tmpId = randomBytes(6).toString('hex');
              const mimeType = (isDirectVideo || isQuotedVideo)
                ? (msg.message?.videoMessage?.mimetype || targetMediaMsg.message?.videoMessage?.mimetype || 'video/mp4')
                : 'image/gif';
              const ext = mimeType.includes('webm') ? '.webm' : mimeType.includes('gif') ? '.gif' : '.mp4';

              const tmpInFull = path.resolve(tmpdir(), `7ai_in_${tmpId}${ext}`);
              const tmpOut    = path.resolve(tmpdir(), `7ai_out_${tmpId}.webp`);

              await writeFile(tmpInFull, mediaBuffer);

              try {
                await new Promise((resolve, reject) => {
                  ffmpeg()
                    .input(tmpInFull)
                    .outputOptions([
                      '-t', '10',
                      '-vcodec', 'libwebp',
                      '-vf', 'fps=10,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
                      '-q:v', '60',
                      '-loop', '0',
                      '-preset', 'default',
                      '-an'
                    ])
                    .output(tmpOut)
                    .on('end', resolve)
                    .on('error', reject)
                    .run();
                });

                const rawWebp = await readFile(tmpOut);
                stickerBuffer = addExifMetadata(rawWebp, 'KaProject Labs', '7AI');
              } finally {
                try { await unlink(tmpInFull); } catch {}
                try { await unlink(tmpOut); } catch {}
              }
            } else {
              // ── STATIC path: Sharp clean resize + EXIF Metadata Paket Stiker ──
              const rawWebp = await sharp(mediaBuffer)
                .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                .webp({ quality: 80 })
                .toBuffer();

              stickerBuffer = addExifMetadata(rawWebp, 'KaProject Labs', '7AI');
            }

            // Kirim Stiker biasa (Statis atau Animasi tanpa audio)
            await sock.sendMessage(chatId, { sticker: stickerBuffer }, { quoted: msg });

            console.log(`🎨 [STICKER] Berhasil dikirim (${(stickerBuffer.length / 1024).toFixed(1)} KB) untuk ${pushName} (${senderPhone})`);

          } catch (err) {
            console.error(`[STICKER ERROR]`, err);
            await sock.sendMessage(chatId, { text: `❌ Gagal membuat stiker: ${err.message}` }, { quoted: msg });
          }
          break;
        }

        // ----------------------------------------------------------
        // MOOD TRACKER  !mood <emoji/kata> [catatan]
        // !moodlog  - lihat riwayat mood hari ini
        // !moodsummary - ringkasan mood seminggu
        // ----------------------------------------------------------
        case 'mood': {
          const MOOD_MAP = {
            'senang':    { emoji: '😄', label: 'Senang',     score: 5 },
            'happy':     { emoji: '😄', label: 'Senang',     score: 5 },
            'bahagia':   { emoji: '😊', label: 'Bahagia',    score: 5 },
            'semangat':  { emoji: '🔥', label: 'Semangat',   score: 5 },
            'biasa':     { emoji: '😐', label: 'Biasa Aja',  score: 3 },
            'oke':       { emoji: '🙂', label: 'Oke',        score: 3 },
            'bosan':     { emoji: '😑', label: 'Bosan',      score: 2 },
            'lelah':     { emoji: '😴', label: 'Lelah',      score: 2 },
            'capek':     { emoji: '😮‍💨', label: 'Capek',   score: 2 },
            'sedih':     { emoji: '😢', label: 'Sedih',      score: 1 },
            'sad':       { emoji: '😢', label: 'Sedih',      score: 1 },
            'marah':     { emoji: '😡', label: 'Marah',      score: 1 },
            'stress':    { emoji: '😤', label: 'Stress',     score: 1 },
            'takut':     { emoji: '😨', label: 'Takut',      score: 2 },
            'kecewa':    { emoji: '😞', label: 'Kecewa',     score: 1 },
            'excited':   { emoji: '🤩', label: 'Excited',    score: 5 },
            'bangga':    { emoji: '🥹', label: 'Bangga',     score: 5 },
          };

          const moodKey  = args[0]?.toLowerCase();
          const note     = args.slice(1).join(' ');
          const moodInfo = MOOD_MAP[moodKey];

          if (!moodKey || !moodInfo) {
            const list = Object.entries(MOOD_MAP).map(([k,v]) => `${v.emoji} \`${k}\``).join('  ');
            await sock.sendMessage(chatId, {
              text: `🎭 *MOOD TRACKER*\n\nCatat perasaanmu sekarang!\nFormat: \`!mood <perasaan> [catatan opsional]\`\n\n📋 *Pilihan Mood:*\n${list}\n\n📝 Contoh:\n• \`!mood senang Dapat nilai 100!\`\n• \`!mood lelah PR banyak banget\`\n\n📊 Lihat riwayat: \`!moodlog\`\n📈 Ringkasan seminggu: \`!moodsummary\``
            }, { quoted: msg });
            break;
          }

          const cfg = await db.getConfig();
          if (!cfg.moodLogs) cfg.moodLogs = {};
          if (!cfg.moodLogs[senderJid]) cfg.moodLogs[senderJid] = [];

          const entry = {
            timestamp: Date.now(),
            mood:      moodInfo.label,
            emoji:     moodInfo.emoji,
            score:     moodInfo.score,
            note:      note || null
          };
          cfg.moodLogs[senderJid].push(entry);

          // Keep last 50 entries per user
          if (cfg.moodLogs[senderJid].length > 50) {
            cfg.moodLogs[senderJid] = cfg.moodLogs[senderJid].slice(-50);
          }
          await db.updateConfig({ moodLogs: cfg.moodLogs });

          const responses = {
            5: [`Wah, keren! Semoga terus semangat ya! 💪`, `Mantap! Mood bagus bikin hari makin produktif 🌟`, `Yes! Terus jaga energi positif itu! ✨`],
            3: [`Oke-oke, santai dulu aja! 😎`, `Normal itu juga bagus kok, tetap jalani hari dengan penuh! 🙂`],
            2: [`Istirahat sebentar boleh, nanti balik lagi lebih segar 😴`, `Eh, cape-cape gini juga wajar. Semangat ya! 💪`],
            1: [`Semangat! Semua masalah pasti ada solusinya 🌈`, `Sabar ya, 7AI selalu ada buat dengerin! 🤗`, `Tenang, habis hujan pasti ada pelangi ✨`]
          };
          const rArr = responses[moodInfo.score] || responses[3];
          const randomResp = rArr[Math.floor(Math.random() * rArr.length)];

          await sock.sendMessage(chatId, {
            text: `${moodInfo.emoji} *Mood tercatat!*\n\n👤 *${pushName}*\n🎭 Perasaan: *${moodInfo.label}*\n⭐ Skor: *${moodInfo.score}/5*${note ? `\n📝 Catatan: _${note}_` : ''}\n🕐 Waktu: *${formatJakartaTime()}*\n\n💬 ${randomResp}\n\n_Ketik \`!moodlog\` untuk lihat riwayat_`
          }, { quoted: msg });
          console.log(`🎭 [MOOD] ${pushName} → ${moodInfo.label} (${moodInfo.score}/5)`);
          break;
        }

        case 'moodlog': {
          const cfg = await db.getConfig();
          const logs = cfg.moodLogs?.[senderJid] || [];

          if (logs.length === 0) {
            await sock.sendMessage(chatId, {
              text: `📋 *MOOD LOG*\n\nKamu belum pernah mencatat mood!\nKetik \`!mood <perasaan>\` untuk mulai.`
            }, { quoted: msg });
            break;
          }

          // Last 10 entries
          const recent = logs.slice(-10).reverse();
          const lines = recent.map((e, i) => {
            const d = new Date(e.timestamp).toLocaleString('id-ID', { timeZone: CONFIG.BOT.TIMEZONE, dateStyle: 'short', timeStyle: 'short' });
            return `${i + 1}. ${e.emoji} *${e.mood}* (${e.score}/5)${e.note ? ` — _${e.note}_` : ''}\n   🕐 ${d}`;
          }).join('\n\n');

          await sock.sendMessage(chatId, {
            text: `📋 *MOOD LOG — ${pushName}*\n_(10 catatan terakhir)_\n\n${lines}\n\n📈 Ringkasan seminggu: \`!moodsummary\``
          }, { quoted: msg });
          break;
        }

        case 'moodsummary': {
          const cfg = await db.getConfig();
          const logs = cfg.moodLogs?.[senderJid] || [];

          if (logs.length === 0) {
            await sock.sendMessage(chatId, {
              text: `📊 Belum ada data mood. Ketik \`!mood <perasaan>\` untuk mulai!`
            }, { quoted: msg });
            break;
          }

          const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
          const weekLogs = logs.filter(e => e.timestamp >= weekAgo);
          if (weekLogs.length === 0) {
            await sock.sendMessage(chatId, { text: `📊 Belum ada mood log dalam 7 hari terakhir.` }, { quoted: msg });
            break;
          }

          const avg = (weekLogs.reduce((s, e) => s + e.score, 0) / weekLogs.length).toFixed(1);
          const freq: Record<string, number> = {};
          weekLogs.forEach(e => { freq[e.mood] = (freq[e.mood] || 0) + 1; });
          const sorted = Object.entries(freq).sort((a, b) => Number(b[1]) - Number(a[1]));
          const topMoods = sorted.slice(0, 3).map(([m, c]) => `• ${m}: ${c}x`).join('\n');

          const bar = ['😤', '😕', '😐', '🙂', '😄'];
          const barEmoji = bar[Math.round(parseFloat(avg)) - 1] || '😐';
          const moodBar = Array.from({ length: 5 }, (_, i) =>
            i < Math.round(parseFloat(avg)) ? '🟩' : '⬜'
          ).join('');

          await sock.sendMessage(chatId, {
            text: `📊 *MOOD SUMMARY — ${pushName}*\n_(7 Hari Terakhir)_\n\n${barEmoji} *Rata-rata Mood:* ${avg}/5\n${moodBar}\n\n📋 *Total Catatan:* ${weekLogs.length}x\n\n🏆 *Mood Terbanyak:*\n${topMoods}\n\n_Terus jaga mood positif ya! 💪_`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // FITUR BARU: KALKULATOR ZODIAK & RAMALAN SANTUN
        // ----------------------------------------------------------
        case 'zodiak': {
          const zodiakData = {
            capricorn: { name: 'Capricorn (22 Des - 19 Jan)', sifat: 'Disiplin, bertanggung jawab, dan pekerja keras', warna: 'Cokelat & Hitam', angka: '4, 8, 13', saran: 'Jangan terlalu memaksakan diri, istirahat itu perlu!' },
            aquarius: { name: 'Aquarius (20 Jan - 18 Feb)', sifat: 'Kreatif, mandiri, dan suka mencoba hal baru', warna: 'Biru Langit & Perak', angka: '7, 11, 22', saran: 'Ide besarmu butuh eksekusi nyata, mulailah langkah kecil!' },
            pisces: { name: 'Pisces (19 Feb - 20 Mar)', sifat: 'Empatis, penuh imajinasi, dan setia kawan', warna: 'Hijau Laut & Ungu', angka: '3, 9, 12', saran: 'Percayai intuisimu tapi tetap rasional dalam tugas kelas!' },
            aries: { name: 'Aries (21 Mar - 19 Apr)', sifat: 'Penuh energi, berani, dan suka tantangan', warna: 'Merah Terang', angka: '1, 9, 10', saran: 'Fokuskan energimu ke belajar sebelum mulai bermain game!' },
            taurus: { name: 'Taurus (20 Apr - 20 Mei)', sifat: 'Sabar, setia, dan menyukai kenyamanan', warna: 'Hijau Daun & Merah Muda', angka: '2, 6, 14', saran: 'Jangan gampang menunda PR, selesaikan sekarang agar akhir pekan tenang!' },
            gemini: { name: 'Gemini (21 Mei - 20 Jun)', sifat: 'Komunikatif, cerdas, dan mudah bergaul', warna: 'Kuning & Oranye', angka: '5, 14, 23', saran: 'Fokus pada satu hal dulu agar hasil belajarmu maksimal!' },
            cancer: { name: 'Cancer (21 Jun - 22 Jul)', sifat: 'Penyayang, perhatian, dan sangat menghargai teman', warna: 'Putih & Perak', angka: '2, 7, 20', saran: 'Jaga mood-mu dengan mendengarkan musik santai sepulang sekolah!' },
            leo: { name: 'Leo (23 Jul - 22 Ags)', sifat: 'Percaya diri, berjiwa pemimpin, dan hangat', warna: 'Emas & Oranye Cerah', angka: '1, 5, 19', saran: 'Gunakan jiwa kepemimpinanmu untuk membimbing teman di kelompok!' },
            virgo: { name: 'Virgo (23 Ags - 22 Sep)', sifat: 'Teliti, rapi, dan teratur dalam segala hal', warna: 'Abu-abu & Cokelat Muda', angka: '5, 14, 27', saran: 'Tidak ada yang sempurna, bersyukurlah atas setiap proses belajarmu!' },
            libra: { name: 'Libra (23 Sep - 22 Okt)', sifat: 'Adil, cinta damai, dan suka keharmonisan', warna: 'Biru Muda & Pink', angka: '6, 15, 24', saran: 'Ambil keputusan dengan tegas, jangan ragu melangkah!' },
            scorpio: { name: 'Scorpio (23 Okt - 21 Nov)', sifat: 'Gigih, berpendirian kuat, dan setia', warna: 'Merah Gelap & Hitam', angka: '8, 11, 18', saran: 'Buka hatimu untuk kolaborasi baru di kelas!' },
            sagittarius: { name: 'Sagittarius (22 Nov - 21 Des)', sifat: 'Optimis, suka kebebasan, dan humoris', warna: 'Ungu & Biru Tua', angka: '3, 9, 21', saran: 'Pertahankan antusiasmemu dalam mempelajari pelajaran baru!' }
          };

          const inputZodiak = args[0]?.toLowerCase();
          if (!inputZodiak || !zodiakData[inputZodiak]) {
            const listZodiak = Object.keys(zodiakData).map(k => `\`${k}\``).join(', ');
            await sock.sendMessage(chatId, {
              text: `🔮 *7AI ZODIAK & KARAKTER*\n\nKetahui karakter dan tips harianmu!\nFormat: \`!zodiak <nama_zodiak>\`\n\n📋 *Daftar Zodiak:*\n${listZodiak}\n\n*Contoh:* \`!zodiak taurus\` atau \`!zodiak leo\``
            }, { quoted: msg });
            break;
          }

          const z = zodiakData[inputZodiak];
          await sock.sendMessage(chatId, {
            text: `✨ *KARAKTER ZODIAK — ${z.name.toUpperCase()}*\n────────────────────────────\n🌟 *Karakter:* ${z.sifat}\n🎨 *Warna Keberuntungan:* ${z.warna}\n🔢 *Angka Favorit:* ${z.angka}\n💡 *Tips Pelajar Hari Ini:*\n"${z.saran}"\n────────────────────────────\n_7A Intelligence — Tetap berusaha dan berdoa! 🚀_`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // FITUR BARU: QUOTE ANIME & MOTIVASI POPULER
        // ----------------------------------------------------------
        case 'animequote':
        case 'katabijak': {
          const quotes = [
            { quote: "Jika kamu tidak mengambil risiko, kamu tidak bisa menciptakan masa depan.", char: "Monkey D. Luffy", anime: "One Piece" },
            { quote: "Kerja keras tidak akan mengkhianati hasil, meskipun hasilnya butuh waktu untuk terlihat.", char: "Rock Lee", anime: "Naruto" },
            { quote: "Jangan pernah menyerah! Menyerah adalah hal yang paling mudah dilakukan.", char: "Asta", anime: "Black Clover" },
            { quote: "Ketakutan bukanlah hal yang buruk, itu memberitahumu di mana kelemahanmu berada.", char: "Gildarts Clive", anime: "Fairy Tail" },
            { quote: "Masa depan milik mereka yang percaya pada keindahan mimpi-mimpinya.", char: "Hinata Shoyo", anime: "Haikyuu!!" },
            { quote: "Kekuatan sejati manusia adalah kemampuan untuk mengubah diri mereka sendiri.", char: "Saitama", anime: "One Punch Man" },
            { quote: "Lebih baik gagal dalam keaslian daripada berhasil dalam tiruan.", char: "Kakashi Hatake", anime: "Naruto" },
            { quote: "Hidup ini seperti pensil yang akan habis, tapi meninggalkan tulisan indah dari kehidupan.", char: "Nami", anime: "One Piece" },
            { quote: "Bukan karena kamu bisa maka kamu mencoba, tapi karena kamu mencoba maka kamu bisa.", char: "Midoriya Izuku", anime: "My Hero Academia" },
            { quote: "Bermimpilah setinggi langit. Jika engkau jatuh, engkau akan jatuh di antara bintang-bintang.", char: "Ir. Soekarno", anime: "Pahlawan Indonesia" }
          ];

          const pick = quotes[Math.floor(Math.random() * quotes.length)];
          await sock.sendMessage(chatId, {
            text: `📜 *KATA BIJAK & INSPIRASI HARI INI*\n────────────────────────────\n_"${pick.quote}"_\n\n— *${pick.char}* (${pick.anime})\n────────────────────────────\n✨ Semangat menjalani hari dan belajarmu!`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // FITUR BARU: COIN FLIP (LEMPAR KOIN) & DICE (DADU)
        // ----------------------------------------------------------
        case 'koin':
        case 'coinflip': {
          const sisi = Math.random() < 0.5 ? '🪙 GAMBAR' : '🪙 ANGKA';
          await sock.sendMessage(chatId, {
            text: `🎲 *LEMPAR KOIN*\n\nKoin berputar di udara...\nDan hasilnya adalah: *${sisi}*!`
          }, { quoted: msg });
          break;
        }

        case 'dadu':
        case 'roll': {
          const angkaDadu = Math.floor(Math.random() * 6) + 1;
          const daduEmoji = ['⚀ 1', '⚁ 2', '⚂ 3', '⚃ 4', '⚄ 5', '⚅ 6'][angkaDadu - 1];
          await sock.sendMessage(chatId, {
            text: `🎲 *LEMPAR DADU*\n\nDadu menggelinding...\nHasil lemparan: *${daduEmoji}*!`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // AI CHAT
        // ----------------------------------------------------------
        case 'ai':
        case 'tanya': {
          if (!fullText) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\nMasukkan pertanyaanmu!\n\n*Contoh:* \`!ai Jelaskan hukum Newton 1!\``
            }, { quoted: msg });
            return;
          }

          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          if (user.aiUsedToday >= maxLimit) {
            console.log(`🚫 [AI LIMIT] ${pushName} kehabisan kuota (${user.aiUsedToday}/${maxLimit})`);
            await sock.sendMessage(chatId, {
              text: `🚫 *LIMIT AI HARIAN TERCAPAI*\n\nHalo *${pushName}*, kuota AI hari ini sudah habis (*${user.aiUsedToday}/${maxLimit}*).\n\n💡 *Cara Dapat Kuota Lebih:*\n1. Kumpulkan 100 Poin → ketik *!claimvip* (Japri) → dapat 50x/hari!\n2. VIP Fast-Track Rp2.000/2 hari → 25x/hari (ketik *!buyvip* di Japri)\n3. Kuota reset otomatis jam 00:00 WIB.`
            }, { quoted: msg });
            return;
          }

          await sock.sendMessage(chatId, {
            text: `⏳ *7AI (${CONFIG.AI.MODEL}) sedang berpikir...*`
          }, { quoted: msg });

          const aiResponse = await aiService.askAI(fullText, user);
          const currentUsage = await db.incrementAiUsage(senderJid);
          const remainingLimit = maxLimit === Infinity ? 'Unlimited (∞)' : Math.max(0, maxLimit - currentUsage);

          await sock.sendMessage(chatId, {
            text: `${aiResponse}\n\n────────────────────────────\n🤖 *7A Intelligence (${CONFIG.AI.MODEL})*\n📊 Sisa Kuota: *${remainingLimit}*\n${CONFIG.COPYRIGHT.TEXT}`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // GOMBAL
        // ----------------------------------------------------------
        case 'gombal': {
          const gombalan = games.getRandomGombal();
          const targetJid = extractTargetJid(msg, args);
          if (targetJid) {
            await sock.sendMessage(chatId, {
              text: `💘 *GOMBALAN SPESIAL UNTUK @${targetJid.split('@')[0]}* 💘\n\n"${gombalan}"\n\n_Eaaak! Dikirim oleh: ${pushName}_`,
              mentions: [targetJid]
            }, { quoted: msg });
          } else {
            await sock.sendMessage(chatId, {
              text: `💘 *GOMBALAN 7AI*\n\n"${gombalan}"\n\n_Ketik \`!gombal @teman\` untuk menggombali teman sekelasmu!_`
            }, { quoted: msg });
          }
          break;
        }

        // ----------------------------------------------------------
        // TRUTH OR DARE
        // ----------------------------------------------------------
        case 'tod': {
          const isTruth = Math.random() < 0.5;
          if (isTruth) {
            const q = games.getRandomTruth();
            await sock.sendMessage(chatId, {
              text: `🎭 *TRUTH OR DARE: TRUTH!* 🎭\n\n🤔 *Pertanyaan Jujur:*\n"${q}"\n\n_Jawab dengan sejujur-jujurnya!_`
            }, { quoted: msg });
          } else {
            const d = games.getRandomDare();
            await sock.sendMessage(chatId, {
              text: `🎭 *TRUTH OR DARE: DARE!* 🎭\n\n🔥 *Tantangan Berani:*\n"${d}"\n\n_Lakukan tantangan ini sekarang!_`
            }, { quoted: msg });
          }
          break;
        }
        case 'truth': {
          const q = games.getRandomTruth();
          await sock.sendMessage(chatId, { text: `🤔 *TRUTH (JUJUR)*\n\n"${q}"\n\n_Harus dijawab jujur tanpa alasan!_` }, { quoted: msg });
          break;
        }
        case 'dare': {
          const d = games.getRandomDare();
          await sock.sendMessage(chatId, { text: `🔥 *DARE (TANTANGAN)*\n\n"${d}"\n\n_Ayo buktikan keberanianmu!_` }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // UNO CARD GAME
        // ----------------------------------------------------------
        case 'uno': {
          const sub = (args[0] || '').toLowerCase();

          if (!sub || sub === 'help' || sub === 'menu') {
            await sock.sendMessage(chatId, {
              text: `🃏 *MENU UNO 7AI* 🃏\n────────────────────────────\n• \`!uno mulai\` : Buka lobby permainan baru\n• \`!uno join\` : Bergabung ke lobby\n• \`!uno deal\` : Bagikan kartu (mulai game)\n• \`!uno cards\` : Lihat kartu tanganmu (Japri!)\n• \`!uno board\` : Lihat status papan\n• \`!uno play <nomor> [warna]\` : Mainkan kartu (index dari !uno cards)\n• \`!uno draw\` : Ambil 1 kartu dari deck\n• \`!uno uno!\` : Teriakkan UNO saat kartu terakhir!\n• \`!uno reset\` : Hentikan permainan\n────────────────────────────\n_Contoh play: \`!uno play 2 red\` (index 2, warna merah untuk wild card)_`
            }, { quoted: msg });
            break;
          }

          if (sub === 'mulai' || sub === 'start' || sub === 'baru') {
            const result = uno.startLobby(chatId, senderJid, pushName);
            if (result.error) {
              await sock.sendMessage(chatId, { text: `⚠️ ${result.error}` }, { quoted: msg });
              return;
            }
            console.log(`🃏 [UNO] Lobby dibuka oleh ${pushName} di ${chatId}`);
            await sock.sendMessage(chatId, {
              text: `🃏 *LOBBY UNO DIBUKA!* 🃏\n\n👑 Host: *${pushName}*\n👥 Pemain: 1/6\n\nKetik \`!uno join\` untuk bergabung!\nSetelah semua siap, host ketik \`!uno deal\` untuk mulai!\n\n_UNO butuh minimal 2 pemain._`
            }, { quoted: msg });
            break;
          }

          if (sub === 'join' || sub === 'gabung') {
            const result = uno.joinLobby(chatId, senderJid, pushName);
            if (result.error) {
              await sock.sendMessage(chatId, { text: `⚠️ ${result.error}` }, { quoted: msg });
              return;
            }
            console.log(`🃏 [UNO] ${pushName} bergabung ke lobby di ${chatId}`);
            await sock.sendMessage(chatId, {
              text: `✅ *${pushName}* berhasil bergabung ke lobby UNO!\n\n${uno.renderBoard(chatId)}`
            }, { quoted: msg });
            break;
          }

          if (sub === 'deal' || sub === 'mulai_game' || sub === 'start_game') {
            const result = uno.dealCards(chatId, senderJid);
            if (result && result.error) {
              await sock.sendMessage(chatId, { text: `⚠️ ${result.error}` }, { quoted: msg });
              return;
            }
            const game = uno.games.get(chatId);
            if (!game) {
              await sock.sendMessage(chatId, { text: `⚠️ Gagal memulai UNO! Coba ketik \`!uno reset\` lalu \`!uno mulai\` lagi.` }, { quoted: msg });
              return;
            }
            const firstPlayer = game.players[game.currentTurnIndex];
            const totalPlayers = game.players.length;
            console.log(`🃏 [UNO] Kartu dibagikan di ${chatId}. Pemain: ${totalPlayers}`);
            await sock.sendMessage(chatId, {
              text: `🃏 *UNO DIMULAI!* 🃏\n\nKartu sudah dibagikan ke *${totalPlayers} pemain* (@7 kartu masing-masing)!\n\n🃏 Kartu Pertama: *${uno.formatCard(game.topCard)}*\n🎨 Warna Aktif: *${game.activeColor?.toUpperCase() || '-'}*\n\n👉 Giliran Pertama: *@${firstPlayer.jid.split('@')[0]} (${firstPlayer.name})*\n\nKetik \`!uno cards\` untuk lihat kartu kamu (dikirim ke Japri)!\nKetik \`!uno play <nomor>\` untuk main kartu!`,
              mentions: [firstPlayer.jid]
            }, { quoted: msg });
            break;
          }

          if (sub === 'cards' || sub === 'kartu' || sub === 'hand') {
            const game = uno.games.get(chatId);
            if (!game || game.state !== 'playing') {
              await sock.sendMessage(chatId, { text: `⚠️ Tidak ada permainan UNO yang aktif! Ketik \`!uno mulai\` untuk memulai.` }, { quoted: msg });
              return;
            }
            const player = game.players.find(p => p.jid === senderJid);
            if (!player) {
              await sock.sendMessage(chatId, { text: `⚠️ Kamu tidak terdaftar dalam permainan UNO ini!` }, { quoted: msg });
              return;
            }
            const handText = player.hand.map((c, i) => `  ${i + 1}. ${uno.formatCard(c)}`).join('\n');
            const topCardStr = uno.formatCard(game.topCard);
            // Send to Japri (private)
            try {
              await sock.sendMessage(senderJid, {
                text: `🃏 *KARTU TANGANMU (UNO)*\n────────────────────────────\n🃏 Kartu di Meja: *${topCardStr}*\n🎨 Warna Aktif: *${game.activeColor?.toUpperCase() || '-'}*\n────────────────────────────\n📋 *Kartumu (${player.hand.length} kartu):*\n${handText}\n────────────────────────────\nKetik \`!uno play <nomor>\` di grup untuk memainkan kartu!\nContoh: \`!uno play 3\` atau \`!uno play 1 red\` (untuk wild card)`
              });
              await sock.sendMessage(chatId, {
                text: `📩 *${pushName}*, kartu tanganmu sudah dikirim ke Japri (chat pribadi bot)! Cek pesan masuk dari bot.`
              }, { quoted: msg });
            } catch (e) {
              // Fallback tampil di grup
              await sock.sendMessage(chatId, {
                text: `🃏 *Kartu @${senderPhone} (${player.hand.length} kartu):*\n${handText}`,
                mentions: [senderJid]
              }, { quoted: msg });
            }
            break;
          }

          if (sub === 'board' || sub === 'status' || sub === 'papan') {
            const board = uno.renderBoard(chatId);
            await sock.sendMessage(chatId, { text: board }, { quoted: msg });
            break;
          }

          if (sub === 'play' || sub === 'main') {
            // !uno play <card_index_1based> [color]
            const cardIndexRaw = parseInt(args[1], 10);
            const colorArg = args[2] || '';

            if (isNaN(cardIndexRaw)) {
              await sock.sendMessage(chatId, {
                text: `⚠️ Format: \`!uno play <nomor_kartu> [warna]\`\nContoh: \`!uno play 3\` atau \`!uno play 1 red\``
              }, { quoted: msg });
              return;
            }

            const cardIndex = cardIndexRaw - 1; // Convert to 0-based
            const result = uno.playCard(chatId, senderJid, cardIndex, colorArg);
            if (result.error) {
              await sock.sendMessage(chatId, { text: `❌ ${result.error}` }, { quoted: msg });
              return;
            }

            // Win condition - isGameOver flag
            if (result.isGameOver) {
              const winPoints = 50;
              await db.addPoints(senderJid, winPoints);
              console.log(`🏆 [UNO MENANG] ${pushName} menang! +${winPoints} Poin`);
              await sock.sendMessage(chatId, {
                text: `🏆 *UNO! UNO! UNO!* 🏆\n\n🥳 *@${senderPhone} (${pushName}) MENANG!*\n\nSelamat, semua kartumu habis!\n🎁 Hadiah Kemenangan: *+${winPoints} Poin*\n\nPermainan selesai! Ketik \`!uno mulai\` untuk ronde baru!`,
                mentions: [senderJid]
              }, { quoted: msg });
              break;
            }

            // Normal play - use message from engine
            await sock.sendMessage(chatId, {
              text: result.message || `🃏 *${pushName}* memainkan kartu!`
            }, { quoted: msg });
            break;
          }

          if (sub === 'draw' || sub === 'ambil') {
            const result = uno.drawCard(chatId, senderJid);
            if (result.error) {
              await sock.sendMessage(chatId, { text: `❌ ${result.error}` }, { quoted: msg });
              return;
            }
            await sock.sendMessage(chatId, {
              text: result.message || `🃏 *${pushName}* mengambil 1 kartu dari deck.`
            }, { quoted: msg });
            // Notify drawn card privately
            try {
              await sock.sendMessage(senderJid, {
                text: `📥 *Kartu yang kamu ambil:*\n${uno.formatCard(result.drawnCard)}`
              });
            } catch {}
            break;
          }

          if (sub === 'uno!' || sub === 'uno') {
            const game = uno.games.get(chatId);
            if (!game || game.state !== 'playing') {
              await sock.sendMessage(chatId, { text: `⚠️ Tidak ada permainan UNO yang sedang berlangsung!` }, { quoted: msg });
              return;
            }
            const player = game.players.find(p => p.jid === senderJid);
            if (player && player.hand.length === 1) {
              await sock.sendMessage(chatId, {
                text: `🚨 *UNO!* @${senderPhone} (${pushName}) berhasil teriakkan UNO dengan 1 kartu tersisa!`,
                mentions: [senderJid]
              }, { quoted: msg });
            } else {
              await sock.sendMessage(chatId, {
                text: `❌ Kamu belum bisa teriakkan UNO (punya ${player?.hand?.length || '?'} kartu, bukan 1)!`
              }, { quoted: msg });
            }
            break;
          }

          if (sub === 'reset' || sub === 'stop' || sub === 'keluar') {
            const isAdmin = await db.isUserAdmin(senderJid);
            const game = uno.games.get(chatId);
            const isHost = game && game.host.jid === senderJid;
            if (!isAdmin && !isHost) {
              await sock.sendMessage(chatId, { text: `⚠️ Hanya Host atau Admin yang dapat menghentikan permainan UNO!` }, { quoted: msg });
              return;
            }
            uno.endGame(chatId);
            console.log(`🃏 [UNO] Game di-reset di ${chatId} oleh ${pushName}`);
            await sock.sendMessage(chatId, { text: `🃏 Permainan UNO telah dihentikan. Ketik \`!uno mulai\` untuk ronde baru!` }, { quoted: msg });
            break;
          }

          await sock.sendMessage(chatId, {
            text: `⚠️ Sub-perintah tidak dikenal. Ketik \`!uno help\` untuk melihat menu UNO!`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // SEVNIX UNIX SHELL
        // ----------------------------------------------------------
        case 'sevnix':
        case 'sh':
        case 'shell': {
          if (!fullText) {
            // Show banner/welcome
            const session = sevnix.getSession(chatId, pushName);
            const banner = sevnix.renderBanner(session);
            await sock.sendMessage(chatId, { text: banner }, { quoted: msg });
            break;
          }

          const shellResult = sevnix.execute(chatId, fullText, pushName);
          await sock.sendMessage(chatId, {
            text: `\`\`\`\n${shellResult}\n\`\`\``
          }, { quoted: msg });
          console.log(`🐧 [SEVNIX] ${pushName}: $ ${fullText}`);
          break;
        }

        // ----------------------------------------------------------
        // CATUR (Chess)
        // ----------------------------------------------------------
        case 'catur':
        case 'chess': {
          const sub = (args[0] || '').toLowerCase();
          const game = games.getChessGame(chatId);

          if (sub === 'mulai' || sub === 'start') {
            const newGame = games.startChessGame(chatId, senderJid, pushName);
            const boardText = games.renderChessBoard(newGame.board);
            await sock.sendMessage(chatId, {
              text: `♟️ *PERMAINAN CATUR DIMULAI!* ♟️\n\n⚪ Pemain Putih: *${pushName}*\n⚫ Pemain Hitam: _Menunggu lawan (Ketik !catur gabung)_\n\n\`\`\`\n${boardText}\n\`\`\`\n*Instruksi:* Pemain 2 ketik \`!catur gabung\` lalu pindahkan bidak dengan \`!catur e2 e4\`.`
            }, { quoted: msg });
            return;
          }

          if (sub === 'gabung' || sub === 'join') {
            if (!game) { await sock.sendMessage(chatId, { text: `⚠️ Belum ada catur aktif. Ketik \`!catur mulai\`!` }, { quoted: msg }); return; }
            if (game.white.jid === senderJid) { await sock.sendMessage(chatId, { text: `⚠️ Kamu sudah menjadi Pemain Putih!` }, { quoted: msg }); return; }
            games.joinChessGame(chatId, senderJid, pushName);
            await sock.sendMessage(chatId, {
              text: `⚔️ *${pushName}* bergabung sebagai Pemain Hitam!\n⚪ Putih: *${game.white.name}*\n⚫ Hitam: *${pushName}*\n\nGiliran pertama: *PUTIH*. Contoh: \`!catur e2 e4\``
            }, { quoted: msg });
            return;
          }

          if (sub === 'papan' || sub === 'board') {
            if (!game) { await sock.sendMessage(chatId, { text: `⚠️ Tidak ada catur aktif.` }, { quoted: msg }); return; }
            await sock.sendMessage(chatId, {
              text: `♟️ *PAPAN CATUR:*\n\`\`\`\n${games.renderChessBoard(game.board)}\n\`\`\`\n• Giliran: *${game.turn === 'white' ? 'PUTIH ⚪ (' + game.white.name + ')' : 'HITAM ⚫ (' + (game.black?.name || 'Menunggu') + ')'}*`
            }, { quoted: msg });
            return;
          }

          if (sub === 'reset' || sub === 'nyerah') {
            if (games.resetChessGame(chatId)) { await sock.sendMessage(chatId, { text: `🏳️ Permainan catur diakhiri/direset.` }, { quoted: msg }); }
            else { await sock.sendMessage(chatId, { text: `⚠️ Tidak ada catur aktif.` }, { quoted: msg }); }
            return;
          }

          if (game) {
            let from = args[0]; let to = args[1];
            if (from && from.length === 4) { to = from.slice(2, 4); from = from.slice(0, 2); }
            if (!from || !to) { await sock.sendMessage(chatId, { text: `⚠️ Format: \`!catur e2 e4\` | Ketik \`!catur board\` untuk lihat papan.` }, { quoted: msg }); return; }
            if (game.turn === 'white' && game.white.jid !== senderJid) { await sock.sendMessage(chatId, { text: `⚠️ Giliran Pemain Putih (${game.white.name})!` }, { quoted: msg }); return; }
            if (game.turn === 'black' && (!game.black || game.black.jid !== senderJid)) { await sock.sendMessage(chatId, { text: `⚠️ Giliran Pemain Hitam!` }, { quoted: msg }); return; }

            const moveResult = games.makeChessMove(chatId, from, to);
            if (moveResult.error) { await sock.sendMessage(chatId, { text: `❌ ${moveResult.error}` }, { quoted: msg }); return; }

            let moveNotice = `♟️ *LANGKAH:* \`${moveResult.moveRecord}\`\n`;
            if (moveResult.captured) moveNotice += `💥 Bidak *${moveResult.captured}* dimakan!\n`;
            moveNotice += `\n\`\`\`\n${moveResult.boardText}\n\`\`\`\n👉 Giliran: *${moveResult.nextTurn === 'white' ? 'PUTIH ⚪' : 'HITAM ⚫'}*`;
            await sock.sendMessage(chatId, { text: moveNotice }, { quoted: msg });
            return;
          }

          await sock.sendMessage(chatId, {
            text: `♟️ *MENU CATUR 7AI*\n• \`!catur mulai\` : Mulai game\n• \`!catur gabung\` : Bergabung sebagai Hitam\n• \`!catur board\` : Lihat papan\n• \`!catur e2 e4\` : Pindahkan bidak\n• \`!catur reset\` : Hentikan`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // MINI-GAMES: KUIS, TEBAK KATA, TEBAK ANGKA
        // ----------------------------------------------------------
        case 'kuis': {
          const existingGame = games.getActiveGame(chatId);
          if (existingGame) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masih ada permainan aktif!\n\n❓ *Soal:* ${existingGame.item.question || existingGame.item.clue}\n💡 *Petunjuk:* ${existingGame.item.clue || existingGame.item.hint}\n\nKetik jawabanmu atau ketik *!nyerah*!`
            }, { quoted: msg });
            return;
          }

          const session = games.startGame(chatId, 'kuis', async (timedOutSession) => {
            console.log(`⏰ [TIMEOUT] Kuis di ${chatId} habis waktu.`);
            try { await sock.sendMessage(chatId, { text: `⏰ *WAKTU HABIS!*\nJawaban: *${timedOutSession.item.answer.toUpperCase()}*` }); } catch {}
          });

          await sock.sendMessage(chatId, {
            text: `🎯 *KUIS PELAJARAN SMP KELAS 7*\n\n❓ *Pertanyaan:*\n${session.item.question}\n\n💡 *Petunjuk:* ${session.item.clue}\n🎁 *Hadiah:* +${CONFIG.GAMES.POINTS_PER_CORRECT_ANSWER} Poin\n⏱️ *Batas Waktu:* ${CONFIG.GAMES.GAME_TIMEOUT_SECONDS} detik\n\n_Ketik jawabanmu langsung!_`
          }, { quoted: msg });
          break;
        }

        case 'tebakkata': {
          const existingGame = games.getActiveGame(chatId);
          if (existingGame) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masih ada permainan aktif!\n❓ *Petunjuk:* ${existingGame.item.clue}\n🧩 *Bantuan:* \`${existingGame.item.hint}\`\n\nKetik tebakanmu atau *!nyerah*!`
            }, { quoted: msg });
            return;
          }

          const session = games.startGame(chatId, 'tebakkata', async (timedOutSession) => {
            try { await sock.sendMessage(chatId, { text: `⏰ *WAKTU HABIS!*\nKata yang benar: *${timedOutSession.item.answer.toUpperCase()}*` }); } catch {}
          });

          await sock.sendMessage(chatId, {
            text: `🔤 *TEBAK KATA KELAS 7A*\n\n❓ *Deskripsi:* ${session.item.clue}\n🧩 *Bantuan Huruf:* \`${session.item.hint}\`\n🎁 *Hadiah:* +${CONFIG.GAMES.POINTS_PER_CORRECT_ANSWER} Poin\n⏱️ *Batas Waktu:* ${CONFIG.GAMES.GAME_TIMEOUT_SECONDS} detik\n\n_Ketik tebakanmu langsung!_`
          }, { quoted: msg });
          break;
        }

        case 'tebakangka': {
          const existingGame = games.getActiveGame(chatId);
          if (existingGame) {
            await sock.sendMessage(chatId, { text: `⚠️ Masih ada permainan aktif! Ketik angka atau *!nyerah*!` }, { quoted: msg });
            return;
          }

          const session = games.startGame(chatId, 'tebakangka', async (timedOutSession) => {
            try { await sock.sendMessage(chatId, { text: `⏰ *WAKTU HABIS!*\nAngka rahasianya: *${timedOutSession.item.targetNumber}*` }); } catch {}
          });

          await sock.sendMessage(chatId, {
            text: `🔢 *TEBAK ANGKA RAHASIA (1 - 100)*\n\n7AI sudah memilih angka rahasia antara *1 sampai 100*.\nSetiap tebakan akan diberitahu *Terlalu BESAR* atau *Terlalu KECIL*!\n\n🎁 *Hadiah:* +15 Poin\n⏱️ *Batas Waktu:* 120 detik\n\n_Ketik angka tebakanmu sekarang!_`
          }, { quoted: msg });
          break;
        }

        case 'jawab': {
          if (!fullText) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!jawab kloroplas\`` }, { quoted: msg }); return; }
          const active = games.getActiveGame(chatId);
          if (!active) { await sock.sendMessage(chatId, { text: `⚠️ Tidak ada permainan aktif. Ketik *!kuis*, *!tebakkata*, atau *!tebakangka*!` }, { quoted: msg }); return; }
          const evalResult = games.checkAnswer(chatId, fullText);
          if (evalResult && evalResult.correct) {
            const pointsAwarded = evalResult.points || 10;
            const updatedPoints = await db.addPoints(senderJid, pointsAwarded);
            await sock.sendMessage(chatId, {
              text: `🎉 *BENAR!*\n\n👤 @${senderPhone} (${pushName})\n✅ Jawaban: *${evalResult.answer.toUpperCase()}*\n🎁 +${pointsAwarded} Poin → Total: *${updatedPoints} Poin*`,
              mentions: [senderJid]
            }, { quoted: msg });
          } else if (evalResult && evalResult.isNumberGame && evalResult.hint) {
            await sock.sendMessage(chatId, { text: `${evalResult.hint}\n_(Percobaan ke-${evalResult.attempts})_` }, { quoted: msg });
          } else {
            await sock.sendMessage(chatId, { text: `❌ Jawaban *"${fullText}"* masih salah!` }, { quoted: msg });
          }
          break;
        }

        case 'nyerah': {
          const ended = games.endGame(chatId);
          if (!ended) { await sock.sendMessage(chatId, { text: `⚠️ Tidak ada permainan aktif.` }, { quoted: msg }); return; }
          await sock.sendMessage(chatId, {
            text: `🏳️ *MENYERAH!*\nJawaban yang benar: *${(ended.item.answer || ended.item.targetNumber?.toString() || '?').toUpperCase()}*`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // LEADERBOARD
        // ----------------------------------------------------------
        case 'top':
        case 'leaderboard':
        case 'peringkat': {
          const topList = await db.getTopUsers(10);
          if (topList.length === 0) {
            await sock.sendMessage(chatId, { text: `🏆 Belum ada skor! Mainkan *!kuis*, *!tebakkata*, atau *!tebakangka* untuk mengumpulkan poin!` }, { quoted: msg });
            return;
          }
          const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
          let textBoard = `🏆 *PAPAN PERINGKAT SKOR KELAS (TOP 10)* 🏆\n────────────────────────────\n`;
          topList.forEach((item, idx) => {
            const medal = medals[idx] || `${idx + 1}.`;
            const vipBadge = item.vipType === 'real_vip' ? ' 💎' : (item.vipType === 'fast_track' ? ' ⚡' : '');
            textBoard += `${medal} *${item.name}*${vipBadge}\n   └ 🏅 Skor: *${item.points} Poin* • ${CONFIG.ROLE_LABELS[item.role] || item.role}\n`;
          });
          textBoard += `────────────────────────────\n💡 _Skor dari memenangkan !kuis, !tebakkata, !tebakangka, !uno_\n_Kumpulkan 100 poin → !claimvip untuk Real VIP!_`;
          await sock.sendMessage(chatId, { text: textBoard }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // KALKULATOR
        // ----------------------------------------------------------
        case 'hitung':
        case 'kalkulator':
        case 'calc': {
          if (!fullText) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!hitung (25 * 4) + 150\`` }, { quoted: msg }); return; }
          const result = safeEvaluateMath(fullText);
          if (result === null) { await sock.sendMessage(chatId, { text: `❌ Rumus tidak valid! Gunakan: +, -, *, /, ^, (), angka.` }, { quoted: msg }); return; }
          await sock.sendMessage(chatId, {
            text: `🧮 *KALKULATOR 7AI*\n\n📐 *Soal:* \`${fullText}\`\n✅ *Hasil:* *${result}*\n\n_Dihitung gratis, tanpa potong kuota AI!_`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // AFK SYSTEM
        // ----------------------------------------------------------
        case 'afk': {
          const reason = fullText || 'Sedang tidak aktif';
          await db.setUserAfk(senderJid, reason);
          console.log(`💤 [AFK] ${pushName} (${senderPhone}) set AFK: "${reason}"`);
          await sock.sendMessage(chatId, {
            text: `💤 *${pushName}* sekarang berstatus AFK.\n\nAlasan: _"${reason}"_\n\nBot akan memberitahu orang lain jika mereka menyebut namamu. Kirim pesan apa pun untuk kembali aktif!`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // REMINDER / INGAT
        // ----------------------------------------------------------
        case 'ingat':
        case 'remind':
        case 'pengingat': {
          const minsRaw = parseInt(args[0], 10);
          const reminderMessage = args.slice(1).join(' ');
          if (isNaN(minsRaw) || minsRaw <= 0 || !reminderMessage) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\n\`!ingat <menit> <pesan>\`\n\n*Contoh:*\n• \`!ingat 5 Kumpul PR Matematika!\`\n• \`!ingat 30 Waktu istirahat selesai!\``
            }, { quoted: msg });
            return;
          }
          const dueAt = Date.now() + minsRaw * 60 * 1000;
          await db.addReminder(senderJid, chatId, reminderMessage, dueAt);
          console.log(`⏰ [REMINDER] ${pushName} pasang pengingat: "${reminderMessage}" dalam ${minsRaw} menit`);
          await sock.sendMessage(chatId, {
            text: `⏰ *PENGINGAT DIPASANG!*\n\n📝 Pesan: *"${reminderMessage}"*\n⏱️ Akan mengingatkan dalam: *${minsRaw} menit*\n📅 Waktu: *${formatJakartaTime(new Date(dueAt))}*\n\n_Bot akan mengingatkanmu di chat ini!_`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // MOTIVASI
        // ----------------------------------------------------------
        case 'motivasi':
        case 'quotes':
        case 'quote': {
          const quote = games.getRandomMotivation();
          await sock.sendMessage(chatId, {
            text: `✨ *KATA MOTIVASI PELAJAR* ✨\n\n${quote}\n\n────────────────────────────\n_Semangat belajar bersama 7AI!_`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // INFO AKADEMIK KELAS
        // ----------------------------------------------------------
        case 'jadwal': {
          const cfg = await db.getConfig();
          await sock.sendMessage(chatId, { text: cfg.jadwal || 'Belum ada jadwal. Gunakan !setjadwal <teks>' }, { quoted: msg });
          break;
        }
        case 'tugas':
        case 'pr': {
          const cfg = await db.getConfig();
          await sock.sendMessage(chatId, { text: cfg.tugas || 'Belum ada tugas/PR. Gunakan !settugas <teks>' }, { quoted: msg });
          break;
        }
        case 'kas': {
          const cfg = await db.getConfig();
          await sock.sendMessage(chatId, { text: cfg.kas || 'Belum ada laporan kas. Gunakan !setkas <teks>' }, { quoted: msg });
          break;
        }

        case 'setjadwal': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) { await sock.sendMessage(chatId, { text: `⛔ Hanya Officer/Admin!` }, { quoted: msg }); return; }
          if (!fullText) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!setjadwal Senin: IPA, MTK\`` }, { quoted: msg }); return; }
          await db.updateConfig({ jadwal: fullText });
          await sock.sendMessage(chatId, { text: `✅ *Jadwal berhasil diperbarui!*\n\n${fullText}` }, { quoted: msg });
          break;
        }
        case 'settugas': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) { await sock.sendMessage(chatId, { text: `⛔ Hanya Officer/Admin!` }, { quoted: msg }); return; }
          if (!fullText) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!settugas 1. PR MTK Hal.50\`` }, { quoted: msg }); return; }
          await db.updateConfig({ tugas: fullText });
          await sock.sendMessage(chatId, { text: `✅ *Daftar tugas berhasil diperbarui!*\n\n${fullText}` }, { quoted: msg });
          break;
        }
        case 'setkas': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) { await sock.sendMessage(chatId, { text: `⛔ Hanya Officer/Admin!` }, { quoted: msg }); return; }
          if (!fullText) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!setkas Saldo: Rp 400.000\`` }, { quoted: msg }); return; }
          await db.updateConfig({ kas: fullText });
          await sock.sendMessage(chatId, { text: `✅ *Info kas berhasil diperbarui!*\n\n${fullText}` }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // ABSENSI
        // ----------------------------------------------------------
        case 'absen': {
          let statusAbsen = (args[0] || 'Hadir').toLowerCase();
          if (statusAbsen.includes('sakit')) statusAbsen = 'Sakit';
          else if (statusAbsen.includes('izin')) statusAbsen = 'Izin';
          else statusAbsen = 'Hadir';
          const res = await db.recordAttendance(senderJid, pushName, statusAbsen);
          await sock.sendMessage(chatId, {
            text: `✅ *ABSENSI DICATAT!*\n\n👤 *Nama:* ${pushName}\n📅 *Tanggal:* ${res.date}\n📌 *Status:* *${statusAbsen.toUpperCase()}*\n🕒 *Waktu:* ${res.record.time}`
          }, { quoted: msg });
          break;
        }

        case 'cekabsen': {
          const dataAbsen = await db.getAttendance();
          const records = Object.values(dataAbsen.records || {});
          if (records.length === 0) {
            await sock.sendMessage(chatId, { text: `📋 *Absensi (${dataAbsen.date})*\nBelum ada yang absen. Ketik \`!absen Hadir\`!` }, { quoted: msg });
            return;
          }
          let hadirC = 0, sakitC = 0, izinC = 0;
          let listText = `📋 *REKAP ABSENSI*\n📅 *${dataAbsen.date}*\n────────────────────────────\n`;
          records.forEach((r, idx) => {
            if (r.status === 'Hadir') hadirC++;
            else if (r.status === 'Sakit') sakitC++;
            else izinC++;
            const em = r.status === 'Hadir' ? '✅' : (r.status === 'Sakit' ? '🤒' : '✉️');
            listText += `${idx + 1}. ${em} *${r.name}* (${r.status}) - _${r.time}_\n`;
          });
          listText += `────────────────────────────\n📊 Hadir: *${hadirC}* | Sakit: *${sakitC}* | Izin: *${izinC}* | Total: *${records.length}*`;
          await sock.sendMessage(chatId, { text: listText }, { quoted: msg });
          break;
        }

        case 'resetabsen': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) { await sock.sendMessage(chatId, { text: `⛔ Hanya Officer/Admin!` }, { quoted: msg }); return; }
          await db.resetAttendance();
          await sock.sendMessage(chatId, { text: `🔄 *Data absensi hari ini berhasil direset!*` }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // TAGALL
        // ----------------------------------------------------------
        case 'tagall':
        case 'hidetag': {
          if (!isGroup) { await sock.sendMessage(chatId, { text: `⚠️ Hanya di grup!` }, { quoted: msg }); return; }
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) { await sock.sendMessage(chatId, { text: `⛔ Hanya Officer/Admin!` }, { quoted: msg }); return; }
          const groupMetadata = await sock.groupMetadata(chatId);
          const participants = groupMetadata.participants || [];
          const mentions = participants.map(p => p.id);
          const announcement = fullText || 'Perhatian seluruh anggota grup!';
          let tagText = `📢 *PANGGILAN GRUP (TAG ALL)* 📢\n👤 *Oleh:* ${pushName} (${roleLabel})\n📅 *${formatJakartaTime()}*\n────────────────────────────\n\n${announcement}\n\n────────────────────────────\n👥 *${mentions.length} Anggota Dipanggil:*\n`;
          mentions.forEach(jid => { tagText += `@${jid.split('@')[0]} `; });
          await sock.sendMessage(chatId, { text: tagText, mentions });
          break;
        }

        // ----------------------------------------------------------
        // SETTINGS PANEL (Case-insensitive key lookup + numeric/bool support)
        // ----------------------------------------------------------
        case 'setting':
        case 'settings':
        case 'set': {
          const isAllowed = await db.isUserOfficerOrAdmin(senderJid);
          if (!isAllowed) {
            await sock.sendMessage(chatId, { text: `⛔ *Akses Ditolak!*\nHanya Officer/Admin yang dapat mengubah pengaturan.` }, { quoted: msg });
            return;
          }

          const rawSub = (args[0] || '').trim();
          const sub = rawSub.toLowerCase();
          const targetId = isGroup ? chatId : null;

          if (!sub || sub === 'panel' || sub === 'lihat' || sub === 'view') {
            const s = isGroup
              ? await db.getChatSettings(chatId)
              : { ...db.DEFAULT_GROUP_SETTINGS, ...((await db.getConfig()).settings || {}) };
            const rows = Object.entries(SETTING_LABELS).map(([key, meta]) => {
              const val = s[key];
              let display;
              if (meta.type === 'number') display = `🔢 ${val ?? db.DEFAULT_GROUP_SETTINGS[key]}${meta.unit ? ` ${meta.unit}` : ''}`;
              else if (typeof val === 'boolean') display = val ? '✅ AKTIF' : '❌ NONAKTIF';
              else display = val !== undefined ? String(val) : '❌ NONAKTIF';
              return `${meta.icon} *${meta.label}*\n   └ Status: ${display}  |  Key: \`${key}\``;
            }).join('\n\n');

            await sock.sendMessage(chatId, {
              text: `⚙️ *PANEL PENGATURAN 7AI*\n${isGroup ? `🏘️ Grup: ${chatId.split('@')[0]}` : '🌐 Pengaturan Global'}\n────────────────────────────\n${rows}\n────────────────────────────\n📝 *Cara ubah:*\n• \`!setting <key> on/off\`\n• \`!setting <key>\` (toggle otomatis)\n• \`!setting maxWarns 5\`\n• \`!setting cooldownSec 8\`\n• \`!setting reset\` (reset semua default)\n\n*Contoh:*\n\`!setting antiLink on\`\n\`!setting antiToxic on\`\n\`!setting maintenanceMode off\``
            }, { quoted: msg });
            return;
          }

          if (sub === 'reset') {
            if (isGroup) {
              await db.updateChatSettings(chatId, { ...db.DEFAULT_GROUP_SETTINGS });
            } else {
              await db.updateGlobalSettings({ ...db.DEFAULT_GROUP_SETTINGS });
            }
            await sock.sendMessage(chatId, { text: `🔄 *Semua pengaturan berhasil direset ke default!*` }, { quoted: msg });
            return;
          }

          // Match setting key case-insensitively (FIX: previously lowercasing broke all camelCase keys!)
          const settingKey = Object.keys(SETTING_LABELS).find((k) => k.toLowerCase() === sub);
          const valueArg = (args[1] || '').toLowerCase();

          if (!settingKey) {
            await sock.sendMessage(chatId, {
              text: `❌ Key pengaturan *"${rawSub}"* tidak dikenal.\nKetik \`!setting\` untuk melihat daftar key yang valid.`
            }, { quoted: msg });
            return;
          }

          const meta = SETTING_LABELS[settingKey];

          // Numeric setting (maxWarns, cooldownSec)
          if (meta.type === 'number') {
            const minVal = meta.min ?? 1;
            const maxVal = meta.max ?? 100;
            const newVal = parseInt(valueArg, 10);
            if (isNaN(newVal) || newVal < minVal || newVal > maxVal) {
              await sock.sendMessage(chatId, {
                text: `⚠️ Nilai \`${settingKey}\` harus antara *${minVal}-${maxVal}*.\nContoh: \`!setting ${settingKey} ${minVal === 1 ? Math.min(5, maxVal) : minVal}\``
              }, { quoted: msg });
              return;
            }
            const patch = { [settingKey]: newVal };
            if (isGroup) await db.updateChatSettings(chatId, patch);
            else await db.updateGlobalSettings(patch);
            console.log(`⚙️ [SETTING] ${pushName} ubah ${settingKey} → ${newVal} di ${targetId || 'global'}`);
            await sock.sendMessage(chatId, {
              text: `✅ *${meta.icon} ${meta.label}* diubah ke *${newVal}${meta.unit ? ` ${meta.unit}` : ''}*.`
            }, { quoted: msg });
            return;
          }

          // Boolean toggle
          let newBoolVal;
          if (valueArg === 'on' || valueArg === 'aktif' || valueArg === 'ya' || valueArg === '1' || valueArg === 'true') newBoolVal = true;
          else if (valueArg === 'off' || valueArg === 'nonaktif' || valueArg === 'tidak' || valueArg === '0' || valueArg === 'false') newBoolVal = false;
          else {
            const curSettings = isGroup
              ? await db.getChatSettings(chatId)
              : { ...db.DEFAULT_GROUP_SETTINGS, ...((await db.getConfig()).settings || {}) };
            newBoolVal = !Boolean(curSettings[settingKey]);
          }

          const patch = { [settingKey]: newBoolVal };
          if (isGroup) await db.updateChatSettings(chatId, patch);
          else await db.updateGlobalSettings(patch);

          console.log(`⚙️ [SETTING] ${pushName} ubah ${settingKey} → ${newBoolVal} di ${targetId || 'global'}`);
          await sock.sendMessage(chatId, {
            text: `✅ *${meta.icon} ${meta.label}* (\`${settingKey}\`) sekarang *${newBoolVal ? 'AKTIF ✅' : 'NONAKTIF ❌'}*`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // MULTI-GROUP MANAGEMENT
        // ----------------------------------------------------------
        case 'setgroup': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin terautentikasi!` }, { quoted: msg }); return; }
          if (!isGroup) { await sock.sendMessage(chatId, { text: `⚠️ !setgroup harus dijalankan di DALAM Grup!` }, { quoted: msg }); return; }
          const registered = await db.registerGroup(chatId);
          console.log(`🏛️ [GRUP] ${chatId} didaftarkan. Total: ${registered.length}`);
          await sock.sendMessage(chatId, {
            text: `✅ *GRUP BERHASIL DIDAFTARKAN!*\n\n• ID: \`${chatId}\`\n• Oleh: *${pushName}* (${roleLabel})\n• Total Grup Aktif: *${registered.length}*\n\nBot 7AI kini aktif di grup ini dan siap menerima broadcast massal.`
          }, { quoted: msg });
          break;
        }

        case 'listgroup': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          const groups = await db.getRegisteredGroups();
          if (groups.length === 0) { await sock.sendMessage(chatId, { text: `📋 Belum ada grup terdaftar. Ketik \`!setgroup\` di dalam grup.` }, { quoted: msg }); return; }
          let out = `📋 *DAFTAR GRUP TERDAFTAR (${groups.length} GRUP)*\n────────────────────────────\n`;
          groups.forEach((g, i) => { out += `${i + 1}. \`${g}\`\n`; });
          out += `────────────────────────────\n_Broadcast admin otomatis dikirim ke semua grup di atas._`;
          await sock.sendMessage(chatId, { text: out }, { quoted: msg });
          break;
        }

        case 'delgroup': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          let targetG = args[0] ? args[0].trim() : (isGroup ? chatId : null);
          if (!targetG) { await sock.sendMessage(chatId, { text: `⚠️ Ketik \`!delgroup\` di grup atau masukkan ID grup! Contoh: \`!delgroup 120363409584377696@g.us\`` }, { quoted: msg }); return; }
          if (!targetG.includes('@g.us')) {
            targetG = `${targetG}@g.us`;
          }
          const updated = await db.unregisterGroup(targetG);
          await sock.sendMessage(chatId, { text: `✅ Grup \`${targetG}\` berhasil dihapus.\nSisa grup terdaftar: *${updated.length} Grup*.` }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // PROFILE / POIN
        // ----------------------------------------------------------
        case 'profile':
        case 'poin':
        case 'me': {
          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          const limitDisplay = maxLimit === Infinity ? 'Unlimited (∞)' : `${user.aiUsedToday}/${maxLimit}`;
          const vipLabel = CONFIG.VIP_LABELS[user.vipType] || 'Reguler';
          const vipExpiry = user.vipType === 'fast_track' && user.vipExpiredAt ? `\n⏰ VIP Berlaku Sampai: *${formatJakartaTime(new Date(user.vipExpiredAt))}*` : '';

          await sock.sendMessage(chatId, {
            text: `👤 *PROFIL AKUN 7AI* 👤\n────────────────────────────\n📱 *Nomor:* +${senderPhone}\n👤 *Nama:* ${pushName}\n🎖️ *Role:* ${roleLabel}\n💎 *Status VIP:* ${vipLabel}${vipExpiry}\n💰 *Poin Terkumpul:* *${user.points || 0} Poin*\n🤖 *Kuota AI Hari Ini:* *${limitDisplay}*\n📅 *Bergabung Sejak:* ${user.createdAt ? user.createdAt.slice(0, 10) : 'N/A'}\n────────────────────────────\n💡 *Tips:*\n• Kumpulkan 100 poin → ketik \`!claimvip\` untuk Real VIP!\n• Real VIP dapat 50x AI/hari minimal + potong 50 poin/hari.\n${CONFIG.COPYRIGHT.TEXT}`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // BUY VIP INFO (JAPRI ONLY)
        // ----------------------------------------------------------
        case 'buyvip': {
          await sock.sendMessage(chatId, {
            text: CONFIG.VIP_CONFIG.FAST_TRACK.PAYMENT_INFO
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // CLAIM REAL VIP (JAPRI ONLY)
        // ----------------------------------------------------------
        case 'claimvip': {
          if (user.vipType === 'real_vip') {
            await sock.sendMessage(chatId, { text: `💎 Kamu sudah berstatus *Real VIP*! Pertahankan minimal 50 poin agar VIP tidak dicabut.` }, { quoted: msg });
            return;
          }
          if (user.vipType === 'fast_track') {
            await sock.sendMessage(chatId, { text: `⚡ Kamu sudah berstatus *VIP Fast-Track*! Gunakan !profile untuk melihat masa berlaku.` }, { quoted: msg });
            return;
          }
          const minPoints = CONFIG.VIP_CONFIG.REAL_VIP.MIN_POINTS_TO_CLAIM;
          if ((user.points || 0) < minPoints) {
            await sock.sendMessage(chatId, {
              text: `❌ *Poin Tidak Cukup!*\n\nKamu butuh minimal *${minPoints} Poin* untuk klaim Real VIP.\n\nPoin kamu saat ini: *${user.points || 0} Poin*\n\nKumpulkan poin dengan: *!kuis*, *!tebakkata*, *!tebakangka*, *!uno*!`
            }, { quoted: msg });
            return;
          }

          const initialCost = CONFIG.VIP_CONFIG.REAL_VIP.INITIAL_COST_POINTS;
          const newPoints = (user.points || 0) - initialCost;
          const dynamicLimit = Math.max(
            CONFIG.VIP_CONFIG.REAL_VIP.MIN_DAILY_LIMIT,
            Math.floor(newPoints * CONFIG.VIP_CONFIG.REAL_VIP.PERCENTAGE_OF_REMAINING_POINTS)
          );

          await db.updateUser(senderJid, {
            vipType: 'real_vip',
            points: newPoints,
            customAiLimit: dynamicLimit
          });

          console.log(`💎 [REAL VIP CLAIM] ${pushName} (${senderPhone}) klaim Real VIP! Sisa poin: ${newPoints}`);
          await sock.sendMessage(chatId, {
            text: `💎 *REAL VIP BERHASIL DIKLAIM!* 💎\n\n• Biaya Aktivasi: *-${initialCost} Poin*\n• Sisa Poin: *${newPoints} Poin*\n• Limit AI Hari Ini: *${dynamicLimit}x Chat*\n\n📌 *Mekanisme Real VIP:*\n• Setiap jam 00:00 WIB, 50 poin dipotong otomatis\n• Limit AI = 50% dari sisa poin (minimal 50x/hari)\n• Jika poin < 50, Real VIP otomatis dinonaktifkan\n\nSelamat menikmati layanan Real VIP!`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // BROADCAST + APPROVAL SYSTEM (JAPRI ONLY)
        // ----------------------------------------------------------
        case 'broadcast':
        case 'bc': {
          if (!fullText) {
            await sock.sendMessage(chatId, { text: `⚠️ Masukkan pesan yang ingin dibroadcast!\nContoh: \`!broadcast Pengumuman: Besok ada ulangan IPA!\`` }, { quoted: msg });
            return;
          }

          const groups = await db.getRegisteredGroups();
          if (groups.length === 0) {
            await sock.sendMessage(chatId, { text: `⚠️ Belum ada grup yang didaftarkan. Minta Admin jalankan !setgroup di dalam grup kelas!` }, { quoted: msg });
            return;
          }

          const isAdmin = await db.isUserAdmin(senderJid);

          if (isAdmin) {
            // Admin: langsung broadcast
            console.log(`📢 [BROADCAST LANGSUNG] Oleh Admin ${pushName} ke ${groups.length} grup.`);
            let sentCount = 0;
            for (const groupId of groups) {
              try {
                await sock.sendMessage(groupId, {
                  text: `📢 *PENGUMUMAN RESMI KELAS 7A* 📢\n────────────────────────────\n${fullText}\n────────────────────────────\n📅 *${formatJakartaTime()}*\n👤 Dikirim oleh: *${pushName}* (${roleLabel})\n${CONFIG.COPYRIGHT.TEXT}`
                });
                sentCount++;
                console.log(`📢 [BC] Terkirim ke: ${groupId}`);
              } catch (e) {
                console.warn(`📢 [BC] Gagal ke ${groupId}:`, e.message);
              }
            }
            await sock.sendMessage(chatId, {
              text: `✅ *Broadcast berhasil dikirim ke ${sentCount}/${groups.length} grup!*`
            }, { quoted: msg });
          } else {
            // Non-admin: perlu approval
            const reqId = 'BC-' + Date.now().toString(36).toUpperCase();
            const cfg = await db.getConfig();
            if (!cfg.pendingBroadcasts) cfg.pendingBroadcasts = {};
            cfg.pendingBroadcasts[reqId] = {
              id: reqId,
              senderJid,
              senderName: pushName,
              role: user.role,
              message: fullText,
              submittedAt: new Date().toISOString(),
              groups
            };
            await db.updateConfig({ pendingBroadcasts: cfg.pendingBroadcasts });

            await sock.sendMessage(chatId, {
              text: `⏳ *Pengumuman kamu telah diteruskan ke Admin untuk ditinjau.*\n\nID Request: \`${reqId}\`\nStatus: *Menunggu Persetujuan Admin*\n\nKamu akan mendapatkan notifikasi hasilnya.`
            }, { quoted: msg });

            // Kirim notif ke semua admin
            const adminJids = cfg.authenticatedAdmins || [CONFIG.ADMINS.ROOT_ADMIN_JID];
            for (const adminJid of adminJids) {
              try {
                await sock.sendMessage(adminJid, {
                  text: `📩 *[PENGAJUAN BROADCAST BARU]* 📩\n────────────────────────────\n📋 *ID Request:* \`${reqId}\`\n👤 *Pengirim:* ${pushName} (+${senderPhone})\n🎖️ *Role:* ${roleLabel}\n📝 *Pesan:*\n"${fullText}"\n────────────────────────────\nKetik \`!acc ${reqId}\` untuk MENYETUJUI\nKetik \`!reject ${reqId}\` untuk MENOLAK`
                });
              } catch (e) {
                console.warn(`[BC APPROVAL] Gagal notif admin ${adminJid}:`, e.message);
              }
            }
          }
          break;
        }

        // ----------------------------------------------------------
        // ADMIN: !acc (Approve Broadcast)
        // ----------------------------------------------------------
        case 'acc':
        case 'approve': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }

          const reqId = args[0];
          if (!reqId) { await sock.sendMessage(chatId, { text: `⚠️ Masukkan ID request! Contoh: \`!acc BC-XYZ123\`` }, { quoted: msg }); return; }

          const cfg = await db.getConfig();
          const req = cfg.pendingBroadcasts?.[reqId];
          if (!req) { await sock.sendMessage(chatId, { text: `❌ Request ID \`${reqId}\` tidak ditemukan atau sudah diproses.` }, { quoted: msg }); return; }

          let sentCount = 0;
          for (const groupId of req.groups) {
            try {
              await sock.sendMessage(groupId, {
                text: `📢 *PENGUMUMAN KELAS 7A* 📢\n────────────────────────────\n${req.message}\n────────────────────────────\n📅 *${formatJakartaTime()}*\n👤 Dikirim oleh: *${req.senderName}* (${CONFIG.ROLE_LABELS[req.role] || req.role})\n✅ *Disetujui Admin: ${pushName}*\n${CONFIG.COPYRIGHT.TEXT}`
              });
              sentCount++;
            } catch (e) { console.warn(`[ACC BC] Gagal ke ${groupId}:`, e.message); }
          }

          delete cfg.pendingBroadcasts[reqId];
          await db.updateConfig({ pendingBroadcasts: cfg.pendingBroadcasts });

          await sock.sendMessage(chatId, { text: `✅ Broadcast \`${reqId}\` disetujui & terkirim ke ${sentCount} grup!` }, { quoted: msg });

          try {
            await sock.sendMessage(req.senderJid, {
              text: `🎉 *Pengumuman Disetujui!*\n\nHalo *${req.senderName}*, pengumuman kamu dengan ID \`${reqId}\` telah disetujui oleh Admin *${pushName}* dan berhasil dikirim ke ${sentCount} grup kelas!\n\nPesan: _"${req.message}"_`
            });
          } catch {}
          break;
        }

        // ----------------------------------------------------------
        // ADMIN: !reject (Reject Broadcast)
        // ----------------------------------------------------------
        case 'reject': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }

          const reqId = args[0];
          const reason = args.slice(1).join(' ') || 'Tidak memenuhi syarat';
          if (!reqId) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!reject BC-XYZ123 Alasan penolakan\`` }, { quoted: msg }); return; }

          const cfg = await db.getConfig();
          const req = cfg.pendingBroadcasts?.[reqId];
          if (!req) { await sock.sendMessage(chatId, { text: `❌ Request \`${reqId}\` tidak ditemukan.` }, { quoted: msg }); return; }

          delete cfg.pendingBroadcasts[reqId];
          await db.updateConfig({ pendingBroadcasts: cfg.pendingBroadcasts });

          await sock.sendMessage(chatId, { text: `✅ Broadcast \`${reqId}\` berhasil ditolak.` }, { quoted: msg });

          try {
            await sock.sendMessage(req.senderJid, {
              text: `❌ *Pengumuman Ditolak*\n\nHalo *${req.senderName}*, pengumuman kamu dengan ID \`${reqId}\` telah *ditolak* oleh Admin *${pushName}*.\n\n📝 Alasan: _"${reason}"_\n\nSilakan revisi dan kirim ulang jika diperlukan.`
            });
          } catch {}
          break;
        }

        // ----------------------------------------------------------
        // ADMIN: !login
        // ----------------------------------------------------------
        case 'login': {
          const usernameInput = args[0];
          const passwordInput = args[1];

          if (!usernameInput || !passwordInput) {
            await sock.sendMessage(chatId, { text: `⚠️ Format: \`!login <username> <password>\`` }, { quoted: msg });
            return;
          }

          const matchedCred = CONFIG.ADMIN_AUTH_LIST.find(cred => {
            const usernameMatch = cred.username === usernameInput || (cred.aliases || []).includes(usernameInput);
            return usernameMatch && cred.password === passwordInput;
          });

          if (!matchedCred) {
            console.warn(`[LOGIN] ❌ Gagal login dari +${senderPhone}: username/password salah.`);
            await sock.sendMessage(chatId, {
              text: `❌ *LOGIN GAGAL!*\nUsername atau password salah. Hubungi Root Admin jika lupa kredensial.`
            }, { quoted: msg });
            return;
          }

          // Simpan ke authenticated admins
          const cfg = await db.getConfig();
          const adminSet = new Set(cfg.authenticatedAdmins || []);
          adminSet.add(senderJid);
          cfg.authenticatedAdmins = Array.from(adminSet);
          await db.updateConfig({ authenticatedAdmins: cfg.authenticatedAdmins });

          // Update user role
          await db.updateUser(senderJid, { role: matchedCred.role });

          console.log(`✅ [LOGIN] ${pushName} (+${senderPhone}) berhasil login sebagai ${matchedCred.roleLabel}`);
          await sock.sendMessage(chatId, {
            text: `✅ *LOGIN BERHASIL!*\n\n👤 Nomor: *+${senderPhone}*\n🎖️ Role: *${matchedCred.roleLabel}*\n🔑 Username: *${matchedCred.username}*\n\nSesi Admin kamu aktif. Ketik *!menu* untuk melihat semua perintah Admin.\nSesi tersimpan permanen (tidak hilang saat bot restart).`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // ADMIN: !setgroup, !setrole, !setvip, !addvip, !banned, !unban, !addpoint, !resetlimit
        // ----------------------------------------------------------
        case 'setrole': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }

          const targetJid = extractTargetJid(msg, args);
          const validRoles = Object.values(CONFIG.ROLES);
          const newRole = args.find(a => validRoles.includes(a.toLowerCase()))?.toLowerCase();

          if (!targetJid || !newRole) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\n\`!setrole <nomor_wa> <role>\`\n\n*Contoh:*\n• \`!setrole 082342067571 officer\`\n• \`!setrole @user member\`\n\n*Pilihan Role:*\n\`${validRoles.join(', ')}\``
            }, { quoted: msg });
            return;
          }

          await db.updateUser(targetJid, { role: newRole });
          console.log(`👑 [SETROLE] +${targetJid.split('@')[0]} → ${newRole} oleh ${pushName}`);
          await sock.sendMessage(chatId, {
            text: `✅ Role *+${targetJid.split('@')[0]}* diubah menjadi *${CONFIG.ROLE_LABELS[newRole] || newRole}*.`,
            mentions: [targetJid]
          }, { quoted: msg });
          break;
        }

        case 'setvip':
        case 'addvip': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }

          const targetJid = extractTargetJid(msg, args);
          const daysArg = args.find(a => /^\d+$/.test(a));
          const days = daysArg ? parseInt(daysArg, 10) : 2;

          if (!targetJid) {
            await sock.sendMessage(chatId, {
              text: `⚠️ *Format Salah!*\n\`!setvip <nomor_wa> <hari>\`\n\n*Contoh:*\n• \`!setvip 082342067571 2\`\n• \`!setvip @user 7\``
            }, { quoted: msg });
            return;
          }

          const expiryEpoch = Date.now() + (days * 24 * 60 * 60 * 1000);
          await db.updateUser(targetJid, {
            vipType: CONFIG.VIP_TYPES.FAST_TRACK,
            vipExpiredAt: expiryEpoch
          });

          console.log(`⚡ [VIP] Fast-Track → +${targetJid.split('@')[0]} (${days} hari) oleh ${pushName}`);
          await sock.sendMessage(chatId, {
            text: `⚡ *VIP Fast-Track Diaktifkan!*\n• Nomor: *+${targetJid.split('@')[0]}*\n• Durasi: *${days} Hari*\n• Berlaku Sampai: *${formatJakartaTime(new Date(expiryEpoch))}*\n• Kuota AI: *25x/Hari*`,
            mentions: [targetJid]
          }, { quoted: msg });

          try {
            await sock.sendMessage(targetJid, {
              text: `⚡ *VIP FAST-TRACK DIAKTIFKAN!*\n\nAdmin mengaktifkan VIP Fast-Track untuk akunmu.\n• Masa Aktif: *${days} Hari* (Sampai ${formatJakartaTime(new Date(expiryEpoch))})\n• Kuota AI: *25x/Hari*\n\nKetik \`!ai <pertanyaan>\` untuk mulai!`
            });
          } catch {}
          break;
        }

        case 'banned':
        case 'ban': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          const targetJid = extractTargetJid(msg, args);
          if (!targetJid) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!banned 082143856964\` atau \`!banned @user\`` }, { quoted: msg }); return; }
          await db.updateUser(targetJid, { isBanned: true });
          console.log(`🚫 [BAN] +${targetJid.split('@')[0]} diblokir oleh ${pushName}`);
          await sock.sendMessage(chatId, { text: `🚫 User *+${targetJid.split('@')[0]}* berhasil diblokir dari bot 7AI.`, mentions: [targetJid] }, { quoted: msg });
          break;
        }

        case 'unban': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          const targetJid = extractTargetJid(msg, args);
          if (!targetJid) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!unban 082143856964\` atau \`!unban @user\`` }, { quoted: msg }); return; }
          await db.updateUser(targetJid, { isBanned: false });
          await db.resetWarnings(chatId, targetJid);
          console.log(`✅ [UNBAN] +${targetJid.split('@')[0]} dibuka blokirnya oleh ${pushName}`);
          await sock.sendMessage(chatId, { text: `✅ Blokir untuk *+${targetJid.split('@')[0]}* berhasil dibuka.`, mentions: [targetJid] }, { quoted: msg });
          break;
        }

        case 'addpoint':
        case 'addpoin': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          const targetJid = extractTargetJid(msg, args);
          const amountArg = args.find(a => /^-?\d+$/.test(a));
          const amount = amountArg ? parseInt(amountArg, 10) : 0;
          if (!targetJid || amount === 0) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!addpoint 082143856964 50\` atau \`!addpoint @user 50\`` }, { quoted: msg }); return; }
          const updatedPoints = await db.addPoints(targetJid, amount);
          console.log(`💰 [ADDPOINT] +${targetJid.split('@')[0]} +${amount} Poin → Total: ${updatedPoints} oleh ${pushName}`);
          await sock.sendMessage(chatId, {
            text: `💰 Berhasil menambahkan *${amount > 0 ? '+' : ''}${amount} Poin* untuk *+${targetJid.split('@')[0]}*. Total: *${updatedPoints} Poin*.`,
            mentions: [targetJid]
          }, { quoted: msg });
          break;
        }

        case 'resetlimit': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          const result = await db.resetDailyLimits();
          console.log(`🔄 [RESETLIMIT] Manual reset oleh ${pushName}. Total: ${result.totalReset}`);
          await sock.sendMessage(chatId, {
            text: `🔄 *RESET LIMIT MANUAL BERHASIL!*\n\n• Total User Ter-reset: *${result.totalReset}*\n• Fast-Track Expired: *${result.expiredFastTrack.length}*\n• Real VIP Dinonaktifkan: *${result.demotedRealVip.length}*\n• Real VIP Diperpanjang: *${result.renewedRealVip.length}*`
          }, { quoted: msg });
          break;
        }

        case 'resetwarn': {
          const isAdmin = await db.isUserAdmin(senderJid);
          if (!isAdmin) { await sock.sendMessage(chatId, { text: `⛔ Hanya Admin!` }, { quoted: msg }); return; }
          const targetJid = extractTargetJid(msg, args);
          if (!targetJid) { await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!resetwarn @user\`` }, { quoted: msg }); return; }
          await db.resetWarnings(chatId, targetJid);
          await sock.sendMessage(chatId, { text: `✅ Peringatan untuk *@${targetJid.split('@')[0]}* berhasil direset.`, mentions: [targetJid] }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // STREAK SYSTEM (!daily, !claim, !streak, !streaktop, !belifreeze)
        // ----------------------------------------------------------
        case 'daily':
        case 'claim': {
          const streakRes = await db.claimDailyStreak(senderJid, pushName);
          if (streakRes.alreadyClaimed) {
            await sock.sendMessage(chatId, {
              text: `🔥 *STREAK HARI INI SUDAH DIKLAIM!*\n\n• Streak Aktif: *${streakRes.streakCount} hari*\n• Rekor Terbaik: *${streakRes.bestStreak} hari*\n• Streak Freeze: *${streakRes.streakFreezes}*\n\n_Kembali lagi besok untuk lanjutkan streak kamu!_`
            }, { quoted: msg });
            break;
          }
          const freezeNote = streakRes.usedFreeze ? `\n🧊 *1 Streak Freeze otomatis terpakai* untuk menyelamatkan streak kamu!` : '';
          await sock.sendMessage(chatId, {
            text: `🔥 *CHECK-IN STREAK BERHASIL!*\n\n• Streak Sekarang: *${streakRes.streakCount} hari*\n• Rekor Terbaik: *${streakRes.bestStreak} hari*\n• Bonus Poin: *+${streakRes.bonusPoints} Poin*\n• Total Poin: *${streakRes.totalPoints} Poin*\n• Streak Freeze: *${streakRes.streakFreezes}*${freezeNote}`
          }, { quoted: msg });
          break;
        }

        case 'streak': {
          const u = await db.getUser(senderJid, pushName);
          const todayKey = db.getJakartaDateKey();
          const claimedToday = u.lastStreakDate === todayKey;
          await sock.sendMessage(chatId, {
            text: `🔥 *STATISTIK STREAK — ${pushName}*\n\n• Streak Saat Ini: *${u.streakCount || 0} hari*\n• Rekor Terbaik: *${u.bestStreak || 0} hari*\n• Streak Freeze: *${u.streakFreezes ?? 1}*\n• Status Hari Ini: ${claimedToday ? '✅ Sudah check-in' : '⏳ Belum check-in (ketik `!daily`)'}\n\n_Gunakan \`!belifreeze\` untuk beli 1 freeze (30 poin)._`
          }, { quoted: msg });
          break;
        }

        case 'streaktop':
        case 'topstreak': {
          const topStreaks = await db.getStreakLeaderboard(10);
          if (topStreaks.length === 0) {
            await sock.sendMessage(chatId, { text: `🔥 Belum ada data streak. Jadilah yang pertama dengan \`!daily\`!` }, { quoted: msg });
            break;
          }
          const lines = topStreaks.map((item, idx) => `${idx + 1}. 🔥 *${item.name}* — *${item.streakCount} hari* (Best: ${item.bestStreak})`).join('\n');
          await sock.sendMessage(chatId, { text: `🏆 *TOP 10 STREAK 7AI*\n────────────────────────────\n${lines}` }, { quoted: msg });
          break;
        }

        case 'belifreeze': {
          const buyRes = await db.buyStreakFreeze(senderJid, 30);
          if (!buyRes.ok) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Poin belum cukup! Harga *1 Streak Freeze* = *30 Poin*.\nPoin kamu saat ini: *${buyRes.points} Poin*.`
            }, { quoted: msg });
            break;
          }
          await sock.sendMessage(chatId, {
            text: `🧊 *Streak Freeze berhasil dibeli!*\n\n• Sisa Poin: *${buyRes.points} Poin*\n• Total Freeze: *${buyRes.freezes}*`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // NEW: NATIVE WHATSAPP POLL (!poll pertanyaan | opsi1 | opsi2)
        // ----------------------------------------------------------
        case 'poll': {
          const parts = fullText.split('|').map((s) => s.trim()).filter(Boolean);
          if (parts.length < 3) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Format salah!\nContoh: \`!poll Mau belajar apa? | MTK | IPA | Bahasa Inggris\``
            }, { quoted: msg });
            break;
          }
          const pollName = parts[0];
          const pollValues = parts.slice(1, 13);
          await sock.sendMessage(chatId, {
            poll: {
              name: pollName,
              values: pollValues,
              selectableCount: 1
            }
          });
          break;
        }

        // ----------------------------------------------------------
        // NEW: SHARED GROUP NOTES (!note add/list/get/del)
        // ----------------------------------------------------------
        case 'note': {
          const sub = (args[0] || '').toLowerCase();
          const restText = args.slice(1).join(' ').trim();

          if (sub === 'add') {
            const sepIdx = restText.indexOf('|');
            if (sepIdx === -1) {
              await sock.sendMessage(chatId, { text: `⚠️ Contoh: \`!note add Rumus Luas | L = p x l\`` }, { quoted: msg });
              break;
            }
            const title = restText.slice(0, sepIdx).trim();
            const content = restText.slice(sepIdx + 1).trim();
            if (!title || !content) {
              await sock.sendMessage(chatId, { text: `⚠️ Judul dan isi catatan wajib diisi.` }, { quoted: msg });
              break;
            }
            const saved = await db.addGroupNote(chatId, title, content, pushName);
            await sock.sendMessage(chatId, { text: `📝 Catatan *${saved.title}* tersimpan di database!` }, { quoted: msg });
          } else if (sub === 'list') {
            const notes = await db.listGroupNotes(chatId);
            if (!notes.length) {
              await sock.sendMessage(chatId, { text: `📝 Belum ada catatan di grup ini. Tambah dengan \`!note add Judul | Isi\`.` }, { quoted: msg });
              break;
            }
            const list = notes.map((n, i) => `${i + 1}. *${n.title}* — _oleh ${n.author}_`).join('\n');
            await sock.sendMessage(chatId, { text: `📚 *DAFTAR CATATAN GRUP*\n────────────────────────────\n${list}\n\nLihat isi: \`!note get <judul>\`` }, { quoted: msg });
          } else if (sub === 'get') {
            const found = await db.getGroupNote(chatId, restText);
            if (!found) {
              await sock.sendMessage(chatId, { text: `❌ Catatan "${restText}" tidak ditemukan.` }, { quoted: msg });
              break;
            }
            await sock.sendMessage(chatId, { text: `📝 *${found.title}*\n────────────────────────────\n${found.content}\n\n_Oleh ${found.author}_` }, { quoted: msg });
          } else if (sub === 'del') {
            const deleted = await db.deleteGroupNote(chatId, restText);
            await sock.sendMessage(chatId, { text: deleted ? `🗑️ Catatan *${restText}* dihapus.` : `❌ Catatan "${restText}" tidak ditemukan.` }, { quoted: msg });
          } else {
            await sock.sendMessage(chatId, { text: `📝 *Perintah Catatan:*\n• \`!note add <judul> | <isi>\`\n• \`!note list\`\n• \`!note get <judul>\`\n• \`!note del <judul>\`` }, { quoted: msg });
          }
          break;
        }

        // ----------------------------------------------------------
        // NEW: AI SUMMARIZER (!ringkas / !summarize)
        // ----------------------------------------------------------
        case 'ringkas':
        case 'summarize': {
          const quotedText = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation
            || msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text
            || '';
          const sourceText = fullText || quotedText;
          if (!sourceText || sourceText.length < 20) {
            await sock.sendMessage(chatId, {
              text: `⚠️ Masukkan atau reply teks yang ingin diringkas!\nContoh: \`!ringkas <paragraf materi>\``
            }, { quoted: msg });
            break;
          }

          const maxLimit = await db.getUserMaxAiLimit(senderJid);
          if (user.aiUsedToday >= maxLimit) {
            await sock.sendMessage(chatId, {
              text: `🚫 Limit AI hari ini sudah habis (*${user.aiUsedToday}/${maxLimit}*). Reset otomatis jam 00:00 WIB.`
            }, { quoted: msg });
            break;
          }

          await sock.sendMessage(chatId, { text: `⏳ *Meringkas teks dengan 7AI...*` }, { quoted: msg });
          const summaryPrompt = `Ringkas teks berikut dalam bahasa Indonesia menjadi 3-6 poin penting yang mudah dipahami siswa SMP, singkat dan jelas:\n\n${sourceText}`;
          const summary = await aiService.askAI(summaryPrompt, user);
          const currentUsage = await db.incrementAiUsage(senderJid);
          const remainingLimit = maxLimit === Infinity ? 'Unlimited (∞)' : Math.max(0, maxLimit - currentUsage);

          await sock.sendMessage(chatId, {
            text: `📝 *RINGKASAN 7AI*\n────────────────────────────\n${summary}\n\n📊 Sisa Kuota: *${remainingLimit}*`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // NEW: AI PROVIDER STATUS (!aimodel / !provider)
        // ----------------------------------------------------------
        case 'aimodel':
        case 'provider': {
          const p = aiService.getProviderSummary();
          await sock.sendMessage(chatId, {
            text:
`🤖 *STATUS PROVIDER AI 7AI*
────────────────────────────
1️⃣ *Primary — ${p.primary.name}*
• Model: \`${p.primary.model}\`
• Endpoint: \`${p.primary.baseUrl}\`
• API Key Aktif: *${p.primary.keysConfigured} key*

2️⃣ *Fallback — ${p.fallback.name}*
• Model: \`${p.fallback.model}\`
• Endpoint: \`${p.fallback.baseUrl}\`
• API Key Aktif: *${p.fallback.keysConfigured} key*

📡 *Terakhir Dipakai:* ${p.lastUsedProvider}`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // NEW: POMODORO STUDY TIMER (!pomodoro [belajar] [istirahat])
        // ----------------------------------------------------------
        case 'pomodoro': {
          const studyMins = Math.min(120, Math.max(1, parseInt(args[0] || '25', 10) || 25));
          const breakMins = Math.min(60, Math.max(1, parseInt(args[1] || '5', 10) || 5));
          const now = Date.now();
          const studyEnd = now + studyMins * 60 * 1000;
          const breakEnd = studyEnd + breakMins * 60 * 1000;

          await db.addReminder(senderJid, chatId, `🍅 Sesi belajar Pomodoro (${studyMins} menit) selesai! Waktunya istirahat ${breakMins} menit.`, studyEnd);
          await db.addReminder(senderJid, chatId, `✅ Istirahat (${breakMins} menit) selesai! Siap lanjut sesi belajar berikutnya?`, breakEnd);

          await sock.sendMessage(chatId, {
            text:
`🍅 *POMODORO DIMULAI!*
────────────────────────────
• Fokus Belajar: *${studyMins} menit*
• Istirahat: *${breakMins} menit*
• Mulai Istirahat: *${formatJakartaTime(new Date(studyEnd))}*
• Selesai Total: *${formatJakartaTime(new Date(breakEnd))}*

_Pengingat otomatis akan dikirim di chat ini!_`
          }, { quoted: msg });
          break;
        }

        // ----------------------------------------------------------
        // NEW: BOT HEALTH / PERSISTENCE STATUS (!ping, !status)
        // ----------------------------------------------------------
        case 'ping':
        case 'status': {
          const uptimeSec = Math.floor((Date.now() - botStartedAt) / 1000);
          const days = Math.floor(uptimeSec / 86400);
          const hours = Math.floor((uptimeSec % 86400) / 3600);
          const mins = Math.floor((uptimeSec % 3600) / 60);
          const secs = uptimeSec % 60;
          const uptimeLabel = days > 0 ? `${days}h ${hours}j ${mins}m ${secs}d` : `${hours}j ${mins}m ${secs}d`;

          const mem = process.memoryUsage();
          const rssMb = (mem.rss / (1024 * 1024)).toFixed(1);
          const heapUsedMb = (mem.heapUsed / (1024 * 1024)).toFixed(1);
          const totalRamGb = (osTotalmem() / (1024 ** 3)).toFixed(2);
          const usedRamGb = ((osTotalmem() - osFreemem()) / (1024 ** 3)).toFixed(2);
          const ramPct = (((osTotalmem() - osFreemem()) / osTotalmem()) * 100).toFixed(0);
          const cpuList = osCpus();
          const cpuModel = cpuList[0]?.model?.trim() || 'Unknown CPU';
          const cpuCores = cpuList.length;
          const loads = osLoadavg().map((v) => v.toFixed(2)).join(', ');

          const dbStats = await db.getDatabaseStats();
          const cacheStats = msgRetryCounterCache.getStatsSummary();
          const runtimeLabel = (globalThis as any).Bun ? `Bun ${(globalThis as any).Bun.version}` : `Node ${process.version}`;
          const wsState = activeSock?.ws?.readyState === 1 ? '🟢 Terhubung' : '🟡 Reconnecting';

          await sock.sendMessage(chatId, {
            text:
`🟢 *STATUS & DETAIL SISTEM 7AI*
────────────────────────────
🌐 *Website Resmi:* https://7ai-bot.aviham.web.id
📡 *Koneksi WA:* ${wsState}
⏱️ *Uptime Bot:* ${uptimeLabel}
⚙️ *Runtime:* ${runtimeLabel}

🖥️ *DETAIL SISTEM SERVER*
• Hostname: *${osHostname()}*
• OS / Arch: *${osPlatform()} (${osArch()})*
• Kernel: *${osRelease()}*
• CPU: *${cpuModel}* (${cpuCores} Core)
• Load Avg: *${loads}*
• RAM Server: *${usedRamGb} / ${totalRamGb} GB* (${ramPct}%)
• Memori Bot: *${rssMb} MB RSS* | *${heapUsedMb} MB Heap*

💾 *DATABASE & CACHE*
• DB Cache: *${dbStats.cacheActive ? 'Aktif' : 'Cold'}*
• Users Tersimpan: *${dbStats.usersCount}*
• Grup Terdaftar: *${dbStats.registeredGroupsCount}*
• Catatan Grup: *${dbStats.notesCount}*
• Runtime Cache: *${cacheStats.keys} keys* (restored: ${cacheStats.restoredOnBoot})`
          }, { quoted: msg });
          break;
        }

        default:
          // Unknown command - silently ignore or hint
          if (command.length > 0) {
            console.log(`❓ [UNKNOWN CMD] !${command} dari ${pushName} (${senderPhone})`);
          }
          break;
      }

    } catch (err) {
      console.error(`[HANDLER ERROR] ❌ Kesalahan memproses pesan:`, err);
    }
  });

  return sock;
}

// Start the application
startBot().catch((err) => {
  console.error('[FATAL ERROR] ❌ Gagal menjalankan bot:', err);
});
