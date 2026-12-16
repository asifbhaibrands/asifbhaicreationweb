# Supabase setup

## 1. Create the project
1. https://supabase.com → New project. Choose a region close to your customers; save the database password.
2. **Project Settings → API**: copy
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` (**server only**; never put it in a `NEXT_PUBLIC_` variable, never commit it)
3. Put them in `.env.local` (local) and in Vercel → Environment Variables (production).

## 2. Authentication settings (Authentication → …)
- **URL Configuration**: Site URL = your site (`http://localhost:3000` locally, your domain in production). Redirect URLs: add `<site>/auth/callback` and `<site>/auth/confirm` (also the localhost versions).
- **Providers → Email**: enabled. Keep "Confirm email" ON for customers (recommended).
- **Sign In / Providers → Allow anonymous sign-ins: ON** (required: guests chat through anonymous sessions so Row Level Security can isolate their conversation).
- **SMTP**: configure a real SMTP provider (Project Settings → Auth → SMTP). Supabase's built-in mailer is heavily rate-limited and is not suitable for staff invites, password resets and confirmations in production.
- **Email templates** (Authentication → Email Templates) — replace the link in each template so the server can verify the token (required for staff invites and password reset to work):
  - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/account`
  - Invite user (staff): `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/reset-password`
  - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
  Use them as `<a href="…">…</a>` links in the template body.
- Optional hardening: raise the minimum password length (Auth → Policies) and enable leaked-password protection if your plan offers it.

## 3. Run the migrations
Open **SQL Editor**, then run these files **in order**, each as a new query (paste the whole file, Run). Stop if any fails and fix before continuing.
```
supabase/migrations/0001_extensions_and_helpers.sql
supabase/migrations/0002_auth_rbac.sql
supabase/migrations/0003_catalog.sql
supabase/migrations/0004_settings_content.sql
supabase/migrations/0005_commerce_tables.sql
supabase/migrations/0006_order_functions.sql
supabase/migrations/0007_chat.sql
supabase/migrations/0008_analytics.sql
supabase/migrations/0009_owner_bootstrap.sql
```
Or with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.

What they create: all 34 tables from the brief plus a few supporting tables (`staff_role_permissions`, `order_events`, `order_notes`, `staff_notifications`, `rate_limits`), RLS policies on every table, updated-at triggers, the transactional order/stock/coupon functions, analytics functions and chat Realtime configuration.

## 4. Database settings to check
- **Database → Extensions**: `pgcrypto`, `pg_trgm` are created by migration 0001 in the `extensions` schema (no action needed).
- **Database → Replication / Realtime**: migration 0007 adds `conversations`, `conversation_messages`, `staff_notifications` to the `supabase_realtime` publication. Verify (§8).
- Backups: enable daily backups (Pro plan) or schedule `pg_dump` before launch.

## 5. Row Level Security — how it is organised
- Customers can only read/write their own rows (profile, addresses, cart, wishlist, orders, conversations).
- Public (anon) can only read published catalogue data, visible categories/collections, active banners, settings, content and approved reviews.
- Staff access is decided in the database by `has_permission()` (role permissions + per-user extras − denials).
- `user_roles`, `staff_*`, `orders`, `payments`, `inventory_movements`, `audit_logs`, chat tables have **no client write policies** — every write goes through the Next.js server with the service role after the server re-checks permissions. This is what prevents role escalation.
- The owner row cannot be demoted, deactivated or deleted (trigger), and only one owner can exist.

## 6. Create the first owner account
There is no public admin sign-up. Do this once, from your computer:
```bash
# in the project folder, with .env.local filled in
npm run create-owner
```
It asks for your email, name and a password (12+ characters), creates the confirmed auth user with the service role and calls `bootstrap_owner()`. It refuses to run if an owner already exists and never prints secrets.

Manual alternative: Authentication → Users → *Add user* (tick *Auto confirm*), then in the SQL Editor run `select public.bootstrap_owner('you@example.com');`.

Then open `/admin/login` and sign in.
- **Reset the owner password**: `/forgot-password` → email link → set a new password (requires SMTP + the templates above). If email is not working: Supabase Dashboard → Authentication → Users → the user → *Send password recovery* or set a new password.
- **Invite staff**: Admin → Staff & roles → *Invite staff*. They receive an email, set a password and sign in at `/admin/login` with only the permissions you gave them. If email delivery is not set up you can create an account with a one-time temporary password instead.

## 7. Verify Row Level Security
In the SQL Editor:
```sql
-- every public table should show rowsecurity = true
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1;
```
Then in the browser console of the storefront (not signed in) try reading private data with the anon key — it must return empty / an error:
```js
const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
const sb = createClient('<URL>', '<ANON_KEY>');
console.log(await sb.from('orders').select('*'));        // []
console.log(await sb.from('customers').select('*'));     // []
console.log(await sb.from('user_roles').select('*'));    // []
console.log(await sb.from('products').select('name,status')); // only published
```
For a deeper check, `supabase/tests/10_behaviour.sql` contains 83 automated checks (see `supabase/tests/README.md`) — run it on a **local** throwaway Postgres, never on production.

## 8. Enable / verify Realtime for chat
```sql
select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1;
-- expect: conversation_messages, conversations, staff_notifications
```
If any is missing: Database → Publications → `supabase_realtime` → toggle the table on. Typing indicators use private broadcast channels; migration 0007 creates the `realtime.messages` policies (check Authentication → Policies → schema `realtime`). See CHATBOT_SETUP.md for the two-browser test.

## 9. Test database functionality (quick checklist)
1. Create a product with a variant in Admin, publish it.
2. As a customer, place a COD order → Admin → Orders shows it; the variant stock went down by the quantity; Inventory shows a `sale` movement.
3. Cancel the order in Admin → stock is restored.
4. Create a 10% coupon, apply it at checkout → discount appears; place the order → coupon "used" count is 1.
5. Try buying more than the stock → checkout refuses.
