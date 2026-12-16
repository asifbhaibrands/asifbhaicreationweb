# Asif Bhai Creation — boutique e-commerce platform

A premium, Zara-inspired fashion storefront with an owner dashboard, staff accounts with permissions, CRM, inventory, analytics, SEO, an AI shopping assistant and real-time human chat support.

> **Status honesty:** the code typechecks and `next build` succeeds, the database migrations were executed and tested on a real PostgreSQL 16 (83 automated checks, see `supabase/tests/`), and the built storefront was smoke-tested. It has **not** yet been run against a live Supabase project, Cloudinary account, AI provider or payment gateway — that needs your credentials. Follow the setup guides below and use the test checklists in them.

## Stack
Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, RLS, Realtime) · Cloudinary · Chart.js · Zod · Vercel.

## Project structure
```
src/app/(store)/        storefront: home, shop, product, cart, wishlist, checkout, account, static pages
src/app/(auth)/         login, register, forgot/reset password
src/app/admin/(panel)/  owner + staff dashboard (dashboard, analytics, orders, customers, inventory, coupons,
                        products, categories, collections, banners, content, reviews, chats, chatbot, settings, staff, audit)
src/app/admin/login     staff sign-in
src/app/api/            chat, cart, coupons, newsletter, cloudinary signing, payment webhooks
src/lib/auth/           centralised authorisation (guards.ts, permissions.ts)
src/lib/supabase/       browser / server / public / service-role clients
src/lib/ai/             classifier, prompt, knowledge, provider adapters, response validation
src/lib/payments/       payment-provider registry (no gateway bundled — see DEPLOYMENT.md)
supabase/migrations/    9 ordered SQL migrations (schema, RLS, order functions, chat, analytics)
supabase/tests/         optional DB test script (runs on a plain local Postgres)
scripts/                create-owner.ts, test-chat-classifier.ts
```

## Development setup
1. Requirements: Node.js 20+ and npm.
2. `npm install`
3. `cp .env.example .env.local` and fill in values (see **SUPABASE_SETUP.md** first — you need a Supabase project).
4. Run the migrations in Supabase (SUPABASE_SETUP.md §3).
5. `npm run create-owner` (creates your owner login; SUPABASE_SETUP.md §6).
6. `npm run dev` → http://localhost:3000 (storefront) and http://localhost:3000/admin (dashboard).

Other commands: `npm run typecheck`, `npm run build`, `npm run test:chat` (chat topic-restriction tests).

## Guides
| File | Purpose |
|---|---|
| SUPABASE_SETUP.md | database, auth settings, email templates, owner account, RLS and Realtime checks |
| CLOUDINARY_SETUP.md | image uploads |
| ADMIN_GUIDE.md | day-to-day use for the owner and staff |
| CHATBOT_SETUP.md | AI provider, knowledge, testing, human handover |
| SEO_GUIDE.md | implemented SEO + your manual SEO tasks |
| DEPLOYMENT.md | Vercel, domain, production checklist, adding a payment gateway |

## Demo images
`public/seed/*` are the images from the original ZIP, used only as a fallback hero when the database has no banners. Their usage rights are unverified (see the original `IMAGE-LIST.txt`): replace them with your own photography through Admin → Banners before launch.
