# Deployment (Vercel)

## 1. Before you deploy
- Supabase project created, migrations run, auth settings + email templates done (SUPABASE_SETUP.md), owner account created.
- Cloudinary configured (CLOUDINARY_SETUP.md).
- `npm run build` succeeds locally with your `.env.local`.

## 2. Push the code
Create a (private) Git repository, commit (`.env*` files are git-ignored) and push to GitHub/GitLab/Bitbucket.

## 3. Create the Vercel project
1. https://vercel.com → *Add New → Project* → import the repo. Framework: Next.js (auto-detected). No build overrides needed.
2. **Environment Variables** (Production, and Preview if you want previews to work):

| Variable | Public? | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret** | server only |
| `NEXT_PUBLIC_SITE_URL` | public | `https://your-domain.com` (no trailing slash) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` | secret | |
| `CLOUDINARY_API_SECRET` | **secret** | |
| `AI_API_KEY` | **secret** | leave empty to run chat in human-support-only mode |
| `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL` | secret | see CHATBOT_SETUP.md |
| `NEXT_PUBLIC_GA_ID` | public | optional |
| `GOOGLE_SITE_VERIFICATION` | secret/any | optional |
| `PAYMENT_PROVIDER` + gateway keys | **secret** | only after adding a gateway (below) |

3. Deploy. Region: choose the Vercel function region closest to your Supabase region (Project Settings → Functions).

## 4. Domain
Vercel → Project → Domains → add your domain and follow the DNS instructions. Then:
- set `NEXT_PUBLIC_SITE_URL` to the final https URL and redeploy;
- Supabase → Authentication → URL Configuration: Site URL = the domain; add `https://<domain>/auth/callback` and `/auth/confirm` to Redirect URLs;
- in Google Search Console add the property and submit the sitemap (SEO_GUIDE.md).

## 5. Production checklist
- [ ] `npm run create-owner` run against the **production** Supabase (use production env values for that command)
- [ ] SMTP configured and invite/reset/confirm emails tested
- [ ] Anonymous sign-ins enabled; Realtime publication verified
- [ ] Business Settings filled in (phone, WhatsApp, address, shipping, policies)
- [ ] Placed and cancelled a test COD order; checked stock and Inventory history
- [ ] Replaced demo images; products published
- [ ] Turned off *Maintenance mode* when ready (Settings → Store)
- [ ] Supabase backups enabled; service-role key stored only in Vercel
- [ ] Lighthouse run on the live site (mobile) and Core Web Vitals checked in Search Console after a few days

## 6. Adding a payment gateway
Cash on delivery works out of the box. **No online gateway is bundled** because none has been selected and payments are never faked. When you choose one (for Pakistan commonly Safepay, PayFast, or a bank/aggregator gateway — confirm availability and fees with the provider):
1. Copy `src/lib/payments/providers/_template.ts` to a new file and implement `isConfigured`, `createCheckout` (create a hosted payment session server-side, put the order id in the gateway metadata) and `verifyWebhook` (verify the signature on the **raw body** exactly as the gateway documents; return `null` if invalid) using the gateway's official docs.
2. Register it in `src/lib/payments/providers/index.ts`.
3. Add the gateway's keys to the environment, set `PAYMENT_PROVIDER=<key>`, redeploy.
4. In the gateway dashboard set the webhook URL to `https://<domain>/api/payments/webhook/<key>`.
5. Admin → Settings → Store: enable *Online payment* (the toggle is only available once a provider is configured).
6. Test in the gateway's sandbox: successful payment → order becomes Confirmed/Paid; failed or abandoned payment → order cancelled and stock released. Webhook replays are safe (idempotent) and underpayments are rejected.
The database functions `apply_payment_result` already handle idempotency, amount checks and stock release.

## 7. Operating notes
- Rate limiting is stored in Supabase (works across serverless instances).
- Order confirmation **emails are not sent** (no email provider was specified). Add a transactional email service (e.g. Resend/Postmark) and call it after `place_order` if you need them.
- Image/asset rights: the `public/seed` images come from the original ZIP with unverified rights — replace before launch.
