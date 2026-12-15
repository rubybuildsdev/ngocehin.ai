import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyFirebaseIdToken } from '@/lib/auth-server';
import {
  attachDeviceCookie,
  claimDailyQuestBonus,
  getAccountKey,
  getAccountQuotaStatus,
  getDeviceContext,
  isOriginAllowed,
  readJsonWithLimit,
  redeemXpQuota,
  settleSessionUsage,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const postBodySchema = z.union([
  z.object({
    action: z.literal('claim_quest_bonus'),
  }),
  z.object({
    action: z.literal('redeem_xp_quota'),
    minutes: z.union([z.literal(2), z.literal(5), z.literal(10)]),
  }),
  z.object({
    sessionId: z.string().uuid(),
    usedSec: z.number().min(0).max(3600),
  }),
]);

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

  const parsed = postBodySchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Input tidak valid.' }, { status: 400 });
  }

  const { deviceId, isNew } = getDeviceContext(req);
  const authUser = await verifyFirebaseIdToken(req.headers.get('authorization'));
  const accountKey = getAccountKey(authUser?.uid, deviceId);

  if ('action' in parsed.data && parsed.data.action === 'claim_quest_bonus') {
    const result = await claimDailyQuestBonus(accountKey);
    const res = NextResponse.json(
      { claimedNow: result.claimedNow, ...result.snapshot },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
    attachDeviceCookie(res, deviceId, isNew);
    return res;
  }

  if ('action' in parsed.data && parsed.data.action === 'redeem_xp_quota') {
    const result = await redeemXpQuota(accountKey, parsed.data.minutes);
    const res = NextResponse.json(
      { ok: result.ok, error: result.error, addedMin: result.addedMin, ...result.snapshot },
      { status: result.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } }
    );
    attachDeviceCookie(res, deviceId, isNew);
    return res;
  }

  const settleData = parsed.data as { sessionId: string; usedSec: number };
  const status = await settleSessionUsage({
    sessionId: settleData.sessionId,
    accountKey,
    usedSec: settleData.usedSec,
  });

  const res = NextResponse.json(
    status ?? { accountKey, remainingSec: 15 * 60 },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  attachDeviceCookie(res, deviceId, isNew);
  return res;
}
