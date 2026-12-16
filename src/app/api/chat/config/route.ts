import { handle, ok, publicConfig, limit } from '@/lib/chat/server';
import { clientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Public-safe widget configuration. Never returns instructions, provider, model, key status or hours JSON. */
export async function GET() {
  return handle(async () => {
    await limit(`chat:config:${await clientIp()}`, 60, 60);
    return ok(await publicConfig());
  });
}
