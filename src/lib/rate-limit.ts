import { Redis } from '@upstash/redis';
import crypto from 'node:crypto';
import type { SessionMode } from './schemas';

export interface SessionRecord {
  sessionId: string;
  deviceId: string;
  issuedAt: number;
  maxSessionSec: number;
  reconnectCount: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  status?: number;
  error?: string;
  remainingSec: number;
  reconnectCount: number;
}

const MAX_RECONNECTS = 3;

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

// Fallback in-memory khusus local dev (tidak dibagikan antar serverless instance)
const memCounters = new Map<string, { value: number; expiresAt: number }>();
const memSessions = new Map<string, { record: SessionRecord; expiresAt: number }>();

async function incrWithTtl(key: string, amount: number, ttlSec: number): Promise<number> {
  const redis = getRedis();
  if (redis) {
    const nextVal = await redis.incrby(key, amount);
    if (nextVal === amount) {
      await redis.expire(key, ttlSec);
    }
    return nextVal;
  }

  const now = Date.now();
  const existing = memCounters.get(key);
  if (!existing || existing.expiresAt <= now) {
    memCounters.set(key, { value: amount, expiresAt: now + ttlSec * 1000 });
    return amount;
  }
  existing.value += amount;
  return existing.value;
}

async function getSession(sessionId: string): Promise<SessionRecord | null> {
  const redis = getRedis();
  if (redis) {
    return (await redis.get<SessionRecord>(`live:session:${sessionId}`)) ?? null;
  }
  const item = memSessions.get(sessionId);
  if (!item || item.expiresAt <= Date.now()) {
    memSessions.delete(sessionId);
    return null;
  }
  return item.record;
}

async function setSession(record: SessionRecord, ttlSec: number): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(`live:session:${record.sessionId}`, record, { ex: ttlSec });
    return;
  }
  memSessions.set(record.sessionId, {
    record,
    expiresAt: Date.now() + ttlSec * 1000,
  });
}

export function getMaxSessionSec(mode: SessionMode): number {
  return mode === 'classic_chat' ? 12 * 60 : 3 * 60;
}

export function signDeviceId(deviceId: string): string {
  const secret = process.env.COOKIE_SECRET || 'dev-insecure-cookie-secret';
  const sig = crypto.createHmac('sha256', secret).update(deviceId).digest('hex').slice(0, 24);
  return `${deviceId}.${sig}`;
}

export function verifyDeviceCookie(raw: string | undefined): string | null {
  if (!raw || !raw.includes('.')) return null;
  const [deviceId, sig] = raw.split('.');
  if (!deviceId || !sig) return null;
  const expected = signDeviceId(deviceId).split('.')[1];
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return deviceId;
}

/**
 * Mengimplementasikan proteksi berlapis + Bagian 10.1 (Reconnect tanpa double-counting).
 */
