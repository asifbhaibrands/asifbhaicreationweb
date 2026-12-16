import 'server-only';
import { AuthError, requireStaff, type AuthContext } from './guards';
import type { UploadFolder } from '@/lib/cloudinary';
import type { Permission } from './permissions';

const FOLDER_PERMISSIONS: Record<UploadFolder, Permission[] | 'owner'> = {
  products: ['manage_products'],
  categories: ['manage_categories'],
  collections: ['manage_categories'],
  banners: ['manage_banners'],
  content: ['manage_content', 'manage_banners'],
  branding: 'owner',
};

/** Authorises media operations per folder. Branding (logo/favicon) is owner-only. */
export async function requireMediaAccess(folder: UploadFolder): Promise<AuthContext> {
  const rule = FOLDER_PERMISSIONS[folder];
  if (!rule) throw new AuthError(403);
  if (rule === 'owner') {
    const ctx = await requireStaff();
    if (ctx.role !== 'owner') throw new AuthError(403, 'Only the owner can change branding images.');
    return ctx;
  }
  return requireStaff(rule);
}
