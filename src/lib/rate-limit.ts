import { Redis } from '@upstash/redis';
import type { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import type { SessionMode } from './schemas';

export const DEVICE_COOKIE_NAME = 'sp_device';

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
const MAX_MEM_ENTRIES = 2000;

let redisClient: Redis | null | undefined;

function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[rate-limit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN missing in production; falling back to per-instance in-memory rate limits.'
      );
    }
    redisClient = null;
    return null;
  }

  redisClient = new Redis({ url, token });
  return redisClient;
}

// Fallback in-memory khusus local dev (tidak dibagikan antar serverless instance)
const memCounters = new Map<string, { value: number; expiresAt: number }>();
const memSessions = new Map<string, { record: SessionRecord; expiresAt: number }>();

function pruneMap<T extends { expiresAt: number }>(map: Map<string, T>, now: number): void {
  if (map.size < MAX_MEM_ENTRIES) return;
  for (const [k, v] of map) {
    if (v.expiresAt <= now) map.delete(k);
  }
  while (map.size >= MAX_MEM_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

async function incrWithTtl(key: string, amount: number, ttlSec: number): Promise<number> {
  const redis = getRedis();
  if (redis) {
    const pipeline = redis.pipeline();
    pipeline.incrby(key, amount);
    pipeline.expire(key, ttlSec, 'NX');
    const [nextVal] = await pipeline.exec<[number, number]>();
    return nextVal;
  }

  const now = Date.now();
  const existing = memCounters.get(key);
  if (!existing || existing.expiresAt <= now) {
    pruneMap(memCounters, now);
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
  const now = Date.now();
  pruneMap(memSessions, now);
  memSessions.set(record.sessionId, {
    record,
    expiresAt: now + ttlSec * 1000,
  });
}

function getCookieSecret(): string {
  const secret = process.env.COOKIE_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('COOKIE_SECRET must be configured in production.');
    }
    return 'dev-insecure-cookie-secret';
  }
  return secret;
}

export function getMaxSessionSec(mode: SessionMode): number {
  return mode === 'classic_chat' ? 12 * 60 : 3 * 60;
}

export function signDeviceId(deviceId: string): string {
  const sig = crypto
    .createHmac('sha256', getCookieSecret())
    .update(deviceId)
    .digest('hex')
    .slice(0, 24);
  return `${deviceId}.${sig}`;
}

export function verifyDeviceCookie(raw: string | undefined): string | null {
  if (!raw || !raw.includes('.')) return null;
  const [deviceId, sig] = raw.split('.');
  if (!deviceId || !sig) return null;
  const expected = signDeviceId(deviceId).split('.')[1];
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return deviceId;
}

export async function readJsonWithLimit(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; data: unknown } | { ok: false; status: 400 | 413; error: string }> {
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    return { ok: false, status: 413, error: 'Ukuran permintaan terlalu besar.' };
  }

  const reader = req.body?.getReader();
  if (!reader) {
    try {
      return { ok: true, data: await req.json() };
    } catch {
      return { ok: false, status: 400, error: 'Body JSON tidak valid.' };
    }
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return { ok: false, status: 413, error: 'Ukuran permintaan terlalu besar.' };
    }
    chunks.push(value);
  }

  try {
    return { ok: true, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { ok: false, status: 400, error: 'Body JSON tidak valid.' };
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return part.slice(eq + 1).trim();
      }
    }
  }
  return undefined;
}

export function getClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if (vercelIp) return vercelIp;

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }

  return '127.0.0.1';
}

export function isOriginAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // Same-origin server/non-CORS calls
  const host = req.headers.get('host');
  if (host && (origin === `https://${host}` || origin === `http://${host}`)) {
    return true;
  }
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

export function getDeviceContext(req: Request): { deviceId: string; isNew: boolean } {
  const existing = verifyDeviceCookie(readCookie(req, DEVICE_COOKIE_NAME));
  if (existing) {
    return { deviceId: existing, isNew: false };
  }
  return { deviceId: crypto.randomUUID(), isNew: true };
}

export function attachDeviceCookie(res: NextResponse, deviceId: string, isNew: boolean): void {
  if (!isNew) return;
  res.cookies.set(DEVICE_COOKIE_NAME, signDeviceId(deviceId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 90,
  });
}

export async function checkEvalRateLimit(
  deviceId: string,
  ip: string
): Promise<{ allowed: boolean; status?: number; error?: string }> {
  if (process.env.NODE_ENV !== 'production' && process.env.ENFORCE_DEV_LIMITS !== 'true') {
    return { allowed: true };
  }

  const hourKey = new Date().toISOString().slice(0, 13);
  const ipCount = await incrWithTtl(`eval:ip:${ip}:${hourKey}`, 1, 3700);
  if (ipCount > 60) {
    return {
      allowed: false,
      status: 429,
      error: 'Terlalu banyak permintaan evaluasi dari jaringan ini. Coba lagi nanti.',
    };
  }

  const devCount = await incrWithTtl(`eval:dev:${deviceId}:${hourKey}`, 1, 3700);
  if (devCount > 20) {
    return {
      allowed: false,
      status: 429,
      error: 'Terlalu banyak permintaan evaluasi dalam satu jam. Coba lagi nanti.',
    };
  }

  return { allowed: true };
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

  // 2. Jalur Sesi Baru: cek IP & Device dulu, baru potong Global Circuit Breaker terakhir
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

  // Device daily minutes (rollback if this request exceeds the cap so shorter modes stay available)
  const devMinKey = `live:dev:min:${params.deviceId}:${dayKey}`;
  const devMin = await incrWithTtl(devMinKey, reserveMinutes, 26 * 3600);
  if (devMin > deviceDailyLimit) {
    await incrWithTtl(devMinKey, -reserveMinutes, 26 * 3600);
    return {
      allowed: false,
      status: 429,
      error: `Jatah latihan harian (${deviceDailyLimit} menit/hari) di perangkat ini sudah tercapai.`,
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  // Global Circuit Breaker (terakhir agar user/IP yang kena limit tidak membakar kuota global)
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
