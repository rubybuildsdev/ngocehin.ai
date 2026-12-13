import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { tokenRequestSchema } from '@/lib/schemas';
import { verifyTurnstileToken } from '@/lib/turnstile';
import {
  checkAndReserveQuota,
  signDeviceId,
  verifyDeviceCookie,
} from '@/lib/rate-limit';
import { mintConstrainedLiveToken } from '@/lib/live-provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEVICE_COOKIE_NAME = 'sp_device';

function isOriginAllowed(req: NextRequest): boolean {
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

export async function POST(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const parsed = tokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Input tidak valid.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1';

  // Verifikasi Turnstile (wajib untuk sesi baru; reconnect diizinkan jika cookie valid)
  if (!data.isReconnect) {
    const ts = await verifyTurnstileToken(data.turnstileToken, ip);
    if (!ts.ok) {
      return NextResponse.json({ error: ts.reason || 'Verifikasi gagal.' }, { status: 403 });
    }
  }

  // Anonymous Device Cookie (HttpOnly, SameSite=Lax)
  const existingDeviceId = verifyDeviceCookie(req.cookies.get(DEVICE_COOKIE_NAME)?.value);
  const deviceId = existingDeviceId || crypto.randomUUID();
  const shouldSetCookie = !existingDeviceId;

  const quota = await checkAndReserveQuota({
    sessionId: data.sessionId,
    deviceId,
    ip,
    mode: data.mode,
    isReconnect: data.isReconnect,
  });

  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.error || 'Kuota tercapai.' },
      { status: quota.status || 429 }
    );
  }

  try {
    const minted = await mintConstrainedLiveToken({
      mode: data.mode,
      topic: data.topic,
      level: data.level,
      helpLang: data.helpLang,
      durationSec: quota.remainingSec,
      resumeHandle: data.resumeHandle,
    });

    const res = NextResponse.json(
      {
        ...minted,
        sessionId: data.sessionId,
        reconnectCount: quota.reconnectCount,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );

    if (shouldSetCookie) {
      res.cookies.set(DEVICE_COOKIE_NAME, signDeviceId(deviceId), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
      });
    }

    return res;
  } catch (err) {
    console.error('[api/live/token] mint error:', err);
    return NextResponse.json(
      { error: 'Gagal menyiapkan sesi audio AI. Coba lagi sebentar.' },
      { status: 502 }
    );
  }
}
