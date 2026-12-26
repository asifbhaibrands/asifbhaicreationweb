/**
 * Sanity check for SUPABASE_SERVICE_ROLE_KEY. A wrong key does not always raise an error: with the anon /
 * publishable key in its place, RLS simply returns no rows, so an owner looks exactly like a customer.
 * Only NON-SECRET facts (key type, role claim, project ref) are ever returned; never log the key itself.
 */
export type KeyProblem = 'publishable_key' | 'not_service_role' | 'wrong_project' | null;

export interface KeyReport {
  problem: KeyProblem;
  kind: 'secret' | 'publishable' | 'jwt' | 'unknown';
  role: string | null;
  keyProjectRef: string | null;
  urlProjectRef: string | null;
}

/** Trims stray whitespace and the quotes that .env files allow but a hosting dashboard stores literally. */
export const cleanEnvValue = (v: string) => v.trim().replace(/^(["'])(.*)\1$/, '$2').trim();

function jwtClaims(key: string): { role?: string; ref?: string } | null {
  const part = key.split('.')[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function inspectServiceKey(rawKey: string, url: string): KeyReport {
  const key = cleanEnvValue(rawKey);
  const urlProjectRef = /^https:\/\/([a-z0-9]+)\.supabase\.co/i.exec(cleanEnvValue(url))?.[1] ?? null;
  const base = { role: null, keyProjectRef: null, urlProjectRef };
  if (key.startsWith('sb_secret_')) return { ...base, kind: 'secret', problem: null };
  if (key.startsWith('sb_publishable_')) return { ...base, kind: 'publishable', problem: 'publishable_key' };
  const claims = jwtClaims(key);
  if (!claims) return { ...base, kind: 'unknown', problem: null };
  const role = claims.role ?? null;
  const keyProjectRef = claims.ref ?? null;
  const problem: KeyProblem =
    role !== 'service_role' ? 'not_service_role'
    : keyProjectRef && urlProjectRef && keyProjectRef !== urlProjectRef ? 'wrong_project'
    : null;
  return { kind: 'jwt', role, keyProjectRef, urlProjectRef, problem };
}
