/**
 * 7A Intelligence (7AI) - Database Module
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

import fs from 'fs';
import path from 'path';
import { CONFIG } from './config.ts';

// Mutex / Queue for serializing file writes and avoiding race conditions
class WriteQueue {
  queue: Promise<any>;

  constructor() {
    this.queue = Promise.resolve();
  }

  enqueue<T>(fn: () => Promise<T>): Promise<T> {
    this.queue = this.queue.then(fn, fn);
    return this.queue;
  }
}

export interface UserRecord {
  name: string;
  role: string;
  vipType: string;
  vipExpiredAt: number | null;
  points: number;
  customAiLimit: number;
  aiUsedToday: number;
  isBanned: boolean;
  createdAt: string;
  streakCount?: number;
  bestStreak?: number;
  lastStreakDate?: string | null;
  streakFreezes?: number;
  [key: string]: any;
}

export interface AttendanceRecord {
  name: string;
  status: string;
  time: string;
}

export interface AttendanceData {
  date: string;
  records: Record<string, AttendanceRecord>;
}

export interface NoteRecord {
  title: string;
  content: string;
  author: string;
  updatedAt: string;
}

export interface DailyResetResult {
  totalReset: number;
  expiredFastTrack: Array<{ jid: string; name: string }>;
  demotedRealVip: Array<{ jid: string; name: string; remainingPoints: number }>;
  renewedRealVip: Array<{ jid: string; name: string; remainingPoints: number; newLimit: number }>;
}

export interface StreakClaimResult {
  alreadyClaimed: boolean;
  streakCount: number;
  bestStreak: number;
  bonusPoints: number;
  totalPoints: number;
  usedFreeze: boolean;
  streakFreezes: number;
  dateKey: string;
}

const fileWriteQueue = new WriteQueue();
let configCache: Record<string, any> | null = null;
let usersCache: Record<string, UserRecord> | null = null;

/**
 * Atomically writes data to a file by writing to a temporary file first,
 * saving a .bak snapshot, then renaming it to the target file.
 */
async function atomicWriteJson(filePath: string, data: any) {
  return fileWriteQueue.enqueue(async () => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tempPath = `${filePath}.${Date.now()}.${Math.random().toString(36).substring(2, 8)}.tmp`;
    const backupPath = `${filePath}.bak`;
    const jsonString = JSON.stringify(data, null, 2);
    await fs.promises.writeFile(tempPath, jsonString, 'utf-8');
    if (fs.existsSync(filePath)) {
      try {
        await fs.promises.copyFile(filePath, backupPath);
      } catch {}
    }
    await fs.promises.rename(tempPath, filePath);

    if (filePath === CONFIG.PATHS.CONFIG_FILE) {
      configCache = data;
    } else if (filePath === CONFIG.PATHS.USERS_FILE) {
      usersCache = data;
    }
  });
}

/**
 * Safely reads JSON from disk with automatic .bak recovery.
 * Returns fallback only if neither primary nor backup file exists/is readable.
 */
async function safeReadJson<T>(filePath: string, fallback: T): Promise<T> {
  const backupPath = `${filePath}.bak`;
  const tryRead = async (target: string): Promise<T | null> => {
    if (!fs.existsSync(target)) return null;
    const content = await fs.promises.readFile(target, 'utf-8');
    return JSON.parse(content) as T;
  };

  try {
    const primary = await tryRead(filePath);
    if (primary !== null) return primary;
    const backup = await tryRead(backupPath);
    if (backup !== null) {
      console.warn(`[Database] Recovered ${filePath} from backup snapshot.`);
      await atomicWriteJson(filePath, backup);
      return backup;
    }
    await atomicWriteJson(filePath, fallback);
    return fallback;
  } catch (err: any) {
    console.error(`[Database] Error reading ${filePath}:`, err?.message || err);
    try {
      if (fs.existsSync(filePath)) {
        const corruptPath = `${filePath}.corrupt.${Date.now()}`;
        await fs.promises.rename(filePath, corruptPath);
        console.warn(`[Database] Corrupted file backed up to ${corruptPath}`);
      }
      const backup = await tryRead(backupPath);
      if (backup !== null) {
        console.warn(`[Database] Restored ${filePath} from ${backupPath}.`);
        await atomicWriteJson(filePath, backup);
        return backup;
      }
      await atomicWriteJson(filePath, fallback);
    } catch (e: any) {
      console.error(`[Database] Failed to recover file ${filePath}:`, e?.message || e);
    }
    return fallback;
  }
}

