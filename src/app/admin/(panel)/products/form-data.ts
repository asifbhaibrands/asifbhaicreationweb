import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

export async function loadProductFormOptions() {
  const db = createSupabaseAdmin();
  const [{ data: categories }, { data: collections }] = await Promise.all([
    db.from('categories').select('id, name').order('name'),
    db.from('collections').select('id, name').order('name'),
  ]);
  return { categories: categories ?? [], collections: collections ?? [] };
}
