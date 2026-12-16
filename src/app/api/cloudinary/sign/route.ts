import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthError } from '@/lib/auth/guards';
import { requireMediaAccess } from '@/lib/auth/media-access';
import { createUploadSignature, isCloudinaryConfigured, UPLOAD_FOLDERS } from '@/lib/cloudinary';
import { rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const bodySchema = z.object({ folder: z.enum(UPLOAD_FOLDERS) });

/** POST { folder } -> short-lived signed upload params. Staff only, per-folder permission, rate limited. */
export async function POST(req: Request) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    const ctx = await requireMediaAccess(parsed.data.folder);
    if (!isCloudinaryConfigured()) {
      return NextResponse.json({ error: 'Image uploads are not configured yet. Add the Cloudinary environment variables.' }, { status: 503 });
    }
    if (!(await rateLimit(`cld-sign:${ctx.userId}`, 120, 60))) {
      return NextResponse.json({ error: 'Too many uploads. Please wait a moment.' }, { status: 429 });
    }
    return NextResponse.json(createUploadSignature(parsed.data.folder), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('[cloudinary/sign]', e);
    return NextResponse.json({ error: 'Could not prepare upload' }, { status: 500 });
  }
}