export const DEFAULT_GROUP_SETTINGS = {
  antiSpam: true,
  antiLink: true,
  antiForward: false,
  antiStickerSpam: false,
  antiToxic: false,
  welcomeMsg: true,
  goodbyeMsg: true,
  gameMode: true,
  aiMode: true,
  autoRead: false,
  groupGuard: true,
  logActivity: false,
  levelNotif: true,
  maintenanceMode: false,
  maxWarns: 3,
  cooldownSec: 5
};

// Clean Default Configurations without dummy templates
const DEFAULT_CONFIG = {
  registeredGroups: [],
  targetGroupId: null,
  authenticatedAdmins: [
    CONFIG.ADMINS.ROOT_ADMIN_JID,
    CONFIG.ADMINS.OPERATIONAL_ADMIN_JID
  ],
  jadwal: "Belum ada jadwal yang diatur. Silakan isi menggunakan perintah !setjadwal <teks>.",
  tugas: "Belum ada daftar tugas/PR yang diatur. Silakan isi menggunakan perintah !settugas <teks>.",
  kas: "Belum ada laporan kas yang diatur. Silakan isi menggunakan perintah !setkas <teks>.",
  absensi: {
    date: '',
    records: {}
  },
  settings: { ...DEFAULT_GROUP_SETTINGS },
  groupSettings: {}, // chatId -> { ...settings }
  warnings: {}, // `${chatId}_${jid}` -> count
  afk: {}, // jid -> { reason, time }
  reminders: [], // [ { id, jid, chatId, message, dueAt } ]
  pendingBroadcasts: {},
  groupNotes: {} // chatId -> { [slug]: NoteRecord }
};

/**
 * Initialize Database directories and files
 */