export async function checkAndReserveQuota(params: {
  sessionId: string;
  deviceId: string;
  ip: string;
  mode: SessionMode;
  isReconnect: boolean;
}): Promise<QuotaCheckResult> {
  const now = Date.now();
  const maxSessionSec = getMaxSessionSec(params.mode);

  // Local dev: tanpa pembatasan kuota agar bebas uji coba
  if (process.env.NODE_ENV !== 'production' && process.env.ENFORCE_DEV_LIMITS !== 'true') {
    return {
      allowed: true,
      remainingSec: maxSessionSec,
      reconnectCount: params.isReconnect ? 1 : 0,
    };
  }

  // 1. Jalur Reconnect: TIDAK memotong jatah harian atau circuit breaker lagi (Bagian 10.1)
  if (params.isReconnect) {
    const existing = await getSession(params.sessionId);
    if (!existing || existing.deviceId !== params.deviceId) {
      return {
        allowed: false,
        status: 400,
        error: 'Sesi sebelumnya tidak ditemukan atau sudah berakhir. Silakan mulai sesi baru.',
        remainingSec: 0,
        reconnectCount: 0,
      };
    }

    if (existing.reconnectCount >= MAX_RECONNECTS) {
      return {
        allowed: false,
        status: 429,
        error: 'Batas reconnect sesi tercapai (maks 3x). Simpan hasil atau mulai sesi baru.',
        remainingSec: 0,
        reconnectCount: existing.reconnectCount,
      };
    }

    const elapsedSec = Math.floor((now - existing.issuedAt) / 1000);
    const remainingSec = existing.maxSessionSec - elapsedSec;
    if (remainingSec < 30) {
      return {
        allowed: false,
        status: 410,
        error: 'Sisa durasi sesi sudah habis. Silakan mulai sesi baru.',
        remainingSec: 0,
        reconnectCount: existing.reconnectCount,
      };
    }

    const updated: SessionRecord = {
      ...existing,
      reconnectCount: existing.reconnectCount + 1,
    };
    await setSession(updated, remainingSec + 120);

    return {
      allowed: true,
      remainingSec,
      reconnectCount: updated.reconnectCount,
    };
  }

  // 2. Jalur Sesi Baru: cek Circuit Breaker Global, Device Cookie, dan IP Longgar (CGNAT-safe)
  const dayKey = new Date().toISOString().slice(0, 10);
  const hourKey = new Date().toISOString().slice(0, 13);
  const reserveMinutes = Math.ceil(maxSessionSec / 60);

  const isDev = process.env.NODE_ENV !== 'production';
  const dailyBudget = Number(process.env.DAILY_BUDGET_MINUTES || (isDev ? 5000 : 500));
  const deviceDailyLimit = Number(
    process.env.DEVICE_DAILY_MINUTES_LIMIT || (isDev ? 300 : 30)
  );
  const deviceHourlyLimit = Number(
    process.env.DEVICE_HOURLY_SESSIONS_LIMIT || (isDev ? 100 : 10)
  );
  const ipHourlyLimit = Number(
    process.env.IP_HOURLY_SESSIONS_LIMIT || (isDev ? 200 : 40)
  );

  // Global Circuit Breaker
  const globalUsed = await incrWithTtl(`live:global:min:${dayKey}`, reserveMinutes, 26 * 3600);
  if (globalUsed > dailyBudget) {
    return {
      allowed: false,
      status: 503,
      error: 'Kuota harian server sedang penuh. Coba lagi besok ya!',
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  // Device daily minutes
  const devMin = await incrWithTtl(
    `live:dev:min:${params.deviceId}:${dayKey}`,
    reserveMinutes,
    26 * 3600
  );
  if (devMin > deviceDailyLimit) {
    return {
      allowed: false,
      status: 429,
      error: `Jatah latihan harian (${deviceDailyLimit} menit/hari) di perangkat ini sudah tercapai.`,
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  // Device hourly sessions
  const devSessions = await incrWithTtl(
    `live:dev:sess:${params.deviceId}:${hourKey}`,
    1,
    3700
  );
  if (devSessions > deviceHourlyLimit) {
    return {
      allowed: false,
      status: 429,
      error: 'Terlalu banyak sesi dalam satu jam. Istirahat sebentar lalu coba lagi.',
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  // Loose IP hourly limit (CGNAT-safe)
  const ipSessions = await incrWithTtl(`live:ip:sess:${params.ip}:${hourKey}`, 1, 3700);
  if (ipSessions > ipHourlyLimit) {
    return {
      allowed: false,
      status: 429,
      error: 'Terlalu banyak permintaan dari jaringan ini. Coba beberapa saat lagi.',
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  // Simpan record sesi untuk kebutuhan reconnect (Bagian 10.1)
  const record: SessionRecord = {
    sessionId: params.sessionId,
    deviceId: params.deviceId,
    issuedAt: now,
    maxSessionSec,
    reconnectCount: 0,
  };
  await setSession(record, maxSessionSec + 120);

  return {
    allowed: true,
    remainingSec: maxSessionSec,
    reconnectCount: 0,
  };
}
