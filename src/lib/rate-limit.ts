import { Redis } from '@upstash/redis';
import type { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import type { SessionMode } from './schemas';

export const DEVICE_COOKIE_NAME = 'sp_device';

export interface SessionRecord {
  sessionId: string;
  deviceId: string;
  accountKey?: string;
  ip?: string;
  issuedAt: number;
  maxSessionSec: number;
  reconnectCount: number;
  settledSec?: number;
  unlimited?: boolean;
}

export interface AccountQuotaOverride {
  dailyMinutesLimit?: number;
  unlimited?: boolean;
  blocked?: boolean;
  xpBonus?: number;
  updatedAt: string;
}

export interface AccountQuotaSnapshot {
  accountKey: string;
  uid?: string;
  email?: string;
  displayName?: string;
  usedSec: number;
  limitSec: number;
  remainingSec: number;
  unlimited: boolean;
  blocked: boolean;
  xpBonus?: number;
  lastSeenAt: string;
}

export interface QuotaCheckResult {
  allowed: boolean;
  status?: number;
  error?: string;
  remainingSec: number;
  reconnectCount: number;
  unlimited?: boolean;
}

const MAX_RECONNECTS = 3;
const MAX_MEM_ENTRIES = 2000;

let redisClient: Redis | null | undefined;

function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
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
const memJson = new Map<string, { value: unknown; expiresAt: number }>();
const memAccountKeys = new Set<string>();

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
  return mode === 'classic_chat' ? 15 * 60 : 3 * 60;
}

export function getAccountKey(uid?: string | null, deviceId?: string): string {
  if (uid) return `user:${uid}`;
  return `dev:${deviceId || 'anon'}`;
}

async function getJsonValue<T>(key: string): Promise<T | null> {
  const redis = getRedis();
  if (redis) {
    return (await redis.get<T>(key)) ?? null;
  }
  const item = memJson.get(key);
  if (!item) return null;
  if (item.expiresAt > 0 && item.expiresAt <= Date.now()) {
    memJson.delete(key);
    return null;
  }
  return item.value as T;
}

async function setJsonValue(key: string, value: unknown, ttlSec?: number): Promise<void> {
  const redis = getRedis();
  if (redis) {
    if (ttlSec) {
      await redis.set(key, value, { ex: ttlSec });
    } else {
      await redis.set(key, value);
    }
    return;
  }
  const now = Date.now();
  pruneMap(memJson, now);
  memJson.set(key, {
    value,
    expiresAt: ttlSec ? now + ttlSec * 1000 : 0,
  });
}

async function getCounter(key: string): Promise<number> {
  const redis = getRedis();
  if (redis) {
    const val = await redis.get<number>(key);
    return Number(val || 0);
  }
  const item = memCounters.get(key);
  if (!item || item.expiresAt <= Date.now()) return 0;
  return item.value;
}

async function setCounter(key: string, value: number, ttlSec: number): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(key, value, { ex: ttlSec });
    return;
  }
  const now = Date.now();
  pruneMap(memCounters, now);
  memCounters.set(key, { value, expiresAt: now + ttlSec * 1000 });
}

async function registerAccountMeta(
  accountKey: string,
  meta?: { uid?: string; email?: string; displayName?: string }
): Promise<void> {
  const redis = getRedis();
  const nowIso = new Date().toISOString();
  if (redis) {
    await redis.sadd('quota:accounts', accountKey);
  } else {
    memAccountKeys.add(accountKey);
  }
  const existing = await getJsonValue<{
    uid?: string;
    email?: string;
    displayName?: string;
    lastSeenAt: string;
  }>(`quota:meta:${accountKey}`);
  await setJsonValue(`quota:meta:${accountKey}`, {
    uid: meta?.uid ?? existing?.uid,
    email: meta?.email ?? existing?.email,
    displayName: meta?.displayName ?? existing?.displayName,
    lastSeenAt: nowIso,
  });
}