export async function initDatabase() {
  const dir = CONFIG.PATHS.DATA_DIR;
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Ensure config.json exists and contains designated admins & multi-group array
  const config = await safeReadJson(CONFIG.PATHS.CONFIG_FILE, DEFAULT_CONFIG);
  const adminSet = new Set(config.authenticatedAdmins || []);
  adminSet.add(CONFIG.ADMINS.ROOT_ADMIN_JID);
  adminSet.add(CONFIG.ADMINS.OPERATIONAL_ADMIN_JID);
  config.authenticatedAdmins = Array.from(adminSet);

  if (!Array.isArray(config.registeredGroups)) {
    config.registeredGroups = config.targetGroupId ? [config.targetGroupId] : [];
  }
  if (!config.absensi) {
    config.absensi = { date: '', records: {} };
  }
  if (!config.settings) {
    config.settings = { ...DEFAULT_GROUP_SETTINGS };
  }
  if (!config.groupSettings) {
    config.groupSettings = {};
  }
  if (!config.warnings) {
    config.warnings = {};
  }
  if (!config.afk) {
    config.afk = {};
  }
  if (!config.reminders) {
    config.reminders = [];
  }
  if (!config.groupNotes) {
    config.groupNotes = {};
  }

  // Clear dummy templates if present
  if (config.jadwal && config.jadwal.includes("Upacara Bendera")) {
    config.jadwal = DEFAULT_CONFIG.jadwal;
  }
  if (config.tugas && config.tugas.includes("Latihan Soal Aljabar")) {
    config.tugas = DEFAULT_CONFIG.tugas;
  }
  if (config.kas && config.kas.includes("Saldo Kas Saat Ini: Rp 350.000")) {
    config.kas = DEFAULT_CONFIG.kas;
  }

  await atomicWriteJson(CONFIG.PATHS.CONFIG_FILE, config);

  // Ensure users.json exists with pre-seeded designated admins
  const users = await safeReadJson(CONFIG.PATHS.USERS_FILE, {});

  if (!users[CONFIG.ADMINS.ROOT_ADMIN_JID]) {
    users[CONFIG.ADMINS.ROOT_ADMIN_JID] = {
      name: CONFIG.ADMINS.ROOT_ADMIN_NAME,
      role: CONFIG.ROLES.ROOT_ADMIN,
      vipType: CONFIG.VIP_TYPES.NONE,
      vipExpiredAt: null,
      points: 0,
      customAiLimit: 0,
      aiUsedToday: 0,
      isBanned: false,
      createdAt: new Date().toISOString()
    };
  } else {
    users[CONFIG.ADMINS.ROOT_ADMIN_JID].role = CONFIG.ROLES.ROOT_ADMIN;
    if (users[CONFIG.ADMINS.ROOT_ADMIN_JID].points === 9999) {
      users[CONFIG.ADMINS.ROOT_ADMIN_JID].points = 0;
    }
  }

  if (!users[CONFIG.ADMINS.OPERATIONAL_ADMIN_JID]) {
    users[CONFIG.ADMINS.OPERATIONAL_ADMIN_JID] = {
      name: CONFIG.ADMINS.OPERATIONAL_ADMIN_NAME,
      role: CONFIG.ROLES.OPERATIONAL_ADMIN,
      vipType: CONFIG.VIP_TYPES.NONE,
      vipExpiredAt: null,
      points: 0,
      customAiLimit: 0,
      aiUsedToday: 0,
      isBanned: false,
      createdAt: new Date().toISOString()
    };
  } else {
    users[CONFIG.ADMINS.OPERATIONAL_ADMIN_JID].role = CONFIG.ROLES.OPERATIONAL_ADMIN;
    if (users[CONFIG.ADMINS.OPERATIONAL_ADMIN_JID].points === 9999) {
      users[CONFIG.ADMINS.OPERATIONAL_ADMIN_JID].points = 0;
    }
  }

  await atomicWriteJson(CONFIG.PATHS.USERS_FILE, users);
  console.log('[Database] Database lokal aman berhasil diinisialisasi.');
}

/**
 * Retrieve bot config
 */
export async function getConfig(): Promise<Record<string, any>> {
  if (configCache) return configCache;
  configCache = await safeReadJson(CONFIG.PATHS.CONFIG_FILE, DEFAULT_CONFIG);
  return configCache;
}

/**
 * Update bot config with partial data
 */
export async function updateConfig(patch) {
  const current = await getConfig();
  const updated = { ...current, ...patch };
  await atomicWriteJson(CONFIG.PATHS.CONFIG_FILE, updated);
  return updated;
}

/**
 * Get Settings for a chat/group (falls back to global settings)
 */
export async function getChatSettings(chatId) {
  const config = await getConfig();
  const globalSet = { ...DEFAULT_GROUP_SETTINGS, ...(config.settings || {}) };
  const custom = config.groupSettings?.[chatId] || {};
  return { ...globalSet, ...custom };
}

/**
 * Update Settings for a chat/group
 */
export async function updateChatSettings(chatId, patch) {
  const config = await getConfig();
  if (!config.groupSettings) config.groupSettings = {};
  const base = { ...DEFAULT_GROUP_SETTINGS, ...(config.settings || {}) };
  const current = config.groupSettings[chatId] || {};
  config.groupSettings[chatId] = { ...base, ...current, ...patch };
  await updateConfig({ groupSettings: config.groupSettings });
  return config.groupSettings[chatId];
}

/**
 * Update Global Settings
 */
