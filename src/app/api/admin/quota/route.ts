import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyFirebaseIdToken } from '@/lib/auth-server';
import {
  deleteAdminAccount,
  isOriginAllowed,
  listAdminAccounts,
  readJsonWithLimit,
  resetAdminAccountUsage,
  setAdminAccountOverride,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function isAdminAuthorized(req: NextRequest): Promise<{ ok: boolean; status: 401 | 403 }> {
  // 1. Cek Firebase ID Token + ADMIN_EMAILS whitelist
  const authUser = await verifyFirebaseIdToken(req.headers.get('authorization'));
  const allowedEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (authUser?.email) {
    if (allowedEmails.includes(authUser.email.toLowerCase())) {
      return { ok: true, status: 401 };
    }
    return { ok: false, status: 403 };
  }

  // 2. Fallback opsional untuk CLI/curl jika ADMIN_SECRET disetel
  const secret = process.env.ADMIN_SECRET;
  const provided = req.headers.get('x-admin-secret') || '';
  if (secret && provided && provided === secret) {
    return { ok: true, status: 401 };
  }

  return { ok: false, status: 401 };
}

const adminActionSchema = z.object({
  action: z.enum(['override', 'reset', 'delete']),
  accountKey: z.string().min(1).max(160),
  dailyMinutesLimit: z.number().min(0).max(1440).optional(),
  unlimited: z.boolean().optional(),
  blocked: z.boolean().optional(),
  xpBonus: z.number().min(-100000).max(100000).optional(),
});

export async function GET(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }
  const auth = await isAdminAuthorized(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Akses admin ditolak.' }, { status: auth.status });
  }

  const accounts = await listAdminAccounts();
  return NextResponse.json(
    { accounts },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }
  const auth = await isAdminAuthorized(req);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Akses admin ditolak.' }, { status: auth.status });
  }

  const bodyResult = await readJsonWithLimit(req, 4096);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  const parsed = adminActionSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 });
  }

  const { action, accountKey, dailyMinutesLimit, unlimited, blocked, xpBonus } = parsed.data;
  if (action === 'delete') {
    await deleteAdminAccount(accountKey);
    return NextResponse.json(
      { deleted: true, accountKey },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const account =
    action === 'reset'
      ? await resetAdminAccountUsage(accountKey)
      : await setAdminAccountOverride(accountKey, {
          ...(dailyMinutesLimit !== undefined ? { dailyMinutesLimit } : {}),
          ...(unlimited !== undefined ? { unlimited } : {}),
          ...(blocked !== undefined ? { blocked } : {}),
          ...(xpBonus !== undefined ? { xpBonus } : {}),
        });

  return NextResponse.json(
    { account },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