export async function getAccountQuotaStatus(
  accountKey: string,
  meta?: { uid?: string; email?: string; displayName?: string },
  options?: { touchMeta?: boolean }
): Promise<AccountQuotaSnapshot> {
  if (options?.touchMeta !== false) {
    await registerAccountMeta(accountKey, meta);
  }
  const dayKey = new Date().toISOString().slice(0, 10);
  const [override, usedSec, bonusSec, storedMeta] = await Promise.all([
    getJsonValue<AccountQuotaOverride>(`quota:override:${accountKey}`),
    getCounter(`live:acct:sec:${accountKey}:${dayKey}`),
    getCounter(`live:acct:bonus:${accountKey}:${dayKey}`),
    getJsonValue<{ uid?: string; email?: string; displayName?: string } & { lastSeenAt: string }>(
      `quota:meta:${accountKey}`
    ),
  ]);

  const defaultLimitMin = Number(process.env.ACCOUNT_DAILY_MINUTES_LIMIT || 15);
  const limitMin =
    override?.dailyMinutesLimit !== undefined ? override.dailyMinutesLimit : defaultLimitMin;
  const limitSec = Math.max(0, Math.round(limitMin * 60)) + Math.max(0, bonusSec);
  const unlimited = Boolean(override?.unlimited);
  const blocked = Boolean(override?.blocked);
  const safeUsedSec = Math.max(0, usedSec);
  const remainingSec = blocked
    ? 0
    : unlimited
      ? 15 * 60
      : Math.max(0, limitSec - safeUsedSec);

  return {
    accountKey,
    uid: storedMeta?.uid ?? meta?.uid,
    email: storedMeta?.email ?? meta?.email,
    displayName: storedMeta?.displayName ?? meta?.displayName,
    usedSec: safeUsedSec,
    limitSec,
    remainingSec,
    unlimited,
    blocked,
    xpBonus: Number(override?.xpBonus || 0),
    lastSeenAt: storedMeta?.lastSeenAt || new Date().toISOString(),
  };
}

export async function settleSessionUsage(params: {
  sessionId: string;
  accountKey?: string;
  usedSec: number;
}): Promise<AccountQuotaSnapshot | null> {
  const existing = await getSession(params.sessionId);
  const acct = params.accountKey || existing?.accountKey;
  if (!acct) return null;

  const capSec = existing?.maxSessionSec ?? 15 * 60;
  const targetSettled = Math.max(0, Math.min(capSec, Math.round(params.usedSec)));
  const alreadySettled = existing?.settledSec ?? 0;
  const delta = Math.max(0, targetSettled - alreadySettled);

  if (delta > 0) {
    const dayKey = new Date().toISOString().slice(0, 10);
    await incrWithTtl(`live:acct:sec:${acct}:${dayKey}`, delta, 26 * 3600);
    if (acct.startsWith('dev:') && existing?.ip) {
      await incrWithTtl(`live:ip:anon_sec:${existing.ip}:${dayKey}`, delta, 26 * 3600);
    }
    if (existing) {
      await setSession(
        { ...existing, settledSec: targetSettled },
        Math.max(120, existing.maxSessionSec - targetSettled + 120)
      );
    }
  }

  return getAccountQuotaStatus(acct);
}