export async function updateGlobalSettings(patch) {
  const config = await getConfig();
  config.settings = { ...(config.settings || DEFAULT_GROUP_SETTINGS), ...patch };
  await updateConfig({ settings: config.settings });
  return config.settings;
}

/**
 * Anti-Spam Warning System
 */
export async function addWarning(chatId, jid) {
  const config = await getConfig();
  if (!config.warnings) config.warnings = {};
  const key = `${chatId}_${jid}`;
  config.warnings[key] = (config.warnings[key] || 0) + 1;
  await updateConfig({ warnings: config.warnings });
  return config.warnings[key];
}

export async function getWarnings(chatId, jid) {
  const config = await getConfig();
  const key = `${chatId}_${jid}`;
  return config.warnings?.[key] || 0;
}

export async function resetWarnings(chatId, jid) {
  const config = await getConfig();
  if (!config.warnings) return;
  const key = `${chatId}_${jid}`;
  delete config.warnings[key];
  await updateConfig({ warnings: config.warnings });
}

/**
 * AFK System
 */
export async function setUserAfk(jid, reason = "Sedang tidak aktif") {
  const config = await getConfig();
  if (!config.afk) config.afk = {};
  config.afk[jid] = {
    reason,
    time: Date.now()
  };
  await updateConfig({ afk: config.afk });
  return config.afk[jid];
}

export async function getUserAfk(jid) {
  const config = await getConfig();
  return config.afk?.[jid] || null;
}

export async function clearUserAfk(jid) {
  const config = await getConfig();
  if (config.afk && config.afk[jid]) {
    const prev = config.afk[jid];
    delete config.afk[jid];
    await updateConfig({ afk: config.afk });
    return prev;
  }
  return null;
}

/**
 * Reminder / Agenda System
 */
export async function addReminder(jid, chatId, message, dueAt) {
  const config = await getConfig();
  if (!config.reminders) config.reminders = [];
  const reminderItem = {
    id: "REM-" + Date.now().toString(36),
    jid,
    chatId,
    message,
    dueAt
  };
  config.reminders.push(reminderItem);
  await updateConfig({ reminders: config.reminders });
  return reminderItem;
}

export async function checkDueReminders() {
  const config = await getConfig();
  if (!config.reminders || config.reminders.length === 0) return [];
  const now = Date.now();
  const due = config.reminders.filter(r => r.dueAt <= now);
  const remaining = config.reminders.filter(r => r.dueAt > now);
  if (due.length > 0) {
    await updateConfig({ reminders: remaining });
  }
  return due;
}

/**
 * Multi-group: Register a group
 */
export async function registerGroup(groupId) {
  const config = await getConfig();
  const groups = new Set(config.registeredGroups || []);
  groups.add(groupId);
  config.registeredGroups = Array.from(groups);
  config.targetGroupId = groupId;
  await updateConfig({ registeredGroups: config.registeredGroups, targetGroupId: groupId });
  return config.registeredGroups;
}

/**
 * Multi-group: Unregister a group
 */
export async function unregisterGroup(groupId) {
  const cleanId = (groupId || '').trim();
  const config = await getConfig();
  config.registeredGroups = (config.registeredGroups || []).filter(g => {
    const rawG = g.trim();
    return rawG !== cleanId && rawG !== `${cleanId}@g.us` && rawG.split('@')[0] !== cleanId;
  });
  if (config.targetGroupId === cleanId || config.targetGroupId === `${cleanId}@g.us` || config.targetGroupId?.split('@')[0] === cleanId) {
    config.targetGroupId = config.registeredGroups[0] || null;
  }
  await updateConfig({ registeredGroups: config.registeredGroups, targetGroupId: config.targetGroupId });
  return config.registeredGroups;
}

/**
 * Multi-group: Check if a group is registered
 */
export async function isGroupRegistered(groupId) {
  if (!groupId) return false;
  const config = await getConfig();
  const cleanId = groupId.trim();
  return (config.registeredGroups || []).some(g => {
    const rawG = g.trim();
    return rawG === cleanId || rawG === `${cleanId}@g.us` || rawG.split('@')[0] === cleanId;
  });
}

