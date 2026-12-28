/**
 * 7A Intelligence (7AI) - Persistent Runtime Cache
 * Stores Baileys retry counters and small runtime state on disk so redeploys
 * reuse existing cache instead of starting cold.
 */

import fs from 'fs';
import path from 'path';
import NodeCache from 'node-cache';
import { CONFIG } from './config.ts';

interface PersistedCachePayload {
  savedAt: string;
  entries: Record<string, { value: unknown; expiresAt: number | null }>;
}

export class PersistentCache {
  private readonly filePath: string;
  private readonly cache: NodeCache;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly backupPath: string;
  private restoredCount = 0;

  constructor(filePath = CONFIG.PATHS.CACHE_FILE, stdTTL = 5 * 60, checkperiod = 60) {
    this.filePath = filePath;
    this.backupPath = `${filePath}.bak`;
    this.cache = new NodeCache({ stdTTL, checkperiod });
    this.loadFromDisk();

    this.cache.on('set', () => this.scheduleSave());
    this.cache.on('del', () => this.scheduleSave());
    this.cache.on('flush', () => this.scheduleSave());
  }

  get raw(): NodeCache {
    return this.cache;
  }

  get<T>(key: string): T | undefined {
    return this.cache.get<T>(key);
  }

  set<T>(key: string, value: T, ttl?: number | string): boolean {
    return ttl !== undefined ? this.cache.set(key, value, ttl) : this.cache.set(key, value);
  }

  del(keys: string | string[]): number {
    return this.cache.del(keys);
  }

  getStatsSummary() {
    const stats = this.cache.getStats();
    return {
      keys: stats.keys,
      hits: stats.hits,
      misses: stats.misses,
      restoredOnBoot: this.restoredCount,
      filePath: this.filePath
    };
  }

  private scheduleSave(delayMs = 1500): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushSync();
    }, delayMs);
    if (typeof this.saveTimer.unref === 'function') {
      this.saveTimer.unref();
    }
  }

  private loadFromDisk(): void {
    const candidates = [this.filePath, this.backupPath];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const raw = fs.readFileSync(candidate, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedCachePayload;
        const now = Date.now();
        let count = 0;

        for (const [key, entry] of Object.entries(parsed.entries || {})) {
          if (!entry) continue;
          if (entry.expiresAt !== null && entry.expiresAt <= now) continue;
          const ttlSec = entry.expiresAt !== null ? Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)) : 0;
          this.cache.set(key, entry.value, ttlSec);
          count++;
        }

        this.restoredCount = count;
        console.log(`[CACHE] Restored ${count} cached entr${count === 1 ? 'y' : 'ies'} from ${path.basename(candidate)}`);
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[CACHE] Failed to read ${candidate}: ${message}`);
      }
    }
  }

  flushSync(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const keys = this.cache.keys();
      const entries: PersistedCachePayload['entries'] = {};
      for (const key of keys) {
        const value = this.cache.get(key);
        if (value === undefined) continue;
        const ttl = this.cache.getTtl(key);
        entries[key] = {
          value,
          expiresAt: ttl && ttl > 0 ? ttl : null
        };
      }

      const payload: PersistedCachePayload = {
        savedAt: new Date().toISOString(),
        entries
      };

      const tmpPath = `${this.filePath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
      if (fs.existsSync(this.filePath)) {
        try { fs.copyFileSync(this.filePath, this.backupPath); } catch {}
      }
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[CACHE] Failed to flush cache: ${message}`);
    }
  }
}

export const msgRetryCounterCache = new PersistentCache(CONFIG.PATHS.CACHE_FILE, 5 * 60, 60);
