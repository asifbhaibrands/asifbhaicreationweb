# Cloudinary setup

1. Create a free account at https://cloudinary.com.
2. **Dashboard → Product Environment Credentials**: copy *Cloud name*, *API key*, *API secret*.
3. Add to `.env.local` and Vercel:
   ```
   CLOUDINARY_CLOUD_NAME=...
   CLOUDINARY_API_KEY=...
   CLOUDINARY_API_SECRET=...      # server only — never expose
   ```
4. Restart the dev server. Admin → Settings → *Integrations status* should show Cloudinary as configured.

## How uploads work (security)
- The browser asks our server for a short-lived **signature** (`POST /api/cloudinary/sign`). The server checks you are signed in as staff **and** hold the permission for that folder (products → *manage products*, categories/collections → *manage categories*, banners → *manage banners*, content → *manage content*, branding → owner only), and rate-limits requests.
- The browser then uploads **directly to Cloudinary** with that signature. Only the folder and timestamp are signed, so the client cannot upload elsewhere or add transformations. The API secret never reaches the browser.
- Cloudinary URL + `public_id` are stored in Supabase. Alt text is stored beside each image.
- When you **save** a form after removing/replacing an image, the server deletes the old asset from Cloudinary. Cancelling a form never deletes anything.
- Files go to `asif-bhai-creation/<folder>/…`. Deletion is only permitted inside that root folder.

## Delivery / optimisation
Images are served with `f_auto,q_auto` (AVIF/WebP automatically) and width-based resizing through Next's `sizes`, so phones download small files.

## Recommended Cloudinary settings
- *Settings → Security*: leave "Restricted media types" default; optionally enable **Allowed fetch domains** empty (we don't use remote fetch).
- *Settings → Upload → Upload presets*: none required (we use signed uploads).
- Image guidance: product photos 1600px on the long edge, portrait 3:4; hero banners 2400×1350 (desktop) and 1080×1350 (mobile); JPG/WebP under 10 MB each.