/**
 * Multi-group: Get all registered groups
 */
export async function getRegisteredGroups() {
  const config = await getConfig();
  return config.registeredGroups || [];
}

/**
 * Retrieve all users
 */
export async function getAllUsers(): Promise<Record<string, UserRecord>> {
  if (usersCache) return usersCache;
  usersCache = await safeReadJson<Record<string, UserRecord>>(CONFIG.PATHS.USERS_FILE, {});
  return usersCache;
}

/**
 * Default user template
 */
function createDefaultUser(name = 'Siswa 7A', jid = ''): UserRecord {
  let role = CONFIG.ROLES.MEMBER;
  if (jid === CONFIG.ADMINS.ROOT_ADMIN_JID) {
    role = CONFIG.ROLES.ROOT_ADMIN;
  } else if (jid === CONFIG.ADMINS.OPERATIONAL_ADMIN_JID) {
    role = CONFIG.ROLES.OPERATIONAL_ADMIN;
  }

  return {
    name: name || 'Siswa 7A',
    role,
    vipType: CONFIG.VIP_TYPES.NONE,
    vipExpiredAt: null,
    points: 0,
    customAiLimit: 0,
    aiUsedToday: 0,
    isBanned: false,
    createdAt: new Date().toISOString(),
    streakCount: 0,
    bestStreak: 0,
    lastStreakDate: null,
    streakFreezes: 1
  };
}

/**
 * Get or register a user by JID
 */
export async function getUser(jid, pushName = 'Siswa 7A') {
  const users = await getAllUsers();
  if (!users[jid]) {
    users[jid] = createDefaultUser(pushName, jid);
    await atomicWriteJson(CONFIG.PATHS.USERS_FILE, users);
  } else if (pushName && users[jid].name !== pushName && pushName !== 'Siswa 7A') {
    users[jid].name = pushName;
    await atomicWriteJson(CONFIG.PATHS.USERS_FILE, users);
  }
  return users[jid];
}

/**
 * Update user data by JID
 */
export async function updateUser(jid, patch) {
  const users = await getAllUsers();
  if (!users[jid]) {
    users[jid] = createDefaultUser('Siswa 7A', jid);
  }
  users[jid] = { ...users[jid], ...patch };
  await atomicWriteJson(CONFIG.PATHS.USERS_FILE, users);
  return users[jid];
}

/**
 * Check if a user is currently banned
 */
export async function isUserBanned(jid) {
  const users = await getAllUsers();
  return users[jid]?.isBanned === true;
}

/**
 * Check if a user is an authenticated Admin
 */
export async function isUserAdmin(jid) {
  if (jid === CONFIG.ADMINS.ROOT_ADMIN_JID || jid === CONFIG.ADMINS.OPERATIONAL_ADMIN_JID) {
    return true;
  }

  const config = await getConfig();
  const isAdminInConfig = (config.authenticatedAdmins || []).includes(jid);
  const users = await getAllUsers();
  const user = users[jid];
  const isAdminRole = user && (
    user.role === CONFIG.ROLES.ROOT_ADMIN ||
    user.role === CONFIG.ROLES.SUPERVISOR_ADMIN ||
    user.role === CONFIG.ROLES.OPERATIONAL_ADMIN
  );
  return isAdminInConfig || isAdminRole;
}

/**
 * Check if a user is an Officer or Admin
 */
export async function isUserOfficerOrAdmin(jid) {
  if (await isUserAdmin(jid)) return true;
  const users = await getAllUsers();
  return users[jid]?.role === CONFIG.ROLES.OFFICER;
}

/**
 * Get the current daily AI limit for a user
 */
