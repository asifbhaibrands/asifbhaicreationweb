/**
 * Creates the FIRST owner account. Run once:  npm run create-owner
 *  - reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local (or the environment)
 *  - creates a confirmed Supabase Auth user, then calls the bootstrap_owner(email) database function
 *  - refuses to run when an owner already exists; never prints secrets
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { createClient } from '@supabase/supabase-js';

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

function ask(rl: ReturnType<typeof createInterface>, q: string, hidden = false): Promise<string> {
  return new Promise((res) => {
    if (!hidden) return rl.question(q, (a) => res(a.trim()));
    // mute echo while typing a password
    const out = process.stdout as NodeJS.WriteStream & { _muted?: boolean };
    const orig = out.write.bind(out);
    process.stdout.write(q);
    out.write = ((chunk: unknown, ...rest: unknown[]) => (out._muted ? true : (orig as (...a: unknown[]) => boolean)(chunk, ...rest))) as typeof out.write;
    out._muted = true;
    rl.question('', (a) => { out._muted = false; out.write = orig; process.stdout.write('\n'); res(a); });
  });
}

async function main() {
  loadEnv(resolve(process.cwd(), '.env.local'));
  loadEnv(resolve(process.cwd(), '.env'));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local');

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { count, error: cErr } = await db.from('user_roles').select('user_id', { count: 'exact', head: true }).eq('role', 'owner');
  if (cErr) throw new Error(`Could not check for an existing owner (have the migrations been applied?): ${cErr.message}`);
  if (count) throw new Error('An owner account already exists. Nothing was changed.');

  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  try {
    const email = (await ask(rl, 'Owner email: ')).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('That does not look like a valid email address.');
    const name = await ask(rl, 'Owner full name: ');
    if (!name) throw new Error('Name is required.');
    const password = await ask(rl, 'Password (min 12 characters): ', true);
    if (password.length < 12) throw new Error('Password must be at least 12 characters.');
    const again = await ask(rl, 'Repeat password: ', true);
    if (again !== password) throw new Error('Passwords do not match.');

    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
    if (error || !data.user) throw new Error(`Could not create the auth user: ${error?.message ?? 'unknown error'}`);

    const { error: bErr } = await db.rpc('bootstrap_owner', { p_email: email });
    if (bErr) {
      await db.auth.admin.deleteUser(data.user.id); // do not leave a half-created account behind
      throw new Error(`Could not assign the owner role: ${bErr.message}`);
    }
    console.log(`\nOwner account created for ${email}.\nSign in at /admin/login.`);
  } finally {
    rl.close();
  }
}

main().catch((e) => { console.error(`\nError: ${(e as Error).message}`); process.exit(1); });
