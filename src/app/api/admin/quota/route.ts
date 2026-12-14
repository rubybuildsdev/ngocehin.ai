import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  isOriginAllowed,
  listAdminAccounts,
  readJsonWithLimit,
  resetAdminAccountUsage,
  setAdminAccountOverride,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAdminAuthorized(req: NextRequest): boolean {
  const configured = process.env.ADMIN_SECRET;
  const expected =
    configured || (process.env.NODE_ENV !== 'production' ? 'dev-admin' : '');
  if (!expected) return false;
  const provided = req.headers.get('x-admin-secret') || '';
  return provided.length > 0 && provided === expected;
}

const adminActionSchema = z.object({
  action: z.enum(['override', 'reset']),
  accountKey: z.string().min(1).max(160),
  dailyMinutesLimit: z.number().min(0).max(1440).optional(),
  unlimited: z.boolean().optional(),
  blocked: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const bodyResult = await readJsonWithLimit(req, 4096);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  const parsed = adminActionSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 });
  }

  const { action, accountKey, dailyMinutesLimit, unlimited, blocked } = parsed.data;
  const account =
    action === 'reset'
      ? await resetAdminAccountUsage(accountKey)
      : await setAdminAccountOverride(accountKey, {
          ...(dailyMinutesLimit !== undefined ? { dailyMinutesLimit } : {}),
          ...(unlimited !== undefined ? { unlimited } : {}),
          ...(blocked !== undefined ? { blocked } : {}),
        });

  return NextResponse.json(
    { account },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