export async function getUserMaxAiLimit(jid) {
  const user = await getUser(jid);
  
  if (
    user.role === CONFIG.ROLES.ROOT_ADMIN ||
    user.role === CONFIG.ROLES.SUPERVISOR_ADMIN ||
    user.role === CONFIG.ROLES.OPERATIONAL_ADMIN ||
    jid === CONFIG.ADMINS.ROOT_ADMIN_JID ||
    jid === CONFIG.ADMINS.OPERATIONAL_ADMIN_JID
  ) {
    return Infinity;
  }

  if (user.role === CONFIG.ROLES.OFFICER) {
    return CONFIG.AI_LIMITS.officer;
  }

  if (user.vipType === CONFIG.VIP_TYPES.FAST_TRACK) {
    if (user.vipExpiredAt && Date.now() > user.vipExpiredAt) {
      await updateUser(jid, { vipType: CONFIG.VIP_TYPES.NONE, vipExpiredAt: null });
      return CONFIG.AI_LIMITS.member;
    }
    return CONFIG.AI_LIMITS.vip_fast_track;
  }

  if (user.vipType === CONFIG.VIP_TYPES.REAL_VIP) {
    const minLimit = CONFIG.VIP_CONFIG.REAL_VIP.MIN_DAILY_LIMIT;
    return Math.max(minLimit, user.customAiLimit || minLimit);
  }

  return CONFIG.AI_LIMITS.member;
}

/**
 * Add points to user account
 */
export async function addPoints(jid, amount) {
  const user = await getUser(jid);
  const newPoints = (user.points || 0) + amount;
  await updateUser(jid, { points: newPoints });
  return newPoints;
}

/**
 * Deduct points from user account
 */
export async function deductPoints(jid, amount) {
  const user = await getUser(jid);
  const current = user.points || 0;
  if (current < amount) return false;
  const newPoints = current - amount;
  await updateUser(jid, { points: newPoints });
  return newPoints;
}

/**
 * Increment AI usage count for today
 */
export async function incrementAiUsage(jid) {
  const user = await getUser(jid);
  const newUsage = (user.aiUsedToday || 0) + 1;
  await updateUser(jid, { aiUsedToday: newUsage });
  return newUsage;
}

/**
 * Get Leaderboard strictly calculated from accumulated points earned
 */
export async function getTopUsers(limit = 10) {
  const users = await getAllUsers();
  return Object.entries(users)
    .filter(([_, u]) => !u.isBanned && (u.points || 0) > 0)
    .map(([jid, u]) => ({
      jid,
      phone: jid.split('@')[0],
      name: u.name,
      role: u.role,
      vipType: u.vipType,
      points: u.points || 0
    }))
    .sort((a, b) => b.points - a.points)
    .slice(0, limit);
}

/**
 * Record student attendance (Absensi)
 */
export async function recordAttendance(jid, name, status = 'Hadir') {
  const config = await getConfig();
  const today = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeZone: CONFIG.BOT.TIMEZONE
  }).format(new Date());

  if (!config.absensi || config.absensi.date !== today) {
    config.absensi = {
      date: today,
      records: {}
    };
  }

  const timeStr = new Intl.DateTimeFormat('id-ID', {
    timeStyle: 'medium',
    timeZone: CONFIG.BOT.TIMEZONE
  }).format(new Date()) + ' WIB';

  config.absensi.records[jid] = {
    name,
    status,
    time: timeStr
  };

  await updateConfig({ absensi: config.absensi });
  return { date: today, record: config.absensi.records[jid] };
}

/**
 * Get today's attendance summary
 */
export async function getAttendance(): Promise<AttendanceData> {
  const config = await getConfig();
  const today = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeZone: CONFIG.BOT.TIMEZONE
  }).format(new Date());

  if (!config.absensi || config.absensi.date !== today) {
    return {
      date: today,
      records: {}
    };
  }

  return config.absensi as AttendanceData;
}

/**
 * Reset today's attendance
 */
