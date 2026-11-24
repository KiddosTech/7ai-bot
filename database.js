/**
 * 7A Intelligence (7AI) - Database Module
 * Copyright (c) 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

import fs from 'fs';
import path from 'path';
import { CONFIG } from './config.js';

// Mutex / Queue for serializing file writes and avoiding race conditions
class WriteQueue {
  constructor() {
    this.queue = Promise.resolve();
  }

  enqueue(fn) {
    this.queue = this.queue.then(fn, fn);
    return this.queue;
  }
}

const fileWriteQueue = new WriteQueue();

/**
 * Atomically writes data to a file by writing to a temporary file first,
 * then renaming it to the target file.
 */
async function atomicWriteJson(filePath, data) {
  return fileWriteQueue.enqueue(async () => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tempPath = `${filePath}.${Date.now()}.${Math.random().toString(36).substring(2, 8)}.tmp`;
    const jsonString = JSON.stringify(data, null, 2);
    await fs.promises.writeFile(tempPath, jsonString, 'utf-8');
    await fs.promises.rename(tempPath, filePath);
  });
}

/**
 * Safely reads JSON from disk. Returns fallback if file doesn't exist or is corrupted.
 */
async function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) {
      await atomicWriteJson(filePath, fallback);
      return fallback;
    }
    const content = await fs.promises.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  } catch (err) {
    console.error(`[Database] Error reading ${filePath}:`, err.message);
    try {
      if (fs.existsSync(filePath)) {
        const backupPath = `${filePath}.corrupt.${Date.now()}`;
        await fs.promises.rename(filePath, backupPath);
        console.warn(`[Database] Corrupted file backed up to ${backupPath}`);
      }
      await atomicWriteJson(filePath, fallback);
    } catch (e) {
      console.error(`[Database] Failed to recover file ${filePath}:`, e.message);
    }
    return fallback;
  }
}

// Clean Default Configurations without dummy templates
const DEFAULT_CONFIG = {
  registeredGroups: [], // Multi-Group Support
  targetGroupId: null, // Legacy compatibility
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
  pendingBroadcasts: {}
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

  // Clear dummy templates if they still exist from earlier versions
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

  // Pre-seed Root Admin (0 earned points by default for fair leaderboard)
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
      users[CONFIG.ADMINS.ROOT_ADMIN_JID].points = 0; // Reset dummy 9999 points
    }
  }

  // Pre-seed Operational Admin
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
      users[CONFIG.ADMINS.OPERATIONAL_ADMIN_JID].points = 0; // Reset dummy 9999 points
    }
  }

  await atomicWriteJson(CONFIG.PATHS.USERS_FILE, users);
  console.log('[Database] Database lokal aman berhasil diinisialisasi.');
}

/**
 * Retrieve bot config
 */
export async function getConfig() {
  return await safeReadJson(CONFIG.PATHS.CONFIG_FILE, DEFAULT_CONFIG);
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
  const config = await getConfig();
  config.registeredGroups = (config.registeredGroups || []).filter(g => g !== groupId);
  if (config.targetGroupId === groupId) {
    config.targetGroupId = config.registeredGroups[0] || null;
  }
  await updateConfig({ registeredGroups: config.registeredGroups, targetGroupId: config.targetGroupId });
  return config.registeredGroups;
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
export async function getAllUsers() {
  return await safeReadJson(CONFIG.PATHS.USERS_FILE, {});
}

/**
 * Default user template
 */
function createDefaultUser(name = 'Siswa 7A', jid = '') {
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
    createdAt: new Date().toISOString()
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
  
  // Admins have Unlimited
  if (
    user.role === CONFIG.ROLES.ROOT_ADMIN ||
    user.role === CONFIG.ROLES.SUPERVISOR_ADMIN ||
    user.role === CONFIG.ROLES.OPERATIONAL_ADMIN ||
    jid === CONFIG.ADMINS.ROOT_ADMIN_JID ||
    jid === CONFIG.ADMINS.OPERATIONAL_ADMIN_JID
  ) {
    return Infinity;
  }

  // Officers have 40 limit
  if (user.role === CONFIG.ROLES.OFFICER) {
    return CONFIG.AI_LIMITS.officer; // 40
  }

  // VIP Fast-Track has 25 limit
  if (user.vipType === CONFIG.VIP_TYPES.FAST_TRACK) {
    if (user.vipExpiredAt && Date.now() > user.vipExpiredAt) {
      await updateUser(jid, { vipType: CONFIG.VIP_TYPES.NONE, vipExpiredAt: null });
      return CONFIG.AI_LIMITS.member; // 5
    }
    return CONFIG.AI_LIMITS.vip_fast_track; // 25
  }

  // Real VIP has dynamic limit
  if (user.vipType === CONFIG.VIP_TYPES.REAL_VIP) {
    const minLimit = CONFIG.VIP_CONFIG.REAL_VIP.MIN_DAILY_LIMIT;
    return Math.max(minLimit, user.customAiLimit || minLimit);
  }

  // Regular Member
  return CONFIG.AI_LIMITS.member; // 5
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
export async function getAttendance() {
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

  return config.absensi;
}

/**
 * Reset today's attendance (Officer / Admin)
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
export async function resetDailyLimits() {
  const users = await getAllUsers();
  const now = Date.now();
  const result = {
    totalReset: 0,
    expiredFastTrack: [],
    demotedRealVip: [],
    renewedRealVip: []
  };

  for (const [jid, user] of Object.entries(users)) {
    user.aiUsedToday = 0;
    result.totalReset++;

    // 1. Check Fast-Track Expiry
    if (user.vipType === CONFIG.VIP_TYPES.FAST_TRACK) {
      if (user.vipExpiredAt && now >= user.vipExpiredAt) {
        user.vipType = CONFIG.VIP_TYPES.NONE;
        user.vipExpiredAt = null;
        result.expiredFastTrack.push({ jid, name: user.name });
      }
    }

    // 2. Check Real VIP Maintenance
    if (user.vipType === CONFIG.VIP_TYPES.REAL_VIP) {
      const dailyCost = CONFIG.VIP_CONFIG.REAL_VIP.DAILY_MAINTENANCE_POINTS; // 50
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
