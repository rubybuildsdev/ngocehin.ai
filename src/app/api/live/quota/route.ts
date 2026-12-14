import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyFirebaseIdToken } from '@/lib/auth-server';
import {
  attachDeviceCookie,
  getAccountKey,
  getAccountQuotaStatus,
  getDeviceContext,
  isOriginAllowed,
  readJsonWithLimit,
  settleSessionUsage,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const settleSchema = z.object({
  sessionId: z.string().uuid(),
  usedSec: z.number().min(0).max(3600),
});

export async function GET(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }
  const { deviceId, isNew } = getDeviceContext(req);
  const authUser = await verifyFirebaseIdToken(req.headers.get('authorization'));
  const accountKey = getAccountKey(authUser?.uid, deviceId);

  const status = await getAccountQuotaStatus(accountKey, {
    uid: authUser?.uid,
    email: authUser?.email,
    displayName: authUser?.displayName,
  });

  const res = NextResponse.json(status, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
  attachDeviceCookie(res, deviceId, isNew);
  return res;
}

export async function POST(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }

  const bodyResult = await readJsonWithLimit(req, 4096);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  const parsed = settleSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input tidak valid.' }, { status: 400 });
  }

  const { deviceId, isNew } = getDeviceContext(req);
  const authUser = await verifyFirebaseIdToken(req.headers.get('authorization'));
  const accountKey = getAccountKey(authUser?.uid, deviceId);

  const status = await settleSessionUsage({
    sessionId: parsed.data.sessionId,
    accountKey,
    usedSec: parsed.data.usedSec,
  });

  const res = NextResponse.json(
    status ?? { accountKey, remainingSec: 15 * 60 },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  attachDeviceCookie(res, deviceId, isNew);
  return res;
}
