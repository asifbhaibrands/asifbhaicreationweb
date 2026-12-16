# Database tests (optional, developer tool)

`10_behaviour.sql` is a self-checking script (83 checks) for ordering, stock, coupons, payments, RLS isolation,
privilege-escalation attempts, chat isolation and analytics. It was used to verify the migrations.

It needs a *plain* local PostgreSQL 15/16 (NOT your Supabase project). `00_supabase_stub.sql` creates stand-ins
for Supabase's `auth` schema and roles. Never run these files against your real Supabase database.

```bash
createdb abc_test
psql -d abc_test -v ON_ERROR_STOP=1 -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do psql -d abc_test -v ON_ERROR_STOP=1 -f "$f"; done
psql -d abc_test -f supabase/tests/10_behaviour.sql     # prints PASS/FAIL per check
```
