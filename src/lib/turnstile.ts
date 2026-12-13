export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | null
): Promise<{ ok: boolean; reason?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  // Izinkan bypass di local dev jika key belum dikonfigurasi
  if (!secret) {
    if (process.env.NODE_ENV !== 'production') {
      return { ok: true };
    }
    return { ok: false, reason: 'Turnstile belum dikonfigurasi di server.' };
  }

  if (!token) {
    return { ok: false, reason: 'Verifikasi bot (Turnstile) diperlukan.' };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token);
    if (remoteIp) form.set('remoteip', remoteIp);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) {
      return {
        ok: false,
        reason: `Turnstile gagal: ${(data['error-codes'] || []).join(', ') || 'invalid'}`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Gagal menghubungi server verifikasi Turnstile.' };
  }
}
