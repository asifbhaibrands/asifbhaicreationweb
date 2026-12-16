# SEO guide

## What is implemented in the code
- **Per-page metadata** (title, description, canonical URL, Open Graph, Twitter cards) via one helper that falls back to *Business Settings → SEO*. Product and category/collection pages use their own SEO title/description fields when you fill them in.
- **Clean URLs**: `/product/<slug>`, `/category/<slug>`, `/collection/<slug>`; slugs are editable and unique.
- **Structured data (JSON-LD)**: Organization and WebSite (site-wide), Product with price/availability/ratings, BreadcrumbList, FAQPage.
- **XML sitemap** `/sitemap.xml` (static pages + published products + visible categories/collections) and **robots.txt** (blocks admin, API, account, cart, checkout, order pages).
- **Indexing controls**: cart, checkout, account, order tracking, admin, auth pages and filtered/search-result pages are `noindex`. Missing products/categories return a real HTTP 404.
- **Pagination**: URL-based pages with canonical links.
- **Image SEO**: alt text field on every image; Cloudinary AVIF/WebP delivery; explicit sizes to avoid layout shift.
- **Performance**: server-rendered pages with caching (revalidate ~60 s), `next/font`, only the hero image is prioritised, small JS bundles (charts load only in admin).
- **Google readiness**: set `NEXT_PUBLIC_GA_ID` (GA4) and `GOOGLE_SITE_VERIFICATION` (Search Console meta tag) environment variables — nothing is connected until you do that.

> Nothing here is "ranked" or "connected to Google" yet. Rankings depend on your content, backlinks and time.

## Keyword research (YOU must do this)
I deliberately did **not** invent search volumes. Candidate themes to research per category (verify each in Google Keyword Planner / Search Console / Google Trends for your city and country):
- Category pages: `<garment> for women <city>`, `<garment> online <country>`, `<fabric> <garment>`, `<occasion> dresses` (e.g. bridal, formal, casual, Eid, wedding guest), `ready to wear` vs `stitched` vs `unstitched`, `custom stitching <city>`.
- Collection pages: season/occasion + garment (e.g. `<season> collection <year>`).
- Brand terms: your boutique name + city (check spellings people actually search: "Asif Bhai Creation", "Asif Bhai Creations").
- Include Urdu/Roman-Urdu variants if your customers search that way.
Put the chosen primary keyword in the page title, H1, first paragraph of the description and image alt text; keep it natural.

## Google Search Console
1. https://search.google.com/search-console → *Add property* → **URL prefix** with your final https domain.
2. Choose *HTML tag* verification; copy only the `content="…"` value into `GOOGLE_SITE_VERIFICATION` (Vercel env), redeploy, click *Verify*.
3. *Sitemaps* → submit `sitemap.xml`.
4. After a few days check *Pages* (indexing) and *Experience → Core Web Vitals*.

## Google Analytics 4
1. https://analytics.google.com → create a property + web data stream.
2. Copy the Measurement ID (`G-XXXXXXXXXX`) into `NEXT_PUBLIC_GA_ID`, redeploy.
3. Check *Reports → Realtime* while visiting the site. (E-commerce events such as purchases are not tracked yet — add them if you want revenue reports in GA4. If you serve visitors in regions with cookie-consent laws, add a consent banner.)

## Manual SEO checklist (what you must do)
- [ ] Create Google Search Console account and verify the domain
- [ ] Submit the sitemap
- [ ] Create GA4 property and add the ID
- [ ] Add the verification codes (env vars) and redeploy
- [ ] Enter real business information (Admin → Settings: name, phone, WhatsApp, address, social links, policies)
- [ ] Write a unique **SEO title** (≤ 60 chars) and **meta description** (≤ 155 chars) for each product
- [ ] Write category/collection descriptions (100–200 words) with SEO fields
- [ ] Do real keyword research (above)
- [ ] Upload your own product photography (replace the demo `public/seed` hero)
- [ ] Write accurate alt text for every image
- [ ] Connect the production domain and make sure `NEXT_PUBLIC_SITE_URL` is the https domain
- [ ] Create a Google Business Profile for local visibility (optional but valuable)
- [ ] After launch, use URL Inspection on key pages and check indexing weekly for the first month
- [ ] Fill in the Privacy, Terms, Returns, Refunds and Shipping policies (they are linked from the footer and used by the chatbot)