export async function resetAttendance() {
  const today = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'full',
    timeZone: CONFIG.BOT.TIMEZONE
  }).format(new Date());

  const newAbsensi = {
    date: today,
    records: {}
  };
  await updateConfig({ absensi: newAbsensi });
  return newAbsensi;
}

/**
 * Daily Reset Logic
 */
export async function resetDailyLimits(): Promise<DailyResetResult> {
  const users = await getAllUsers();
  const now = Date.now();
  const result: DailyResetResult = {
    totalReset: 0,
    expiredFastTrack: [],
    demotedRealVip: [],
    renewedRealVip: []
  };

  for (const [jid, user] of Object.entries(users)) {
    user.aiUsedToday = 0;
    result.totalReset++;

    if (user.vipType === CONFIG.VIP_TYPES.FAST_TRACK) {
      if (user.vipExpiredAt && now >= user.vipExpiredAt) {
        user.vipType = CONFIG.VIP_TYPES.NONE;
        user.vipExpiredAt = null;
        result.expiredFastTrack.push({ jid, name: user.name });
      }
    }

    if (user.vipType === CONFIG.VIP_TYPES.REAL_VIP) {
      const dailyCost = CONFIG.VIP_CONFIG.REAL_VIP.DAILY_MAINTENANCE_POINTS;
      if ((user.points || 0) < dailyCost) {
        user.vipType = CONFIG.VIP_TYPES.NONE;
        user.customAiLimit = 0;
        result.demotedRealVip.push({ jid, name: user.name, remainingPoints: user.points || 0 });
      } else {
        user.points = (user.points || 0) - dailyCost;
        const dynamicLimit = Math.max(
          CONFIG.VIP_CONFIG.REAL_VIP.MIN_DAILY_LIMIT,
          Math.floor(user.points * CONFIG.VIP_CONFIG.REAL_VIP.PERCENTAGE_OF_REMAINING_POINTS)
        );
        user.customAiLimit = dynamicLimit;
        result.renewedRealVip.push({
          jid,
          name: user.name,
          remainingPoints: user.points,
          newLimit: dynamicLimit
        });
      }
    }
  }

  await atomicWriteJson(CONFIG.PATHS.USERS_FILE, users);
  return result;
}

/**
 * Date helpers for Streak system (Asia/Jakarta YYYY-MM-DD)
 */
export function getJakartaDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CONFIG.BOT.TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

function getTwoDaysAgoDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 2);
  return dt.toISOString().slice(0, 10);
}

/**
 * Daily Streak Claim
 */
export async function claimDailyStreak(jid: string, pushName = 'Siswa 7A'): Promise<StreakClaimResult> {
  const user = await getUser(jid, pushName);
  const todayKey = getJakartaDateKey();
  const yesterdayKey = getPreviousDateKey(todayKey);
  const twoDaysAgoKey = getTwoDaysAgoDateKey(todayKey);

  const currentStreak = user.streakCount || 0;
  const currentBest = user.bestStreak || 0;
  const currentFreezes = user.streakFreezes ?? 1;

  if (user.lastStreakDate === todayKey) {
    return {
      alreadyClaimed: true,
      streakCount: currentStreak,
      bestStreak: currentBest,
      bonusPoints: 0,
      totalPoints: user.points || 0,
      usedFreeze: false,
      streakFreezes: currentFreezes,
      dateKey: todayKey
    };
  }

  let newStreak = 1;
  let usedFreeze = false;
  let remainingFreezes = currentFreezes;

  if (user.lastStreakDate === yesterdayKey) {
    newStreak = currentStreak + 1;
  } else if (user.lastStreakDate === twoDaysAgoKey && currentStreak > 0 && remainingFreezes > 0) {
    newStreak = currentStreak + 1;
    remainingFreezes -= 1;
    usedFreeze = true;
  }

  const newBest = Math.max(currentBest, newStreak);
  const bonusPoints = 10 + Math.min(newStreak, 14) * 2;
  const totalPoints = (user.points || 0) + bonusPoints;

  await updateUser(jid, {
    streakCount: newStreak,
    bestStreak: newBest,
    lastStreakDate: todayKey,
    streakFreezes: remainingFreezes,
    points: totalPoints
  });

  return {
    alreadyClaimed: false,
    streakCount: newStreak,
    bestStreak: newBest,
    bonusPoints,
    totalPoints,
    usedFreeze,
    streakFreezes: remainingFreezes,
    dateKey: todayKey
  };
}

