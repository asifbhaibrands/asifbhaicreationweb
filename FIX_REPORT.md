# Fix report: admin login, boutique location, hero

## Status at a glance

| Item | State |
|---|---|
| Production admin login | **Not yet confirmed fixed.** Likely cause identified; needs one check in Vercel. |
| Editable boutique location | Done |
| Solid black hero | Done |
| `tsc --noEmit` / `npm run build` | Pass (see Verification) |

Nothing was run against your real Supabase project or Vercel deployment: I have no access to either.

## 1. Production admin login

### The flow
Login form → `adminLoginAction` → `signInWithPassword` (public anon key, sets the session cookie) → `getAuth()` →
`auth.getUser()` → `user_roles` lookup (**service-role key**) → redirect to `/admin` → middleware and
`requirePageStaff()` re-check on every request.

### What was wrong in the code
`getAuth()` discarded the error from the `user_roles` lookup. Any failure left the role as `customer`, so the
login action answered "This account does not have admin access."

### Most likely cause on Vercel (inferred, not confirmed)
You see that message only after the password was accepted, so the URL and anon key work. The next step uses
`SUPABASE_SERVICE_ROLE_KEY`, the one setting that sign-in does not exercise. Ways it can be wrong only on Vercel:

- The anon/publishable key was pasted into it. No error is raised; row-level security just returns no rows.
- It belongs to another Supabase project, or was revoked.
- It was pasted with surrounding quotes. `.env.local` strips quotes; Vercel keeps them. The app now strips them.
- It was changed in Vercel without redeploying, or set for Preview but not Production.

Other possibilities the new logs will distinguish: the deployment points at a different Supabase project, or a
table grant is missing. `effective_permissions` cannot cause this for the owner: the owner gets all permissions
whether or not that call succeeds.

### What to do
1. In Supabase, open **Project Settings → API Keys** and copy the **secret** key (`sb_secret_…`) or the legacy
   **service_role** key from the same project as `NEXT_PUBLIC_SUPABASE_URL`.
2. In Vercel, open **Settings → Environment Variables**, set `SUPABASE_SERVICE_ROLE_KEY` for **Production**
   with no quotes. Never give it a `NEXT_PUBLIC_` prefix.
3. Deploy this code and redeploy after any variable change.
4. Sign in at `https://<your-domain>/admin/login`.

### If it still fails
Open Vercel → Logs and search `[admin-login]` (also `[auth]` and `[supabase-admin]`). The logs contain no
password, key or token.

| What the log shows | Meaning | Fix |
|---|---|---|
| `problem: 'not_service_role'` or `'publishable_key'` | Wrong key in the variable | Paste the secret / service_role key |
| `problem: 'wrong_project'` | Key and URL are from different projects | Use both from one project |
| `[auth] … Invalid API key` | Key revoked, mistyped or from another project | Copy it again |
| `[auth] … code: '42501'` | Missing table grant | Run migration 0010 |
| `roleStatus: 'none'` | The database answered: no row for this user | Compare `urlProjectRef` with your local project; compare `userId` with `user_roles.user_id` |
| `roleStatus: 'inactive'` | `is_active` is false there | Check that project's row |
| `session: 'not readable after sign-in'` | Session cookie problem | Send me the log lines |

Send me the `[admin-login]` entry if it is not covered. These logs are safe to remove once login works.

### After it works, check on production
Refresh `/admin`; move between admin pages; sign in as a normal customer and open `/admin` (you should be sent away).

## 2. Boutique location

**Owner:** Admin → Business settings → **Boutique location** → enter the address, paste the Google Maps share
link (and optionally latitude and longitude) → **Save changes**. It appears in the footer and on the Contact page.
To hide it, clear the address, city, map link and coordinates.

- Stored in the existing `business_settings.address` column (JSON), so no new table or column.
- Saving is owner-only, checked on the server.
- Only https Google Maps links are accepted.
- A country alone does not count as a location, so the default "Pakistan" no longer shows as an address.
- If coordinates are entered without a link, "View on Map" opens those coordinates.
- The chatbot now quotes the same address and map link.

## 3. Hero

Solid black, no images, gradients or effects. Without hero banners it shows the business name, description,
**Shop now** and **View collections**. Text from hero banners in Admin → Banners is still used; their images are
ignored (files are not deleted). A hero banner now needs a title and no image. Other sections are unchanged.

## SQL

`supabase/migrations/0010_api_role_grants.sql`: recommended. Run it once in the Supabase SQL editor. It gives the
server-only `service_role` its normal access to all tables and sequences, and lets the public read
`business_settings`. It adds no write access for visitors or customers and changes no RLS policy.

## Environment variables

No new ones.

## Files changed

| File | Why |
|---|---|
| `lib/supabase/key-check.ts` (new), `lib/supabase/admin.ts` | Detect a wrong service key; trim quotes and spaces |
| `lib/auth/guards.ts` | Keep lookup errors; record why a role was or was not granted |
| `lib/auth/actions.ts` | Accurate error message and safe logging; a rejected attempt no longer signs the account out on other devices |
| `middleware.ts` | Keep refreshed session cookies when redirecting |
| `lib/location.ts` (new), `lib/types.ts`, `lib/settings.ts`, `lib/validation/admin-catalog.ts` | Location fields, validation, display rules |
| `components/admin/settings/settings-forms.tsx`, `admin/(panel)/settings/page.tsx` | Location form |
| `components/store/site-footer.tsx`, `(store)/contact/page.tsx`, `lib/ai/knowledge.ts` | Show the location |
| `components/store/hero-banners.tsx`, `(store)/page.tsx` | Black text hero |
| `components/admin/banners/banner-form.tsx`, `admin/(panel)/banners/page.tsx` | Hero banners no longer ask for images |
| `ADMIN_GUIDE.md`, `README.md` | Updated to match |

All source paths are under `src/`.

## Verification

- TypeScript: passes.
- `npm run build`: passes. The test machine cannot reach Google Fonts, so the same fonts were supplied through
  Next's font mock during the build. No project code was changed for this.
- Database: all migrations including 0010 apply to a local PostgreSQL 16, and the 83 existing checks pass.
- Browser tests against a **local stand-in** for Supabase (not your project): owner sign-in, refresh and admin
  navigation; customer and anonymous visitors blocked; wrong service key produces the configuration message;
  location validation, saving and display; hero at desktop, tablet and phone widths.