export async function listAdminAccounts(): Promise<AccountQuotaSnapshot[]> {
  const redis = getRedis();
  const keys = redis
    ? ((await redis.smembers('quota:accounts')) as string[])
    : Array.from(memAccountKeys);
  const snapshots = await Promise.all(
    keys.map((k) => getAccountQuotaStatus(k, undefined, { touchMeta: false }))
  );
  return snapshots.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export async function setAdminAccountOverride(
  accountKey: string,
  patch: Partial<AccountQuotaOverride>
): Promise<AccountQuotaSnapshot> {
  const prev = await getJsonValue<AccountQuotaOverride>(`quota:override:${accountKey}`);
  const next: AccountQuotaOverride = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await setJsonValue(`quota:override:${accountKey}`, next);
  return getAccountQuotaStatus(accountKey);
}

export async function claimDailyQuestBonus(
  accountKey: string
): Promise<{ claimedNow: boolean; snapshot: AccountQuotaSnapshot }> {
  const dayKey = new Date().toISOString().slice(0, 10);
  const claimedKey = `live:acct:questclaimed:${accountKey}:${dayKey}`;
  const bonusKey = `live:acct:bonus:${accountKey}:${dayKey}`;
  const alreadyClaimed = await getCounter(claimedKey);
  if (alreadyClaimed > 0) {
    return { claimedNow: false, snapshot: await getAccountQuotaStatus(accountKey) };
  }
  await setCounter(claimedKey, 1, 26 * 3600);
  await incrWithTtl(bonusKey, 180, 26 * 3600);
  return { claimedNow: true, snapshot: await getAccountQuotaStatus(accountKey) };
}

export async function redeemXpQuota(
  accountKey: string,
  minutes: 2 | 5 | 10
): Promise<{
  ok: boolean;
  error?: string;
  addedMin: number;
  snapshot: AccountQuotaSnapshot;
}> {
  const dayKey = new Date().toISOString().slice(0, 10);
  const redeemCountKey = `live:acct:xpredeem:${accountKey}:${dayKey}`;
  const bonusKey = `live:acct:bonus:${accountKey}:${dayKey}`;
  const redeemedTodayMin = await getCounter(redeemCountKey);
  if (redeemedTodayMin + minutes > 30) {
    return {
      ok: false,
      error: `Batas tukar kuota harian maksimal +30 menit/hari (sudah terpakai +${redeemedTodayMin} menit).`,
      addedMin: 0,
      snapshot: await getAccountQuotaStatus(accountKey),
    };
  }
  await incrWithTtl(redeemCountKey, minutes, 26 * 3600);
  await incrWithTtl(bonusKey, minutes * 60, 26 * 3600);
  return {
    ok: true,
    addedMin: minutes,
    snapshot: await getAccountQuotaStatus(accountKey),
  };
}

export async function resetAdminAccountUsage(accountKey: string): Promise<AccountQuotaSnapshot> {
  const dayKey = new Date().toISOString().slice(0, 10);
  await setCounter(`live:acct:sec:${accountKey}:${dayKey}`, 0, 26 * 3600);
  return getAccountQuotaStatus(accountKey, undefined, { touchMeta: false });
}

export async function deleteAdminAccount(accountKey: string): Promise<void> {
  const dayKey = new Date().toISOString().slice(0, 10);
  const keysToRemove = [
    `quota:meta:${accountKey}`,
    `quota:override:${accountKey}`,
    `live:acct:sec:${accountKey}:${dayKey}`,
    `live:acct:bonus:${accountKey}:${dayKey}`,
  ];
  const redis = getRedis();
  if (redis) {
    await redis.srem('quota:accounts', accountKey);
    await Promise.all(keysToRemove.map((k) => redis.del(k)));
  } else {
    memAccountKeys.delete(accountKey);
    for (const k of keysToRemove) {
      memJson.delete(k);
      memCounters.delete(k);
    }
  }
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
  accountKey?: string;
  uid?: string;
  email?: string;
  displayName?: string;
}): Promise<QuotaCheckResult> {
  const now = Date.now();
  const maxSessionSec = getMaxSessionSec(params.mode);
  const acct = params.accountKey || getAccountKey(params.uid, params.deviceId);

  // 1. Jalur Reconnect: TIDAK memotong jatah harian atau circuit breaker lagi (Bagian 10.1)
  if (params.isReconnect) {
    const existing = await getSession(params.sessionId);
    if (!existing || (existing.deviceId !== params.deviceId && existing.accountKey !== acct)) {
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
    const remainingSec = existing.unlimited
      ? 15 * 60
      : existing.maxSessionSec - elapsedSec;
    if (!existing.unlimited && remainingSec < 15) {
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
      unlimited: Boolean(existing.unlimited),
    };
  }

  // 2. Cek kuota per akun (selalu aktif di dev & prod agar sisa waktu nyata konsisten)
  const quotaStatus = await getAccountQuotaStatus(acct, {
    uid: params.uid,
    email: params.email,
    displayName: params.displayName,
  });

  if (quotaStatus.blocked) {
    return {
      allowed: false,
      status: 403,
      error: 'Akses latihan untuk akun ini sedang dibatasi oleh admin.',
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  let sessionMaxSec = quotaStatus.unlimited
    ? maxSessionSec
    : Math.min(maxSessionSec, quotaStatus.remainingSec);

  if (!quotaStatus.unlimited && sessionMaxSec < 15) {
    const limitMin = Math.max(1, Math.round(quotaStatus.limitSec / 60));
    return {
      allowed: false,
      status: 429,
      error: `Kuota latihan harian (${limitMin} menit/hari) untuk akun ini sudah habis. Kembali lagi besok ya!`,
      remainingSec: 0,
      reconnectCount: 0,
    };
  }

  // 3. Rate limit jaringan & global circuit breaker (aktif di production / ENFORCE_DEV_LIMITS=true)
  const enforceStrict =
    process.env.NODE_ENV === 'production' || process.env.ENFORCE_DEV_LIMITS === 'true';

  if (enforceStrict) {
    const dayKey = new Date().toISOString().slice(0, 10);
    const hourKey = new Date().toISOString().slice(0, 13);

    // Batasi total pemakaian tamu/anonymous (dev:...) per IP per hari agar clear-cookie/Incognito tidak reset kuota
    if (acct.startsWith('dev:') && !quotaStatus.unlimited) {
      const anonIpLimitMin = Number(process.env.ANON_IP_DAILY_MINUTES_LIMIT || 15);
      const anonIpLimitSec = Math.max(0, Math.round(anonIpLimitMin * 60));
      const anonIpUsedSec = await getCounter(`live:ip:anon_sec:${params.ip}:${dayKey}`);
      const anonIpRemainingSec = Math.max(0, anonIpLimitSec - anonIpUsedSec);
      if (anonIpRemainingSec < 15) {
        return {
          allowed: false,
          status: 429,
          error: `Kuota tamu harian (${anonIpLimitMin} menit/hari) untuk jaringan ini sudah habis. Login dengan Google untuk memakai kuota akunmu sendiri!`,
          remainingSec: 0,
          reconnectCount: 0,
        };
      }
      sessionMaxSec = Math.min(sessionMaxSec, anonIpRemainingSec);
    }

    const reserveMinutes = Math.ceil(sessionMaxSec / 60);

    const dailyBudget = Number(process.env.DAILY_BUDGET_MINUTES || 500);
    const deviceHourlyLimit = Number(process.env.DEVICE_HOURLY_SESSIONS_LIMIT || 10);
    const ipHourlyLimit = Number(process.env.IP_HOURLY_SESSIONS_LIMIT || 40);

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
  }

  // Simpan record sesi untuk reconnect & settlement sisa detik
  const record: SessionRecord = {
    sessionId: params.sessionId,
    deviceId: params.deviceId,
    accountKey: acct,
    ip: params.ip,
    issuedAt: now,
    maxSessionSec: sessionMaxSec,
    reconnectCount: 0,
    settledSec: 0,
    unlimited: quotaStatus.unlimited,
  };
  await setSession(record, sessionMaxSec + 120);

  return {
    allowed: true,
    remainingSec: sessionMaxSec,
    reconnectCount: 0,
    unlimited: quotaStatus.unlimited,
  };
}