/**
 * Buy a Streak Freeze item with points
 */
export async function buyStreakFreeze(jid: string, cost = 30) {
  const user = await getUser(jid);
  const currentPoints = user.points || 0;
  if (currentPoints < cost) {
    return { ok: false, reason: 'insufficient_points', points: currentPoints, freezes: user.streakFreezes ?? 1 };
  }
  const newPoints = currentPoints - cost;
  const newFreezes = (user.streakFreezes ?? 1) + 1;
  await updateUser(jid, { points: newPoints, streakFreezes: newFreezes });
  return { ok: true, points: newPoints, freezes: newFreezes };
}

/**
 * Streak Leaderboard
 */
export async function getStreakLeaderboard(limit = 10) {
  const users = await getAllUsers();
  return Object.entries(users)
    .filter(([_, u]) => !u.isBanned && (u.streakCount || 0) > 0)
    .map(([jid, u]) => ({
      jid,
      phone: jid.split('@')[0],
      name: u.name,
      streakCount: u.streakCount || 0,
      bestStreak: u.bestStreak || 0,
      lastStreakDate: u.lastStreakDate || null
    }))
    .sort((a, b) => b.streakCount - a.streakCount || b.bestStreak - a.bestStreak)
    .slice(0, limit);
}

/**
 * Shared Group Notes System (persisted in config.json)
 */
function normalizeNoteKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, '-');
}

export async function addGroupNote(chatId: string, title: string, content: string, author: string): Promise<NoteRecord> {
  const config = await getConfig();
  if (!config.groupNotes) config.groupNotes = {};
  if (!config.groupNotes[chatId]) config.groupNotes[chatId] = {};
  const key = normalizeNoteKey(title);
  const record: NoteRecord = {
    title: title.trim(),
    content: content.trim(),
    author,
    updatedAt: new Date().toISOString()
  };
  config.groupNotes[chatId][key] = record;
  await updateConfig({ groupNotes: config.groupNotes });
  return record;
}

export async function listGroupNotes(chatId: string): Promise<NoteRecord[]> {
  const config = await getConfig();
  const bucket = config.groupNotes?.[chatId] || {};
  return Object.values(bucket) as NoteRecord[];
}

export async function getGroupNote(chatId: string, title: string): Promise<NoteRecord | null> {
  const config = await getConfig();
  const key = normalizeNoteKey(title);
  return (config.groupNotes?.[chatId]?.[key] as NoteRecord) || null;
}

export async function deleteGroupNote(chatId: string, title: string): Promise<boolean> {
  const config = await getConfig();
  const key = normalizeNoteKey(title);
  if (!config.groupNotes?.[chatId]?.[key]) return false;
  delete config.groupNotes[chatId][key];
  await updateConfig({ groupNotes: config.groupNotes });
  return true;
}

/**
 * Get Database Cache & Persistence Stats
 */
export async function getDatabaseStats() {
  const [config, users] = await Promise.all([getConfig(), getAllUsers()]);
  return {
    usersCount: Object.keys(users).length,
    registeredGroupsCount: (config.registeredGroups || []).length,
    remindersCount: (config.reminders || []).length,
    notesCount: Object.values(config.groupNotes || {}).reduce((acc: number, bucket: any) => acc + Object.keys(bucket || {}).length, 0),
    dataDir: CONFIG.PATHS.DATA_DIR,
    authDir: CONFIG.PATHS.AUTH_DIR,
    cacheActive: Boolean(configCache && usersCache)
  };
}
