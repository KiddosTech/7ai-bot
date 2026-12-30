import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env file without modifying it
dotenv.config({ path: path.join(__dirname, '.env') });

const cleanNumber = (num) => (num || '').replace(/[^0-9]/g, '');

const ROOT_NUMBER = cleanNumber(process.env.ROOT_ADMIN_NUMBER) || '6282342067571';
const OPMIN_NUMBER = cleanNumber(process.env.OPERATIONAL_ADMIN_NUMBER) || '6282143856964';

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const CACHE_DIR = path.resolve(process.env.CACHE_DIR || path.join(DATA_DIR, 'cache'));
const AUTH_DIR = path.resolve(process.env.AUTH_DIR || path.join(__dirname, 'baileys_auth'));

const WEBSITE_URL = (process.env.WEBSITE_URL || 'https://7ai-bot.aviham.web.id').replace(/\/+$/, '');
const COPYRIGHT_TEXT = '© 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW • Released under GPL-3.0';

export const CONFIG = {
  WEBSITE_URL,

  // Copyright & Licensing
  COPYRIGHT: {
    AUTHOR: 'Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW',
    YEAR: '2026',
    LICENSE: 'GPL-3.0',
    TEXT: COPYRIGHT_TEXT,
    FOOTER: `🌐 ${WEBSITE_URL}\n${COPYRIGHT_TEXT}`
  },

  // AI Service Configuration - Primary: Groq (openai/gpt-oss-20b), Fallback: NVIDIA NIM (thinkingmachines/inkling-2-mini)
  AI: {
    BASE_URL: process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1',
    MODEL: process.env.AI_MODEL || 'openai/gpt-oss-20b',
    API_KEY_1: process.env.AI_API_KEY_1 || '',
    API_KEY_2: process.env.AI_API_KEY_2 || '',
    NVIDIA: {
      BASE_URL: process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1',
      MODEL: process.env.NVIDIA_MODEL || 'thinkingmachines/inkling-2-mini',
      API_KEY: process.env.NVIDIA_API_KEY || ''
    },
    SYSTEM_PROMPT: `Kamu adalah 7A Intelligence (7AI), sebuah asisten AI kelas interaktif, cerdas, ramah, dan mendidik khusus untuk keluarga besar Kelas 7A (SMP) dan grup mitra. 
Tugasmu adalah:
1. Membantu siswa dalam belajar, menjawab pertanyaan materi pelajaran (Matematika, IPA, IPS, Bahasa Indonesia, Bahasa Inggris, dll) dengan cara yang mudah dimengerti, sistematis, dan sabar.
2. Memberikan penjelasan langkah demi langkah untuk soal pelajaran.
3. Selalu menggunakan bahasa Indonesia yang sopan, bersahabat, positif, dan menyemangati.
4. Jangan pernah memberikan konten yang tidak pantas untuk anak sekolah menengah.
5. Bersikap seperti teman sekelas sekaligus tutor belajar yang hebat!`
  },

  // Designated Administrators
  ADMINS: {
    ROOT_ADMIN_NUMBER: ROOT_NUMBER,
    ROOT_ADMIN_JID: `${ROOT_NUMBER}@s.whatsapp.net`,
    ROOT_ADMIN_NAME: process.env.ROOT_ADMIN_NAME || 'Root Admin 7A',

    OPERATIONAL_ADMIN_NUMBER: OPMIN_NUMBER,
    OPERATIONAL_ADMIN_JID: `${OPMIN_NUMBER}@s.whatsapp.net`,
    OPERATIONAL_ADMIN_NAME: 'Operational Admin (opmin)'
  },

  // Admin Credentials for !login command
  ADMIN_AUTH_LIST: [
    {
      username: process.env.ADMIN_USERNAME || 'admin',
      aliases: ['root', 'developer'],
      password: process.env.ADMIN_PASSWORD || 'Ilham2013',
      role: 'root_admin',
      roleLabel: '👑 Root Admin (Developer)'
    },
    {
      username: process.env.OPMIN_USERNAME || 'opmin',
      aliases: ['coadmin'],
      password: process.env.OPMIN_PASSWORD || 'Vicha2013',
      role: 'operational_admin',
      roleLabel: '🛡️ Operational Admin (Co-Admin)'
    }
  ],

  // Bot Metadata
  BOT: {
    NAME: '7A Intelligence (7AI)',
    PREFIX: '!',
    TIMEZONE: 'Asia/Jakarta'
  },

  // User Roles
  ROLES: {
    ROOT_ADMIN: 'root_admin',
    SUPERVISOR_ADMIN: 'supervisor_admin',
    OPERATIONAL_ADMIN: 'operational_admin',
    OFFICER: 'officer',
    MEMBER: 'member'
  },

  // Role Display Labels
  ROLE_LABELS: {
    root_admin: '👑 Root Admin (Developer)',
    supervisor_admin: '👨‍🏫 Supervisor Admin (Guru Kelas)',
    operational_admin: '🛡️ Operational Admin (Co-Admin)',
    officer: '🎖️ Officer (Pengurus Kelas 7A)',
    member: '🎓 Member (Siswa 7A)'
  },

  // VIP Types
  VIP_TYPES: {
    NONE: 'none',
    FAST_TRACK: 'fast_track',
    REAL_VIP: 'real_vip'
  },

  VIP_LABELS: {
    none: 'Reguler',
    fast_track: '⚡ VIP Fast-Track',
    real_vip: '💎 Real VIP'
  },

  // Base Daily AI Limits
  AI_LIMITS: {
    root_admin: Infinity,
    supervisor_admin: Infinity,
    operational_admin: Infinity,
    officer: 40,
    vip_fast_track: 25,
    member: 5
  },

  // VIP Rules & Pricing
  VIP_CONFIG: {
    FAST_TRACK: {
      PRICE: 'Rp2.000',
      DURATION_DAYS: 2,
      DAILY_LIMIT: 25,
      PAYMENT_INFO: `💳 *INFO AKTIVASI FAST-TRACK VIP 7AI*\n\n` +
        `⚡ *Tarif:* Rp2.000 untuk masa aktif 2 Hari\n` +
        `🎁 *Fasilitas:* AI Chat 25x / Hari tanpa grinding poin!\n\n` +
        `📱 *Metode Pembayaran Resmi:*\n` +
        `• 🟢 *GoPay:* 0823-4206-7571 (a.n. Root Admin 7AI)\n` +
        `• 🔵 *DANA:* 0823-4206-7571 (a.n. Root Admin 7AI)\n` +
        `• 🔳 *QRIS:* Hubungi Admin untuk meminta kode QRIS\n\n` +
        `Setelah melakukan transfer, silakan kirim bukti screenshot pembayaran ke Admin untuk diaktifkan menggunakan perintah:\n` +
        `\`!setvip <nomor_wa> <hari>\` (contoh: \`!setvip 082342067571 2\`)`
    },
    REAL_VIP: {
      MIN_POINTS_TO_CLAIM: 100,
      INITIAL_COST_POINTS: 50,
      DAILY_MAINTENANCE_POINTS: 50,
      MIN_DAILY_LIMIT: 50,
      PERCENTAGE_OF_REMAINING_POINTS: 0.5
    }
  },

  // Anti-Spam Configuration
  ANTI_SPAM: {
    MAX_MESSAGES_PER_WINDOW: 4,
    WINDOW_MS: 3500, // 3.5 seconds
    COOLDOWN_MS: 5000 // 5 seconds
  },

  // Mini Game Settings
  GAMES: {
    POINTS_PER_CORRECT_ANSWER: 10,
    GAME_TIMEOUT_SECONDS: 90
  },

  // Paths (override via DATA_DIR / CACHE_DIR / AUTH_DIR env vars for persistent redeploys)
  PATHS: {
    DATA_DIR,
    CACHE_DIR,
    CACHE_FILE: path.join(CACHE_DIR, 'runtime-cache.json'),
    USERS_FILE: path.join(DATA_DIR, 'users.json'),
    CONFIG_FILE: path.join(DATA_DIR, 'config.json'),
    AUTH_DIR
  }
};

export default CONFIG;
