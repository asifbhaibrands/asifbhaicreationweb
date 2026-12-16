import 'server-only';
import { createHash } from 'node:crypto';
import { cloudinaryEnv } from '@/lib/env';

/**
 * Cloudinary helpers. The API secret never leaves the server:
 *  - browser uploads go DIRECTLY to Cloudinary using a short-lived signature minted by /api/cloudinary/sign
 *  - deletions are performed server-side by /api/cloudinary/delete
 */

export const UPLOAD_FOLDERS = ['products', 'categories', 'collections', 'banners', 'branding', 'content'] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];
export const ROOT_FOLDER = 'asif-bhai-creation';

function sha1(s: string) {
  return createHash('sha1').update(s).digest('hex');
}

function signParams(params: Record<string, string | number>, secret: string) {
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return sha1(toSign + secret);
}

export function isCloudinaryConfigured() {
  return cloudinaryEnv() !== null;
}

export function createUploadSignature(folder: UploadFolder) {
  const env = cloudinaryEnv();
  if (!env) throw new Error('CLOUDINARY_NOT_CONFIGURED');
  const timestamp = Math.floor(Date.now() / 1000);
  const fullFolder = `${ROOT_FOLDER}/${folder}`;
  // Only these parameters are signed; the client cannot add transformations or change the folder.
  const params = { folder: fullFolder, timestamp };
  return {
    cloudName: env.cloudName,
    apiKey: env.apiKey,
    timestamp,
    folder: fullFolder,
    signature: signParams(params, env.apiSecret),
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.cloudName}/image/upload`,
  };
}

/** Delete an asset. publicId must belong to our root folder (prevents deleting arbitrary account assets). */
export async function destroyAsset(publicId: string): Promise<boolean> {
  const env = cloudinaryEnv();
  if (!env) throw new Error('CLOUDINARY_NOT_CONFIGURED');
  if (!publicId.startsWith(`${ROOT_FOLDER}/`)) throw new Error('INVALID_PUBLIC_ID');
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp };
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: env.apiKey,
    signature: signParams(params, env.apiSecret),
  });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudName}/image/destroy`, { method: 'POST', body });
  const json = (await res.json().catch(() => ({}))) as { result?: string };
  return res.ok && (json.result === 'ok' || json.result === 'not found');
}

/** After saving a form, delete the assets that were removed from it (ignores failures; assets can be cleaned up later). */
export async function destroyOrphans(before: (string | null | undefined)[], after: (string | null | undefined)[]) {
  if (!isCloudinaryConfigured()) return;
  const keep = new Set(after.filter(Boolean) as string[]);
  const gone = [...new Set(before.filter(Boolean) as string[])].filter((id) => !keep.has(id) && id.startsWith(`${ROOT_FOLDER}/`));
  await Promise.allSettled(gone.map((id) => destroyAsset(id)));
}
