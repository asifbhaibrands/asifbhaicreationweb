import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthError } from '@/lib/auth/guards';
import { requireMediaAccess } from '@/lib/auth/media-access';
import { destroyAsset, ROOT_FOLDER, UPLOAD_FOLDERS, type UploadFolder } from '@/lib/cloudinary';
import { audit } from '@/lib/audit';

export const runtime = 'nodejs';

const bodySchema = z.object({ publicId: z.string().min(3).max(300) });

/** POST { publicId } -> deletes the asset from Cloudinary. Authorised by the asset's folder. */
export async function POST(req: Request) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    const { publicId } = parsed.data;
    const [root, folder] = publicId.split('/');
    if (root !== ROOT_FOLDER || !(UPLOAD_FOLDERS as readonly string[]).includes(folder)) {
      return NextResponse.json({ error: 'Invalid asset' }, { status: 400 });
    }
    const ctx = await requireMediaAccess(folder as UploadFolder);
    const ok = await destroyAsset(publicId);
    await audit(ctx, 'media.delete', 'cloudinary_asset', publicId, { ok });
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Could not delete image' }, { status: 502 });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('[cloudinary/delete]', e);
    return NextResponse.json({ error: 'Could not delete image' }, { status: 500 });
  }
}
